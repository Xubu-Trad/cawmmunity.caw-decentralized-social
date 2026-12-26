// CPU-only Prague replay from two fixed Anvil evidence packages. Rebuild
// isolated cases with the published synthetic token and native overrides.
// The caller supplies no URLs, public keys, private keys or new messages.
package main

import (
	"bytes"
	"context"
	"fmt"
	"math/big"
	"slices"
	"unicode/utf8"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core"
	"github.com/ethereum/go-ethereum/core/state"

	"github.com/ethereum/go-ethereum/core/tracing"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/core/vm"
	"github.com/ethereum/go-ethereum/core/vm/runtime"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/params"
	"github.com/holiman/uint256"
)

var chain = func() params.ChainConfig {
	c := *params.AllDevChainProtocolChanges
	c.ChainID = big.NewInt(31337)
	c.OsakaTime = nil
	c.BogotaTime = nil
	c.AmsterdamTime = nil
	return c
}()
var token = common.HexToAddress("0xf3b9569F82B18aEf890De263B84189bd33EBe452")
var coinbase = common.HexToAddress("0x000000000000000000000000000000000000fEee")

const limit = 30_000_000

func bn(n uint64) *big.Int { return new(big.Int).SetUint64(n) }
func db() *state.StateDB   { return value(state.New(types.EmptyRootHash, state.NewDatabaseForTesting())) }

type world struct {
	st           *state.StateDB
	height, when uint64
	block        common.Hash
	budget       *core.GasPool
	index        uint
}

func (w *world) vm(st *state.StateDB, from common.Address, price, base *big.Int) *vm.EVM {
	return runtime.NewEnv(&runtime.Config{ChainConfig: &chain, State: st,
		BlockNumber: bn(w.height), Time: w.when, Difficulty: bn(0), Origin: from,
		Random: new(common.Hash), GasPrice: price, BaseFee: base, GasLimit: limit, BlobBaseFee: bn(1),
		Coinbase: coinbase, GetHashFn: func(n uint64) common.Hash { panic("requires historical block hash") }})
}
func (w *world) invoke(a common.Address, to common.Address, in []byte, gas uint64) ([]byte, error) {
	st := w.st.Copy()
	env := w.vm(st, a, bn(0), bn(0))
	st.Prepare(env.GetRules(), a, coinbase, &to, vm.ActivePrecompiles(env.GetRules()), nil)
	out, _, e := env.Call(a, to, in, vm.NewGasBudget(gas, 0), new(uint256.Int))
	return out, e
}
func (w *world) read(target common.Address, signature string, params ...uint64) *big.Int {
	in := crypto.Keccak256([]byte(signature))[:4]
	for _, n := range params {
		in = append(in, common.LeftPadBytes(bn(n).Bytes(), 32)...)
	}
	result := value(w.invoke(common.Address{}, target, in, 500000))
	must(len(result) == 32, "getter return data")
	return new(big.Int).SetBytes(result)
}

type sliceState struct {
	Credits, Stakes, Nonces, Owners, Epochs [3]string
	Dust, Messages, Total                   string
}

func (w *world) balance(probe common.Address) sliceState {
	var view sliceState
	reg := common.BigToAddress(w.read(probe, "registry()"))
	for i := range 3 {
		k := uint64(i + 1)
		query := append(crypto.Keccak256([]byte("authority(uint256)"))[:4], common.LeftPadBytes(bn(k).Bytes(), 32)...)
		res := value(w.invoke(common.Address{}, reg, query, 500000))
		must(len(res) == 64, "registry")
		view.Owners[i] = common.BytesToAddress(res[:32]).Hex()
		view.Epochs[i] = new(big.Int).SetBytes(res[32:]).String()
		view.Credits[i] = w.read(probe, "credits(uint256)", k).String()
		view.Stakes[i] = w.read(probe, "stakes(uint256)", k).String()
		view.Nonces[i] = w.read(probe, "nonces(uint256)", k).String()
	}
	view.Dust = w.read(probe, "poolDust()").String()
	view.Messages = w.read(probe, "messageCount()").String()
	view.Total = w.read(probe, "totalCredits()").String()
	return view
}
func sameReceipt(got, want *types.Receipt) {
	must(got.TxHash == want.TxHash && got.Type == want.Type && got.Status == want.Status, "receipt status")
	must(got.GasUsed == want.GasUsed && got.CumulativeGasUsed == want.CumulativeGasUsed,
		fmt.Sprintf("gas %d/%d expected %d/%d", got.GasUsed, got.CumulativeGasUsed, want.GasUsed, want.CumulativeGasUsed))
	must(got.ContractAddress == want.ContractAddress && got.TransactionIndex == want.TransactionIndex, "receipt position")
	must(got.Bloom == want.Bloom && len(got.Logs) == len(want.Logs), "bloom or count")
	for n, v := range got.Logs {
		l := want.Logs[n]
		must(v.Address == l.Address && slices.Equal(v.Topics, l.Topics) &&
			bytes.Equal(v.Data, l.Data) && v.TxHash == want.TxHash && !l.Removed, "event")
	}
}
func (w *world) apply(op operation, stat *totals, probe common.Address) {
	x, t, from := op.r, op.tx, op.sender
	must(x != nil && from != coinbase, "only executed fixture transactions")
	height := x.BlockNumber.Uint64()
	if x.TransactionIndex == 0 {
		must(height > w.height && op.when >= w.when, "time or height rollback")
		w.height = height
		w.when = op.when
		w.block = x.BlockHash
		w.index = 0
		w.budget = core.NewGasPool(limit)
	}
	must(w.height == height && w.block == x.BlockHash && op.when == w.when && w.index == x.TransactionIndex, "block order")
	price := x.EffectiveGasPrice
	base := new(big.Int).Sub(price, t.GasTipCap())
	must(base.Sign() >= 0 && price.Cmp(t.GasFeeCap()) < 0, "uncapped fixture effective price")
	msg := value(core.TransactionToMessage(t, types.MakeSigner(&chain, bn(height), op.when), base))
	must(msg.From == from && msg.GasPrice.ToBig().Cmp(price) == 0 && w.st.GetNonce(from) == t.Nonce(), "transaction envelope")
	env := w.vm(w.st, from, price, base)
	auth := t.SetCodeAuthorizations()
	if t.Type() == 4 {
		must(len(auth) == 1 && auth[0].ChainID.ToBig().Cmp(chain.ChainID) == 0, "delegation domain")
	}
	for _, a := range auth {
		address := value(a.Authority())
		must(address != from && w.st.GetNonce(address) == a.Nonce && w.st.GetCodeSize(a.Address) > 0, "delegation prestate")
	}
	charge := w.st.GetBalance(from).ToBig()
	post := t.To() != nil && *t.To() == probe && (op.outer || stat.Issue == 6 && stat.Transactions >= 17)
	var prior sliceState
	if post {
		prior = w.balance(probe)
	}
	// Keep both branches. The package queries code and nonce but has no
	// balance observation for this separate authority before the first type 4.
	var alternative *state.StateDB
	if op.label == "PREREQUISITE-signed-type4" {
		a := value(auth[0].Authority())
		must(stat.Issue == 6 && len(auth) == 1 && w.st.Empty(a) && w.index == 0, "unexpected gate prestate")
		alternative = w.st.Copy()
		alternative.SetBalance(a, uint256.NewInt(1), tracing.BalanceChangeUnspecified)
	}
	w.st.SetTxContext(t.Hash(), int(w.index), uint32(w.index+1))
	out, _, err := core.ApplyTransactionWithEVM(context.Background(), msg, w.budget, w.st, bn(height), x.BlockHash, op.when, t, env)
	if err != nil {
		panic(err)
	}
	if alternative != nil {
		must(out.GasUsed == 46000 && out.CumulativeGasUsed == 46000 && x.GasUsed == 36800 && x.CumulativeGasUsed == 36800, "changed gate discrepancy")
		alt := w.vm(alternative, from, price, base)
		alternative.SetTxContext(t.Hash(), 0, 1)
		probe, _, e := core.ApplyTransactionWithEVM(context.Background(), value(core.TransactionToMessage(t, types.MakeSigner(&chain, bn(height), op.when), base)), core.NewGasPool(limit), alternative, bn(height), x.BlockHash, op.when, t, alt)
		if e != nil {
			panic(e)
		}
		sameReceipt(probe, x)
		// Compare the strict execution to the alternative except for those two
		// disputed metering fields. Continue on the original empty balance path.
		expect := *x
		expect.GasUsed = 46000
		expect.CumulativeGasUsed = 46000
		sameReceipt(out, &expect)
		stat.Gate = &gateDifference{Label: op.label, Recorded: x.GasUsed, Empty: out.GasUsed, OneWeiControl: probe.GasUsed}
	} else {
		sameReceipt(out, x)
		stat.ExactReceipts++
	}
	if t.To() == nil {
		must(out.ContractAddress == crypto.CreateAddress(from, t.Nonce()), "create address")
	}
	for _, a := range auth {
		address := value(a.Authority())
		target, ok := types.ParseDelegation(w.st.GetCode(address))
		must(ok && target == a.Address && w.st.GetNonce(address) == a.Nonce+1, "delegation not installed")
		stat.AppliedAuthorizations++
	}
	used := new(big.Int).Mul(price, bn(out.GasUsed))
	must(w.st.GetNonce(from) == t.Nonce()+1 && charge.Sub(charge, w.st.GetBalance(from).ToBig()).Cmp(used) == 0, "native charge or nonce")
	if post {
		stat.add(op, prior, w.balance(probe), used)
		m := &stat.Posts[len(stat.Posts)-1]
		m.Terms = terms(op)
		m.NativePayer = from.Hex()
		m.MaxNativeWei = new(big.Int).Mul(t.GasFeeCap(), bn(t.Gas())).String()
		m.InclusionTime = op.when
		must(m.Before.Owners == m.After.Owners && m.Before.Epochs == m.After.Epochs, "owner changed")
		if x.Status == 1 {
			event(*m, op)
		}
	}
	stat.Transactions++
	stat.Events += len(out.Logs)
	w.index++
}

func (w *world) callLog(item request, stat *totals) {
	params := item.Request.Params
	must(len(params) == 2 && parse[string](params[1]) == "latest", "unhandled read block")
	x := parse[struct {
		From, To common.Address
		Data     hexutil.Bytes
		Gas      hexutil.Uint64
	}](params[0])
	gas := uint64(x.Gas)
	if gas == 0 {
		gas = limit
	}
	must(gas <= limit, "read bound")
	res, err := w.invoke(x.From, x.To, x.Data, gas)
	if item.Response.Error == nil {
		must(err == nil && bytes.Equal(res, parse[hexutil.Bytes](item.Response.Result)), "read return mismatch")
	} else {
		must(err == vm.ErrExecutionReverted && bytes.Equal(res, item.Response.Error.Data), "read revert bytes")
		stat.ReadReverts++
	}
	stat.Calls++
}

// This decoder is specific to the pinned three-ID post probe. Compare the
// exact public bytes, fee, epoch, nonce and recipients in the executed log.
type actionTerms struct {
	Action, OwnerEpoch, ActionNonce, Text, PoolCommitment string
	ValidAfter, Deadline                                  uint64
}

func field(b []byte, i int) *big.Int {
	must(i >= 0 && i+32 <= len(b), "word boundary")
	return new(big.Int).SetBytes(b[i : i+32])
}
func small(b []byte, i int) int {
	n := field(b, i)
	must(n.IsUint64() && n.Uint64() <= 1800100000, "bounded argument")
	return int(n.Uint64())
}
func publicText(b []byte, i int) string {
	n := small(b, i)
	must(n > 0 && n <= 1680 && i+32+n <= len(b) && utf8.Valid(b[i+32:i+32+n]), "text")
	return string(b[i+32 : i+32+n])
}
func terms(x operation) actionTerms {
	d := x.tx.Data()
	must(len(d) >= 4 && hexutil.Encode(d[:4]) == "0x62f509b3", "post method")
	b := d[4:]
	start := small(b, 0)
	must(start == 64 && small(b, start) == 1 && small(b, start+192) == 224, "probe payer and layout")
	return actionTerms{"post from ID 1", field(b, start+32).String(), field(b, start+64).String(),
		publicText(b, start+224), hexutil.Encode(b[start+160 : start+192]),
		uint64(small(b, start+96)), uint64(small(b, start+128))}
}
func event(m effect, x operation) {
	must(len(x.r.Logs) == 1, "one post event")
	log := x.r.Logs[0]
	tag := crypto.Keccak256Hash([]byte("Posted(uint256,uint256,address,uint256,uint256,bytes,uint256,bytes32,uint256,uint256,uint256,uint256)"))
	must(log.Address == *x.tx.To() && len(log.Topics) == 4 && log.Topics[0] == tag && log.Topics[1].Big().String() == m.After.Messages &&
		log.Topics[2].Big().Cmp(bn(1)) == 0 && common.BigToAddress(log.Topics[3].Big()).Hex() == m.Before.Owners[0], "post topics")
	b := log.Data
	must(len(b) >= 320 && field(b, 0).String() == m.Terms.OwnerEpoch && field(b, 32).String() == m.Terms.ActionNonce &&
		m.Terms.OwnerEpoch == m.Before.Epochs[0] && m.Terms.ActionNonce == m.Before.Nonces[0] &&
		x.when >= m.Terms.ValidAfter && x.when < m.Terms.Deadline &&
		small(b, 64) == 288 && publicText(b, 288) == m.Terms.Text && field(b, 96).String() == m.TestCharge &&
		hexutil.Encode(b[128:160]) == m.Terms.PoolCommitment && field(b, 160).Sign() == 0 &&
		field(b, 192).String() == m.ToID2 && field(b, 224).String() == m.ToID3 && field(b, 256).String() == m.Dust, "post data")
}
