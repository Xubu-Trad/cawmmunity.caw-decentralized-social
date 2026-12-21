// Fixed-input local simulation. One already published action, two different
// existing transaction envelopes. No RPC transport or signing functionality.
package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core"
	"github.com/ethereum/go-ethereum/core/tracing"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/holiman/uint256"
	"math/big"
	"os"
)

const sandbox = "LOCAL_FIXED_E01_COUNTERFACTUAL"

type seat struct {
	env    world
	target common.Address
	plan   [2]operation
	base   *big.Int
}

func prepare(p packet) seat {
	recorded := routes(p)
	a, b := recorded[4], recorded[5]
	must(a.label == "E01-04-relay-winner" && b.label == "E01-04-relay-duplicate" &&
		a.r.BlockHash == b.r.BlockHash && a.when == b.when && a.sender != b.sender &&
		a.tx.To() != nil && b.tx.To() != nil && *a.tx.To() == *b.tx.To() && bytes.Equal(a.tx.Data(), b.tx.Data()),
		"need two distinct, content-identical submissions")
	programs := artifacts(p, 7)
	s := seat{env: world{st: db(), when: 1800000000}, target: programs["probe"].Address, plan: [2]operation{a, b},
		base: new(big.Int).Sub(a.r.EffectiveGasPrice, a.tx.GasTipCap())}
	must(*a.tx.To() == s.target && new(big.Int).Sub(b.r.EffectiveGasPrice, b.tx.GasTipCap()).Cmp(s.base) == 0, "target or price")
	// Rebuild only the common prefix. None of the post-state values or receipt
	// status fields of these two candidate transactions determine the outcome.
	stat := totals{Issue: 7}
	inputs := parse[[]row](p.read("EXECUTION_LOGS/setup-transactions"))
	for _, e := range parse[[]request](p.read("EXECUTION_LOGS/parent-rpc")) {
		m, v := e.Request.Method, e.Request.Params
		if m == "evm_snapshot" {
			break
		}
		switch m {
		case "anvil_setBalance":
			address := parse[common.Address](v[0])
			amount := value(hexutil.DecodeBig(parse[string](v[1])))
			s.env.st.SetBalance(address, uint256.MustFromBig(amount), tracing.BalanceChangeUnspecified)
		case "anvil_setCode":
			must(parse[common.Address](v[0]) == token && bytes.Equal(parse[hexutil.Bytes](v[1]), programs["token"].Code), "asset")
			s.env.st.SetCode(token, programs["token"].Code, tracing.CodeChangeUnspecified)
		case "eth_sendRawTransaction":
			x := decode(inputs[stat.Transactions])
			must(bytes.Equal(parse[hexutil.Bytes](v[0]), value(x.tx.MarshalBinary())), "setup sequence")
			s.env.apply(x, &stat, s.target)
		}
	}
	must(stat.ExactReceipts == 11 && s.env.height == 11 && len(stat.Posts) == 0, "wrong prefix")
	for _, program := range programs {
		must(bytes.Equal(s.env.st.GetCode(program.Address), program.Code), "code")
	}
	return s
}

func payerView(w world, plan [2]operation) (view [2]payerState) {
	for i, op := range plan {
		addr := op.sender
		view[i] = payerState{addr.Hex(), bn(w.st.GetNonce(addr)).String(), w.st.GetBalance(addr).ToBig().String()}
	}
	return view
}

func (p payerStep) verify(index int, fee *big.Int) {
	must(index == 0 || index == 1, "payer index")
	must(p.Before[1-index] == p.After[1-index] && p.Before[index].Address != p.Before[1-index].Address, "other payer changed")
	a, b := p.Before[index], p.After[index]
	must(a.Address == b.Address && a.Nonce == p.EnvelopeNonce && change(a.Nonce, b.Nonce).Cmp(bn(1)) == 0, "payer counter")
	must(change(b.Wei, a.Wei).Cmp(fee) == 0, "payer cost")
}

func (s *seat) execute(order []int) []effect {
	w := s.env
	w.st = w.st.Copy()
	w.height++
	w.when = s.plan[0].when
	w.index = 0
	w.budget = core.NewGasPool(limit)
	w.block = crypto.Keccak256Hash([]byte(sandbox), []byte{byte(order[0])})
	var out totals
	for position, i := range order {
		op := s.plan[i]
		tx := op.tx
		must(w.st.GetNonce(op.sender) == tx.Nonce() && tx.ChainId().Cmp(chain.ChainID) == 0, "stale outer nonce")
		msg := value(core.TransactionToMessage(tx, types.MakeSigner(&chain, bn(w.height), w.when), s.base))
		price := msg.GasPrice.ToBig()
		before := w.balance(s.target)
		changes := payerStep{EnvelopeNonce: bn(tx.Nonce()).String(), PriceWei: price.String(), Before: payerView(w, s.plan)}
		native := w.st.GetBalance(op.sender).ToBig()
		e := w.vm(w.st, op.sender, price, s.base)
		w.st.SetTxContext(tx.Hash(), position, uint32(position+1))
		r, _, err := core.ApplyTransactionWithEVM(context.Background(), msg, w.budget, w.st, bn(w.height), w.block, w.when, tx, e)
		if err != nil {
			panic(err)
		}
		must(r.Status == uint64(1-position) && r.TransactionIndex == uint(position) && r.TxHash == tx.Hash(), "settlement or duplicate")
		native.Sub(native, w.st.GetBalance(op.sender).ToBig())
		must(native.Cmp(new(big.Int).Mul(price, bn(r.GasUsed))) == 0 && w.st.GetNonce(op.sender) == tx.Nonce()+1, "native")
		op.r = r
		op.label = []string{"relay", "alternate"}[i]
		out.add(op, before, w.balance(s.target), native)
		m := &out.Posts[position]
		changes.After = payerView(w, s.plan)
		changes.verify(i, native)
		if position > 0 {
			must(changes.Before == out.Posts[position-1].Native.After, "native history gap")
		}
		m.Native = changes
		m.Terms = terms(op)
		m.NativePayer = op.sender.Hex()
		m.MaxNativeWei = new(big.Int).Mul(tx.GasFeeCap(), bn(tx.Gas())).String()
		m.InclusionTime = w.when
		if position == 0 {
			event(*m, op)
		} else {
			must(m.Before == out.Posts[0].After && m.After == m.Before, "duplicate application debit")
		}
	}
	return out.Posts
}

type reviewed struct {
	Scope, Fixture, Route, Target string
	Chain, Decimals               uint64
	Estimate                      effect
	NoLiveExecution               bool
}
type turn struct {
	Disclosure reviewed
	Approval   string
	Outcomes   []effect
}

func (s *seat) preview(i int) (reviewed, string) {
	r := reviewed{sandbox, routeSHA, []string{"relay", "alternate"}[i], s.target.Hex(), 31337, 18, s.execute([]int{i})[0], true}
	return r, fmt.Sprintf("%x", sha256.Sum256(value(json.Marshal(r))))
}

func fixtureRoute(args []string) {
	must(len(args) >= 3, "fixed exercise only")
	position = "local alternate submitter"
	i := 0
	if args[1] == "alternate" {
		i = 1
	} else {
		must(args[1] == "relay", "unknown submitter")
	}
	s := prepare(load(args[0], routeSHA, "CAWmmunity_Issue7_E01_Evidence/"))
	disclosure, tag := s.preview(i)
	result := turn{Disclosure: disclosure, Approval: tag}
	if args[2] == "quote" {
		must(len(args) == 3, "quote arguments")
	} else {
		must(len(args) == 4 && args[3] == tag, "wrong review digest")
		order := []int{i}
		if args[2] == "compete" {
			order = append(order, 1-i)
		} else {
			must(args[2] == "run", "mode")
		}
		result.Outcomes = s.execute(order)
		must(result.Outcomes[0] == disclosure.Estimate, "state changed")
	}
	must(json.NewEncoder(os.Stdout).Encode(result) == nil, "output")
}
