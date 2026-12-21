// Independent compatibility probes, never authorization or state witnesses.
// Only inert, locally constructed test doubles receive dummy ERC-1271 inputs.
// The original packet is replayed separately using its original runtimes.
package main

import (
	"bytes"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/tracing"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/core/vm"
	"github.com/ethereum/go-ethereum/crypto"
)

var magic = []byte{0x16, 0x26, 0xba, 0x7e}
var canonical = common.RightPadBytes(magic, 32)

const gasCap = 100000
const maxDummy = 4096

type mockCheck struct {
	Kind, Return                                         string
	DummyBytes, GasBudget                                int
	ReachedCall, CallSucceeded, LooseWord, CanonicalWord bool
}

func returnData(size byte, dirty bool) []byte {
	// Return bytes belonging to this test only. No account or external calls.
	word := bytes.Clone(canonical)
	if dirty {
		word[31] = 1
	}
	result := append([]byte{0x7f}, word...)
	return append(result, 0x60, 0, 0x52, 0x60, size, 0x60, 0, 0xf3)
}
func boundary(delegated bool, code []byte, label string, n, budget int) mockCheck {
	w := world{st: db(), height: 12, when: 1800000010}
	caller := common.HexToAddress("0x1101")
	owner := common.HexToAddress("0x2202")
	target := common.HexToAddress("0x3303")
	kind := "contract"
	st := w.st
	if delegated {
		kind = "delegated"
		st.SetCode(owner, types.AddressToDelegation(target), tracing.CodeChangeUnspecified)
		st.SetCode(target, code, tracing.CodeChangeUnspecified)
	} else {
		st.SetCode(owner, code, tracing.CodeChangeUnspecified)
	}
	r := mockCheck{Kind: kind, Return: label, DummyBytes: n, GasBudget: budget}
	if n < 0 || n > maxDummy || budget < 1 || budget > gasCap {
		return r
	}
	r.ReachedCall = true
	input := append(bytes.Clone(magic), crypto.Keccak256([]byte("LOCAL CALL INTERFACE ONLY"))...)
	input = append(input, common.LeftPadBytes(bn(64).Bytes(), 32)...)
	input = append(input, common.LeftPadBytes(bn(uint64(n)).Bytes(), 32)...)
	input = append(input, make([]byte, ((n+31)/32)*32)...)
	e := w.vm(st, caller, bn(0), bn(0))
	st.Prepare(e.GetRules(), caller, coinbase, &owner, vm.ActivePrecompiles(e.GetRules()), nil)
	out, _, err := e.StaticCall(caller, owner, input, vm.NewGasBudget(uint64(budget), 0))
	r.CallSucceeded = err == nil
	r.LooseWord = r.CallSucceeded && len(out) >= 32 && bytes.HasPrefix(out, magic)
	r.CanonicalWord = r.CallSucceeded && bytes.Equal(out, canonical)
	must(st.GetState(owner, common.Hash{}) == (common.Hash{}), "receiver must remain read only")
	return r
}
func mockReport() []mockCheck {
	var checks []mockCheck
	for _, delegated := range []bool{false, true} {
		cases := []struct {
			label                    string
			answer                   []byte
			size, budget             int
			enter, ok, loose, strict bool
		}{
			{"canonical", returnData(32, false), 65, gasCap, true, true, true, true},
			{"exact upper bound", returnData(32, false), 4096, gasCap, true, true, true, true},
			{"too long", returnData(32, false), 4097, gasCap, false, false, false, false},
			{"short selector", returnData(4, false), 65, gasCap, true, true, false, false},
			{"short word", returnData(31, false), 65, gasCap, true, true, false, false},
			{"trailing byte", returnData(33, false), 65, gasCap, true, true, true, false},
			{"padding", returnData(32, true), 65, gasCap, true, true, true, false},
			{"empty", []byte{0}, 65, gasCap, true, true, false, false},
			{"wrong word", []byte{0x60, 32, 0x60, 0, 0xf3}, 65, gasCap, true, true, false, false},
			{"revert", []byte{0x60, 0, 0x60, 0, 0xfd}, 65, gasCap, true, false, false, false},
			{"read only", []byte{0x60, 1, 0x60, 0, 0x55, 0}, 65, gasCap, true, false, false, false},
			{"insufficient gas", returnData(32, false), 65, 5, true, false, false, false},
			{"over configured cap", returnData(32, false), 65, gasCap + 1, false, false, false, false},
		}
		for _, v := range cases {
			r := boundary(delegated, v.answer, v.label, v.size, v.budget)
			must(r.ReachedCall == v.enter && r.CallSucceeded == v.ok && r.LooseWord == v.loose && r.CanonicalWord == v.strict, "mock boundary "+v.label)
			checks = append(checks, r)
		}
	}
	return checks
}
