// Force delivery into a copy of each pinned wallet pre-state. A receipt is
// possible even on a revert. Exact duplicate envelopes must make no receipt.
package main

import (
	"context"
	"errors"
	"math/big"
	"strings"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core"
	"github.com/ethereum/go-ethereum/core/types"
)

type retryTrial struct {
	Index                                             int
	At                                                uint64
	Attempt, Payer, NativeWei, Charge, ID2, ID3, Dust string
	Gas                                               uint64
	Outcome, Duplicate                                string
	After                                             sliceState
}

func forceRetry(index int, start *world, probe common.Address, op operation, at uint64) retryTrial {
	t := op.tx
	must(t.Type() == 2 && t.To() != nil && *t.To() == probe && t.Value().Sign() == 0 &&
		op.r.TransactionIndex == 0 && op.r.BlockNumber.Uint64() == start.height+1 && op.when <= at, "wallet trial shape")
	w := *start
	w.st = start.st.Copy()
	w.height++
	w.when = at
	// A new local execution has no claim to the archived block hash.
	w.block = common.Hash{}
	budget := core.NewGasPool(limit)
	price := op.r.EffectiveGasPrice
	base := new(big.Int).Sub(price, t.GasTipCap())
	msg := value(core.TransactionToMessage(t, types.MakeSigner(&chain, bn(w.height), at), base))
	sender := msg.From
	must(sender == op.sender && price.Cmp(msg.GasPrice.ToBig()) == 0 && w.st.GetNonce(sender) == t.Nonce(), "same sender")
	before := w.balance(probe)
	initial := w.st.GetBalance(sender).ToBig()
	run := func(i int) (*types.Receipt, error) {
		env := w.vm(w.st, sender, price, base)
		w.st.SetTxContext(t.Hash(), i, uint32(i+1))
		receipt, _, err := core.ApplyTransactionWithEVM(context.Background(), msg, budget, w.st, bn(w.height), w.block, at, t, env)
		return receipt, err
	}
	receipt, err := run(0)
	must(err == nil && receipt != nil && receipt.TxHash == t.Hash() && receipt.TransactionIndex == 0, "wallet inclusion")
	after := w.balance(probe)
	cost := new(big.Int).Mul(price, bn(receipt.GasUsed))
	must(cost.Sign() > 0 && cost.Cmp(new(big.Int).Sub(initial, w.st.GetBalance(sender).ToBig())) == 0 &&
		w.st.GetNonce(sender) == t.Nonce()+1, "wallet native cost")
	op.r = receipt
	op.when = at
	var q totals
	q.add(op, before, after, cost)
	post := q.Posts[0]
	post.Terms = terms(op)
	post.InclusionTime = at
	if receipt.Status == 1 {
		must(at >= post.Terms.ValidAfter && at < post.Terms.Deadline, "outside exclusive deadline")
		event(post, op)
	} else {
		must(receipt.Status == 0 && before == after && len(receipt.Logs) == 0, "reverted ledger")
	}
	rules := w.vm(w.st, sender, price, base).GetRules()
	root := w.st.Copy().IntermediateRoot(rules)
	repeated, dup := run(1)
	must(repeated == nil && errors.Is(dup, core.ErrNonceTooLow) &&
		w.st.Copy().IntermediateRoot(rules) == root && after == w.balance(probe), "second receipt or change")
	for i := range after.Owners {
		after.Owners[i] = strings.ToLower(after.Owners[i])
	}
	return retryTrial{index, at, t.Hash().Hex(), strings.ToLower(sender.Hex()), cost.String(), post.TestCharge,
		post.ToID2, post.ToID3, post.Dust, receipt.GasUsed, post.Outcome, "REJECTED_OLD_NATIVE_NONCE", after}
}
