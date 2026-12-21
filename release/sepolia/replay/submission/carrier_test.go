// Exercise the unmodified #7 public bytes. Both transports are local pipes.
// Only disposable Geth state can produce a settlement. Nothing is signed.
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/big"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"

	"github.com/ethereum/go-ethereum/core"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
)

var carryPins = [2]string{
	"31ab8d1ccb1ed2b50f18348bad598e0603cf31885acac52a5e9057dcce9a4d09",
	"13c27dee4f0f69c413a1e5344ede3c85c0464c8434775bd4db165fad44fa1835",
}
var carryIDs = [2]string{
	"0x2a9f38f6ac21e004c2cd2dcbd1158a76878df32d5be6fec54bd639d3fa9a6f5b",
	"0xa7ed2b80d93aa4c2111cdb6678782d8dc382ab87c4dd83cf36119029a609b269",
}

func which(review string, b []byte) int {
	if len(b) == 600 {
		digest := crypto.Keccak256Hash(b).Hex()
		for i, p := range carryPins {
			if review == p && digest == carryIDs[i] {
				return i
			}
		}
	}
	return -1
}

// Test binary subprocess. It has no path to the archive and does not load
// any of its contents. No authority to settle a post comes from this child.
func TestCarryTransport(t *testing.T) {
	mode := os.Getenv("LOCAL_E01_COURIER")
	if mode == "" {
		return
	}
	if mode == "refuse" {
		os.Exit(20)
	}
	b, e := io.ReadAll(io.LimitReader(os.Stdin, 601))
	i := which(os.Getenv("LOCAL_E01_REVIEW"), b)
	if e != nil || i < 0 {
		os.Exit(2)
	}
	switch mode {
	case "silent":
		os.Exit(21)
	case "lost", "pass":
		if n, e := os.Stdout.Write(b); e != nil || n != len(b) {
			os.Exit(2)
		}
		if mode == "lost" {
			os.Exit(22)
		}
	case "empty": // A dishonest service acknowledges without forwarding.
	default:
		os.Exit(2)
	}
	if n, e := io.WriteString(os.Stderr, carryIDs[i]); e != nil || n != 66 {
		os.Exit(2)
	}
	os.Exit(0)
}

type wire struct {
	delivery []byte
	response string
	code     int
}

func via(python bool, mode, review string, data []byte) wire {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, value(os.Executable()), "-test.run=^TestCarryTransport$")
	if python {
		cmd = exec.CommandContext(ctx, "python3", "-I", "-B", "carrier.py", mode, review)
	}
	cmd.Env = []string{"LOCAL_E01_COURIER=" + mode, "LOCAL_E01_REVIEW=" + review}
	var dst, ack bytes.Buffer
	cmd.Stdin = bytes.NewReader(data)
	cmd.Stdout = &dst
	cmd.Stderr = &ack
	err := cmd.Run()
	must(ctx.Err() == nil && cmd.ProcessState != nil, "transport unavailable")
	code := cmd.ProcessState.ExitCode()
	must((err == nil) == (code == 0) && code >= 0, "child exit")
	return wire{dst.Bytes(), ack.String(), code}
}

// Both selectors are pinned externally by the person reviewing the charges.
// We never substitute a second payer or reconstruct the signature.
func carryRequest(s *seat, review string, b []byte, at uint64) (int, reviewed) {
	i := which(review, b)
	must(i >= 0, "packet changed")
	view, seal := s.preview(i)
	info := view.Estimate.Terms
	must(review == seal && bytes.Equal(b, value(s.plan[i].tx.MarshalBinary())) &&
		view.Estimate.AttemptHash == carryIDs[i] && view.Chain == 31337 && view.NoLiveExecution, "wrong cost review")
	must(info.ValidAfter <= at && at < info.Deadline && at >= view.Estimate.InclusionTime, "outside delivery window")
	return i, view
}

type carried struct {
	Transport, Result, Hash                   string
	Payer, GasWei, Charge, ID2, ID3, Residual string
	Gas                                       uint64
}

func applyCarry(s *seat, w *world, view reviewed, b []byte, channel string, pos int) carried {
	i := which(carryPins[0], b)
	if i < 0 {
		i = which(carryPins[1], b)
	}
	must(i >= 0 && view.Estimate.AttemptHash == carryIDs[i], "different envelope")
	tx := new(types.Transaction)
	must(tx.UnmarshalBinary(b) == nil && bytes.Equal(value(tx.MarshalBinary()), b) && tx.Type() == 2 &&
		tx.ChainId().Cmp(chain.ChainID) == 0 && tx.Hash().Hex() == carryIDs[i], "decode")
	msg := value(core.TransactionToMessage(tx, types.MakeSigner(&chain, bn(w.height), w.when), s.base))
	price := msg.GasPrice.ToBig()
	addr := msg.From
	must(addr == s.plan[i].sender && addr.Hex() == view.Estimate.NativePayer, "wrong payer")
	before, payers := w.balance(s.target), payerView(*w, s.plan)
	evm := w.vm(w.st, addr, price, s.base)
	beforeRoot := w.st.Copy().IntermediateRoot(evm.GetRules())
	w.st.SetTxContext(tx.Hash(), pos, uint32(pos+1))
	r, _, err := core.ApplyTransactionWithEVM(context.Background(), msg, w.budget, w.st, bn(w.height), w.block, w.when, tx, evm)
	after, later := w.balance(s.target), payerView(*w, s.plan)
	base := carried{Transport: channel, Hash: tx.Hash().Hex(), Payer: addr.Hex(), GasWei: "0", Charge: "0", ID2: "0", ID3: "0", Residual: "0"}
	if err != nil {
		must(pos == 1 && errors.Is(err, core.ErrNonceTooLow) && r == nil, "expected exact duplicate refusal")
		must(after == before && later == payers && w.st.Copy().IntermediateRoot(evm.GetRules()) == beforeRoot, "duplicate changed state")
		base.Result = "REJECTED_OLD_NATIVE_NONCE"
		return base
	}
	must(pos == 0 && r.Status == 1 && r.TxHash == tx.Hash() && r.TransactionIndex == 0, "first execution")
	op := s.plan[i]
	op.tx = tx
	op.r = r
	op.label = view.Route
	cost := new(big.Int).Mul(price, bn(r.GasUsed))
	var q totals
	q.add(op, before, after, cost)
	m := q.Posts[0]
	m.Native = payerStep{EnvelopeNonce: bn(tx.Nonce()).String(), PriceWei: price.String(), Before: payers, After: later}
	m.Native.verify(i, cost)
	m.Terms = terms(op)
	m.NativePayer = addr.Hex()
	m.MaxNativeWei = new(big.Int).Mul(tx.GasFeeCap(), bn(tx.Gas())).String()
	m.InclusionTime = w.when
	event(m, op)
	must(m == view.Estimate, "receipt or resulting account differs from review")
	return carried{channel, m.Outcome, m.AttemptHash, m.NativePayer, m.NativeWei, m.TestCharge, m.ToID2, m.ToID3, m.Dust, m.GasUsed}
}

func currentSeat() seat {
	f := os.Getenv("CAW_CARRY_E01")
	must(filepath.IsAbs(f), "set CAW_CARRY_E01 to the original #7 E01 zip")
	return prepare(load(f, routeSHA, "CAWmmunity_Issue7_E01_Evidence/"))
}

type pending struct {
	Review string
	Raw    []byte
}

func reopenCarry(s *seat, review string, record []byte, at uint64) (reviewed, []byte) {
	must(len(record) > 0 && len(record) < 2048, "journal size")
	x := parse[pending](record)
	must(x.Review == review && bytes.Equal(record, value(json.Marshal(x))), "journal changed")
	_, v := carryRequest(s, review, x.Raw, at)
	return v, x.Raw
}

// A restarted sender must not need a reply from the failed service. The
// first delivery, if any, is saved separately for the test executor only.
func TestCarrySender(t *testing.T) {
	folder := os.Getenv("CARRY_FRESH_DIR")
	if folder == "" {
		return
	}
	s := currentSeat()
	q := parse[pending](value(io.ReadAll(io.LimitReader(os.Stdin, 2048))))
	carryRequest(&s, q.Review, q.Raw, s.plan[0].when)
	must(fresh(filepath.Join(folder, "intent"), value(json.Marshal(q))), "persist intent first")
	mode := os.Getenv("CARRY_MODE")
	r := via(os.Getenv("CARRY_FIRST") == "python", mode, q.Review, q.Raw)
	want, ok := map[string]int{"lost": 22, "silent": 21, "refuse": 20, "empty": 0}[mode]
	must(ok && r.code == want, "wrong interruption")
	if mode == "lost" {
		must(bytes.Equal(r.delivery, q.Raw) && r.response == "", "must lose the reply alone")
		must(fresh(filepath.Join(folder, "first"), r.delivery), "save first arrival")
	} else {
		must(len(r.delivery) == 0, "first service unexpectedly delivered")
		if mode == "empty" {
			must(r.response == crypto.Keccak256Hash(q.Raw).Hex(), "expected empty acknowledgment")
		} else {
			must(r.response == "", "unexpected reply")
		}
	}
	// No completion record. Terminate this process so the parent starting a
	// replacement cannot inherit in-memory state from the first submitter.
	os.Exit(23)
}

type deliveryCase struct {
	First, Fault, Second, SenderStatus string
	FirstAck, Reopened, SameEnvelope   bool
	Results                            []carried
}

func interrupt(t *testing.T, i int, first, mode string) deliveryCase {
	t.Helper()
	dir := t.TempDir()
	review := carryPins[i]
	s := currentSeat()
	raw := value(s.plan[i].tx.MarshalBinary())
	req := value(json.Marshal(pending{review, raw}))
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, value(os.Executable()), "-test.run=^TestCarrySender$")
	cmd.Env = []string{"PATH=" + os.Getenv("PATH"), "CAW_CARRY_E01=" + os.Getenv("CAW_CARRY_E01"), "CARRY_FRESH_DIR=" + dir, "CARRY_MODE=" + mode, "CARRY_FIRST=" + first}
	cmd.Stdin = bytes.NewReader(req)
	output, err := cmd.CombinedOutput()
	if ctx.Err() != nil || err == nil || cmd.ProcessState == nil || cmd.ProcessState.ExitCode() != 23 || len(output) != 0 {
		t.Fatalf("interrupted sender unavailable %s %s %v %.260s", first, mode, err, output)
	}
	// No visibility of first arrival until after the independent retransmit.
	intent := value(os.ReadFile(filepath.Join(dir, "intent")))
	view, packet := reopenCarry(&s, review, intent, s.plan[i].when)
	second := "go"
	if first == "go" {
		second = "python"
	}
	replacement := via(second == "python", "pass", review, packet)
	must(replacement.code == 0 && replacement.response == carryIDs[i] && bytes.Equal(replacement.delivery, raw), "replacement route")
	entries := deliveryCase{First: first, Fault: mode, Second: second, SenderStatus: "UNKNOWN_UNTIL_EXECUTED", FirstAck: mode == "empty", Reopened: true, SameEnvelope: true}
	w := s.env
	w.st = w.st.Copy()
	w.height++
	w.when = s.plan[i].when
	w.index = 0
	w.budget = core.NewGasPool(limit)
	w.block = crypto.Keccak256Hash([]byte(sandbox), []byte{byte(i)})
	inbox, readErr := os.ReadFile(filepath.Join(dir, "first"))
	if mode == "lost" {
		must(readErr == nil && bytes.Equal(inbox, packet), "missing earlier packet")
		entries.Results = append(entries.Results, applyCarry(&s, &w, view, inbox, first, 0))
	} else {
		must(os.IsNotExist(readErr), "unexpected prior arrival")
	}
	entries.Results = append(entries.Results, applyCarry(&s, &w, view, replacement.delivery, second, len(entries.Results)))
	must(entries.Results[0].Result == "SETTLED" && w.balance(s.target) == view.Estimate.After && payerView(w, s.plan) == view.Estimate.Native.After, "recovered state")
	if mode == "lost" {
		must(entries.Results[1].Result == "REJECTED_OLD_NATIVE_NONCE", "second charge")
	}
	return entries
}

func TestCarryReplacement(t *testing.T) {
	rows := []deliveryCase{}
	for i := 0; i < 2; i++ {
		for _, first := range []string{"go", "python"} {
			for _, mode := range []string{"refuse", "silent", "empty", "lost"} {
				rows = append(rows, interrupt(t, i, first, mode))
			}
		}
	}
	payload := struct {
		Scope, InputSHA256                                     string
		PublicInclusion, IndependentOperators, Wallet, Signing bool
		Cases                                                  []deliveryCase
	}{sandbox, routeSHA, false, false, false, false, rows}
	fmt.Printf("RESULT %s\n", value(json.Marshal(payload)))
}

func TestCarryLimits(t *testing.T) {
	s := currentSeat()
	for i, pin := range carryPins {
		raw := value(s.plan[i].tx.MarshalBinary())
		other := value(s.plan[1-i].tx.MarshalBinary())
		altered := bytes.Clone(raw)
		altered[42] ^= 1
		at := s.plan[i].when
		end := terms(s.plan[i]).Deadline
		body := value(json.Marshal(pending{pin, raw}))
		view, packet := reopenCarry(&s, pin, body, end-1)
		must(view.Estimate.AttemptHash == carryIDs[i] && bytes.Equal(packet, raw), "last valid second")
		reject(t, func() { reopenCarry(&s, pin, body, end) })
		for _, wrong := range [][]byte{nil, other, altered, raw[:599], append(bytes.Clone(raw), 0)} {
			reject(t, func() { carryRequest(&s, pin, wrong, at) })
			for _, python := range []bool{true, false} {
				r := via(python, "pass", pin, wrong)
				must(r.code == 2 && len(r.delivery) == 0 && r.response == "", "accepted wrong packet")
			}
		}
		reject(t, func() { reopenCarry(&s, pin, body, end+1) })
		reject(t, func() { reopenCarry(&s, pin, body, at-1) })
		reject(t, func() { reopenCarry(&s, pin, body[:len(body)-1], at) })
		reject(t, func() { reopenCarry(&s, pin, append(bytes.Clone(body), ' '), at) })
		reject(t, func() { reopenCarry(&s, carryPins[1-i], body, at) })
		reject(t, func() { reopenCarry(&s, pin, value(json.Marshal(pending{carryPins[1-i], other})), at) })
		reject(t, func() { reopenCarry(&s, pin, value(json.Marshal(pending{pin, altered})), at) })
		// The older, different payer route costs gas even on a reverted action.
		old := s.execute([]int{i, 1 - i})
		must(old[1].Outcome == "REVERTED" && old[1].GasUsed == 57979 && old[1].TestCharge == "0" && old[1].NativeWei == "66078244502775", "compare two distinct payers")
	}
}

// Feed the archived transaction to the actual test program even at times
// the delivery policy refuses. Gas here is the risk of ignoring that policy.
func TestCarryExpiry(t *testing.T) {
	s := currentSeat()
	for i, review := range carryPins {
		tx := s.plan[i].tx
		raw := value(tx.MarshalBinary())
		deadline := terms(s.plan[i]).Deadline
		for _, at := range []uint64{deadline - 1, deadline, deadline + 1} {
			w := s.env
			w.st = w.st.Copy()
			w.height++
			w.when = at
			w.block = crypto.Keccak256Hash([]byte("offline timing comparison"), bn(at).Bytes())
			w.budget = core.NewGasPool(limit)
			msg := value(core.TransactionToMessage(tx, types.MakeSigner(&chain, bn(w.height), w.when), s.base))
			amount := msg.GasPrice.ToBig()
			from := msg.From
			pre, funds := w.balance(s.target), payerView(w, s.plan)
			w.st.SetTxContext(tx.Hash(), 0, 1)
			r, _, e := core.ApplyTransactionWithEVM(context.Background(), msg, w.budget, w.st, bn(w.height), w.block, w.when, tx, w.vm(w.st, from, amount, s.base))
			must(e == nil && r.TxHash == tx.Hash(), "timing envelope")
			post, paid := w.balance(s.target), payerView(w, s.plan)
			cost := new(big.Int).Mul(amount, bn(r.GasUsed))
			payerStep{EnvelopeNonce: bn(tx.Nonce()).String(), PriceWei: amount.String(), Before: funds, After: paid}.verify(i, cost)
			fmt.Printf("CLOCK %d %d %d %d %d %s\n", i, at, deadline, r.Status, r.GasUsed, cost.String())
			if at < deadline {
				_, v := carryRequest(&s, review, raw, at)
				must(r.Status == 1 && post == v.Estimate.After && len(r.Logs) == 1 && cost.String() == v.Estimate.NativeWei, "last permitted second")
			} else {
				must(r.Status == 0 && pre == post && len(r.Logs) == 0 && cost.Sign() > 0, "stale execution")
				reject(t, func() { carryRequest(&s, review, raw, at) })
			}
		}
	}
}
