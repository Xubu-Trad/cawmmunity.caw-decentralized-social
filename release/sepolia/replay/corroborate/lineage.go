// Verify the history ring directly from RLP headers and trie nodes with Geth.
// The consensus mode also proves how that parent binds to signed finality.
package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/binary"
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

// Independent Gloas body and history bridge. The beacon pin comes from the
// separate committee verifier, never from a report saved with the packet.
const sepoliaGenesis uint64 = 1655733600
const bidParentGindex uint64 = 2856

type pin struct {
	Slot uint64
	Root common.Hash
}
type beaconHeader struct {
	Slot     uint64      `json:"slot,string"`
	Proposer uint64      `json:"proposer_index,string"`
	Parent   common.Hash `json:"parent_root"`
	State    common.Hash `json:"state_root"`
	Body     common.Hash `json:"body_root"`
}
type light struct {
	Beacon beaconHeader
	Parent common.Hash   `json:"execution_block_hash"`
	Branch []common.Hash `json:"execution_branch"`
}

func pair(a, b common.Hash) common.Hash {
	var t [64]byte
	copy(t[:32], a[:])
	copy(t[32:], b[:])
	return sha256.Sum256(t[:])
}
func uintNode(n uint64) (h common.Hash) {
	binary.LittleEndian.PutUint64(h[:], n)
	return
}
func (v light) binding() pin {
	b := v.Beacon
	need(b.Slot >= 353024*32 && b.Slot < 1<<30 && b.Slot%32 == 0)
	// parent_block_hash in the signed execution payload bid, *not* the
	// block hash of a payload produced in the same slot as this beacon.
	need(v.Parent != (common.Hash{}) && len(v.Branch) == 11)
	d, g := v.Parent, bidParentGindex
	for _, s := range v.Branch {
		if g&1 == 1 {
			d = pair(s, d)
		} else {
			d = pair(d, s)
		}
		g >>= 1
	}
	need(g == 1 && d == b.Body)
	z := common.Hash{}
	low := pair(pair(uintNode(b.Slot), uintNode(b.Proposer)), pair(b.Parent, b.State))
	high := pair(pair(b.Body, z), pair(z, z))
	return pin{b.Slot, pair(low, high)}
}

type proofItem struct {
	Key   common.Hash
	Value *hexutil.Big
	Proof []hexutil.Bytes
}
type historyProof struct {
	Address      common.Address
	AccountProof []hexutil.Bytes
	StorageProof []proofItem
	StorageHash  common.Hash
	CodeHash     common.Hash
}
type bridge struct {
	Schema      string
	Bootstrap   struct{ Data struct{ Header light } }
	Slot, Child uint64
	Targets     []uint64
	Headers     []json.RawMessage
	Proofs      []historyProof
}
type consensus struct {
	Prior, Signed pin
	Child         uint64
	Start, Tip    light
	Execution     json.RawMessage
	Link          bridge
	Carry         *bridge
}
type pathResult struct {
	Slot     uint64      `json:"slot"`
	Root     common.Hash `json:"root"`
	Parent   common.Hash `json:"parent"`
	Route    []uint64    `json:"route"`
	Neighbor common.Hash `json:"neighbor"`
}
type checks struct {
	Link         pathResult  `json:"link"`
	Carry        *pathResult `json:"carry"`
	SignedHeight uint64      `json:"signedHeight"`
	SignedParent common.Hash `json:"signedParent"`
}

func executionHeader(raw json.RawMessage, want common.Hash) types.Header {
	var h types.Header
	var id struct {
		Hash common.Hash
		Slot *hexutil.Uint64 `json:"slotNumber"`
	}
	need(len(raw) < 16384 && json.Unmarshal(raw, &h) == nil && json.Unmarshal(raw, &id) == nil)
	need(h.Number != nil && h.Number.IsUint64() && h.Number.Uint64() < 1<<40 && h.Number.Sign() > 0)
	need(id.Slot != nil && *id.Slot < 1<<30 && h.Time == sepoliaGenesis+12*uint64(*id.Slot))
	need(h.ParentBeaconRoot != nil && id.Hash == want && h.Hash() == want)
	return h
}
func (p historyProof) values(state common.Hash, first uint64, neighbor bool) (common.Hash, common.Hash) {
	need(p.Address == common.HexToAddress("0x0000f90827f1c53a10cb7a02335b175320002935"))
	need(p.CodeHash == common.HexToHash("0x6e49e66782037c0555897870e29fa5e552daf4719552131a0abce779daec0a5d"))
	s := storage(state, p.AccountProof)
	need(s == p.StorageHash)
	positions := []uint64{first}
	if neighbor {
		positions = append(positions, first+1)
	}
	need(len(p.StorageProof) == len(positions))
	var hashes [2]common.Hash
	for i, n := range positions {
		var key common.Hash
		binary.BigEndian.PutUint64(key[24:], n%interval)
		count := 0
		for _, v := range p.StorageProof {
			if v.Key != key {
				continue
			}
			count++
			got := read(s, n, v.Proof)
			need(v.Value != nil && v.Value.ToInt().Cmp(got.Big()) == 0)
			hashes[i] = got
		}
		need(count == 1)
	}
	return hashes[0], hashes[1]
}
func (r bridge) walk(ancestor pin, child uint64) pathResult {
	h := r.Bootstrap.Data.Header
	checkpoint := h.binding()
	need(r.Schema == "caw-sepolia-history/1" && r.Slot == ancestor.Slot && r.Child == child)
	need(r.Slot < checkpoint.Slot && child > 0 && child < 1<<40 && len(r.Targets) == 1 && r.Targets[0] == child+1)
	need(len(r.Headers) >= 2 && len(r.Headers) <= 5 && len(r.Proofs)+1 == len(r.Headers))
	out := pathResult{Slot: checkpoint.Slot, Root: checkpoint.Root, Parent: h.Parent}
	prev := sepoliaGenesis + 12*checkpoint.Slot
	want := h.Parent
	var height uint64
	for i, raw := range r.Headers {
		b := executionHeader(raw, want)
		n := b.Number.Uint64()
		need(n >= child && b.Time < prev)
		if i == 0 {
			need(n > child+1 && n-child <= 4*interval && b.Time+12 == prev)
		} else {
			need(n == height)
		}
		out.Route = append(out.Route, n)
		if n == child {
			need(i == len(r.Headers)-1 && b.Time == sepoliaGenesis+12*(ancestor.Slot+1))
			need(*b.ParentBeaconRoot == ancestor.Root && out.Neighbor != (common.Hash{}))
			return out
		}
		need(i < len(r.Proofs))
		height = child
		if n-child > interval {
			height = n - interval
		}
		neighbor := height == child && n > child+1
		next, adjacent := r.Proofs[i].values(b.Root, height, neighbor)
		if neighbor {
			out.Neighbor = adjacent
		}
		if height == child+1 {
			out.Neighbor = next
		}
		prev, want = b.Time, next
	}
	panic("missing ancestor")
}
func bind(v consensus) checks {
	need(v.Start.binding() == v.Prior && v.Tip.binding() == v.Signed)
	h := executionHeader(v.Execution, v.Tip.Parent)
	need(h.Time+12 == sepoliaGenesis+12*v.Signed.Slot)
	link := v.Link.walk(v.Prior, v.Child)
	out := checks{Link: link, SignedHeight: h.Number.Uint64(), SignedParent: v.Tip.Parent}
	if v.Carry == nil {
		need(link.Slot == v.Signed.Slot && link.Root == v.Signed.Root && link.Parent == v.Tip.Parent)
		need(link.Route[0] == out.SignedHeight)
	} else {
		carry := v.Carry.walk(pin{link.Slot, link.Root}, link.Route[0]+2)
		need(carry.Slot == v.Signed.Slot && carry.Root == v.Signed.Root && carry.Parent == v.Tip.Parent)
		need(carry.Route[0] == out.SignedHeight)
		out.Carry = &carry
	}
	return out
}

func main() {
	defer func() {
		if recover() != nil {
			fmt.Fprintln(os.Stderr, "INCOMPLETE. Check execution parent, history paths and headers.")
			os.Exit(1)
		}
	}()
	const limit = 3 << 20
	b, err := io.ReadAll(io.LimitReader(os.Stdin, limit+1))
	need(err == nil && len(b) <= limit)
	dec := json.NewDecoder(bytes.NewReader(b))
	if len(os.Args) == 2 && os.Args[1] == "--consensus" {
		var v consensus
		need(dec.Decode(&v) == nil && dec.Decode(new(any)) == io.EOF)
		need(json.NewEncoder(os.Stdout).Encode(bind(v)) == nil)
		return
	}
	need(len(os.Args) == 1 && len(b) <= 2<<20)
	dec.DisallowUnknownFields()
	var input evidence
	need(dec.Decode(&input) == nil && dec.Decode(new(any)) == io.EOF)
	result := verify(input)
	need(json.NewEncoder(os.Stdout).Encode(result) == nil)
}
