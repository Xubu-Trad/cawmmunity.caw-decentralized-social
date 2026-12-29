//go:build linux && held_proofs && return_lab

// Optional offline cross-check of the local trial only. The frozen reader,
// the existing observer commands and the public Return Lab do not use it.
package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

type heldVector struct {
	Card, Seal, Inventory    []byte
	Outside, Prior, Retained string
	Ordinary                 [][]byte
	Earlier                  map[int][]byte
}

func exampleHeldLine(line []byte) heldSet {
	var x heldVector
	decode(line, &x)
	must(len(x.Ordinary) == 5, "five inputs")
	return heldSet{x.Card, x.Seal, x.Inventory, x.Outside, x.Prior, x.Retained, [5][]byte(x.Ordinary), x.Earlier}
}

// Controls re-seal edited files deliberately. A checksum mismatch alone
// would say nothing about how the second parser handles a false claim.
func holdBad(t *testing.T, name string, want string, run func()) {
	t.Helper()
	defer func() {
		got := recover()
		if got == nil || fmt.Sprint(got) != want {
			t.Fatalf("%s: expected %s, got %v", name, want, got)
		}
	}()
	run()
}

func heldRefresh(s *heldSet) {
	var seal struct {
		Schema    string `json:"schema"`
		Reference string `json:"reference"`
		Backup    string `json:"backup"`
		Result    string `json:"result"`
	}
	heldCanonical(s.seal, &seal)
	var files [][]any
	for i, raw := range s.ordinary {
		files = append(files, []any{heldNames[i], len(raw), heldDigest(raw)})
	}
	seal.Backup = sha([]any{"caw/held-range/1", files})
	s.seal = append(encode(seal), '\n')
	s.prior = heldDigest(s.seal)
	var receipt struct {
		Schema    string  `json:"schema"`
		Scope     string  `json:"scope"`
		Inventory [][]any `json:"inventory"`
		Counts    []int   `json:"counts"`
		Compared  string  `json:"compared"`
	}
	heldCanonical(s.inventory, &receipt)
	m := []int{}
	for _, row := range receipt.Inventory {
		n := int(row[0].(float64))
		m = append(m, n)
		raw := s.earlier[n]
		row[1], row[2] = len(raw), heldDigest(raw)
	}
	var card struct{ Last []json.RawMessage }
	decode(s.card, &card)
	var end int
	decode(card.Last[0], &end)
	receipt.Scope = sha([]any{heldDomain, "recording", s.outside, s.prior, append(m, end)})
	s.inventory = append(encode(receipt), '\n')
	s.retained = heldDigest(s.inventory)
}

func heldRewrite(raw []byte, fn func(m object) bool) []byte {
	var out bytes.Buffer
	changed := false
	for _, row := range bytes.Split(bytes.TrimSuffix(raw, []byte{'\n'}), []byte{'\n'}) {
		m := lines(row, 1)[0]
		if !changed {
			changed = fn(m)
		}
		out.Write(encode(m))
		out.WriteByte('\n')
	}
	must(changed, "missing mutation")
	return out.Bytes()
}

func heldEditWallet(s heldSet, mutate func(rows []object) []object) []byte {
	wallet := s.metadata().roles[3][0]
	return heldRewrite(s.ordinary[4], func(row object) bool {
		if !bytes.Equal(row["address"], encode(wallet)) {
			return false
		}
		var slots []object
		decode(row["storageProof"], &slots)
		must(len(slots) == 1, "fixture wallet key")
		row["storageProof"] = encode(mutate(slots))
		return true
	})
}

func heldExampleFiles(t *testing.T, s heldSet) string {
	dir := t.TempDir()
	paths := []string{"card", "outside", "ordinary", "seal", "prior", "early", "inventory", "retained"}
	for i, name := range paths {
		paths[i] = filepath.Join(dir, name)
	}
	put := func(path string, raw []byte) {
		if os.WriteFile(path, raw, 0600) != nil {
			t.Fatal("example file")
		}
	}
	for i, raw := range [][]byte{s.card, []byte(s.outside), nil, s.seal, []byte(s.prior), nil, s.inventory, []byte(s.retained)} {
		if raw == nil {
			must(os.Mkdir(paths[i], 0700) == nil, "example folder")
		} else {
			put(paths[i], raw)
		}
	}
	for i, name := range heldNames {
		put(filepath.Join(paths[2], name), s.ordinary[i])
	}
	for n, raw := range s.earlier {
		put(filepath.Join(paths[5], fmt.Sprintf("slots-%d.ndjson", n)), raw)
	}
	index := filepath.Join(dir, "paths")
	put(index, encode(paths))
	return index
}

func TestHeldExamples(t *testing.T) {
	heldIsolated()
	scan := bufio.NewScanner(io.LimitReader(os.Stdin, 4<<20))
	scan.Buffer(make([]byte, 8192), 1<<20)
	var raw [][]byte
	var results []heldResult
	for i, end := range []int{17, 17, 15, 12, 12} {
		must(scan.Scan(), "public examples")
		line := bytes.Clone(scan.Bytes())
		raw = append(raw, line)
		s := exampleHeldLine(line)
		m := s.metadata()
		must(m.last.height == end && m.first.height == 11, "expected example")
		if i < 2 {
			must("0x"+m.last.tip == labTips[i], "fictional branch")
		}
		path := heldExampleFiles(t, s)
		read, e := os.Open(path)
		must(e == nil, "fixture locator")
		r := heldRead(read).verify()
		read.Close()
		if i == 0 {
			heldRunBinary(t, path)
		}
		results = append(results, r)
		if r.summary.Report.Blocks != end || r.handovers < 1 {
			t.Fatal("example result")
		}
		if i == 4 {
			must(r.summary.Report.ReceiptCount == 17 && r.stops[1].counter.Sign() == 0, "older empty storage")
		}
		n := 0
		for _, point := range r.stops {
			if point.counter == nil {
				t.Fatal("unobserved counter")
			}
			n += point.count
		}
		t.Logf("example %d: %d blocks, %d receipts, %d proven values at %d stops, %d funded writer transfers", i+1, end, r.summary.Report.ReceiptCount, n, len(r.stops), r.handovers)
	}
	must(!scan.Scan() && scan.Err() == nil, "example count")
	first, other := results[0].summary, results[1].summary
	must(len(first.Accounts) == 2 && len(other.Accounts) == 2, "two names")
	changed := 0
	for i, a := range first.Accounts {
		b := other.Accounts[i]
		must(a.Token == b.Token && a.heldPayments == b.heldPayments, "equal amounts")
		if a.Owner != b.Owner {
			changed++
		}
	}
	must(changed == 1, "different final owner")
	bad := func(name, want string, fn func(*heldSet)) {
		holdBad(t, name, want, func() { x := exampleHeldLine(raw[0]); fn(&x); x.verify() })
	}
	bad("outside", "retained inputs", func(s *heldSet) { s.outside = exampleHeldLine(raw[1]).outside })
	bad("before", "retained inputs", func(s *heldSet) { s.prior = exampleHeldLine(raw[1]).prior })
	bad("after", "retained inputs", func(s *heldSet) { s.retained = exampleHeldLine(raw[1]).retained })
	bad("lost stop", "local profile", func(s *heldSet) { delete(s.earlier, 11) })
	bad("wrong stop", "early proof bytes", func(s *heldSet) { s.earlier[16] = exampleHeldLine(raw[1]).earlier[16] })
	bad("changed range", "ordinary files", func(s *heldSet) { s.ordinary[1] = exampleHeldLine(raw[1]).ordinary[1] })
	bad("mixed headers", "held end", func(s *heldSet) { s.ordinary[1] = exampleHeldLine(raw[1]).ordinary[1]; heldRefresh(s) })
	bad("reordered receipt", "receipt position", func(s *heldSet) {
		s.ordinary[2] = bytes.Replace(s.ordinary[2], []byte(`"transactionIndex":"0x0"`), []byte(`"transactionIndex":"0x1"`), 1)
		heldRefresh(s)
	})
	bad("dropped group", "body shape", func(s *heldSet) {
		s.ordinary[2] = bytes.SplitN(s.ordinary[2], []byte{'\n'}, 2)[1]
		heldRefresh(s)
	})
	bad("history fork", "receipt position", func(s *heldSet) {
		s.ordinary[2] = exampleHeldLine(raw[1]).ordinary[2]
		heldRefresh(s)
	})
	bad("wrong ledger despite matching amounts", "ordinary result", func(s *heldSet) {
		expected := s.metadata().result
		other := exampleHeldLine(raw[1]).metadata().result
		s.seal = bytes.Replace(s.seal, []byte(expected), []byte(other), 1)
		heldRefresh(s)
	})
	bad("wrong handover despite matching amounts", "handover result", func(s *heldSet) {
		expected := s.metadata().compared
		other := exampleHeldLine(raw[1]).metadata().compared
		s.inventory = bytes.Replace(s.inventory, []byte(expected), []byte(other), 1)
		s.retained = heldDigest(s.inventory)
	})
	bad("altered post", "receipt root", func(s *heldSet) {
		s.ordinary[2] = bytes.Replace(s.ordinary[2], []byte("546865206c69676874"), []byte("546865206e69676874"), 1)
		heldRefresh(s)
	})
	bad("changed counter", "claimed value", func(s *heldSet) {
		s.ordinary[4] = heldEditWallet(*s, func(slots []object) []object { slots[0]["value"] = encode("0x9"); return slots })
		heldRefresh(s)
	})
	bad("lost counter", "paths", func(s *heldSet) {
		s.ordinary[4] = heldEditWallet(*s, func(slots []object) []object { return []object{} })
		heldRefresh(s)
	})
	bad("wrong root", "membership", func(s *heldSet) {
		s.earlier[16] = exampleHeldLine(raw[1]).earlier[16]
		heldRefresh(s)
	})
	holdBad(t, "repeated path", "repeated or extra proof", func() {
		s := exampleHeldLine(raw[0])
		m := s.metadata()
		root := s.blockHeaders(m)[17].Root
		edited := heldEditWallet(s, func(slots []object) []object { return append(slots, slots[0]) })
		heldStorage(edited, root, m.roles, m.counts[4]+1)
	})
}

func heldRunBinary(t *testing.T, path string) {
	bin, e := os.Executable()
	must(e == nil, "test binary")
	run := func() (error, string) {
		f, e := os.Open(path)
		must(e == nil, "fixture locator")
		defer f.Close()
		cmd := exec.Command(bin, "-test.run=^TestHeldArchive$")
		cmd.Env = []string{"GOTRACEBACK=none", "GOMAXPROCS=2"}
		cmd.Stdin = f
		out, err := cmd.CombinedOutput()
		return err, string(out)
	}
	err, text := run()
	must(err == nil && text == heldPublicLine+"\nPASS\n", "positive command")
	b, e := os.ReadFile(path)
	must(e == nil, "locator")
	var loc []string
	decode(b, &loc)
	must(os.WriteFile(loc[1], []byte("DO_NOT_PRINT_THIS_PIN"), 0600) == nil, "bad pin")
	err, text = run()
	must(err != nil && strings.Contains(text, "INCOMPLETE.") && !strings.Contains(text, heldPublicLine) &&
		!strings.Contains(text, "DO_NOT_PRINT") && !strings.Contains(text, filepath.Dir(path)), "private error")
}
