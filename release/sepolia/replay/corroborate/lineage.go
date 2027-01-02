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
	"math/big"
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

var blockStore = common.HexToAddress("0x0000f90827f1c53a10cb7a02335b175320002935")
var blockCode = common.HexToHash("0x6e49e66782037c0555897870e29fa5e552daf4719552131a0abce779daec0a5d")
var rootsStore = common.HexToAddress("0x000f3df6d732807ef1319fb7b8bb8522d0beac02")
var rootsCode = common.HexToHash("0xf57acd40259872606d76197ef052f3d35588dadf919ee1f0e3cb9b62d3f4b02c")

func storage(root common.Hash, nodes []hexutil.Bytes) common.Hash {
	return storageAt(root, nodes, blockStore, blockCode)
}
func storageAt(root common.Hash, nodes []hexutil.Bytes, address common.Address, expected common.Hash) common.Hash {
	var account types.StateAccount
	need(rlp.DecodeBytes(leaf(root, address[:], nodes), &account) == nil)
	need(bytes.Equal(account.CodeHash, expected[:]))
	return account.Root
}
func read(root common.Hash, n uint64, proof []hexutil.Bytes) common.Hash {
	return wordAt(root, n%interval, proof)
}
func wordAt(root common.Hash, slot uint64, proof []hexutil.Bytes) common.Hash {
	var k common.Hash
	binary.BigEndian.PutUint64(k[24:], slot)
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
	return pin{b.Slot, b.root()}
}
func (b beaconHeader) root() common.Hash {
	z := common.Hash{}
	low := pair(pair(uintNode(b.Slot), uintNode(b.Proposer)), pair(b.Parent, b.State))
	high := pair(pair(b.Body, z), pair(z, z))
	return pair(low, high)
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
	positions := []uint64{first % interval}
	if neighbor {
		positions = append(positions, (first+1)%interval)
	}
	v := p.words(state, blockStore, blockCode, positions...)
	return v[0], v[1]
}
func (p historyProof) words(state common.Hash, address common.Address, code common.Hash, positions ...uint64) [2]common.Hash {
	need(p.Address == address && p.CodeHash == code)
	s := storageAt(state, p.AccountProof, address, code)
	need(s == p.StorageHash && len(positions) > 0 && len(positions) <= 2 && len(p.StorageProof) == len(positions))
	var hashes [2]common.Hash
	for i, n := range positions {
		var key common.Hash
		binary.BigEndian.PutUint64(key[24:], n)
		count := 0
		for _, v := range p.StorageProof {
			if v.Key != key {
				continue
			}
			count++
			got := wordAt(s, n, v.Proof)
			need(v.Value != nil && v.Value.ToInt().Cmp(got.Big()) == 0)
			hashes[i] = got
		}
		need(count == 1)
	}
	return hashes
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

// Verify two providers against both predeploys at one execution state.
// The earlier signed slot, root, current parent hash and current checkpoint
// come from the committee and ancestry checks, outside these responses.
type sample struct {
	Older         pin
	Checkpoint    uint64
	Parent        common.Hash
	Head, Earlier json.RawMessage
	Sources       []struct {
		Provider      string
		Blocks, Roots historyProof
	}
}
type resultPair struct {
	Height    uint64      `json:"height"`
	StateRoot common.Hash `json:"stateRoot"`
	Child     uint64      `json:"child"`
	ChildHash common.Hash `json:"childHash"`
	Timestamp uint64      `json:"timestamp"`
	Beacon    common.Hash `json:"beacon"`
}

func checkSample(in sample, second string) resultPair {
	old := in.Older.Slot
	need(old >= 353024*32 && old < 1<<30 && old%32 == 0 && in.Checkpoint%32 == 0)
	need(in.Checkpoint > old+1 && in.Checkpoint-old <= interval)
	need(len(in.Sources) == 2 && in.Sources[0].Provider == "publicnode" && in.Sources[1].Provider == second)
	current := executionHeader(in.Head, in.Parent)
	need(current.Time+12 == sepoliaGenesis+12*in.Checkpoint)
	var id struct{ Hash common.Hash }
	need(json.Unmarshal(in.Earlier, &id) == nil)
	before := executionHeader(in.Earlier, id.Hash)
	n, k := current.Number.Uint64(), before.Number.Uint64()
	need(n > k && n-k <= interval)
	t := sepoliaGenesis + 12*(old+1)
	need(before.Time == t && *before.ParentBeaconRoot == in.Older.Root)
	var when common.Hash
	binary.BigEndian.PutUint64(when[24:], t)
	for _, pair := range in.Sources {
		bh := pair.Blocks.words(current.Root, blockStore, blockCode, k%interval)
		roots := pair.Roots.words(current.Root, rootsStore, rootsCode, t%interval, t%interval+interval)
		need(bh[0] == id.Hash && roots[0] == when && roots[1] == in.Older.Root)
	}
	return resultPair{n, current.Root, k, id.Hash, t, in.Older.Root}
}

// Historical epoch boundaries are resolved below finalized state, never
// promoted to independent external pins, committee votes or new state tips.
type boundarySample struct {
	State                    common.Hash
	Checkpoint, Boundary, At uint64
	Before, After            beaconHeader
	Sources                  []struct {
		Provider string
		Roots    historyProof
	}
}
type boundaryResult struct {
	Slot     uint64      `json:"slot"`
	Root     common.Hash `json:"root"`
	Next     uint64      `json:"next"`
	NextRoot common.Hash `json:"nextRoot"`
}

func checkBoundary(in boundarySample) boundaryResult {
	b, next, after := in.Boundary, in.After, in.At
	need(b >= 353024*32 && b < 1<<30 && b%32 == 0)
	need(in.Checkpoint > b && in.Checkpoint <= b+interval && in.Checkpoint%32 == 0)
	need(after < in.Checkpoint && after > b+1 && after <= b+16)
	need(in.Before.Slot <= b && b-in.Before.Slot <= 8 && in.Before.Slot >= 353024*32)
	need(next.Slot > b && next.Slot <= b+8 && next.Slot < after && after-next.Slot <= 8)
	need(in.State != (common.Hash{}) && in.Before.root() == next.Parent)
	need(len(in.Sources) == 2 && in.Sources[0].Provider == "publicnode" && in.Sources[1].Provider == "panda")
	t := sepoliaGenesis + 12*after
	var stamp common.Hash
	binary.BigEndian.PutUint64(stamp[24:], t)
	for _, source := range in.Sources {
		pair := source.Roots.words(in.State, rootsStore, rootsCode, t%interval, t%interval+interval)
		need(pair[0] == stamp && pair[1] == next.root())
	}
	return boundaryResult{in.Before.Slot, in.Before.root(), next.Slot, next.root()}
}

// Re-derive the path by height from the verified parent. Neither a list
// of expected block hashes nor the projected addresses come from a provider.
type pilotCheck struct {
	Parent   common.Hash
	Slot     uint64
	Height   uint64
	Headers  []json.RawMessage
	History  []historyProof
	Accounts []struct {
		Address      common.Address
		AccountProof []hexutil.Bytes
		StorageProof []proofItem
	}
}
type pilotResult struct {
	Route                []uint64
	BlockHash, StateRoot common.Hash
	Timestamp, Nonce     uint64
	Targets              []common.Address
}

// The Go account reader in pilot/account.go also verifies absence for
// each target. This path independently derives which targets to check.
func checkPilot(in pilotCheck) pilotResult {
	need(in.Slot == 11833600 && (in.Height == 12342872 || in.Height == 12373674))
	return pilotFrom(in, 12373674)
}

// This separate mode accepts only the last verified point or the prior
// seventh point of the same bounded continuation. The caller constructs
// Start, Slot and Parent from fresh in-process verification of the lineage.
func checkContinuation(in pilotCheck, start uint64) pilotResult {
	need(in.Slot > 11833600 && in.Slot <= 11833600+4*interval && in.Slot%32 == 0)
	need(start > 12373674 && start <= 12373674+4*interval)
	need(in.Height == 12373674 || in.Height == start)
	return pilotFrom(in, start)
}

func pilotFrom(in pilotCheck, start uint64) pilotResult {
	var out pilotResult
	need(len(in.History) <= 4 && len(in.Headers) == len(in.History)+1 && len(in.Accounts) == 4)
	n, expected, before := start, in.Parent, sepoliaGenesis+12*in.Slot
	for i, raw := range in.Headers {
		h := executionHeader(raw, expected)
		need(h.Number.Uint64() == n && h.Time < before && (i > 0 || h.Time+12 == before))
		out.Route = append(out.Route, n)
		if n == in.Height {
			need(i == len(in.History))
			out.BlockHash, out.StateRoot, out.Timestamp = expected, h.Root, h.Time
			break
		}
		need(i < len(in.History) && n > in.Height)
		next := n - interval
		if next < in.Height {
			next = in.Height
		}
		expected, _ = in.History[i].values(h.Root, next, false)
		need(expected != (common.Hash{}))
		n, before = next, h.Time
	}
	need(n == in.Height && out.StateRoot != (common.Hash{}))
	owner := common.HexToAddress("0x96a410ea1f13b954a8657ae9fe32c4eb8d6a7cd0")
	need(in.Accounts[0].Address == owner)
	var state types.StateAccount
	need(rlp.DecodeBytes(leaf(out.StateRoot, owner[:], in.Accounts[0].AccountProof), &state) == nil)
	need(state.Nonce <= 4294967292)
	out.Nonce = state.Nonce
	for i, record := range in.Accounts {
		need(len(record.StorageProof) == 0 && len(record.AccountProof) > 0)
		if i == 0 {
			continue
		}
		to := crypto.CreateAddress(owner, state.Nonce+uint64(i-1))
		need(record.Address == to)
		out.Targets = append(out.Targets, to)
	}
	return out
}

// Compare three previously held values directly at a later state. Rebuild
// slot indices and timestamps here rather than accepting them from JavaScript.
type heldWindow struct {
	Parent common.Hash
	Head   json.RawMessage
	Peer   struct {
		Network, Slot, Finalized, Height uint64
		Root, SignedRoot, Hash           common.Hash
	}
	Sources []struct {
		Provider      string
		Blocks, Roots historyProof
	}
}

func checkHeld(in heldWindow) map[string]any {
	return checkArchive(in, false, false)
}

// The retained-window command keeps its original provider policy and four
// beacon words. An advance additionally proves the timestamp and root of
// the next starting point from both inputs, selected by the header time.
func checkArchive(in heldWindow, advance, local bool) map[string]any {
	p := in.Peer
	need(p.Network == 11155111 && p.Slot >= 353024*32 && p.Slot < 1<<30 && p.Slot%32 == 0 && p.Finalized == p.Slot+64)
	need(p.Root != (common.Hash{}) && p.SignedRoot != (common.Hash{}) && p.Hash != (common.Hash{}) && p.Root != p.SignedRoot)
	h := executionHeader(in.Head, in.Parent)
	n := h.Number.Uint64()
	tip := (h.Time-sepoliaGenesis)/12 + 1
	need(tip%32 == 0 && tip > p.Finalized+1 && tip-p.Slot <= interval && p.Height > 0 && n > p.Height && n-p.Height <= interval)
	first, second := "publicnode", "tenderly"
	if local {
		need(advance)
		first, second = "holder-a", "holder-b"
	}
	need(len(in.Sources) == 2 && in.Sources[0].Provider == first && in.Sources[1].Provider == second)
	slots := []uint64{p.Slot, p.Finalized}
	wanted := []common.Hash{p.Root, p.SignedRoot}
	if advance {
		need(tip > p.Finalized+64)
		slots = append(slots, tip-64)
	}
	for i, r := range in.Sources {
		bh := r.Blocks.words(h.Root, blockStore, blockCode, p.Height%interval)
		need(bh[0] == p.Hash && len(r.Roots.StorageProof) == 2*len(slots))
		for j, slot := range slots {
			at := sepoliaGenesis + 12*(slot+1)
			k := at % interval
			path := r.Roots
			path.StorageProof = nil
			for _, proof := range r.Roots.StorageProof {
				if proof.Key == common.BigToHash(new(big.Int).SetUint64(k)) || proof.Key == common.BigToHash(new(big.Int).SetUint64(k+interval)) {
					path.StorageProof = append(path.StorageProof, proof)
				}
			}
			result := path.words(h.Root, rootsStore, rootsCode, k, k+interval)
			if advance && i == 0 && j == 2 {
				need(result[1] != (common.Hash{}) && result[1] != p.Root && result[1] != p.SignedRoot)
				wanted = append(wanted, result[1])
			}
			need(result[0] == common.BigToHash(new(big.Int).SetUint64(at)) && result[1] == wanted[j])
		}
	}
	report := map[string]any{"slot": tip, "header": in.Parent, "height": n, "stateRoot": h.Root,
		"timestampWords": len(slots), "verifiedRoots": len(slots) + 1}
	if advance {
		report["nextSlot"], report["nextRoot"] = tip-64, wanted[2]
	}
	return report
}

// Check all four EIP-4788 entries from the signed execution state.
// This is a second reading of the same packet, never an outside observation.
type epochHistory struct {
	Signed    pin
	Tip       light
	Previous  beaconHeader
	Execution json.RawMessage
	Proof     epochProof
}

type epochProof struct {
	historyProof
	Balance *hexutil.Big
	Nonce   *hexutil.Uint64
}

type epochRow struct {
	Slot uint64      `json:"slot"`
	Root common.Hash `json:"root"`
}

func (in epochHistory) header() types.Header {
	need(in.Tip.binding() == in.Signed)
	tip, parent := in.Signed.Slot, in.Previous
	need(parent.Slot < tip && tip-parent.Slot <= 2 && parent.Slot >= 353024*32)
	need(parent.root() == in.Tip.Beacon.Parent && parent.Parent != (common.Hash{}))
	h := executionHeader(in.Execution, in.Tip.Parent)
	need(h.Time == sepoliaGenesis+12*parent.Slot)
	need(h.ParentBeaconRoot != nil && *h.ParentBeaconRoot == parent.Parent)

	return h
}

func (in epochHistory) check() []epochRow {
	return in.Proof.rows(in.header(), in.Signed.Slot)
}

// Paired execution history under a later, already verified finalized hash.
// Derived from the public block heights. No selected name or receipt input.
type observedExecution struct {
	FinalHash common.Hash
	Final     json.RawMessage
	Earlier   json.RawMessage
	Next      json.RawMessage
	Height    uint64
	Proof     epochProof
}

func (in observedExecution) check() []common.Hash {
	tip := executionHeader(in.Final, in.FinalHash)
	last, n := tip.Number.Uint64(), in.Height
	need(n > 0 && n < last && last-n > 1 && last-n <= interval)
	p := in.Proof
	stack := p.historyProof.words(tip.Root, blockStore, blockCode, n%interval, (n+1)%interval)
	var a types.StateAccount
	need(rlp.DecodeBytes(leaf(tip.Root, blockStore[:], p.AccountProof), &a) == nil)
	need(p.Nonce != nil && a.Nonce == uint64(*p.Nonce))
	need(p.Balance != nil && a.Balance != nil && a.Balance.ToBig().Cmp(p.Balance.ToInt()) == 0)
	earlier := executionHeader(in.Earlier, stack[0])
	next := executionHeader(in.Next, stack[1])
	need(earlier.Number.Uint64() == n && next.Number.Uint64() == n+1)
	need(earlier.Time < next.Time && next.Time < tip.Time && next.ParentHash == stack[0])
	return stack[:]
}

// Derive the lookup positions from the execution header alone. This
// entry point has no field for a beacon root, bootstrap or committee.
// The caller must already have authenticated a finalized execution hash.
type executionRows struct {
	Hash      common.Hash
	Height    uint64
	Execution json.RawMessage
	Proof     epochProof
}

func (in executionRows) check() []epochRow {
	need(in.Hash != (common.Hash{}))
	h := executionHeader(in.Execution, in.Hash)
	need(h.Number.Uint64() == in.Height)
	slot := (h.Time - sepoliaGenesis) / 12
	need(slot >= 353024*32)
	// Gloas commits to the previous payload. Only the two distances
	// supported by the signed parent reader can be considered here.
	tip := (slot/32 + 1) * 32
	need(tip-slot == 1 || tip-slot == 2)
	return in.Proof.rows(h, tip)
}

func (p epochProof) values(h types.Header) map[uint64]common.Hash {
	need(p.Address == rootsStore && p.CodeHash == rootsCode && len(p.StorageProof) == 8)
	var account types.StateAccount
	need(rlp.DecodeBytes(leaf(h.Root, rootsStore[:], p.AccountProof), &account) == nil)
	need(account.Root == p.StorageHash && bytes.Equal(account.CodeHash, rootsCode[:]))
	need(p.Nonce != nil && account.Nonce == uint64(*p.Nonce))
	need(p.Balance != nil && account.Balance != nil && account.Balance.ToBig().Cmp(p.Balance.ToInt()) == 0)

	values := make(map[uint64]common.Hash)
	for _, item := range p.StorageProof {
		key := item.Key.Big()
		need(key.IsUint64() && key.Uint64() < 2*interval)
		n := key.Uint64()
		_, duplicate := values[n]
		need(!duplicate && item.Value != nil)
		got := wordAt(account.Root, n, item.Proof)
		need(got.Big().Cmp(item.Value.ToInt()) == 0)
		values[n] = got
	}

	return values
}

func (p epochProof) rows(h types.Header, tip uint64) []epochRow {
	values := p.values(h)
	seen := make(map[common.Hash]bool)
	rows := make([]epochRow, 0, 4)
	for back := uint64(32); back <= 128; back += 32 {
		slot := tip - back
		ts := sepoliaGenesis + 12*(slot+1)
		i := ts % interval
		v := values[i].Big()
		need(v.IsUint64() && v.Uint64() == ts)
		root := values[i+interval]
		need(root != (common.Hash{}) && !seen[root])
		seen[root] = true
		rows = append(rows, epochRow{slot, root})
	}
	return rows
}

// The public history reader never receives the privately held point.
// Derive the same 32 lookups from the supplied signed tip on every run.
// A stale timestamp is a gap. Never return the older value as a match.
type epochRange struct {
	First epochHistory
	Pages []epochProof
}

type lookup struct {
	Slot uint64       `json:"slot"`
	Root *common.Hash `json:"root"`
}

func (in epochRange) check() []lookup {
	need(len(in.Pages) == 7)
	h := in.First.header()
	tip := in.First.Signed.Slot
	rows := make([]lookup, 0, 32)
	seen := make(map[common.Hash]bool)
	for _, page := range append([]epochProof{in.First.Proof}, in.Pages...) {
		values := page.values(h)
		for j := 0; j < 4; j++ {
			tip -= 32
			ts := sepoliaGenesis + (tip+1)*12
			i := ts % interval
			v, tPresent := values[i]
			r, rPresent := values[i+interval]
			need(tPresent && rPresent && r != (common.Hash{}))
			t := v.Big()
			need(t.IsUint64() && t.Uint64() >= sepoliaGenesis && t.Uint64() <= ts)
			need((ts-t.Uint64())%(12*interval) == 0)
			row := lookup{Slot: tip}
			if t.Uint64() == ts {
				need(!seen[r])
				seen[r] = true
				row.Root = &r
			}
			rows = append(rows, row)
		}
	}
	return rows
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
	if len(os.Args) == 2 && os.Args[1] == "--epoch-range" {
		var in epochRange
		dec.DisallowUnknownFields()
		need(dec.Decode(&in) == nil && dec.Decode(new(any)) == io.EOF)
		need(json.NewEncoder(os.Stdout).Encode(in.check()) == nil)
		return
	}
	if len(os.Args) == 2 && os.Args[1] == "--observed-execution" {
		var in observedExecution
		dec.DisallowUnknownFields()
		need(dec.Decode(&in) == nil && dec.Decode(new(any)) == io.EOF)
		need(json.NewEncoder(os.Stdout).Encode(in.check()) == nil)
		return
	}
	if len(os.Args) == 2 && os.Args[1] == "--execution-parents" {
		var in executionRows
		dec.DisallowUnknownFields()
		need(dec.Decode(&in) == nil && dec.Decode(new(any)) == io.EOF)
		need(json.NewEncoder(os.Stdout).Encode(in.check()) == nil)
		return
	}
	if len(os.Args) == 2 && os.Args[1] == "--checkpoint-history" {
		var in epochHistory
		dec.DisallowUnknownFields()
		need(dec.Decode(&in) == nil && dec.Decode(new(any)) == io.EOF)
		need(json.NewEncoder(os.Stdout).Encode(in.check()) == nil)
		return
	}
	if len(os.Args) == 2 && (os.Args[1] == "--advance-local" || os.Args[1] == "--advance-control") {
		var in heldWindow
		need(dec.Decode(&in) == nil && dec.Decode(new(any)) == io.EOF)
		need(json.NewEncoder(os.Stdout).Encode(checkArchive(in, true, os.Args[1] == "--advance-local")) == nil)
		return
	}
	if len(os.Args) == 2 && os.Args[1] == "--linked-execution" {
		// Use the immediate beacon parent committed by signed finality.
		// A different elapsed time alone is never permission to skip a slot.
		var in struct {
			Signed    pin
			Tip       light
			Previous  beaconHeader
			Execution json.RawMessage
		}
		need(dec.Decode(&in) == nil && dec.Decode(new(any)) == io.EOF)
		need(in.Tip.binding() == in.Signed)
		tip, p := in.Signed.Slot, in.Previous
		need(p.Slot < tip && tip-p.Slot <= 2 && p.Slot >= 353024*32)
		need(p.root() == in.Tip.Beacon.Parent && p.Parent != (common.Hash{}))
		h := executionHeader(in.Execution, in.Tip.Parent)
		need(h.Time == sepoliaGenesis+12*p.Slot)
		need(h.ParentBeaconRoot != nil && *h.ParentBeaconRoot == p.Parent)
		need(json.NewEncoder(os.Stdout).Encode(map[string]any{
			"slot": tip, "parent": in.Tip.Parent, "number": h.Number.Uint64(), "stateRoot": h.Root,
			"previousRoot": p.root(), "previousSlot": p.Slot, "parentOfPrevious": p.Parent,
		}) == nil)
		return
	}
	if len(os.Args) == 2 && os.Args[1] == "--signed-execution" {
		var in struct {
			Signed    pin
			Tip       light
			Execution json.RawMessage
		}
		need(dec.Decode(&in) == nil && dec.Decode(new(any)) == io.EOF)
		need(in.Tip.binding() == in.Signed)
		h := executionHeader(in.Execution, in.Tip.Parent)
		need(h.Time+12 == sepoliaGenesis+12*in.Signed.Slot)
		need(json.NewEncoder(os.Stdout).Encode(map[string]any{"slot": in.Signed.Slot, "parent": in.Tip.Parent, "number": h.Number.Uint64(), "stateRoot": h.Root}) == nil)
		return
	}

	if len(os.Args) == 2 && os.Args[1] == "--held-window" {
		var in heldWindow
		need(dec.Decode(&in) == nil && dec.Decode(new(any)) == io.EOF)
		need(json.NewEncoder(os.Stdout).Encode(checkHeld(in)) == nil)
		return
	}

	if len(os.Args) == 2 && os.Args[1] == "--continued-pilot" {
		var in struct {
			Start uint64
			Input pilotCheck
		}
		need(dec.Decode(&in) == nil && dec.Decode(new(any)) == io.EOF)
		need(json.NewEncoder(os.Stdout).Encode(checkContinuation(in.Input, in.Start)) == nil)
		return
	}
	if len(os.Args) == 2 && os.Args[1] == "--pilot" {
		var in pilotCheck
		need(dec.Decode(&in) == nil && dec.Decode(new(any)) == io.EOF)
		need(json.NewEncoder(os.Stdout).Encode(checkPilot(in)) == nil)
		return
	}
	if len(os.Args) == 2 && os.Args[1] == "--boundary" {
		var sample boundarySample
		need(dec.Decode(&sample) == nil && dec.Decode(new(any)) == io.EOF)
		need(json.NewEncoder(os.Stdout).Encode(checkBoundary(sample)) == nil)
		return
	}
	if len(os.Args) == 2 && (os.Args[1] == "--window" || os.Args[1] == "--window-tenderly") {
		second := "panda"
		if os.Args[1] == "--window-tenderly" {
			second = "tenderly"
		}
		var v sample
		need(dec.Decode(&v) == nil && dec.Decode(new(any)) == io.EOF)
		need(json.NewEncoder(os.Stdout).Encode(checkSample(v, second)) == nil)
		return
	}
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
