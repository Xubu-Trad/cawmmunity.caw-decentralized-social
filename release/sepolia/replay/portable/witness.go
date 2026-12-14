// Offline EIP-4788 proof source for an already verified private snapshot.
// This is not a finality verifier. Check both proofs against the roots from
// the separate finalized block replay, never against roots from this tool.
package main

import (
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

func ring(db state.Database, root common.Hash, timestamp uint64) (*accountProof, error) {
	s, err := state.New(root, db)
	if err != nil {
		return nil, err
	}
	address := params.BeaconRootsAddress
	proof := &accountProof{
		Address:     address,
		CodeHash:    s.GetCodeHash(address),
		Nonce:       hexutil.Uint64(s.GetNonce(address)),
		Balance:     (*hexutil.Big)(s.GetBalance(address).ToBig()),
		StorageHash: s.GetStorageRoot(address),
	}
	if s.Error() != nil || proof.CodeHash != crypto.Keccak256Hash(params.BeaconRootsCode) {
		return nil, errors.New("missing beacon roots contract")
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
	i := timestamp % 8191
	for _, slot := range []uint64{i, i + 8191} {
		key := common.BigToHash(new(big.Int).SetUint64(slot))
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

func run(dir string) error {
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
		h.Hash() != body.Hash || !config.IsAmsterdam(h.Number, h.Time) || h.GasLimit > 500000000 ||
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
		if child.ParentHash != parent.Hash() || child.Number.Sign() == 0 || child.Number.Uint64()-1 != parent.Number.Uint64() {
			return errors.New("unlinked ancestor")
		}
		child = parent
	}

	// Only witness nodes and changes from this execution enter this memory DB.
	mem := w.MakeHashDB()
	defer mem.Close()
	tree := triedb.NewDatabase(mem, triedb.HashDefaults)
	defer tree.Close()
	db := state.NewDatabase(tree, state.NewCodeDB(mem))
	before, err := ring(db, w.Root(), h.Time)
	if err != nil {
		return err
	}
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
	after, err := ring(db, root, h.Time)
	if err != nil {
		return err
	}
	if after.StorageProof[0].Value.ToInt().Cmp(new(big.Int).SetUint64(h.Time)) != 0 ||
		after.StorageProof[1].Value.ToInt().Cmp(h.ParentBeaconRoot.Big()) != 0 {
		return errors.New("beacon ring mismatch")
	}
	return json.NewEncoder(os.Stdout).Encode([2]*accountProof{before, after})
}

func main() {
	if len(os.Args) != 2 || run(os.Args[1]) != nil {
		fmt.Fprintln(os.Stderr, "Incomplete EIP-4788 witness evidence")
		os.Exit(1)
	}
}
