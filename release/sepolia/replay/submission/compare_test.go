package main

import (
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/types"
	"math/big"
	"os"
	"path/filepath"
	"testing"
)

func reject(t *testing.T, f func()) {
	t.Helper()
	defer func() {
		if recover() == nil {
			t.Fatal("expected refusal")
		}
	}()
	f()
}
func TestFrozenInputs(t *testing.T) {
	f := filepath.Join(t.TempDir(), "swapped.zip")
	if e := os.WriteFile(f, []byte("different input"), 0600); e != nil {
		t.Fatal(e)
	}
	for _, pin := range []string{walletSHA, routeSHA} {
		reject(t, func() { load(f, pin, "") })
	}
}
func TestReceiptFields(t *testing.T) {
	base := types.Receipt{GasUsed: 41000, CumulativeGasUsed: 82000, Status: 1, Type: 2}
	sameReceipt(&base, &base)
	for _, change := range []func(*types.Receipt){
		func(v *types.Receipt) { v.GasUsed-- },
		func(v *types.Receipt) { v.CumulativeGasUsed++ },
		func(v *types.Receipt) { v.TransactionIndex++ },
		func(v *types.Receipt) { v.ContractAddress[0] = 1 },
		func(v *types.Receipt) { v.Status = 0 },
		func(v *types.Receipt) { v.Type = 4 },
		func(v *types.Receipt) { v.TxHash[1] = 2 },
		func(v *types.Receipt) { v.Bloom[0] = 3 },
		func(v *types.Receipt) { v.Logs = []*types.Log{{}} },
	} {
		v := base
		change(&v)
		reject(t, func() { sameReceipt(&v, &base) })
	}
}
func TestRecipientAndRevert(t *testing.T) {
	q := totals{}
	op := operation{tx: types.NewTx(&types.LegacyTx{}), r: &types.Receipt{BlockNumber: big.NewInt(1), Status: 1}}
	a := sliceState{Credits: [3]string{"5000000000000000000000", "10", "10"}, Stakes: [3]string{"0", "1", "2"},
		Nonces: [3]string{"0", "0", "0"}, Total: "5000000000000000000020", Dust: "0", Messages: "0"}
	b := a
	b.Credits = [3]string{"0", "1666666666666666666676", "3333333333333333333343"}
	b.Messages = "1"
	b.Nonces[0] = "1"
	b.Total = "5000000000000000000019"
	b.Dust = "1"
	q.add(op, a, b, bn(19))
	if q.Posts[0].Dust != "1" || q.Posts[0].ToID2 != "1666666666666666666666" {
		t.Fatal("allocation")
	}
	test := func(x sliceState) { reject(t, func() { q.add(op, a, x, bn(19)) }) }
	x := b
	x.Credits[1], x.Credits[2] = x.Credits[2], x.Credits[1]
	test(x)
	x = b
	x.Dust = "0"
	test(x)
	x = b
	x.Nonces[0] = "0"
	test(x)
	op.r.Status = 0
	test(b)
	q.add(op, a, a, bn(3))
	if q.Posts[1].TestCharge != "0" || q.Posts[1].NativeWei != "3" {
		t.Fatal("fee classes")
	}
	op.r.Logs = []*types.Log{{Address: common.Address{1}}}
	test(a)
}
func TestPayerCounters(t *testing.T) {
	a := payerState{"relay", "4", "63"}
	b := payerState{"alternate", "0", "45"}
	step := payerStep{"4", "3", [2]payerState{a, b}, [2]payerState{{"relay", "5", "57"}, b}}
	step.verify(0, bn(6))
	for _, change := range []func(*payerStep){
		func(x *payerStep) { x.EnvelopeNonce = "5" },
		func(x *payerStep) { x.After[0].Nonce = "4" },
		func(x *payerStep) { x.After[1].Nonce = "1" },
		func(x *payerStep) { x.After[1].Wei = "42" },
		func(x *payerStep) { x.After[0].Wei = "55" },
		func(x *payerStep) { x.After[0].Address = "alternate" },
	} {
		x := step
		change(&x)
		reject(t, func() { x.verify(0, bn(6)) })
	}
}

func TestInterfaceBoundaries(t *testing.T) {
	v := mockReport()
	if len(v) != 26 {
		t.Fatal("missing test")
	}
	for _, set := range [][]mockCheck{v[:13], v[13:]} {
		allowed, loose := 0, 0
		for _, m := range set {
			if m.CanonicalWord {
				allowed++
			}
			if m.LooseWord {
				loose++
			}
		}
		if allowed != 2 || loose != 4 {
			t.Fatal("return handling")
		}
	}
}
