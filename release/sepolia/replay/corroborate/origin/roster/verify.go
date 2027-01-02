// Independent continuity veto for the Gloas fork on Sepolia.
// Verify the next roster directly against two previously held beacon
// states. No network, source name, archive lookup, signature or write API.
package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"github.com/ethereum/go-ethereum/beacon/merkle"
	"github.com/ethereum/go-ethereum/beacon/params"
	"github.com/ethereum/go-ethereum/beacon/types"
	"github.com/ethereum/go-ethereum/common"
	"io"
	"os"
)

type header struct {
	Beacon types.Header  `json:"beacon"`
	Parent common.Hash   `json:"execution_block_hash"`
	Proof  merkle.Values `json:"execution_branch"`
}

type prior struct {
	Slot    uint64
	Root    common.Hash
	Header  header
	Current *types.SerializedSyncCommittee
	Branch  merkle.Values
}

type check struct {
	Older, Newer prior
	Next         *types.SerializedSyncCommittee
	Period       uint64
}

func require(ok bool) {
	if !ok {
		panic("stop")
	}
}

func (p prior) verify(period uint64, next common.Hash) common.Hash {
	cfg := params.SepoliaLightConfig
	b := p.Header.Beacon
	require(p.Slot >= 353024*32 && p.Slot < 1<<30 && p.Slot%32 == 0)
	require(b.Hash() == p.Root && b.Slot == p.Slot && b.SyncPeriod() == period)
	require(p.Current != nil && len(p.Branch) == 11 && len(p.Header.Proof) == 11)
	current := p.Current.Root()
	seed := types.BootstrapData{Header: b, Committee: p.Current, CommitteeRoot: current, CommitteeBranch: p.Branch}
	require(seed.Validate(cfg) == nil)
	idx := params.StateIndexNextSyncCommittee(cfg.ForkNameAtSlot(b.Slot))
	require(idx == 2946 && p.Header.Parent != (common.Hash{}))
	require(merkle.VerifyProof(b.BodyRoot, 2856, p.Header.Proof, merkle.Value(p.Header.Parent)) == nil)
	// Current and next are adjacent, but not siblings. Construct the branch
	// for next from the proved parent execution hash and current branch.
	branch := append(merkle.Values(nil), p.Branch...)
	var pair [64]byte
	copy(pair[:32], p.Branch[0][:])
	copy(pair[32:], current[:])
	branch[0] = merkle.Value(p.Header.Parent)
	branch[1] = merkle.Value(sha256.Sum256(pair[:]))
	require(merkle.VerifyProof(b.StateRoot, idx, branch, merkle.Value(next)) == nil)
	return current
}

func main() {
	defer func() {
		if recover() != nil {
			fmt.Fprintln(os.Stderr, "INCOMPLETE. Check retained committee evidence.")
			os.Exit(1)
		}
	}()
	const limit = 1 << 20
	raw, err := io.ReadAll(io.LimitReader(os.Stdin, limit+1))
	require(err == nil && len(raw) <= limit)
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	var v check
	require(dec.Decode(&v) == nil && dec.Decode(new(any)) == io.EOF && v.Next != nil)
	require(v.Older.Slot < v.Newer.Slot && v.Older.Root != v.Newer.Root)
	next := v.Next.Root()
	one, two := v.Older.verify(v.Period, next), v.Newer.verify(v.Period, next)
	require(one == two && one != next)
	require(json.NewEncoder(os.Stdout).Encode([]common.Hash{one, next}) == nil)
}
