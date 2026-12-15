// Offline allocation and exit exercise. No RPC, wallet, signed transaction or public deployment.
// Run from replay/geth with its pinned go.mod. The only input is the exact four-contract file.
package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"os"

	"github.com/ethereum/go-ethereum/accounts/abi"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/state"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/core/vm"
	"github.com/ethereum/go-ethereum/core/vm/runtime"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/params"
)

const frozen = "7b4032920e82582ff5d5e5cf5957e4f9ead8396e96101a94d823b900efd59bb7"
const height = 12342872
const timestamp = 1797338580
const limit = 10000
const grant int64 = 2000000000000
const price int64 = 1000000
const name = "lastbird"
const otherName = "firstbird"

func need(ok bool, label string) {
	if !ok {
		panic(label)
	}
}
func check(err error) {
	if err != nil {
		panic(err)
	}
}
func n(i int64) *big.Int                { return big.NewInt(i) }
func amount(i int64) *big.Int           { return new(big.Int).Mul(n(i), n(1_000_000_000_000_000_000)) }
func actor(i int) common.Address        { return common.BigToAddress(n(1000000 + int64(i))) }
func word(a common.Address) common.Hash { return common.BytesToHash(a.Bytes()) }
func addressName(s string) *big.Int     { return crypto.Keccak256Hash([]byte(s)).Big() }

type artifact struct {
	ABI json.RawMessage
	EVM struct{ Bytecode struct{ Object string } }
}
type contract struct {
	at  common.Address
	api abi.ABI
}
type accountAction struct {
	Op                     uint8
	Account, Epoch, Amount *big.Int
	Target                 [32]byte
	TargetEpoch            *big.Int
	Body                   string
}
type run struct {
	db                  *state.StateDB
	methods             map[string]artifact
	token, names, vault contract
	seq                 int
	rules               params.Rules
	refusals            []string
}

func (s *run) context(who common.Address) (*runtime.Config, common.Hash) {
	s.seq++
	// This index isolates the logs of each call in Geth. It is not a transaction hash.
	key := common.BigToHash(n(int64(s.seq)))
	s.db.SetTxContext(key, s.seq, uint32(s.seq+1))
	return &runtime.Config{State: s.db, Origin: who, Random: &common.Hash{}, ChainConfig: params.SepoliaChainConfig,
		BlockNumber: n(height), Time: timestamp, GasLimit: 52_000_000, BaseFee: n(965053)}, key
}

func (s *run) create(label string, args ...any) contract {
	obj, ok := s.methods[label]
	need(ok, label)
	api, err := abi.JSON(bytes.NewReader(obj.ABI))
	check(err)
	suffix, err := api.Pack("", args...)
	check(err)
	cfg, _ := s.context(actor(0))
	code, at, _, err := runtime.Create(append(common.FromHex(obj.EVM.Bytecode.Object), suffix...), cfg)
	check(err)
	need(len(code) > 0 && bytes.Equal(code, s.db.GetCode(at)), label)
	s.db.Finalise(s.rules)
	return contract{at, api}
}

func (s *run) call(who common.Address, c contract, method string, args ...any) ([]byte, []*types.Log, error) {
	data, err := c.api.Pack(method, args...)
	check(err)
	cfg, key := s.context(who)
	out, _, err := runtime.Call(c.at, data, cfg)
	s.db.Finalise(s.rules)
	logs := s.db.GetLogs(key, height, common.Hash{}, timestamp)
	return out, logs, err
}

func (s *run) read(c contract, method string, args ...any) []any {
	m := c.api.Methods[method]
	need(m.IsConstant(), "view required")
	out, logs, err := s.call(actor(0), c, method, args...)
	check(err)
	need(len(logs) == 0, "unexpected view logs")
	fields, err := c.api.Unpack(method, out)
	check(err)
	return fields
}

func (s *run) number(c contract, method string, expected *big.Int, args ...any) {
	got := s.read(c, method, args...)[0].(*big.Int)
	if got.Cmp(expected) != 0 {
		panic(fmt.Sprintf("%s want %s got %s", method, expected, got))
	}
}

func (s *run) send(who common.Address, c contract, method string, args ...any) []*types.Log {
	out, logs, err := s.call(who, c, method, args...)
	if err != nil {
		panic(fmt.Sprintf("%s %d %s %x", method, s.seq, err, out))
	}
	if method == "transfer" || method == "approve" {
		need(bytes.Equal(out, common.LeftPadBytes([]byte{1}, 32)), method)
	}
	return logs
}

func (s *run) refuse(who common.Address, c contract, expected, method string, args ...any) {
	before := s.db.IntermediateRoot(s.rules)
	out, logs, err := s.call(who, c, method, args...)
	need(errors.Is(err, vm.ErrExecutionReverted) && len(logs) == 0 && before == s.db.IntermediateRoot(s.rules), "failed call changed state or emitted logs")
	if method == "claim" {
		need(bytes.Equal(out, crypto.Keccak256([]byte(expected + "()"))[:4]), "wrong claim error")
	} else {
		reason, err := abi.UnpackRevert(out)
		check(err)
		need(reason == expected, "wrong action error")
	}
	s.refusals = append(s.refusals, method+"/"+expected)
}

func (s *run) checkBalance(who common.Address, tokens int64) {
	s.number(s.token, "balanceOf", amount(tokens), who)
}
func (s *run) claimed(who common.Address, want bool) {
	need(s.read(s.token, "claimed", who)[0].(bool) == want, "claim flag")
}
func (s *run) give(i int) {
	who := actor(i)
	logs := s.send(who, s.token, "claim")
	need(len(logs) == 1, "grant log count")
	e := logs[0]
	need(e.Address == s.token.at && len(e.Topics) == 3 && e.Topics[0] == s.token.api.Events["Transfer"].ID &&
		e.Topics[1] == word(s.token.at) && e.Topics[2] == word(who) &&
		common.BytesToHash(e.Data) == common.BigToHash(amount(grant)) && len(e.Data) == 32, "grant log")
	s.checkBalance(who, grant)
	s.claimed(who, true)
}

func (s *run) setup(who common.Address, key string, deposit int64) {
	s.number(s.names, "quote", amount(price), key)
	s.send(who, s.token, "approve", s.names.at, amount(price))
	s.send(who, s.names, "register", key)
	s.number(s.token, "allowance", n(0), who, s.names.at)
	s.send(who, s.token, "approve", s.vault.at, amount(deposit))
	s.send(who, s.vault, "execute", action(0, key, 1, deposit))
	s.number(s.token, "allowance", n(0), who, s.vault.at)
	s.checkBalance(who, grant-price-deposit)
}

func action(op uint8, key string, epoch, value int64) accountAction {
	a := accountAction{Op: op, Account: addressName(key), Epoch: n(epoch), TargetEpoch: n(0), Amount: amount(value)}
	if op == 4 {
		a.Body = "The last grant. The name can still leave."
	}
	return a
}

func (s *run) ownership(who common.Address, epoch, liquid, stake, earnings int64) {
	key := addressName(name)
	auth := s.read(s.names, "authority", key)
	need(auth[0].(common.Address) == who && auth[1].(*big.Int).Cmp(n(epoch)) == 0, "name authority")
	s.number(s.vault, "credit", amount(liquid), key)
	s.number(s.vault, "stake", amount(stake), key)
	s.number(s.vault, "stakingEarned", amount(earnings), key)
	s.number(s.vault, "totalStake", amount(stake))
	s.number(s.vault, "totalCredit", amount(liquid))
	s.checkBalance(s.vault.at, stake+liquid)
}

// At slot 10,000 run both possible inclusion orders for two new addresses.
// Each branch shares the 9,999-claim starting snapshot and has its own log stream.
func (s *run) last(winner, loser int) map[string]any {
	seller, buyer, payer := actor(winner), actor(loser), actor(1)
	s.give(winner)
	s.number(s.token, "claims", n(limit))
	s.checkBalance(s.token.at, 0)
	s.refuse(buyer, s.token, "ClaimsExhausted", "claim")
	s.refuse(seller, s.token, "AlreadyClaimed", "claim")
	s.claimed(buyer, false)
	s.checkBalance(buyer, 0)
	// An entire unused grant is returned, not just a dust amount.
	s.send(actor(2), s.token, "transfer", s.token.at, amount(grant))
	s.checkBalance(actor(2), 0)
	s.checkBalance(s.token.at, grant)
	s.refuse(buyer, s.token, "ClaimsExhausted", "claim")
	s.refuse(actor(2), s.token, "AlreadyClaimed", "claim")

	s.setup(seller, name, 35000)
	s.send(seller, s.vault, "execute", action(2, name, 1, 10000))
	s.ownership(seller, 1, 25000, 10000, 0)
	s.setup(payer, otherName, 5000)
	s.send(payer, s.vault, "execute", action(4, otherName, 1, 5000))
	s.number(s.vault, "credit", n(0), addressName(otherName))
	s.ownership(seller, 1, 30000, 10000, 5000)
	s.send(seller, s.names, "transferFrom", seller, buyer, addressName(name))
	s.ownership(buyer, 2, 30000, 10000, 5000)
	s.checkBalance(buyer, 0)
	s.refuse(seller, s.vault, "OWNER_EPOCH", "execute", action(1, name, 1, 1))
	s.refuse(seller, s.vault, "OWNER_EPOCH", "execute", action(3, name, 2, 1))
	s.refuse(buyer, s.vault, "OWNER_EPOCH", "execute", action(1, name, 1, 1))
	s.ownership(buyer, 2, 30000, 10000, 5000)
	s.send(buyer, s.vault, "execute", action(3, name, 2, 10000))
	s.ownership(buyer, 2, 40000, 0, 5000)
	s.send(buyer, s.vault, "execute", action(1, name, 2, 40000))
	s.ownership(buyer, 2, 0, 0, 5000)
	s.refuse(buyer, s.token, "ClaimsExhausted", "claim")
	s.claimed(buyer, false)
	s.claimed(seller, true)
	s.number(s.token, "claims", n(limit))
	s.number(s.token, "totalSupply", amount(grant*limit))
	s.number(s.vault, "memberCount", n(0))
	s.checkBalance(s.token.at, grant)
	s.checkBalance(seller, grant-price-35000)
	s.checkBalance(payer, grant-price-5000)
	s.checkBalance(buyer, 40000)
	sink := common.HexToAddress("0xdEAD000000000000000042069420694206942069")
	need(s.read(s.names, "SINK")[0].(common.Address) == sink, "fixed registration recipient")
	s.checkBalance(sink, price*2)
	// Recompute every balance by reading the runtime. Nothing is excluded
	// because a wallet lost its race or the grant account has been replenished.
	sum := new(big.Int)
	for i := 0; i <= limit+1; i++ {
		holder := actor(i)
		s.claimed(holder, i != 0 && i != loser)
		got := s.read(s.token, "balanceOf", holder)[0].(*big.Int)
		if i > 2 && i < limit {
			need(got.Cmp(amount(grant)) == 0, "untouched holder")
		}
		sum.Add(sum, got)
	}
	for _, who := range []common.Address{sink, s.names.at, s.token.at, s.vault.at} {
		sum.Add(sum, s.read(s.token, "balanceOf", who)[0].(*big.Int))
	}
	need(sum.Cmp(amount(limit*grant)) == 0, "closing allocation")
	need(s.db.Error() == nil, "state read")
	return map[string]any{"lastGrantActor": winner, "receiverActor": loser, "accepted": limit,
		"stockAfterReturn": s.read(s.token, "balanceOf", s.token.at)[0].(*big.Int).String(),
		"receivedAtExit":   s.read(s.token, "balanceOf", buyer)[0].(*big.Int).String(),
		"registrationSink": s.read(s.token, "balanceOf", sink)[0].(*big.Int).String(),
		"remainingCredit":  s.read(s.vault, "credit", addressName(name))[0].(*big.Int).String(),
		"remainingStake":   s.read(s.vault, "stake", addressName(name))[0].(*big.Int).String(),
		"lifetimeEarnings": s.read(s.vault, "stakingEarned", addressName(name))[0].(*big.Int).String(),
		"finalSum":         sum.String(), "receiverClaimed": s.read(s.token, "claimed", buyer)[0],
		"refused": s.refusals, "endRoot": s.db.IntermediateRoot(s.rules).Hex()}
}

func main() {
	need(len(os.Args) == 2, "required exact four.json")
	b, err := os.ReadFile(os.Args[1])
	check(err)
	need(fmt.Sprintf("%x", sha256.Sum256(b)) == frozen, "wrong build")
	db, err := state.New(types.EmptyRootHash, state.NewDatabaseForTesting())
	check(err)
	s := run{db: db, rules: params.SepoliaChainConfig.Rules(n(height), true, timestamp)}
	need(s.rules.IsAmsterdam && params.SepoliaChainConfig.ChainID.Cmp(n(11155111)) == 0, "execution schedule")
	check(json.Unmarshal(b, &s.methods))
	need(len(s.methods) == 4, "artifacts")
	s.token = s.create("TestCaw")
	code := s.db.GetCodeHash(s.token.at).Hex()
	need(code == "0x00509ca7bafaa5dd4b946522dd8c4c6f341eb73306120262525e0c225263c37f", "test asset runtime "+code)
	s.names = s.create("CawUsernameRegistration", s.token.at)
	s.vault = s.create("FundedNames", s.names.at)
	s.number(s.token, "CLAIM_LIMIT", n(limit))
	s.number(s.token, "CLAIM_AMOUNT", amount(grant))
	s.number(s.token, "totalSupply", amount(grant*limit))
	s.checkBalance(s.token.at, grant*limit)
	s.give(1)
	s.refuse(actor(1), s.token, "AlreadyClaimed", "claim")
	for i := 2; i < limit; i++ {
		s.give(i)
	}
	s.number(s.token, "claims", n(limit-1))
	s.checkBalance(s.token.at, grant)
	for _, i := range []int{limit, limit + 1} {
		s.checkBalance(actor(i), 0)
		s.claimed(actor(i), false)
	}
	start := s.db.IntermediateRoot(s.rules)
	var results []map[string]any
	for _, first := range []int{limit, limit + 1} {
		branch := s
		branch.db = s.db.Copy()
		branch.refusals = append([]string(nil), s.refusals...)
		need(branch.db.IntermediateRoot(s.rules) == start, "branch origin")
		results = append(results, branch.last(first, 2*limit+1-first))
		need(s.db.IntermediateRoot(s.rules) == start, "fixture isolation")
	}
	need(results[0]["endRoot"] != results[1]["endRoot"], "distinct owners")
	out := json.NewEncoder(os.Stdout)
	out.SetIndent("", "  ")
	check(out.Encode(map[string]any{"offline": true, "artifact": frozen, "testRuntime": code, "sharedGrants": limit - 1,
		"sharedRoot": start.Hex(), "unit": "test token base units", "branches": results}))
}
