// Convert ordinary full JSON-RPC blocks into a Geth RLP stream. This is
// offline. Only the caller supplies the height, hash and proof targets.
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"math/big"
	"os"
	"sort"
	"strconv"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
)

func require(ok bool, label string) {
	if !ok {
		panic(label)
	}
}
func parse(data []byte, dst any) {
	require(json.Unmarshal(data, dst) == nil, "JSON data")
}
func quantity(raw string) uint64 {
	n, e := strconv.ParseUint(raw, 10, 48)
	require(e == nil && n > 0 && strconv.FormatUint(n, 10) == raw, "height")
	return n
}
func digest(raw string) (h common.Hash) {
	require(h.UnmarshalText([]byte(raw)) == nil && h != (common.Hash{}), "external commitment")
	return
}

var chainID = big.NewInt(11155111)

type body struct {
	Hash         common.Hash
	Transactions []json.RawMessage
	Uncles       []common.Hash
	Withdrawals  types.Withdrawals
}
type label struct {
	Hash, BlockHash               common.Hash
	From                          *common.Address
	BlockNumber, TransactionIndex *hexutil.Uint64
}

func asBlock(raw json.RawMessage, n uint64, want common.Hash) *types.Block {
	var b body
	var h types.Header
	parse(raw, &h)
	parse(raw, &b)
	require(h.Number != nil && h.Number.IsUint64() && h.Number.Uint64() == n, "height mismatch")
	require(h.Hash() == want && b.Hash == want, "header commitment")
	require(h.UncleHash == types.EmptyUncleHash && b.Uncles != nil && len(b.Uncles) == 0, "uncles")
	require(h.WithdrawalsHash != nil && b.Withdrawals != nil && len(b.Withdrawals) <= 16, "withdrawals")
	for _, v := range b.Withdrawals {
		require(v != nil, "empty withdrawal")
	}
	require(*h.WithdrawalsHash == types.DeriveSha(b.Withdrawals, trie.NewStackTrie(nil)), "withdrawal root")
	require(b.Transactions != nil && len(b.Transactions) <= 2048, "body")
	signer := types.LatestSignerForChainID(chainID)
	txs := make(types.Transactions, 0, len(b.Transactions))
	for i, item := range b.Transactions {
		var tx types.Transaction
		var tag label
		parse(item, &tx)
		parse(item, &tag)
		require(tag.BlockHash == want && tag.BlockNumber != nil && uint64(*tag.BlockNumber) == n && tag.TransactionIndex != nil && uint64(*tag.TransactionIndex) == uint64(i), "transaction position")
		require(tx.Hash() == tag.Hash && tx.BlobTxSidecar() == nil, "transaction commitment")
		require(!tx.Protected() || tx.ChainId().Cmp(chainID) == 0, "chain id")
		sender, err := types.Sender(signer, &tx)
		require(err == nil && tag.From != nil && sender == *tag.From, "origin")
		txs = append(txs, &tx)
	}
	require(types.DeriveSha(txs, trie.NewStackTrie(nil)) == h.TxHash, "transaction root")
	return types.NewBlockWithHeader(&h).WithBody(types.Body{Transactions: txs, Withdrawals: b.Withdrawals})
}

func blocks(data []byte, first, last uint64, tip common.Hash) []byte {
	require(last >= first && last-first < 4096, "range bounds")
	var input []json.RawMessage
	parse(data, &input)
	require(len(input) == int(last-first+1), "range length")
	out := make([]*types.Block, len(input))
	want := tip
	for i := len(input) - 1; i >= 0; i-- {
		b := asBlock(input[i], first+uint64(i), want)
		out[i] = b
		want = b.ParentHash()
	}
	var buf bytes.Buffer
	for _, b := range out {
		require(rlp.Encode(&buf, b) == nil, "block RLP")
	}
	return buf.Bytes()
}

type nodes struct {
	byHash map[common.Hash][]byte
	used   map[common.Hash]bool
}

func (db nodes) Get(k []byte) ([]byte, error) {
	if len(k) != 32 {
		return nil, fmt.Errorf("invalid trie path")
	}
	id := common.BytesToHash(k)
	item, ok := db.byHash[id]
	if !ok {
		return nil, fmt.Errorf("missing account node")
	}
	db.used[id] = true
	return item, nil
}
func (db nodes) Has(k []byte) (bool, error) {
	_, ok := db.byHash[common.BytesToHash(k)]
	return ok && len(k) == 32, nil
}

type proof struct {
	Address               common.Address
	Nonce                 *hexutil.Uint64
	Balance               *hexutil.Big
	StorageHash, CodeHash common.Hash
	StorageProof          []json.RawMessage
	AccountProof          []hexutil.Bytes
}

func state(data []byte, root common.Hash, addrs []string) []byte {
	var proofs []proof
	parse(data, &proofs)
	require(len(proofs) == len(addrs) && len(addrs) >= 1 && len(addrs) <= 16, "proof count")
	all := make(map[string]bool)
	var entries [][]byte
	seen := make(map[common.Address]bool)
	for i, p := range proofs {
		var address common.Address
		require(address.UnmarshalText([]byte(addrs[i])) == nil && address == p.Address && !seen[address], "proof target")
		seen[address] = true
		require(len(p.AccountProof) > 0 && len(p.AccountProof) <= 64 && p.StorageProof != nil && len(p.StorageProof) == 0, "account path")
		db := nodes{make(map[common.Hash][]byte), make(map[common.Hash]bool)}
		for _, blob := range p.AccountProof {
			k := crypto.Keccak256Hash(blob)
			require(len(blob) > 0 && len(blob) <= 8192 && db.byHash[k] == nil, "node size or duplicate")
			db.byHash[k] = blob
			if !all[string(blob)] {
				entries = append(entries, blob)
				all[string(blob)] = true
			}
		}
		leaf, err := trie.VerifyProof(root, crypto.Keccak256(address[:]), db)
		require(err == nil && len(leaf) > 0 && len(db.used) == len(db.byHash), "membership proof")
		var account types.StateAccount
		require(rlp.DecodeBytes(leaf, &account) == nil && p.Balance != nil && p.Nonce != nil, "account encoding")
		require(account.Balance.ToBig().Cmp(p.Balance.ToInt()) == 0 && account.Nonce == uint64(*p.Nonce), "account values")
		require(account.Root == p.StorageHash && bytes.Equal(account.CodeHash, p.CodeHash[:]), "state commitments")
	}
	sort.Slice(entries, func(i, j int) bool { return bytes.Compare(entries[i], entries[j]) < 0 })
	return bytes.Join(entries, nil)
}
func main() {
	defer func() {
		if r := recover(); r != nil {
			fmt.Fprintln(os.Stderr, "INCOMPLETE.", r)
			os.Exit(1)
		}
	}()
	args := os.Args[1:]
	require(len(args) >= 3, "arguments")
	data, e := io.ReadAll(io.LimitReader(os.Stdin, (16<<20)+1))
	require(e == nil && len(data) <= 16<<20, "archive bound")
	var output []byte
	switch args[0] {
	case "blocks":
		require(len(args) == 4, "block selectors")
		output = blocks(data, quantity(args[1]), quantity(args[2]), digest(args[3]))
	case "nodes":
		output = state(data, digest(args[1]), args[2:])
	default:
		panic("unsupported input")
	}
	n, err := os.Stdout.Write(output)
	require(err == nil && n == len(output), "output")
}
