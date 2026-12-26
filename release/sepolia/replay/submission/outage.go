// Process failure drill for one public fixture. No TCP listener, network
// client, importable keys, fee sponsor or advertising of a real inclusion.
package main

import (
	"bufio"
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"time"
)

type ticket struct {
	Round, Approval string
	Choice          int
}
type envelope struct {
	Ticket ticket
	File   string
}
type observation struct {
	Ticket ticket
	Result effect
}

func round() string {
	var b [24]byte
	_, err := rand.Read(b[:])
	must(err == nil, "local round")
	return hex.EncodeToString(b[:])
}

func fresh(path string, body []byte) bool {
	f, e := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if os.IsExist(e) {
		return false
	}
	if e != nil {
		panic(e)
	}
	n, e := f.Write(body)
	good := e == nil && n == len(body) && f.Sync() == nil
	must(f.Close() == nil && good, "durable record")
	parent := value(os.Open(filepath.Dir(path)))
	must(parent.Sync() == nil && parent.Close() == nil, "directory sync")
	return true
}

// The preflight contains no selected action. An exit after ready is
// ambiguous. Recovery uses a separate observation channel where available.
func worker(mode string) {
	switch mode {
	case "offline":
		os.Exit(91)
	case "refuse":
		fmt.Println("refused")
		return
	case "silent", "lost", "answer", "timeout":
	default:
		panic("fault profile")
	}
	fmt.Println("ready")
	request := parse[envelope](value(io.ReadAll(io.LimitReader(os.Stdin, 16384))))
	if mode == "silent" {
		os.Exit(92)
	}
	if mode == "timeout" {
		time.Sleep(30 * time.Second)
		os.Exit(94)
	}
	fixture := prepare(load(request.File, routeSHA, "CAWmmunity_Issue7_E01_Evidence/"))
	i := request.Ticket.Choice
	must(i == 0 || i == 1, "choice")
	view, seal := fixture.preview(i)
	must(request.Ticket.Approval == seal && len(request.Ticket.Round) == 48, "changed review")
	result := fixture.execute([]int{i})[0]
	must(result == view.Estimate, "changed debit")
	raw := value(json.Marshal(observation{request.Ticket, result}))
	// Separate channel to a holder. The nominal submitter cannot choose a
	// different path or make the coordinator trust a network status string.
	evidence := os.NewFile(3, "fixture-observation")
	must(evidence != nil && value(evidence.Write(raw)) == len(raw) && evidence.Sync() == nil && evidence.Close() == nil, "holder")
	if mode == "lost" {
		os.Exit(93)
	}
	fmt.Println("delivered")
}

func pinnedRound(file, folder string, mode string, selected ticket) string {
	root := filepath.Join(folder, "reserved")
	if _, e := os.Lstat(root); !os.IsNotExist(e) {
		return "BLOCKED"
	}
	proof := filepath.Join(folder, "observed")
	out := value(os.OpenFile(proof, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600))
	defer out.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
	defer cancel()
	c := exec.CommandContext(ctx, value(os.Executable()), "--fixed-peer", mode)
	c.ExtraFiles = []*os.File{out}
	c.Env = []string{"GOMAXPROCS=1"}
	stdin := value(c.StdinPipe())
	stdout := value(c.StdoutPipe())
	must(c.Start() == nil, "worker")
	defer func() {
		if c.ProcessState == nil {
			stdin.Close()
			_ = c.Process.Kill()
			_ = c.Wait()
		}
	}()
	reader := bufio.NewReaderSize(stdout, 128)
	line, _ := reader.ReadString('\n')
	if line != "ready\n" {
		stdin.Close()
		_ = c.Wait()
		must(value(out.Stat()).Size() == 0 && os.Remove(proof) == nil, "unexpected preflight data")
		if line == "refused\n" && c.ProcessState.ExitCode() == 0 {
			return "REFUSED_BEFORE_REQUEST"
		}
		must(line == "" && c.ProcessState.ExitCode() == 91, "unrecognized preflight failure")
		return "STOPPED_BEFORE_REQUEST"
	}
	// Reserve before the first byte disclosing the request. A partial write
	// must never be taken as permission for a retry, even after a restart.
	if !fresh(root, value(json.Marshal(selected))) {
		return "BLOCKED"
	}
	e := json.NewEncoder(stdin).Encode(envelope{selected, file})
	stdin.Close()
	response, _ := reader.ReadString('\n')
	status := c.Wait()
	if e != nil || status != nil || response != "delivered\n" {
		return "UNKNOWN"
	}
	return "REPLY_PENDING_CHECK"
}

// A matching locally simulated action is not proof it ran. With no separately
// recorded evidence we do not rerun and then call the result an observation.
func readLocal(folder, key string) []byte {
	info := value(os.Lstat(folder))
	must(info.IsDir() && info.Mode().Perm() == 0700, "private test directory")
	root := value(os.OpenRoot(folder))
	defer root.Close()
	v := value(root.Lstat(key))
	must(v.Mode().IsRegular() && v.Mode().Perm() == 0600 && v.Size() <= 16384, "regular bounded record")
	f := value(root.Open(key))
	defer f.Close()
	must(os.SameFile(v, value(f.Stat())), "record changed")
	return value(io.ReadAll(io.LimitReader(f, 16385)))
}
func verifyAfterRestart(folder, file string, t ticket) string {
	buf := readLocal(folder, "reserved")
	if !bytes.Equal(buf, value(json.Marshal(t))) {
		return "BLOCKED"
	}
	evidence := readLocal(folder, "observed")
	if len(evidence) == 0 {
		return "UNKNOWN"
	}
	s := prepare(load(file, routeSHA, "CAWmmunity_Issue7_E01_Evidence/"))
	view, approval := s.preview(t.Choice)
	if t.Approval != approval || !bytes.Equal(evidence, value(json.Marshal(observation{t, view.Estimate}))) {
		return "CONFLICT"
	}
	return "MATCHED_LOCAL_OBSERVATION"
}

type failureCase struct {
	Mode, First, Alternate, Reopened, SecondAttempt string
}

func outage(file string, choice [2]turn, mode string) failureCase {
	d := value(os.MkdirTemp("", "local-route-"))
	defer func() {
		for _, name := range []string{"reserved", "observed"} {
			_ = os.Remove(filepath.Join(d, name))
		}
		_ = os.Remove(d)
	}()
	token := round()
	a := ticket{token, choice[0].Approval, 0}
	b := ticket{token, choice[1].Approval, 1}
	current := a
	r := failureCase{Mode: mode, First: pinnedRound(file, d, mode, a), Alternate: "NONE"}
	if mode == "offline" || mode == "refuse" {
		must(r.First == "STOPPED_BEFORE_REQUEST" || r.First == "REFUSED_BEFORE_REQUEST", "early stop")
		must(a.Approval != b.Approval, "distinct approval required")
		// Simulate an explicit second review of the different native gas payer.
		r.Alternate = pinnedRound(file, d, "answer", b)
		must(r.Alternate == "REPLY_PENDING_CHECK", "second answer")
		current = b
	} else if mode == "answer" {
		must(r.First == "REPLY_PENDING_CHECK", "answer")
	} else {
		must(r.First == "UNKNOWN", "lost reply")
	}
	// A fresh coordinator process reopens the record. Its output cannot
	// authorize a second submission, even if the first worker has disappeared.
	check := exec.Command(value(os.Executable()), "--fixed-review", d, file)
	check.Env = []string{"GOMAXPROCS=1", "TMPDIR=" + os.TempDir()}
	check.Stdin = bytes.NewReader(value(json.Marshal(current)))
	r.Reopened = parse[string](value(check.Output()))
	if mode == "silent" || mode == "timeout" {
		must(r.Reopened == "UNKNOWN", "missing observation")
	} else {
		must(r.Reopened == "MATCHED_LOCAL_OBSERVATION", "different observation")
		wrong := current
		wrong.Round = round()
		must(verifyAfterRestart(d, file, wrong) == "BLOCKED", "round mixup")
		path := filepath.Join(d, "observed")
		buf := value(os.ReadFile(path))
		fake := parse[observation](buf)
		fake.Result.Native.After[current.Choice].Nonce = fake.Result.Native.Before[current.Choice].Nonce
		must(os.WriteFile(path, value(json.Marshal(fake)), 0600) == nil, "change native nonce")
		must(verifyAfterRestart(d, file, current) == "CONFLICT", "changed payer counter")
		fake = parse[observation](buf)
		fake.Result.ToID3 = "0"
		must(os.WriteFile(path, value(json.Marshal(fake)), 0600) == nil, "test change")
		must(verifyAfterRestart(d, file, current) == "CONFLICT", "changed recipient")
	}
	r.SecondAttempt = pinnedRound(file, d, "answer", b)
	must(r.SecondAttempt == "BLOCKED", "duplicate request")
	return r
}

func routeModes(a []string) bool {
	switch {
	case len(a) == 2 && a[0] == "--fixed-peer":
		worker(a[1])
		return true
	case len(a) == 3 && a[0] == "--fixed-review":
		// Only the short-lived directories created by this test are valid.
		d := filepath.Clean(a[1])
		name := filepath.Base(d)
		must(filepath.Dir(d) == filepath.Clean(os.TempDir()) && len(name) > 12 && name[:12] == "local-route-", "test dir")
		t := parse[ticket](value(io.ReadAll(io.LimitReader(os.Stdin, 256))))
		must(t.Choice == 0 || t.Choice == 1, "ticket")
		must(json.NewEncoder(os.Stdout).Encode(verifyAfterRestart(d, a[2], t)) == nil, "result")
		return true
	case len(a) == 2 && a[0] == "--outage":
		file := value(filepath.Abs(a[1]))
		s := prepare(load(file, routeSHA, "CAWmmunity_Issue7_E01_Evidence/"))
		var variants [2]turn
		for i := range 2 {
			v, h := s.preview(i)
			outcomes := s.execute([]int{i, 1 - i})
			must(v.Estimate == outcomes[0], "changed bill")
			variants[i] = turn{v, h, outcomes}
		}
		l, r := variants[0].Disclosure.Estimate, variants[1].Disclosure.Estimate
		must(l.NativePayer != r.NativePayer && l.Terms == r.Terms && l.CalldataHash == r.CalldataHash &&
			l.Before == r.Before && l.After == r.After && l.TestCharge == r.TestCharge && l.ToID2 == r.ToID2 &&
			l.ToID3 == r.ToID3 && l.Dust == r.Dust, "payment changed")
		var cases []failureCase
		for _, mode := range []string{"offline", "refuse", "silent", "timeout", "lost", "answer"} {
			cases = append(cases, outage(file, variants, mode))
		}
		out := json.NewEncoder(os.Stdout)
		out.SetIndent("", "  ")
		must(out.Encode(struct {
			Scope                                                                string
			Cases                                                                []failureCase
			Paths                                                                [2]turn
			PublicInclusionProved, OperatorIndependence, RealPayment, WalletUsed bool
		}{Scope: sandbox, Cases: cases, Paths: variants}) == nil, "output")
		return true
	}
	return false
}
