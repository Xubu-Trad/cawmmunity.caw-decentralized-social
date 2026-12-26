// Local policy test doubles. No keys, wallets, RPCs or transactions.
// Call each wallet through its own address, including the delegated case.
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"os/exec"
	"strconv"
	"testing"
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/tracing"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/core/vm"
)

type windowProbe struct {
	Index, Step                                int
	Label, Block, Owner, Implementation, Caller string
	Review, Output                             string
	Now                                        uint64
	Words, Decoy                               []string
}

// STATICCALL input for a dummy empty byte string. The challenge names the
// cost review. It is never a wallet signature or a message to be signed.
func windowInput(review string) []byte {
	in := append(bytes.Clone(magic), common.FromHex("0x"+review)...)
	in = append(in, common.LeftPadBytes([]byte{64}, 32)...)
	return append(in, make([]byte, 32)...)
}

func windowCheck(t *testing.T, p windowProbe) {
	t.Helper()
	owner := common.HexToAddress(p.Owner)
	caller := common.HexToAddress(p.Caller)
	target := common.HexToAddress(p.Implementation)
	w := world{st: db(), height: uint64(20 + p.Step), when: p.Now}
	s := w.st
	if p.Step < 0 || p.Step > 2 || len(p.Review) != 64 || len(p.Block) != 64 ||
		!common.IsHexAddress(p.Owner) || !common.IsHexAddress(p.Caller) || owner == target {
		t.Fatal("bad local read")
	}
	// Return a canonical word only when the wallet's expiry, calling
	// application and review match. Also check the dummy ABI framing.
	code := common.FromHex("0x6000544210" + // timestamp < SLOAD(0)
		"600154331416" + // caller == SLOAD(1)
		"6002546004351416" + // review == SLOAD(2)
		"60003560e01c631626ba7e1416" + // selector
		"3660641416602435604014166044351516" + // bytes(0)
		"631626ba7e0260e01b60005260206000f3") // bool * magic, left aligned
	var storage []func()
	install := func(addr common.Address, words []string) {
		if len(words) != 3 {
			t.Fatal("missing policy words")
		}
		stop, err := strconv.ParseUint(words[0], 10, 64)
		if err != nil || !common.IsHexAddress(words[1]) || len(words[2]) != 66 {
			t.Fatal("invalid local policy")
		}
		for i, v := range []common.Hash{common.BigToHash(bn(stop)), common.HexToHash(words[1]), common.HexToHash(words[2])} {
			k := common.BigToHash(bn(uint64(i)))
			s.SetState(addr, k, v)
			storage = append(storage, func() {
				if s.GetState(addr, k) != v {
					t.Fatal("policy changed during a read")
				}
			})
		}
	}
	install(owner, p.Words)
	switch p.Index {
	case 20:
		if p.Implementation != "" || p.Decoy != nil {
			t.Fatal("contract cannot supply a second target")
		}
		s.SetCode(owner, code, tracing.CodeChangeUnspecified)
	case 22, 33:
		if !common.IsHexAddress(p.Implementation) {
			t.Fatal("expected delegated target")
		}
		install(target, p.Decoy)
		s.SetCode(owner, types.AddressToDelegation(target), tracing.CodeChangeUnspecified)
		s.SetCode(target, code, tracing.CodeChangeUnspecified)
	default:
		t.Fatal("unknown local attempt")
	}
	e := w.vm(s, caller, bn(0), bn(0))
	s.Prepare(e.GetRules(), caller, coinbase, &owner, vm.ActivePrecompiles(e.GetRules()), nil)
	run := func(addr common.Address, input []byte, ok bool) {
		t.Helper()
		got, _, err := e.StaticCall(caller, addr, input, vm.NewGasBudget(gasCap, 0))
		want := make([]byte, 32)
		if ok {
			want = canonical
		}
		if err != nil || !bytes.Equal(got, want) {
			t.Fatalf("attempt %d %s step %d got %x, want %x, err %v", p.Index, p.Label, p.Step, got, want, err)
		}
	}
	input := windowInput(p.Review)
	want := common.FromHex(p.Output)
	ok := bytes.Equal(want, canonical)
	if len(input) != 100 || !ok && !bytes.Equal(want, make([]byte, 32)) {
		t.Fatal("expected one complete policy result")
	}
	run(owner, input, ok)
	if p.Implementation != "" {
		run(target, input, !ok)
	}
	bad := bytes.Clone(input)
	bad[4] ^= 1
	run(owner, bad, false)
	run(owner, input[:99], false)
	bad = bytes.Clone(input)
	clear(bad[:4])
	run(owner, bad, false)
	for _, check := range storage {
		check()
	}
}

func TestLocalPolicyWindow(t *testing.T) {
	if !onlyLocalPipe() {
		t.Fatal("use a disconnected Linux network namespace")
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	cmd := exec.CommandContext(ctx, "node", "policy-rehearsal.mjs", "--controls")
	cmd.Env = []string{"LANG=C", "TZ=UTC"}
	out, err := cmd.Output()
	if err != nil || len(out) > 128*1024 {
		t.Fatal("local policy rehearsal did not run", err)
	}
	var probes []windowProbe
	if err := json.Unmarshal(out, &probes); err != nil || len(probes) != 75 {
		t.Fatal("expected all 75 reads", err)
	}
	type entry struct {
		index, step int
		label       string
	}
	want := map[entry]bool{}
	for _, i := range []int{20, 22, 33} {
		for _, label := range []string{"unchanged", "shorter", "revoked", "different-caller",
			"different-delegate", "other-review", "missing", "expired", "return"} {
			if label == "different-delegate" && i == 20 {
				continue
			}
			for step := range 3 {
				if step != 1 || label != "missing" {
					want[entry{i, step, label}] = true
				}
			}
		}
	}
	for _, p := range probes {
		key := entry{p.Index, p.Step, p.Label}
		if !want[key] {
			t.Fatal("unexpected or repeated policy read")
		}
		delete(want, key)
		windowCheck(t, p)
	}
	if len(want) != 0 {
		t.Fatal("incomplete policy coverage")
	}
}
