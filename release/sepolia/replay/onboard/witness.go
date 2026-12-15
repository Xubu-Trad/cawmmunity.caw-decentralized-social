// Local, offline proof and getter source for a verified private snapshot.
// This is not a finality verifier. Check both proofs against the roots from
// the separate finalized block replay, never against roots from this tool.
package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/big"
	"os"
	"path/filepath"
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/consensus"
	"github.com/ethereum/go-ethereum/consensus/beacon"
	"github.com/ethereum/go-ethereum/consensus/ethash"
	"github.com/ethereum/go-ethereum/core"
	"github.com/ethereum/go-ethereum/core/state"
	"github.com/ethereum/go-ethereum/core/stateless"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/core/vm"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/params"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
	"github.com/ethereum/go-ethereum/trie/trienode"
	"github.com/ethereum/go-ethereum/triedb"
	"github.com/holiman/uint256"
)

// Only the linked ancestors in the witness are available to BLOCKHASH.
type history struct {
	headers []*types.Header
	engine  consensus.Engine
}

func (c history) Config() *params.ChainConfig  { return params.SepoliaChainConfig }
func (c history) Engine() consensus.Engine     { return c.engine }
func (c history) CurrentHeader() *types.Header { return c.headers[0] }
func (c history) GetHeaderByHash(hash common.Hash) *types.Header {
	for _, h := range c.headers {
		if h.Hash() == hash {
			return h
		}
	}
	return nil
}
func (c history) GetHeaderByNumber(number uint64) *types.Header {
	for _, h := range c.headers {
		if h.Number.Uint64() == number {
			return h
		}
	}
	return nil
}
func (c history) GetHeader(hash common.Hash, number uint64) *types.Header {
	if h := c.GetHeaderByNumber(number); h != nil && h.Hash() == hash {
		return h
	}
	return nil
}

type storageEntry struct {
	Key   common.Hash     `json:"key"`
	Value *hexutil.Big    `json:"value"`
	Proof []hexutil.Bytes `json:"proof"`
}

type accountProof struct {
	Address      common.Address  `json:"address"`
	AccountProof []hexutil.Bytes `json:"accountProof"`
	Balance      *hexutil.Big    `json:"balance"`
	CodeHash     common.Hash     `json:"codeHash"`
	Nonce        hexutil.Uint64  `json:"nonce"`
	StorageHash  common.Hash     `json:"storageHash"`
	StorageProof []storageEntry  `json:"storageProof"`
}

func path(t state.Trie, key []byte) ([]hexutil.Bytes, error) {
	var nodes trienode.ProofList
	if err := t.Prove(crypto.Keccak256(key), &nodes); err != nil {
		return nil, err
	}
	out := make([]hexutil.Bytes, len(nodes))
	for i, node := range nodes {
		out[i] = hexutil.Bytes(node)
	}
	return out, nil
}

func proofFor(db state.Database, s *state.StateDB, root common.Hash, address common.Address, keys []common.Hash) (*accountProof, error) {
	proof := &accountProof{
		Address:     address,
		CodeHash:    s.GetCodeHash(address),
		Nonce:       hexutil.Uint64(s.GetNonce(address)),
		Balance:     (*hexutil.Big)(s.GetBalance(address).ToBig()),
		StorageHash: s.GetStorageRoot(address),
	}
	if s.Error() != nil || !s.Exist(address) {
		return nil, errors.New("missing account")
	}
	accounts, err := db.OpenTrie(root)
	if err != nil {
		return nil, err
	}
	proof.AccountProof, err = path(accounts, address[:])
	if err != nil {
		return nil, err
	}
	storage, err := db.OpenStorageTrie(root, address, proof.StorageHash, nil)
	if err != nil {
		return nil, err
	}
	for _, key := range keys {
		nodes, err := path(storage, key[:])
		if err != nil {
			return nil, err
		}
		value := (*hexutil.Big)(s.GetState(address, key).Big())
		proof.StorageProof = append(proof.StorageProof, storageEntry{key, value, nodes})
	}
	return proof, s.Error()
}

func read(dir, name string, limit int64) ([]byte, error) {
	f, err := os.Open(filepath.Join(dir, name))
	if err != nil {
		return nil, err
	}
	defer f.Close()
	b, err := io.ReadAll(io.LimitReader(f, limit+1))
	if err != nil || int64(len(b)) > limit {
		return nil, errors.New("capture read failed")
	}
	return b, nil
}

func public(dir string, expected common.Hash, extra bool, input io.Reader, output io.Writer) error {
	b, err := read(dir, "block.json", 12<<20)
	if err != nil {
		return err
	}
	var h types.Header
	var body struct {
		Hash         common.Hash
		Transactions types.Transactions
		Withdrawals  types.Withdrawals
		Uncles       []common.Hash
	}
	config := params.SepoliaChainConfig
	if json.Unmarshal(b, &h) != nil || json.Unmarshal(b, &body) != nil ||
		h.Number == nil || !h.Number.IsUint64() || h.Difficulty == nil || h.Difficulty.Sign() != 0 ||
		body.Hash != expected || h.Hash() != expected || h.BaseFee == nil || h.ExcessBlobGas == nil || h.BlobGasUsed == nil || !config.IsAmsterdam(h.Number, h.Time) || h.GasLimit > 500000000 ||
		h.ParentBeaconRoot == nil || h.WithdrawalsHash == nil || body.Withdrawals == nil ||
		len(body.Uncles) != 0 || h.UncleHash != types.EmptyUncleHash ||
		len(body.Transactions) == 0 || len(body.Transactions) > 4096 {
		return errors.New("unsupported block")
	}
	for _, tx := range body.Transactions {
		if tx == nil || tx.BlobTxSidecar() != nil || tx.ChainId().Cmp(config.ChainID) != 0 {
			return errors.New("unsupported transaction")
		}
	}
	for _, w := range body.Withdrawals {
		if w == nil {
			return errors.New("missing withdrawal")
		}
	}
	if types.DeriveSha(body.Transactions, trie.NewStackTrie(nil)) != h.TxHash ||
		types.DeriveSha(body.Withdrawals, trie.NewStackTrie(nil)) != *h.WithdrawalsHash {
		return errors.New("body mismatch")
	}
	b, err = read(dir, "witness.json", 64<<20)
	if err != nil {
		return err
	}
	var raw struct{ Headers, Codes, State []hexutil.Bytes }
	if json.Unmarshal(b, &raw) != nil || len(raw.Headers) == 0 || len(raw.Headers) > 256 {
		return errors.New("invalid witness")
	}
	// Optional additional nodes are addressed only by their own Keccak hashes.
	// They cannot replace either header, an authenticated root or a code hash.
	if extra {
		b, err = read(dir, "supplement.json", 16<<20)
		if err != nil {
			return err
		}
		var more material
		if strict(b, &more) != nil || !more.valid() {
			return errors.New("invalid supplement")
		}
		raw.Codes = append(raw.Codes, more.Codes...)
		raw.State = append(raw.State, more.State...)
	}
	ext := stateless.ExtWitness{Codes: raw.Codes, State: raw.State}
	for _, enc := range raw.Headers {
		var ancestor types.Header
		if rlp.DecodeBytes(enc, &ancestor) != nil || ancestor.Number == nil || !ancestor.Number.IsUint64() {
			return errors.New("invalid ancestor")
		}
		ext.Headers = append(ext.Headers, &ancestor)
	}
	var w stateless.Witness
	if err := w.FromExtWitness(&ext); err != nil {
		return err
	}
	child := &h
	for _, parent := range w.Headers {
		if child.ParentHash != parent.Hash() || child.Time <= parent.Time || child.Number.Sign() == 0 || child.Number.Uint64()-1 != parent.Number.Uint64() {
			return errors.New("unlinked ancestor")
		}
		child = parent
	}

	// Only content-addressed witness material and this execution enter the DB.
	mem := w.MakeHashDB()
	defer mem.Close()
	tree := triedb.NewDatabase(mem, triedb.HashDefaults)
	defer tree.Close()
	db := state.NewDatabase(tree, state.NewCodeDB(mem))
	s, err := state.New(w.Root(), db)
	if err != nil {
		return err
	}
	block := types.NewBlockWithHeader(&h).WithBody(types.Body{Transactions: body.Transactions, Withdrawals: body.Withdrawals})
	chain := history{w.Headers, beacon.New(ethash.NewFaker())}
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	result, err := core.NewStateProcessor(chain).Process(ctx, block, s, nil, nil, vm.Config{DisableParallelExecution: true}, nil, nil)
	if err != nil {
		return err
	}
	if err := core.NewBlockValidator(config, nil).ValidateState(block, s, result, false, nil); err != nil {
		return err
	}
	if err := s.Error(); err != nil {
		return err
	}
	root, err := s.Commit(config.Rules(h.Number, true, h.Time), h.Number.Uint64())
	if err != nil || root != h.Root {
		return errors.New("cannot commit replayed state")
	}
	return serve(db, map[common.Hash]*types.Header{h.ParentHash: w.Headers[0], expected: &h}, chain, input, output)
}

type material struct {
	State []hexutil.Bytes `json:"state"`
	Codes []hexutil.Bytes `json:"codes"`
}

func (m material) valid() bool {
	if len(m.State) > 65536 || len(m.Codes) > 1024 || len(m.State)+len(m.Codes) == 0 {
		return false
	}
	for _, node := range m.State {
		if len(node) == 0 || len(node) > 65536 {
			return false
		}
	}
	for _, code := range m.Codes {
		if len(code) == 0 || len(code) > 65536 {
			return false
		}
	}
	return true
}

// Only for synthetic local tests. These roots and hashes have no network authority.
// No pre-recorded getter return values or per-request proofs are accepted.
type fixturePoint struct {
	Hash      common.Hash    `json:"hash"`
	Root      common.Hash    `json:"stateRoot"`
	Number    hexutil.Uint64 `json:"number"`
	Timestamp hexutil.Uint64 `json:"timestamp"`
}

func (p fixturePoint) header() *types.Header {
	return &types.Header{Root: p.Root, Number: new(big.Int).SetUint64(uint64(p.Number)), Time: uint64(p.Timestamp),
		Difficulty: new(big.Int), BaseFee: big.NewInt(1), GasLimit: 30000000}
}

func fixture(dir string, input io.Reader, output io.Writer) error {
	b, err := read(dir, "fixture.json", 16<<20)
	if err != nil {
		return err
	}
	var data struct {
		Before fixturePoint `json:"before"`
		After  fixturePoint `json:"after"`
		material
	}
	if strict(b, &data) != nil || !data.valid() {
		return errors.New("invalid fixture")
	}
	a, c := data.Before, data.After
	if a.Hash == (common.Hash{}) || c.Hash == (common.Hash{}) || a.Hash == c.Hash ||
		a.Root == (common.Hash{}) || c.Root == (common.Hash{}) || c.Number == 0 || c.Number-1 != a.Number ||
		a.Timestamp == 0 || a.Timestamp > c.Timestamp { // Anvil can mine consecutive local blocks within a second.
		return errors.New("invalid fixture points")
	}
	w := stateless.Witness{State: make(map[string]struct{}), Codes: make(map[string]struct{})}
	for _, node := range data.State {
		w.State[string(node)] = struct{}{}
	}
	for _, code := range data.Codes {
		w.Codes[string(code)] = struct{}{}
	}
	mem := w.MakeHashDB()
	defer mem.Close()
	tree := triedb.NewDatabase(mem, triedb.HashDefaults)
	defer tree.Close()
	db := state.NewDatabase(tree, state.NewCodeDB(mem))
	before, after := a.header(), c.header()
	chain := history{[]*types.Header{before}, beacon.New(ethash.NewFaker())}
	return serve(db, map[common.Hash]*types.Header{a.Hash: before, c.Hash: after}, chain, input, output)
}

func strict(raw []byte, value any) error {
	d := json.NewDecoder(bytes.NewReader(raw))
	d.DisallowUnknownFields()
	if err := d.Decode(value); err != nil {
		return err
	}
	if d.Decode(&struct{}{}) != io.EOF {
		return errors.New("trailing input")
	}
	return nil
}

func getter(address common.Address, input []byte) bool {
	if address == params.BeaconRootsAddress {
		return len(input) == 32
	}
	if len(input) != 36 {
		return false
	}
	for _, name := range []string{"authority", "usernameOf", "credit", "stake", "directEarned", "stakingEarned"} {
		if bytes.Equal(input[:4], crypto.Keccak256([]byte(name + "(uint256)"))[:4]) {
			return true
		}
	}
	return false
}

func answer(db state.Database, views map[common.Hash]*types.Header, chain history, line []byte) (any, error) {
	bad := errors.New("invalid or unavailable query")
	var req, paramsRaw []json.RawMessage
	var method string
	if strict(line, &req) != nil || len(req) != 2 || strict(req[0], &method) != nil ||
		strict(req[1], &paramsRaw) != nil || len(paramsRaw) < 2 || len(paramsRaw) > 3 {
		return nil, bad
	}
	var at struct {
		BlockHash        common.Hash `json:"blockHash"`
		RequireCanonical bool        `json:"requireCanonical"`
	}
	if strict(paramsRaw[len(paramsRaw)-1], &at) != nil || !at.RequireCanonical {
		return nil, bad
	}
	h := views[at.BlockHash]
	if h == nil {
		return nil, bad
	}
	s, err := state.New(h.Root, db)
	if err != nil {
		return nil, err
	}
	var address common.Address
	var call struct {
		To   common.Address `json:"to"`
		Data hexutil.Bytes  `json:"data"`
	}
	if method == "eth_call" {
		if strict(paramsRaw[0], &call) != nil || !getter(call.To, call.Data) {
			return nil, bad
		}
		address = call.To
	} else if strict(paramsRaw[0], &address) != nil {
		return nil, bad
	}
	if address == (common.Address{}) {
		return nil, bad
	}
	if method == "eth_getProof" {
		var keys []common.Hash
		if len(paramsRaw) != 3 || strict(paramsRaw[1], &keys) != nil || len(keys) < 1 || len(keys) > 8 {
			return nil, bad
		}
		seen := make(map[common.Hash]bool)
		for _, key := range keys {
			if seen[key] {
				return nil, bad
			}
			seen[key] = true
		}
		return proofFor(db, s, h.Root, address, keys)
	}
	if len(paramsRaw) != 2 || (method != "eth_getCode" && method != "eth_call") {
		return nil, bad
	}
	code := s.GetCode(address)
	if len(code) == 0 || crypto.Keccak256Hash(code) != s.GetCodeHash(address) || s.Error() != nil {
		return nil, bad
	}
	if method == "eth_getCode" {
		return hexutil.Bytes(code), nil
	}
	// Use a fresh StateDB and static execution with no sender funds. Only
	// these getters are supported, not a general eth_call simulation.
	var zero common.Address
	cfg := chain.Config()
	block := core.NewEVMBlockContext(h, chain, &h.Coinbase)
	// Supported getters do not need ancestor lookup. Missing ancestry must
	// never be interpreted as an all-zero block hash.
	hashRead := false
	block.GetHash = func(uint64) common.Hash { hashRead = true; return common.Hash{} }
	rules := cfg.Rules(h.Number, true, h.Time)
	s.Prepare(rules, zero, h.Coinbase, &address, vm.ActivePrecompiles(rules), nil)
	evm := vm.NewEVM(block, s, cfg, vm.Config{})
	evm.SetTxContext(vm.TxContext{GasPrice: new(uint256.Int)})
	result, _, err := evm.StaticCall(zero, address, call.Data, vm.NewGasBudget(1000000, 0))
	if err != nil || hashRead || s.Error() != nil || len(result) == 0 || len(result) > 4096 {
		return nil, bad
	}
	return hexutil.Bytes(result), nil
}

// One [method,params] per line, issued by the local verifier. Abort on the
// first error. The parent must discard the entire transcript after any error.
func serve(db state.Database, views map[common.Hash]*types.Header, chain history, input io.Reader, output io.Writer) error {
	scanner := bufio.NewScanner(input)
	scanner.Buffer(make([]byte, 2048), 8192)
	encoder := json.NewEncoder(output)
	n := 0
	for scanner.Scan() {
		n++
		if n > 512 {
			return errors.New("too many requests")
		}
		result, err := answer(db, views, chain, scanner.Bytes())
		if err != nil {
			return err
		}
		if err := encoder.Encode(map[string]any{"result": result}); err != nil {
			return err
		}
	}
	if n == 0 {
		return errors.New("no reads")
	}
	return scanner.Err()
}

func run(args []string) error {
	if len(args) == 2 && args[0] == "--fixture" {
		return fixture(args[1], os.Stdin, os.Stdout)
	}
	var expected common.Hash
	if (len(args) != 2 && (len(args) != 3 || args[2] != "--supplement")) ||
		expected.UnmarshalText([]byte(args[1])) != nil || expected == (common.Hash{}) {
		return errors.New("usage")
	}
	return public(args[0], expected, len(args) == 3, os.Stdin, os.Stdout)
}

func main() {
	if run(os.Args[1:]) != nil {
		fmt.Fprintln(os.Stderr, "Incomplete offline witness evidence")
		os.Exit(1)
	}
}
