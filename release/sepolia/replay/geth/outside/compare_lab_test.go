//go:build return_lab

// Compile only on explicit request. The standard observer does not use this
// test or need Node. Only compare the two published fictional examples.
package main

import (
	"bufio"
	"bytes"
	"io"
	"os"
	"testing"
)

func checkLab(x labInput, branch int) {
	headers := x.headers(branch)
	groups := x.receipts(headers)
	must(len(x.Stops) == 5, "five stops")
	b := newBook(x)
	j := 0
	for n := 1; n <= 17; n++ {
		for _, r := range groups[n] {
			if r.Status == 1 {
				b.apply(r.Logs, n)
			}
		}
		if n == labHeights[j] {
			state := labState(x.Stops[j], headers[n].Root, x.Roles, []int{36, 36, 39, 39, 39}[j])
			b.checkpoint(n, state)
			j++
		}
	}
	display := b.display()
	fields(x.Display, "last stops posts payments", "")
	for _, k := range []string{"last", "stops", "posts", "payments"} {
		must(bytes.Equal(encode(display[k]), x.Display[k]), "display "+k)
	}
}

func TestPublicReturnLab(t *testing.T) {
	s := bufio.NewScanner(io.LimitReader(os.Stdin, (1<<20)+1))
	s.Buffer(make([]byte, 4096), 512<<10)
	var inputs [2][]byte
	for i := range inputs {
		if !s.Scan() {
			t.Fatal("missing public example")
		}
		inputs[i] = bytes.Clone(s.Bytes())
	}
	if s.Scan() || s.Err() != nil {
		t.Fatal("expected two public examples")
	}
	read := func(i int) (out labInput) {
		defer func() {
			if recover() != nil {
				t.Fatal("unreadable public example")
			}
		}()
		var m object
		decode(inputs[i], &m)
		fields(m, "roles chain headers receipts programs stops display", "")
		decode(inputs[i], &out)
		return out
	}
	safe := func(x labInput, i int) (reason string) {
		defer func() {
			if r := recover(); r != nil {
				reason = "invalid input"
				if message, ok := r.(string); ok {
					reason = message
				}
			}
		}()
		checkLab(x, i)
		return ""
	}
	for i, title := range []string{"history A", "history B"} {
		if !t.Run(title, func(t *testing.T) {
			if why := safe(read(i), i); why != "" {
				t.Fatal("stopped at", why)
			}
		}) {
			t.FailNow()
		}
	}
	other := read(1)
	wrong := func(name, why string, alter func(*labInput)) {
		t.Run(name, func(t *testing.T) {
			x := read(0)
			alter(&x)
			if got := safe(x, 0); got != why {
				t.Fatalf("expected stop %s, got %s", why, got)
			}
		})
	}
	wrong("other end", "retained end", func(x *labInput) { *x = other })
	wrong("missing ordinary receipt group", "missing receipt group", func(x *labInput) {
		i := bytes.IndexByte(x.Receipts, '\n')
		x.Receipts = x.Receipts[i+1:]
	})
	wrong("receipt from other branch", "position", func(x *labInput) { x.Receipts = other.Receipts })
	wrong("mixed terminal account", "membership", func(x *labInput) { x.Programs = other.Programs })
	wrong("one transfer edge removed", "five stops", func(x *labInput) { x.Stops = append(x.Stops[:1], x.Stops[2:]...) })
	wrong("previous slot reused", "membership", func(x *labInput) { x.Stops[1] = x.Stops[0] })
	wrong("fork at second transfer", "membership", func(x *labInput) { x.Stops[3] = other.Stops[3] })
	wrong("last page from other branch", "display last", func(x *labInput) { x.Display = other.Display })
	wrong("earlier page lost", "display stops", func(x *labInput) { x.Display["stops"] = encode([]any{}) })
	wrong("old writer shown as current", "display posts", func(x *labInput) {
		edit(x, "posts", 1, 3, 1)
	})
	wrong("payee replaced by later holder", "display payments", func(x *labInput) {
		edit(x, "payments", 1, 4, 6)
	})
	wrong("pending counted twice", "display last", func(x *labInput) {
		var row []string
		decode(x.Display["last"], &row)
		row[3] = value(75900 + 8000).String()
		x.Display["last"] = encode(row)
	})
	wrong("lost image pointer", "display posts", func(x *labInput) {
		var rows [][]any
		decode(x.Display["posts"], &rows)
		rows[0][6] = nil
		x.Display["posts"] = encode(rows)
	})
	damaged := func(x *labInput, fn func([]object)) {
		group := lines(x.Stops[1], 6)
		var slots []object
		decode(group[0]["storageProof"], &slots)
		fn(slots)
		group[0]["storageProof"] = encode(slots)
		var raw bytes.Buffer
		for _, row := range group {
			raw.Write(encode(row))
			raw.WriteByte('\n')
		}
		x.Stops[1] = raw.Bytes()
	}
	wrong("wrong claimed storage value", "claimed value", func(x *labInput) {
		damaged(x, func(rows []object) { rows[0]["value"] = encode("0x0") })
	})
	wrong("missing proof node", "storage membership", func(x *labInput) {
		damaged(x, func(rows []object) {
			var path []string
			decode(rows[0]["proof"], &path)
			must(len(path) > 1, "path length")
			rows[0]["proof"] = encode(path[1:])
		})
	})
	wrong("duplicate slot", "duplicate key", func(x *labInput) {
		damaged(x, func(rows []object) { rows[1] = rows[0] })
	})
	wrong("changed log", "receipt commitment", func(x *labInput) {
		old := []byte("546865206c69676874") // "The light"
		must(bytes.Contains(x.Receipts, old), "example text")
		x.Receipts = bytes.Replace(x.Receipts, old, []byte("546865204c69676874"), 1)
	})
}

func edit(x *labInput, key string, row, to, from int) {
	var rows [][]any
	decode(x.Display[key], &rows)
	rows[row][to] = rows[row][from]
	x.Display[key] = encode(rows)
}
