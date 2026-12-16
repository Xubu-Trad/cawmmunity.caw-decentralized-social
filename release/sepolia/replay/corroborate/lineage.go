// Verify the history ring directly from RLP headers and trie nodes with Geth.
// Only the pinned execution parent and its slot enter the trusted boundary.
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/ethdb/memorydb"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
	"io"
	"os"
)

const interval uint64 = 8191

var heights = []uint64{12332194, 12332195, 12332196, 12332197, 12333043, 12333044, 12333045, 12333046, 12333074, 12333097}

type step struct {
	Header   hexutil.Bytes
	Accounts [][]hexutil.Bytes
	Paths    [][]hexutil.Bytes
}
type evidence struct {
	Start  uint64
	Hash   common.Hash
	Before uint64
	Route  []step
	Leaves []hexutil.Bytes
}
type row struct {
	Number uint64      `json:"number"`
	Hash   common.Hash `json:"hash"`
	State  common.Hash `json:"stateRoot"`
}
type answer struct {
	Route  []row `json:"route"`
	Leaves []row `json:"leaves"`
}

func need(ok bool) {
	if !ok {
		panic("invalid history")
	}
}
func leaf(root common.Hash, path []byte, proof []hexutil.Bytes) []byte {
	need(len(proof) > 0 && len(proof) <= 65)
	db := memorydb.New()
	for _, node := range proof {
		need(len(node) > 0 && len(node) <= 8192)
		key := crypto.Keccak256(node)
		exists, err := db.Has(key)
		need(err == nil && !exists && db.Put(key, node) == nil)
	}
	raw, err := trie.VerifyProof(root, crypto.Keccak256(path), db)
	need(err == nil && len(raw) > 0)
	return raw
}
func storage(root common.Hash, nodes []hexutil.Bytes) common.Hash {
	address := common.HexToAddress("0x0000f90827f1c53a10cb7a02335b175320002935")
	hash := common.HexToHash("0x6e49e66782037c0555897870e29fa5e552daf4719552131a0abce779daec0a5d")
	var account types.StateAccount
	need(rlp.DecodeBytes(leaf(root, address[:], nodes), &account) == nil)
	need(bytes.Equal(account.CodeHash, hash[:]))
	return account.Root
}
func read(root common.Hash, n uint64, proof []hexutil.Bytes) common.Hash {
	var k common.Hash
	k[30] = byte((n % interval) >> 8)
	k[31] = byte(n % interval)
	var b []byte
	need(rlp.DecodeBytes(leaf(root, k[:], proof), &b) == nil && len(b) > 0 && len(b) <= 32 && b[0] != 0)
	return common.BytesToHash(b)
}
func header(raw hexutil.Bytes, n uint64, hash common.Hash, t uint64) (row, uint64) {
	var b types.Header
	need(len(raw) < 4096 && rlp.DecodeBytes(raw, &b) == nil)
	need(b.Number != nil && b.Number.IsUint64() && b.Number.Uint64() == n && b.Time < t)
	need(b.Hash() == hash && crypto.Keccak256Hash(raw) == hash)
	return row{n, hash, b.Root}, b.Time
}
func verify(e evidence) answer {
	var out answer
	need(len(e.Route) >= 1 && len(e.Route) <= 4 && len(e.Leaves) == len(heights))
	lo, hi := heights[0], heights[len(heights)-1]
	n, d, t := e.Start, e.Hash, e.Before
	need(n > hi && n-lo <= 4*interval)
	for i, p := range e.Route {
		head, when := header(p.Header, n, d, t)
		need(i != 0 || when+12 == t)
		out.Route = append(out.Route, head)
		t = when
		if n-lo > interval {
			need(len(p.Accounts) == 1 && len(p.Paths) == 1)
			n -= interval
			if n <= hi {
				n = hi + 1
			}
			d = read(storage(head.State, p.Accounts[0]), n, p.Paths[0])
			continue
		}
		need(i == len(e.Route)-1 && len(p.Accounts) == (len(heights)+7)/8 && len(p.Paths) == len(heights))
		var store common.Hash
		for j, height := range heights {
			if j%8 == 0 {
				store = storage(head.State, p.Accounts[j/8])
			}
			digest := read(store, height, p.Paths[j])
			item, _ := header(e.Leaves[j], height, digest, t)
			out.Leaves = append(out.Leaves, item)
		}
		return out
	}
	panic("insufficient history")
}
func main() {
	defer func() {
		if recover() != nil {
			fmt.Fprintln(os.Stderr, "INCOMPLETE. Check execution parent, history paths and headers.")
			os.Exit(1)
		}
	}()
	const limit = 2 << 20
	b, err := io.ReadAll(io.LimitReader(os.Stdin, limit+1))
	need(err == nil && len(b) <= limit)
	dec := json.NewDecoder(bytes.NewReader(b))
	dec.DisallowUnknownFields()
	var input evidence
	need(dec.Decode(&input) == nil && dec.Decode(new(any)) == io.EOF)
	result := verify(input)
	need(json.NewEncoder(os.Stdout).Encode(result) == nil)
}
