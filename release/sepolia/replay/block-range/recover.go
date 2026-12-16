// The local trial's chain id also appears on Sepolia. Check the exact
// Cancun genesis, time grid and a separately obtained end hash before replay.
// Input is inert JSON. EVM execution is local and ephemeral. No RPC, signing
// or wallet calls occur here.
package main

import (
	"bytes"
	"context"
	"crypto/mldsa"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"github.com/ethereum/go-ethereum/accounts/abi"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/consensus"
	"github.com/ethereum/go-ethereum/core"
	"github.com/ethereum/go-ethereum/core/state"
	"github.com/ethereum/go-ethereum/core/tracing"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/core/vm"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/ethdb/memorydb"
	"github.com/ethereum/go-ethereum/params"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
	"github.com/holiman/uint256"
	"io"
	"math/big"
	"os"
	"reflect"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"unicode/utf8"
)

type hash = common.Hash
type address = common.Address
type number = *big.Int

var keccak = crypto.Keccak256Hash
var genesis = common.HexToHash("0x881bae04f97f2cf9581d7718c2ac6bf326ec5d5d779a0075a377e76aa0cbcc92")

const buildPin = "5c0d85a3069dad23305dd0b7502968ee1da80392a3b4600503e9151cb3dd4f38"

var roles = []string{"TestCaw", "CawUsernameRegistration", "FundedNames", "FundedWallet"}
var initSizes = []int{3074, 6587, 10032, 17547}

type artifact struct {
	CreationSha256      string
	TemplateSha256      string
	ImmutableReferences []struct{ Start, Length int }
}
type entry struct {
	Txid    hash
	Raw     hexutil.Bytes
	Receipt *types.Receipt
}
type block struct {
	Header  json.RawMessage
	Entries []entry
}
type packet struct {
	nodes    *nodeStore // binary reader only, never decoded from a JSON range
	Schema   string
	Blocks   []block
	Accounts [][]hexutil.Bytes
}
type window struct {
	cfg     *params.ChainConfig
	headers []*types.Header
}

func (w window) Config() *params.ChainConfig  { return w.cfg }
func (w window) Engine() consensus.Engine     { return nil }
func (w window) CurrentHeader() *types.Header { return w.headers[len(w.headers)-1] }
func (w window) GetHeaderByNumber(n uint64) *types.Header {
	if n >= uint64(len(w.headers)) {
		return nil
	}
	return w.headers[n]
}
func (w window) GetHeaderByHash(k hash) *types.Header {
	for _, b := range w.headers[1:] {
		if b.Hash() == k {
			return b
		}
	}
	return nil
}
func (w window) GetHeader(h hash, n uint64) *types.Header {
	if n == 0 {
		return nil
	}
	check(n < uint64(len(w.headers)) && w.headers[n].Hash() == h, "blockhash read")
	return w.headers[n]
}
func check(ok bool, why string) {
	if !ok {
		panic(why)
	}
}
func sha(b []byte) string         { v := sha256.Sum256(b); return hex.EncodeToString(v[:]) }
func decode(data []byte, dst any) { check(json.Unmarshal(data, dst) == nil, "encoding") }
func word(n uint64) hash          { return common.BigToHash(new(big.Int).SetUint64(n)) }
func binding(p packet, height int, anchor hash) window {
	check(p.Schema == "community.caw/local/block-range/1" && len(p.Blocks) == height && ((p.nodes == nil && len(p.Accounts) == 4) || (p.nodes != nil && len(p.Accounts) == 0)), "range")
	config := *params.AllDevChainProtocolChanges
	config.ChainID = big.NewInt(11155111)
	config.PragueTime = nil
	config.OsakaTime = nil
	config.BogotaTime = nil
	chain := window{&config, make([]*types.Header, height+1)}
	parent := genesis
	var spent uint64
	for i, row := range p.Blocks {
		var h types.Header
		decode(row.Header, &h)
		var label struct{ Hash hash }
		decode(row.Header, &label)
		n := uint64(i + 1)
		check(h.Number != nil && h.Number.IsUint64() && h.Number.Uint64() == n && h.Time == 1900000000+n && h.ParentHash == parent && h.Hash() == label.Hash, "header chain")
		check(h.Difficulty.Sign() == 0 && h.UncleHash == types.EmptyUncleHash && h.WithdrawalsHash != nil && *h.WithdrawalsHash == types.EmptyWithdrawalsHash &&
			h.ParentBeaconRoot != nil && h.BlobGasUsed != nil && *h.BlobGasUsed == 0 && h.ExcessBlobGas != nil && h.RequestsHash == nil && h.BlockAccessListHash == nil && h.SlotNumber == nil && h.BaseFee != nil, "trial fork")
		check(h.GasUsed <= h.GasLimit && h.GasLimit <= 1000000000 && len(row.Entries) <= 128, "bounds")
		if i < 4 {
			check(len(row.Entries) == 1, "creation blocks")
		}
		spent += h.GasUsed
		check(spent <= 500000000, "verification gas bound")
		chain.headers[n] = &h
		parent = h.Hash()
	}
	check(parent == anchor, "external tip")
	return chain
}

func verifyCreation(i int, tx *types.Transaction, contracts [4]address, meta artifact) {
	data := tx.Data()
	size := initSizes[i]
	check(tx.To() == nil && tx.Nonce() == uint64(i) && len(data) >= size && sha(data[:size]) == meta.CreationSha256, "unapproved creation")
	tail := data[size:]
	if i == 0 {
		check(len(tail) == 0, "token constructor")
		return
	}
	prev := common.BytesToHash(contracts[i-1].Bytes())
	if i < 3 {
		check(bytes.Equal(tail, prev[:]), "wrong dependency")
		return
	}
	check(len(tail) == 2080 && common.BytesToHash(tail[:32]) == word(96) && common.BytesToHash(tail[64:96]) == prev && common.BytesToHash(tail[96:128]) == word(1952), "wallet constructor")
}
func checkRuntime(code []byte, meta artifact) {
	template := bytes.Clone(code)
	for _, r := range meta.ImmutableReferences {
		check(r.Start >= 0 && r.Length == 32 && r.Start <= len(template)-32, "immutable")
		clear(template[r.Start : r.Start+32])
	}
	check(sha(template) == meta.TemplateSha256, "runtime")
}

// The pinned local Anvil fixture commits a slot touched by SLOAD or SSTORE
// even if the final word is zero. Geth's Ethereum storage trie omits zero
// values. Derive BOTH deterministically from the execution trace and check
// each independently. Never infer a layout from the answer in a proof.
// This representation is strictly for this local genesis.
type slots map[address]map[hash]struct{}

func (m slots) record(pc uint64, op byte, gas, cost uint64, scope tracing.OpContext, r []byte, depth int, e error) {
	if op != byte(vm.SSTORE) && op != byte(vm.SLOAD) {
		return
	}
	data := scope.StackData()
	if len(data) == 0 {
		return
	}
	addr := scope.Address()
	k := hash(data[len(data)-1].Bytes32())
	if m[addr] == nil {
		m[addr] = map[hash]struct{}{}
	}
	m[addr][k] = struct{}{}
	check(len(m[addr]) <= 65536, "trial storage bound")
}
func (m slots) derive(s *state.StateDB, addr address, keepZeros bool) hash {
	var keys []hash
	vals := map[hash][]byte{}
	for k := range m[addr] {
		v := s.GetState(addr, k)
		if !keepZeros && v == (hash{}) {
			continue
		}
		key := keccak(k[:])
		keys = append(keys, key)
		val, err := rlp.EncodeToBytes(v.Big())
		check(err == nil, "word")
		vals[key] = val
	}
	sort.Slice(keys, func(i, j int) bool { return bytes.Compare(keys[i][:], keys[j][:]) < 0 })
	st := trie.NewStackTrie(nil)
	for _, k := range keys {
		check(st.Update(k[:], vals[k]) == nil, "stack trie")
	}
	return st.Hash()
}
func confirm(m slots, s *state.StateDB, addr address, nodes []hexutil.Bytes, root hash) hash {
	check(len(nodes) > 0 && len(nodes) <= 64, "account nodes")
	db := memorydb.New()
	for _, node := range nodes {
		check(len(node) > 0 && len(node) <= 8192 && db.Put(crypto.Keccak256(node), node) == nil, "proof node")
	}
	leaf, err := trie.VerifyProof(root, crypto.Keccak256(addr[:]), db)
	var a types.StateAccount
	check(err == nil && len(leaf) > 0 && rlp.DecodeBytes(leaf, &a) == nil, "account proof")
	check(s.GetCodeHash(addr) == common.BytesToHash(a.CodeHash) && bytes.Equal(crypto.Keccak256(s.GetCode(addr)), a.CodeHash) && s.GetNonce(addr) == a.Nonce && s.GetBalance(addr).Cmp(a.Balance) == 0, "account mismatch")
	check(s.GetStorageRoot(addr) == m.derive(s, addr, false), "canonical storage trace")
	local := m.derive(s, addr, true)
	check(local == a.Root, "trial storage proof")
	return local
}

type replay struct {
	Height       int                `json:"height"`
	Head         hash               `json:"head"`
	Transactions int                `json:"transactions"`
	Reverted     int                `json:"reverted"`
	Gas          uint64             `json:"gas"`
	Accounts     int                `json:"contractsMatched"`
	Names        map[string]account `json:"names"`
	WalletNonce  string             `json:"walletNonce"`
	WalletTokens string             `json:"walletTokens"`
	Credit       string             `json:"totalCredit"`
	Staked       string             `json:"totalStaked"`
	Escrow       string             `json:"escrow"`
	Canonical    map[string]hash    `json:"gethStorageRoots"`
	Roots        map[string]hash    `json:"contractRoots"`
	OwnerChanges []change           `json:"ownership"`
}
type change struct {
	Block    int
	ID       hash
	From, To address
}
type publication struct {
	ID       hash
	Block    int
	Sequence uint64
	Writer   address
	Epoch    string
	Body     string
}

func readPost(l *types.Log, seq uint64, id hash, block int, writer address, epoch uint64) publication {
	b := l.Data
	check(len(b) >= 96 && common.BytesToHash(b[:32]) == word(epoch) && common.BytesToHash(b[32:64]) == word(64), "publication epoch")
	size := common.BytesToHash(b[64:96]).Big()
	check(size.IsUint64() && size.Uint64() <= uint64(len(b)-96) && int((size.Uint64()+31)/32)*32 == len(b)-96, "publication length")
	body := b[96 : 96+int(size.Uint64())]
	check(utf8.Valid(body) && common.BytesToHash(writer.Bytes()) == l.Topics[3], "historical writer")
	var work []byte
	for _, v := range []hash{word(11155111), common.BytesToHash(l.Address.Bytes()), word(seq), id, word(epoch), keccak(body)} {
		work = append(work, v[:]...)
	}
	check(keccak(work) == l.Topics[1], "post commitment")
	return publication{l.Topics[1], block, seq, writer, strconv.FormatUint(epoch, 10), string(body)}
}

type account struct {
	ID                                             hash    `json:"tokenId"`
	Owner                                          address `json:"owner"`
	Epoch, Credit, Stake, Direct, Rewards, Pending string
	Posts                                          []publication `json:"posts"`
}
type outcome struct {
	Earlier                                            *historicalView `json:"Earlier,omitempty"`
	History                                            *proofTotals    `json:"IndependentChecks,omitempty"`
	Scope                                              string
	Verified                                           replay
	Digest                                             string
	Match                                              string
	AuthorityRecovered, PublicFinality, FullWorldState bool
}

func pair(k, b hash) hash           { return keccak(k[:], b[:]) }
func mapSlot(k hash, n uint64) hash { return pair(k, word(n)) }
func tree(level uint64, index number) hash {
	return pair(common.BigToHash(index), mapSlot(word(level), 9))
}
func next(k hash) hash              { return common.BigToHash(new(big.Int).Add(k.Big(), big.NewInt(1))) }
func add(a, b number) number        { return new(big.Int).Add(a, b) }
func mul(a, b number) number        { return new(big.Int).Mul(a, b) }
func shift(a number, n uint) number { return new(big.Int).Rsh(a, n) }

var mask = new(big.Int).Sub(new(big.Int).Lsh(big.NewInt(1), 128), big.NewInt(1))

func low(x number) number { return new(big.Int).And(x, mask) }

type storage struct {
	s    *state.StateDB
	addr address
}

func (s storage) value(k hash) number { return s.s.GetState(s.addr, k).Big() }

// Decode the reward path with exact integer division. A pending share is
// part of credit and rewards. Do not add the lifetime counters to credit.
func (s storage) due(account hash, stake number) number {
	value := new(big.Int)
	if stake.Sign() == 0 {
		return value
	}
	h := s.value(word(10))
	i := s.value(mapSlot(account, 8))
	check(h.IsUint64() && h.Uint64() <= 64 && uint64(i.BitLen()) <= h.Uint64(), "tree dimensions")
	for depth := h.Uint64(); depth > 0; depth-- {
		parent := tree(depth, shift(i, uint(depth)))
		packed := s.value(parent)
		weight, carry := low(packed), low(s.value(next(parent)))
		branch := shift(i, uint(depth-1))
		left := new(big.Int).SetBit(branch, 0, 0)
		w := low(s.value(tree(depth-1, left)))
		check(weight.Sign() > 0 && w.Cmp(weight) <= 0 && carry.Cmp(weight) < 0, "reward branch")
		value.Add(value, shift(packed, 128))
		share := new(big.Int).Div(add(mul(value, w), carry), weight)
		if branch.Bit(0) == 0 {
			value = share
		} else {
			value.Sub(value, share)
		}
	}
	leaf := s.value(tree(0, i))
	check(low(leaf).Cmp(stake) == 0, "reward leaf")
	return add(value, shift(leaf, 128))
}

func (r *replay) reconcile(s *state.StateDB, contracts [4]address, names map[hash]string, owners map[hash]address, epochs map[hash]uint64, posts map[hash][]publication) {
	token, reg, pool, wallet := storage{s, contracts[0]}, storage{s, contracts[1]}, storage{s, contracts[2]}, contracts[3]
	credits, stakes := new(big.Int), new(big.Int)
	active := 0
	var count int
	for id, name := range names {
		owner := reg.value(mapSlot(id, 2))
		epoch := reg.value(mapSlot(id, 8))
		check(owner.Sign() > 0 && owner.BitLen() <= 160 && owners[id] == common.BigToAddress(owner) && epoch.IsUint64() && epoch.Uint64() == epochs[id], "owner and epoch")
		stake := pool.value(mapSlot(id, 2))
		accrued := pool.due(id, stake)
		credit := add(pool.value(mapSlot(id, 1)), accrued)
		earned := add(pool.value(mapSlot(id, 4)), accrued)
		direct := pool.value(mapSlot(id, 3))
		if stake.Sign() != 0 {
			active++
		}
		credits.Add(credits, credit)
		stakes.Add(stakes, stake)
		for _, p := range posts[id] {
			loc := mapSlot(p.ID, 12)
			check(pool.value(loc).Cmp(id.Big()) == 0 && pool.value(next(loc)).Cmp(p.Writer.Big()) == 0 && pool.value(next(next(loc))).String() == p.Epoch, "stored post author")
			count++
		}
		r.Names[name] = account{ID: id, Owner: owners[id], Epoch: epoch.String(), Credit: credit.String(), Stake: stake.String(), Direct: direct.String(), Rewards: earned.String(), Pending: accrued.String(), Posts: posts[id]}
	}
	check(pool.value(word(11)).Cmp(big.NewInt(int64(count))) == 0, "publication count")
	custody := token.value(mapSlot(common.BytesToHash(contracts[2].Bytes()), 0))
	check(len(names) == len(owners) && len(names) > 0 && credits.Cmp(pool.value(word(5))) == 0 && stakes.Cmp(pool.value(word(6))) == 0, "all-name totals")
	check(pool.value(word(7)).Cmp(big.NewInt(int64(active))) == 0 && custody.Cmp(add(credits, stakes)) >= 0, "custody")
	r.Credit = credits.String()
	r.Staked = stakes.String()
	r.Escrow = custody.String()
	r.WalletNonce = s.GetState(wallet, hash{}).Big().String()
	r.WalletTokens = token.value(mapSlot(common.BytesToHash(wallet.Bytes()), 0)).String()
}

var validName = regexp.MustCompile("^[a-z0-9]{1,64}$")
var transfer = keccak([]byte("Transfer(address,address,uint256)"))
var publish = keccak([]byte("Publish(bytes32,uint256,address,uint256,string)"))
var register = crypto.Keccak256([]byte("register(string)"))[:4]

func registration(tx *types.Transaction, id hash) string {
	d := tx.Data()
	check(len(d) >= 100 && bytes.Equal(d[:4], register) && common.BytesToHash(d[4:36]) == word(32), "registration input")
	l := common.BytesToHash(d[36:68]).Big()
	check(l.IsUint64() && l.Uint64() > 0 && l.Uint64() <= 64, "name size")
	end := 68 + int(l.Uint64())
	check(end <= len(d) && validName.Match(d[68:end]) && keccak(d[68:end]) == id, "username id")
	return string(d[68:end])
}

// Historical signature verification is independent of both the Solidity
// verifier and the application. Only already public inputs from mined blocks
// are processed. The output contains no raw signatures or public keys.
type authorization struct {
	Block     int    `json:"block"`
	Index     int    `json:"index"`
	Operation string `json:"operation"`
	Nonce     uint64 `json:"nonce"`
	Epoch     uint64 `json:"epoch,omitempty"`
	Message   hash   `json:"message"`
}
type credential struct {
	domain hash
	public []byte
}

func readIdentity(tail []byte) credential {
	check(len(tail) == 2080 && len(tail[128:]) == mldsa.MLDSA65().PublicKeySize(), "public identity")
	d := common.BytesToHash(tail[32:64])
	check(d != (hash{}), "deployment domain")
	return credential{d, bytes.Clone(tail[128:])}
}

type activeCall struct {
	Name   string
	ID     [4]byte
	Args   abi.Arguments
	Fields int
}

func field(kind string, fields ...abi.ArgumentMarshaling) abi.Argument {
	t, err := abi.NewType(kind, "", fields)
	check(err == nil, "ABI type")
	return abi.Argument{Type: t}
}
func method(name string, fields ...abi.Argument) activeCall {
	args := append(fields, field("uint256"), field("uint256"), field("bytes"), field("bytes"))
	names := make([]string, len(args))
	for i := range args {
		names[i] = args[i].Type.String()
	}
	sig := name + "(" + strings.Join(names, ",") + ")"
	return activeCall{name, [4]byte(crypto.Keccak256([]byte(sig))[:4]), args, len(fields)}
}

var u256 = field("uint256")
var knownCalls = []activeCall{
	method("execute", field("tuple", abi.ArgumentMarshaling{Name: "op", Type: "uint8"},
		abi.ArgumentMarshaling{Name: "account", Type: "uint256"}, abi.ArgumentMarshaling{Name: "epoch", Type: "uint256"},
		abi.ArgumentMarshaling{Name: "amount", Type: "uint256"}, abi.ArgumentMarshaling{Name: "target", Type: "bytes32"},
		abi.ArgumentMarshaling{Name: "targetEpoch", Type: "uint256"}, abi.ArgumentMarshaling{Name: "body", Type: "string"})),
	method("move", u256, u256, field("address")),
	method("register", field("string"), u256),
	method("transfer", field("address"), u256),
}
var fundedType = keccak([]byte("FundedNameTrialV1(bytes32 domain,uint256 chainId,address wallet,address registry,address ledger,address token,uint256 nonce,bytes32 operationHash,uint256 validAfter,uint256 deadline)"))
var tokenType = keccak([]byte("CommunityCawTransferV4(bytes32 deploymentDomain,uint256 chainId,address custody,address token,uint256 nonce,address recipient,uint256 amount,uint256 validAfter,uint256 deadline)"))

func findCall(data []byte) activeCall {
	check(len(data) >= 4, "missing wallet selector")
	for _, m := range knownCalls {
		if bytes.Equal(data[:4], m.ID[:]) {
			return m
		}
	}
	panic("unsupported wallet operation")
}
func encodeWord(a address) hash { return common.BytesToHash(a.Bytes()) }
func message(words ...hash) hash {
	b := make([]byte, 0, len(words)*32)
	for _, w := range words {
		b = append(b, w[:]...)
	}
	return keccak(b)
}

func verifyAuthorization(data []byte, who credential, contracts [4]address, nonce, timestamp uint64, owners map[hash]address, epochs map[hash]uint64) authorization {
	m := findCall(data)
	op := m.Name
	v, err := m.Args.Unpack(data[4:])
	check(err == nil && len(v) == m.Fields+4, "wallet arguments")
	encoded, err := m.Args.Pack(v...)
	check(err == nil && bytes.Equal(encoded, data[4:]), "wallet canonical encoding")
	tail := v[m.Fields:]
	start, end := tail[0].(number), tail[1].(number)
	key, sig := tail[2].([]byte), tail[3].([]byte)
	check(start.IsUint64() && end.IsUint64() && start.Uint64() <= timestamp && timestamp <= end.Uint64() && end.Uint64()-start.Uint64() <= 86400, "execution time")
	check(bytes.Equal(who.public, key) && len(sig) == mldsa.MLDSA65().SignatureSize(), "credential binding")
	pk, err := mldsa.NewPublicKey(mldsa.MLDSA65(), key)
	check(err == nil, "ML-DSA public key")
	var digest hash
	var epoch uint64
	if op == "transfer" {
		digest = message(tokenType, who.domain, word(11155111), encodeWord(contracts[3]), encodeWord(contracts[0]), word(nonce), encodeWord(v[0].(address)), common.BigToHash(v[1].(number)), common.BigToHash(start), common.BigToHash(end))
	} else {
		args := append(abi.Arguments{field("bytes4")}, m.Args[:m.Fields]...)
		operation, err := args.Pack(append([]any{m.ID}, v[:m.Fields]...)...)
		check(err == nil, "operation encoding")
		digest = message(fundedType, who.domain, word(11155111), encodeWord(contracts[3]), encodeWord(contracts[1]), encodeWord(contracts[2]), encodeWord(contracts[0]), word(nonce), keccak(operation), common.BigToHash(start), common.BigToHash(end))
		if op == "execute" || op == "move" {
			var id hash
			var when number
			if op == "execute" {
				tuple := reflect.ValueOf(v[0])
				labels := [...]string{"deposit", "withdraw", "stake", "unstake", "publish", "like", "recaw", "follow"}
				k := tuple.Field(0).Uint()
				check(k < uint64(len(labels)), "unknown ledger action")
				op = labels[k]
				id = common.BigToHash(tuple.Field(1).Interface().(number))
				when = tuple.Field(2).Interface().(number)
			} else {
				id = common.BigToHash(v[0].(number))
				when = v[1].(number)
			}
			check(when.IsUint64() && owners[id] == contracts[3] && contracts[3] != (address{}) && when.Uint64() == epochs[id], "wallet authority at this event")
			epoch = when.Uint64()
		}
	}
	check(mldsa.Verify(pk, digest[:], sig, nil) == nil, "wallet authorization")
	return authorization{Operation: op, Message: digest, Nonce: nonce, Epoch: epoch}
}

// The token ledger starts empty and is reconstructed entirely from events.
// Cross-check every emitting address, the source of each pool payment and
// the token balance and liabilities after every transaction.
var applied = keccak([]byte("Applied(uint256,uint256,uint8,uint256,bytes32,uint256)"))

type proofTotals struct {
	Calls               []authorization `json:"authorizations"`
	RevertedWalletCalls int             `json:"revertedWalletCalls"`
	Transfers           int             `json:"tokenTransfers"`
	Applied             int             `json:"poolActions"`
	WalletChecked       int             `json:"checkedNonces"`
	BalancesChecked     int             `json:"balanceChecks"`
	Supply              string          `json:"issued"`
	Holders             int             `json:"holdersWithBalance"`
	Deposited           string          `json:"deposited"`
	Withdrawn           string          `json:"withdrawn"`
	Surplus             string          `json:"unallocated"`
	Checked             int             `json:"transactionsReconciled"`
}
type ledger struct {
	view                              *historicalView
	balance                           map[address]number
	minted, deposit, withdraw, excess big.Int
	summary                           proofTotals
}

func (l *ledger) value(a address) number {
	if l.balance[a] == nil {
		l.balance[a] = new(big.Int)
	}
	return l.balance[a]
}
func (l *ledger) observe(logs []*types.Log, s *state.StateDB, c [4]address, owners map[hash]address, epochs map[hash]uint64) {
	token, pool := storage{s, c[0]}, storage{s, c[2]}
	if l.balance == nil {
		l.balance = map[address]number{}
	}
	var in, out, claimedIn, claimedOut big.Int
	var sender, receiver address
	var referenced bool
	for _, event := range logs {
		t := event.Topics
		if len(t) == 0 {
			continue
		}
		if event.Address == c[0] && t[0] == transfer {
			check(len(t) == 3 && len(event.Data) == 32, "token transfer event")
			src, dst := common.BytesToAddress(t[1][:]), common.BytesToAddress(t[2][:])
			check(encodeWord(src) == t[1] && encodeWord(dst) == t[2] && dst != (address{}), "token endpoints")
			amount := new(big.Int).SetBytes(event.Data)
			if src == (address{}) {
				check(l.summary.Transfers == 0 && dst == c[0] && amount.Sign() > 0, "initial issuance")
				l.minted.Set(amount)
			} else {
				check(l.value(src).Cmp(amount) >= 0, "negative token balance")
				l.value(src).Sub(l.value(src), amount)
			}
			l.value(dst).Add(l.value(dst), amount)
			l.summary.Transfers++
			if dst == c[2] {
				check(sender == (address{}), "multiple pool credits")
				sender = src
				in.Set(amount)
			}
			// Before pool creation the unset address also denotes minting.
			if c[2] != (address{}) && src == c[2] {
				check(receiver == (address{}), "multiple pool debits")
				receiver = dst
				out.Set(amount)
			}
		}
		if c[2] != (address{}) && event.Address == c[2] && t[0] == applied {
			check(!referenced && len(t) == 2 && len(event.Data) == 160, "pool action format")
			referenced = true
			id := t[1]
			ep, op := new(big.Int).SetBytes(event.Data[:32]), new(big.Int).SetBytes(event.Data[32:64])
			owner := owners[id]
			amount := new(big.Int).SetBytes(event.Data[64:96])
			check(owner != (address{}) && ep.IsUint64() && ep.Uint64() == epochs[id] && op.IsUint64() && op.Uint64() < 8 && amount.Sign() > 0, "pool owner and epoch")
			switch op.Uint64() {
			case 0:
				check(owner == sender, "deposit owner")
				claimedIn.Set(amount)
			case 1:
				check(owner == receiver, "withdrawal owner")
				claimedOut.Set(amount)
			}
			l.summary.Applied++
		}
	}
	if referenced {
		check(in.Cmp(&claimedIn) == 0, "deposit amount")
		l.deposit.Add(&l.deposit, &claimedIn)
	} else {
		// A plain transfer to the pool never creates credit for a name.
		l.excess.Add(&l.excess, &in)
	}
	check(out.Cmp(&claimedOut) == 0, "unassigned withdrawal")
	l.withdraw.Add(&l.withdraw, &claimedOut)
	var sum big.Int
	l.summary.Holders = 0
	for holder, value := range l.balance {
		check(value.Cmp(token.value(mapSlot(encodeWord(holder), 0))) == 0, "token balance")
		if value.Sign() != 0 {
			l.summary.Holders++
		}
		l.summary.BalancesChecked++
		sum.Add(&sum, value)
	}
	check(l.minted.Sign() > 0 && sum.Cmp(&l.minted) == 0 && sum.Cmp(token.value(word(2))) == 0, "supply conservation")
	liabilities := new(big.Int).Sub(&l.deposit, &l.withdraw)
	check(liabilities.Sign() >= 0, "withdrawal exceeds deposits")
	if c[2] != (address{}) {
		check(liabilities.Cmp(add(pool.value(word(5)), pool.value(word(6)))) == 0, "liabilities")
		check(l.value(c[2]).Cmp(add(liabilities, &l.excess)) == 0, "complete pool balance")
	}
	l.summary.Supply = l.minted.String()
	l.summary.Deposited = l.deposit.String()
	l.summary.Withdrawn = l.withdraw.String()
	l.summary.Surplus = l.excess.String()
	l.summary.Checked++
}

// A read plan cannot produce a recovery decision. It derives the dedicated
// account paths from four fixed, independently checked creation transactions.
// No RPC-supplied receipt, suggested account or storage key selects a target.
func plan(blocks []byte, n int, end hash, meta map[string]artifact) [4]address {
	p, h := parseStream(blocks, new(nodeStore), n, end, n)
	var creator address
	var contracts [4]address
	for i := 0; i < 4; i++ {
		entry := p.Blocks[i].Entries[0]
		var tx types.Transaction
		check(tx.UnmarshalBinary(entry.Raw) == nil && tx.Type() <= 2 && tx.Protected() && tx.Value().Sign() == 0 && tx.ChainId().Cmp(h.cfg.ChainID) == 0, "creation envelope")
		header := h.headers[i+1]
		who, err := types.Sender(types.MakeSigner(h.cfg, header.Number, header.Time), &tx)
		if i == 0 {
			creator = who
		}
		check(err == nil && who != (address{}) && who == creator, "creation origin")
		verifyCreation(i, &tx, contracts, meta[roles[i]])
		contracts[i] = crypto.CreateAddress(who, tx.Nonce())
	}
	return contracts
}

// A historical view uses the ordinary receipt commitments through the
// requested height. Its state fields are derived during the *full* replay.
// The second part of the range and all end account proofs must still pass.
type historicalView struct {
	Scope               string
	At                  int
	EarlierAccountProof bool
	WorldStateProved    bool
	Derived             replay
}

func (v *historicalView) take(r replay, head *types.Header, m slots, s *state.StateDB, contracts [4]address, names map[hash]string, owners map[hash]address, epochs map[hash]uint64, posts map[hash][]publication) {
	check(len(names) > 0 && int(head.Number.Uint64()) == v.At, "empty or wrong historical point")
	r.Height = v.At
	r.Head = head.Hash()
	r.Names = make(map[string]account)
	r.Roots = make(map[string]hash)
	r.Canonical = make(map[string]hash)
	check(r.Accounts == 0, "early account proof status")
	for i, addr := range contracts {
		r.Roots[roles[i]] = m.derive(s, addr, true)
		r.Canonical[roles[i]] = m.derive(s, addr, false)
	}
	r.reconcile(s, contracts, names, owners, epochs, posts)
	check(s.Error() == nil, "historical query")
	// Freeze nested posts and transfer history before continuing.
	b, err := json.Marshal(r)
	check(err == nil, "view encoding")
	decode(b, &v.Derived)
	v.Scope = "REPLAY_DERIVED_EARLIER_VIEW_ONLY"
}

func reconstruct(p packet, h window, meta map[string]artifact, book *ledger) replay {
	var who credential
	m := slots{}
	database := state.NewDatabaseForTesting()
	s, err := state.New(types.EmptyRootHash, database)
	check(err == nil, "isolated state")
	r := replay{Height: len(p.Blocks), Head: h.headers[len(p.Blocks)].Hash(), Names: map[string]account{}, Roots: map[string]hash{}, Canonical: map[string]hash{}}
	var creator address
	var contracts [4]address
	allowed := map[address]bool{}
	funded := map[address]bool{}
	names := map[hash]string{}
	owners := map[hash]address{}
	epochs := map[hash]uint64{}
	var seq uint64
	posts := map[hash][]publication{}
	for i, b := range p.Blocks {
		header := h.headers[i+1]
		pool := core.NewGasPool(header.GasLimit)
		contextBlock := core.NewEVMBlockContext(header, window{h.cfg, h.headers[:i+2]}, &header.Coinbase)
		evm := vm.NewEVM(contextBlock, s, h.cfg, vm.Config{Tracer: &tracing.Hooks{OnOpcode: m.record}})
		signer := types.MakeSigner(h.cfg, header.Number, header.Time)
		var txs types.Transactions
		var receipts types.Receipts
		var gas uint64
		for j, e := range b.Entries {
			var tx types.Transaction
			check(tx.UnmarshalBinary(e.Raw) == nil && tx.Hash() == e.Txid && tx.Type() <= 2 && tx.Protected() && tx.ChainId().Cmp(h.cfg.ChainID) == 0 && tx.Value().Sign() == 0, "trial transaction")
			from, err := types.Sender(signer, &tx)
			check(err == nil && !allowed[from], "signed sender")
			if i < 4 {
				if i == 0 {
					creator = from
				}
				check(from == creator, "creator")
				verifyCreation(i, &tx, contracts, meta[roles[i]])
				contracts[i] = crypto.CreateAddress(from, tx.Nonce())
				allowed[contracts[i]] = true
				if i == 3 {
					who = readIdentity(tx.Data()[initSizes[i]:])
				}
			} else {
				check(tx.To() != nil && allowed[*tx.To()], "unsupported trial destination")
			}
			// The original world trie is unavailable. Only give transaction senders
			// local gas headroom. No contract is prefunded and no nonce is invented.
			if !funded[from] {
				check(s.GetNonce(from) == 0 && len(s.GetCode(from)) == 0, "sender not empty")
				s.SetBalance(from, uint256.NewInt(1).Lsh(uint256.NewInt(1), 120), tracing.BalanceChangeUnspecified)
				funded[from] = true
			}
			check(tx.Gas() <= 100000000 && tx.GasFeeCap().BitLen() <= 80, "transaction bounds")
			var prior uint64
			if i >= 4 {
				n := s.GetState(contracts[3], hash{}).Big()
				check(n.IsUint64() && n.Uint64() == uint64(len(book.summary.Calls)), "pre-call wallet nonce")
				prior = n.Uint64()
			}
			s.SetTxContext(tx.Hash(), j, uint32(j+1))
			got, _, err := core.ApplyTransaction(context.Background(), evm, pool, s, header, &tx)
			if err != nil {
				panic(fmt.Sprintf("transaction at %d/%d: %v", i+1, j, err))
			}
			gas += got.GasUsed
			r.Gas += got.GasUsed
			if p.nodes == nil {
				claimed := e.Receipt
				check(claimed != nil && claimed.TxHash == tx.Hash() && claimed.BlockHash == header.Hash() && claimed.BlockNumber != nil && claimed.BlockNumber.Cmp(header.Number) == 0 && claimed.TransactionIndex == uint(j) && claimed.GasUsed == got.GasUsed && claimed.CumulativeGasUsed == gas, "receipt position or gas")
				check(claimed.ContractAddress == got.ContractAddress && claimed.Type == tx.Type(), "receipt identity")
				a, ae := claimed.MarshalBinary()
				z, ze := got.MarshalBinary()
				check(ae == nil && ze == nil && bytes.Equal(a, z), "independent receipt bytes")
			} else {
				check(e.Receipt == nil && got.CumulativeGasUsed == gas, "RLP receipt reconstruction")
			}
			if i < 4 {
				check(got.Status == 1 && got.ContractAddress == contracts[i], "creation output")
			}
			txs = append(txs, &tx)
			receipts = append(receipts, got)
			check(r.Gas <= 500000000, "actual trial gas")
			r.Transactions++
			book.observe(got.Logs, s, contracts, owners, epochs)
			if i >= 4 {
				want := prior
				if *tx.To() == contracts[3] {
					if got.Status == 1 {
						entry := verifyAuthorization(tx.Data(), who, contracts, prior, header.Time, owners, epochs)
						entry.Block = i + 1
						entry.Index = j
						book.summary.Calls = append(book.summary.Calls, entry)
						want++
					} else {
						book.summary.RevertedWalletCalls++
					}
				}
				check(s.GetState(contracts[3], hash{}) == word(want), "post-call wallet nonce")
				book.summary.WalletChecked++
			}
			if got.Status == 0 {
				r.Reverted++
				continue
			}
			for _, log := range got.Logs {
				if log.Address == contracts[1] && len(log.Topics) == 4 && log.Topics[0] == transfer {
					t := log.Topics
					id := t[3]
					old, to := common.BytesToAddress(t[1][:]), common.BytesToAddress(t[2][:])
					check(owners[id] == old && to != (address{}), "transfer chain")
					if old == (address{}) {
						check(tx.To() != nil && *tx.To() == contracts[1] && names[id] == "", "direct mint")
						names[id] = registration(&tx, id)
					}
					if old != to {
						epochs[id]++
					}
					owners[id] = to
					r.OwnerChanges = append(r.OwnerChanges, change{i + 1, id, old, to})
				}
				if log.Address == contracts[2] && len(log.Topics) == 4 && log.Topics[0] == publish {
					id := log.Topics[2]
					check(names[id] != "", "publication account")
					seq++
					posts[id] = append(posts[id], readPost(log, seq, id, i+1, owners[id], epochs[id]))
				}
			}
		}
		check(gas == header.GasUsed && types.DeriveSha(txs, trie.NewStackTrie(nil)) == header.TxHash, "transaction root or block gas")
		check(types.DeriveSha(receipts, trie.NewStackTrie(nil)) == header.ReceiptHash, "receipt root")
		check(types.MergeBloom(receipts) == header.Bloom, "receipt bloom")
		if book.view != nil && book.view.At == i+1 {
			book.view.take(r, header, m, s, contracts, names, owners, epochs, posts)
		}
	}
	head := h.headers[len(p.Blocks)]
	rules := h.cfg.Rules(head.Number, true, head.Time)
	root, err := s.Commit(rules, uint64(len(p.Blocks)))
	check(err == nil, "ephemeral state")
	s, err = state.New(root, database)
	check(err == nil, "materialization")
	for i, addr := range contracts {
		checkRuntime(s.GetCode(addr), meta[roles[i]])
		var nodes []hexutil.Bytes
		if p.nodes == nil {
			nodes = p.Accounts[i]
		} else {
			nodes = p.nodes.pathFor(head.Root, addr)
		}
		r.Roots[roles[i]] = confirm(m, s, addr, nodes, head.Root)
		r.Accounts++
		r.Canonical[roles[i]] = s.GetStorageRoot(addr)
	}
	if p.nodes != nil {
		check(len(p.nodes.read) == len(p.nodes.values), "unused state nodes")
	}
	r.reconcile(s, contracts, names, owners, epochs, posts)
	check(s.Error() == nil, "state read")
	return r
}

// A second, offline input. The file contains consecutive Geth block RLPs
// [1..end], not an application export. No receipts are supplied. The proof
// store is an unordered stream of raw RLP account-trie nodes at one height.
// Contract addresses, names and postings are discovered only during replay.
type nodeStore struct {
	values map[hash][]byte
	read   map[hash]bool
	path   []hexutil.Bytes
}

func (db *nodeStore) Get(key []byte) ([]byte, error) {
	if len(key) != 32 {
		return nil, fmt.Errorf("node key")
	}
	h := common.BytesToHash(key)
	node, ok := db.values[h]
	if !ok {
		return nil, fmt.Errorf("missing archive node")
	}
	check(len(db.path) < 64, "proof length")
	db.path = append(db.path, node)
	db.read[h] = true
	return node, nil
}
func (db *nodeStore) Has(key []byte) (bool, error) {
	_, ok := db.values[common.BytesToHash(key)]
	return ok && len(key) == 32, nil
}
func loadNodes(raw []byte) *nodeStore {
	check(len(raw) > 0 && len(raw) <= 2<<20, "bounded proof store")
	db := &nodeStore{values: map[hash][]byte{}, read: map[hash]bool{}}
	for len(raw) > 0 {
		_, rest, err := rlp.SplitList(raw)
		n := len(raw) - len(rest)
		check(err == nil && n > 0 && n <= 8192 && len(db.values) < 256, "proof store encoding")
		node := raw[:n]
		h := keccak(node)
		check(db.values[h] == nil, "duplicate proof node")
		db.values[h] = node
		raw = rest
	}
	return db
}
func (db *nodeStore) pathFor(root hash, addr address) []hexutil.Bytes {
	db.path = nil
	leaf, err := trie.VerifyProof(root, crypto.Keccak256(addr[:]), db)
	check(err == nil && len(leaf) > 0, "proof not available at requested height")
	return db.path
}

// Authenticate the *entire* chain to an externally supplied tip, including
// suffix blocks after the requested height. Then replay only the selected
// prefix. The caller cannot specify its hash separately.
func blockStream(raw, proof []byte, end int, anchor hash, at int) (packet, window) {
	return parseStream(raw, loadNodes(proof), end, anchor, at)
}
func parseStream(raw []byte, nodes *nodeStore, end int, anchor hash, at int) (packet, window) {
	check(end >= 4 && end <= 4096 && at >= 4 && at <= end && len(raw) > 0 && len(raw) <= 16<<20, "RLP range")
	var p packet
	p.Schema = "community.caw/local/block-range/1"
	p.nodes = nodes
	for i := 0; i < end; i++ {
		_, rest, err := rlp.SplitList(raw)
		size := len(raw) - len(rest)
		check(err == nil && size > 0 && size <= 2<<20, "block record")
		var b types.Block
		check(rlp.DecodeBytes(raw[:size], &b) == nil, "RLP block")
		again, err := rlp.EncodeToBytes(&b)
		check(err == nil && bytes.Equal(again, raw[:size]), "block round trip")
		raw = rest
		txs := b.Transactions()
		check(len(txs) <= 128 && len(b.Uncles()) == 0 && b.Withdrawals() != nil && len(b.Withdrawals()) == 0, "local bodies")
		check(types.DeriveSha(txs, trie.NewStackTrie(nil)) == b.Header().TxHash, "archived transaction root")
		hdr, err := json.Marshal(b.Header())
		check(err == nil, "header encoding")
		row := block{Header: hdr}
		for _, tx := range txs {
			txBytes, err := tx.MarshalBinary()
			check(err == nil && len(txBytes) > 0 && len(txBytes) <= 131072, "trial transaction size")
			row.Entries = append(row.Entries, entry{Txid: tx.Hash(), Raw: txBytes})
		}
		p.Blocks = append(p.Blocks, row)
	}
	check(len(raw) == 0, "trailing block data")
	chain := binding(p, end, anchor)
	p.Blocks = p.Blocks[:at]
	chain.headers = chain.headers[:at+1]
	return p, chain
}
func boundedFile(path string, limit int) []byte {
	f, err := os.Open(path)
	check(err == nil, "input unavailable")
	defer f.Close()
	before, err := f.Stat()
	check(err == nil && before.Mode().IsRegular() && before.Size() > 0 && before.Size() <= int64(limit), "input size")
	data, err := io.ReadAll(io.LimitReader(f, int64(limit)+1))
	check(err == nil && int64(len(data)) == before.Size(), "incomplete input")
	after, err := f.Stat()
	check(err == nil && after.Size() == before.Size() && before.ModTime() == after.ModTime(), "changed input")
	return data
}

func main() {
	defer func() {
		if reason := recover(); reason != nil {
			fmt.Fprintln(os.Stderr, "INCOMPLETE.", reason)
			os.Exit(1)
		}
	}()
	args := os.Args[1:]
	verbose := len(args) > 0 && args[0] == "--checks"
	if verbose {
		args = args[1:]
	}
	rewind := len(args) > 0 && args[0] == "--rewind"
	planning := len(args) > 0 && args[0] == "--plan"
	if planning {
		args = args[1:]
		check(len(args) == 3 && !verbose, "use --plan END HEAD LOCK < BLOCKS")
	}
	stream := rewind || (len(args) > 0 && args[0] == "--rlp")
	if stream {
		args = args[1:]
		check(len(args) == 5 || len(args) == 6, "use --rlp END HEAD BUILD_LOCK AT NODES [USERNAME] < BLOCKS")
	} else {
		check(len(args) == 3 || len(args) == 4, "use HEIGHT HEAD BUILD_LOCK [USERNAME] < RANGE")
	}
	n, err := strconv.Atoi(args[0])
	check(err == nil && n >= 4 && n <= 4096, "height")
	var end hash
	check(end.UnmarshalText([]byte(args[1])) == nil, "tip")
	lock := boundedFile(args[2], 1<<20)
	check(sha(lock) == buildPin, "funded build lock")
	var meta map[string]artifact
	decode(lock, &meta)
	data, err := io.ReadAll(io.LimitReader(os.Stdin, 16<<20+1))
	check(err == nil && len(data) <= (16<<20), "bounded archive")
	if planning {
		targets := plan(data, n, end, meta)
		check(json.NewEncoder(os.Stdout).Encode(targets) == nil, "plan")
		return
	}
	var book ledger
	var p packet
	var h window
	var query []string
	scope := "LOCAL_CONTRACT_REPLAY"
	if stream {
		at, err := strconv.Atoi(args[3])
		check(err == nil && at >= 4 && at <= n, "requested height")
		if rewind {
			check(at < n, "earlier height required")
			book.view = &historicalView{At: at}
			at = n
		}
		p, h = blockStream(data, boundedFile(args[4], 2<<20), n, end, at)
		query = args[5:]
		scope = "LOCAL_RLP_CONTRACT_REPLAY"
	} else {
		decoder := json.NewDecoder(bytes.NewReader(data))
		decoder.DisallowUnknownFields()
		check(decoder.Decode(&p) == nil && decoder.Decode(new(any)) == io.EOF, "packet")
		h = binding(p, n, end)
		query = args[3:]
	}
	r := reconstruct(p, h, meta, &book)
	b, err := json.Marshal(r)
	check(err == nil, "normalization")
	result := outcome{Scope: scope, Verified: r, Digest: sha(b)}
	match := r.Names
	if rewind {
		v := book.view
		check(v.Derived.Height == v.At && v.Derived.Accounts == 0 && r.Accounts == 4 && r.Head == end, "missing anchored replay")
		result.Earlier = v
		result.Scope = "LOCAL_TIP_PROOFS_AND_REPLAY_DERIVED_HISTORY"
		match = v.Derived.Names
	}
	if verbose {
		result.History = &book.summary
	}
	if len(query) == 1 {
		name := query[0]
		_, ok := match[name]
		check(validName.MatchString(name) && ok, "no verified match in trial range")
		result.Match = name
	}
	check(json.NewEncoder(os.Stdout).Encode(result) == nil, "report")
}
