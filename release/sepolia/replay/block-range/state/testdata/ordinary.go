// A loopback test archive for invented states only. No CAW ABI, usernames,
// role names, requests from a builder, balances file, RPC credentials or JS.
// The header server has only ordinary RPC blocks. A separate server can
// recompute trie paths from hashed storage entries for any requested slot.
package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net"
	"net/http"
	"os"
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
)

func require(ok bool) {
	if !ok {
		panic("invalid or unavailable example")
	}
}
func decode(b []byte, v any) { require(json.Unmarshal(b, v) == nil) }

type nodes map[common.Hash]hexutil.Bytes
type capture struct {
	db   nodes
	path []hexutil.Bytes
}

func (c *capture) Has(key []byte) (bool, error) {
	_, exists := c.db[common.BytesToHash(key)]
	return exists, nil
}
func (c *capture) Get(key []byte) ([]byte, error) {
	n, ok := c.db[common.BytesToHash(key)]
	if !ok {
		return nil, errors.New("unavailable")
	}
	c.path = append(c.path, n)
	return n, nil
}
func (db nodes) prove(root common.Hash, key []byte) ([]byte, []hexutil.Bytes) {
	if root == types.EmptyRootHash {
		return nil, []hexutil.Bytes{}
	}
	log := &capture{db: db}
	b, e := trie.VerifyProof(root, crypto.Keccak256(key), log)
	require(e == nil)
	return b, log.path
}

type server struct {
	allowTrialZero bool
	blocks         map[hexutil.Uint64]json.RawMessage
	hash, root     common.Hash
	db             nodes
}

func load() *server {
	var source struct {
		Blocks []json.RawMessage
		Header json.RawMessage
		Nodes  []hexutil.Bytes
		Tables [][][2]string
	}
	input, err := io.ReadAll(io.LimitReader(os.Stdin, (8<<20)+1))
	require(err == nil && len(input) > 0 && len(input) <= 8<<20)
	decode(input, &source)
	permit := len(os.Args) == 2 && os.Args[1] == "--local-zero-v1"
	require(len(os.Args) == 1 || permit)
	s := &server{blocks: make(map[hexutil.Uint64]json.RawMessage), allowTrialZero: permit}
	if len(source.Blocks) > 0 {
		require(len(source.Header) == 0 && len(source.Tables) == 0 && len(source.Nodes) == 0)
		for _, raw := range source.Blocks {
			var h types.Header
			var label struct{ Hash common.Hash }
			decode(raw, &h)
			decode(raw, &label)
			require(h.Hash() == label.Hash && h.Number.IsUint64())
			height := hexutil.Uint64(h.Number.Uint64())
			require(s.blocks[height] == nil)
			s.blocks[height] = raw
		}
		return s
	}
	var selected types.Header
	decode(source.Header, &selected)
	s.hash = selected.Hash()
	s.root = selected.Root
	s.db = nodes{}
	for _, b := range source.Nodes {
		s.db[crypto.Keccak256Hash(b)] = b
	}
	require(len(s.db[s.root]) != 0)
	// The rows are already indexed by Keccak(slot). Rebuild state paths
	// independently with the pinned client, with no proof answer supplied.
	for _, entries := range source.Tables {
		tree := trie.NewStackTrie(func(_ []byte, id common.Hash, b []byte) {
			s.db[id] = bytes.Clone(b)
		})
		var prior []byte
		for _, pair := range entries {
			k, err := hexutil.Decode(pair[0])
			require(err == nil && len(k) == 32 && bytes.Compare(prior, k) < 0)
			value, err := hexutil.DecodeBig(pair[1])
			require(err == nil && (value.Sign() > 0 || s.allowTrialZero))
			leaf, err := rlp.EncodeToBytes(value)
			require(err == nil)
			require(tree.Update(k, leaf) == nil)
			prior = k
		}
		tree.Hash()
	}
	return s
}

type obj map[string]any

func (s *server) proof(params []json.RawMessage) obj {
	require(len(params) == 3 && s.db != nil)
	var address common.Address
	var slots []common.Hash
	var block struct {
		BlockHash        common.Hash
		RequireCanonical bool
	}
	decode(params[0], &address)
	decode(params[1], &slots)
	decode(params[2], &block)
	require(block.RequireCanonical && s.hash == block.BlockHash && len(slots) > 0 && len(slots) <= 16)
	raw, accountPath := s.db.prove(s.root, address[:])
	var a types.StateAccount
	require(len(raw) > 0 && rlp.DecodeBytes(raw, &a) == nil)
	proofs := make([]obj, 0, len(slots))
	for _, slot := range slots {
		data, path := s.db.prove(a.Root, slot[:])
		value := new(big.Int)
		if data != nil {
			require(rlp.DecodeBytes(data, value) == nil && (value.Sign() > 0 || s.allowTrialZero))
		}
		proofs = append(proofs, obj{"key": slot, "value": hexutil.EncodeBig(value), "proof": path})
	}
	return obj{"address": address, "balance": hexutil.EncodeBig(a.Balance.ToBig()), "nonce": hexutil.Uint64(a.Nonce),
		"storageHash": a.Root, "codeHash": common.BytesToHash(a.CodeHash), "accountProof": accountPath, "storageProof": proofs}
}

func (s *server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	defer func() {
		if recover() != nil {
			http.Error(w, "unavailable", 400)
		}
	}()
	require(r.Method == http.MethodPost && r.URL.RequestURI() == "/" && r.Host == r.Context().Value(http.LocalAddrContextKey).(net.Addr).String() && r.Header.Get("Origin") == "")
	raw, e := io.ReadAll(io.LimitReader(r.Body, 4097))
	require(e == nil && len(raw) <= 4096)
	var q struct {
		JSONRPC, Method string
		ID              int
		Params          []json.RawMessage
	}
	decode(raw, &q)
	require(q.JSONRPC == "2.0" && q.ID > 0)
	var result any
	switch q.Method {
	case "eth_chainId":
		require(len(q.Params) == 0)
		result = "0xaa36a7"
	case "eth_getBlockByNumber":
		require(len(q.Params) == 2 && string(q.Params[1]) == "false")
		var n hexutil.Uint64
		decode(q.Params[0], &n)
		require(s.blocks[n] != nil)
		result = s.blocks[n]
	case "eth_getProof":
		result = s.proof(q.Params)
	default:
		panic("method")
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(obj{"jsonrpc": "2.0", "id": q.ID, "result": result})
}

func main() {
	s := load()
	ln, err := net.Listen("tcp4", "127.0.0.1:0")
	require(err == nil)
	fmt.Println("http://" + ln.Addr().String())
	service := http.Server{Handler: s, ReadHeaderTimeout: 3 * time.Second, ReadTimeout: 5 * time.Second, WriteTimeout: 6 * time.Second, IdleTimeout: 5 * time.Second, MaxHeaderBytes: 8192}
	require(service.Serve(ln) == nil)
}
