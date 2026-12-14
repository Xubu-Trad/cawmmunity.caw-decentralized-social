// Historical continuity only. The old embedded Geth checkpoint is not a
// replacement for the operator's recent weak-subjectivity checkpoint.
package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"time"

	"github.com/ethereum/go-ethereum/beacon/merkle"
	"github.com/ethereum/go-ethereum/beacon/params"
	"github.com/ethereum/go-ethereum/beacon/types"
	"github.com/ethereum/go-ethereum/common"
)

type header struct {
	Beacon types.Header `json:"beacon"`
}
type bootstrap struct {
	Header    header                         `json:"header"`
	Committee *types.SerializedSyncCommittee `json:"current_sync_committee"`
	Branch    merkle.Values                  `json:"current_sync_committee_branch"`
}
type step struct {
	Attested  header                         `json:"attested_header"`
	Finalized header                         `json:"finalized_header"`
	Proof     merkle.Values                  `json:"finality_branch"`
	Sig       types.SyncAggregate            `json:"sync_aggregate"`
	Slot      uint64                         `json:"signature_slot,string"`
	Next      *types.SerializedSyncCommittee `json:"next_sync_committee"`
	Branch    merkle.Values                  `json:"next_sync_committee_branch"`
}
type result struct {
	Source, Beacon                           common.Hash
	Start, Slot, SignatureSlot               uint64
	Rotations, MinParticipants, Participants int
}

func run(input io.Reader) (result, error) {
	var out result
	cfg := params.SepoliaLightConfig
	bad := errors.New("incomplete committee evidence")
	dec := json.NewDecoder(io.LimitReader(input, 32<<20))
	var initial bootstrap
	if err := dec.Decode(&initial); err != nil || initial.Committee == nil {
		return out, bad
	}
	base := initial.Header.Beacon
	if base.Hash() != cfg.Checkpoint {
		return out, bad
	}
	seed := types.BootstrapData{Header: base, Committee: initial.Committee, CommitteeRoot: initial.Committee.Root(), CommitteeBranch: initial.Branch}
	if err := seed.Validate(cfg); err != nil {
		return out, err
	}
	out.Start = base.Slot
	out.Source = cfg.Checkpoint
	out.MinParticipants = 512
	keys := initial.Committee
	nowSlot := uint64(time.Now().Unix()-1655733600) / 12
	for period := base.SyncPeriod(); period <= base.SyncPeriod()+400; period++ {
		var s step
		if err := dec.Decode(&s); err != nil {
			return out, bad
		}
		att, fin := s.Attested.Beacon, s.Finalized.Beacon
		if fin.Slot > att.Slot || att.Slot >= s.Slot || s.Slot > nowSlot || types.SyncPeriod(s.Slot) != period ||
			att.SyncPeriod() != period || fin.SyncPeriod() != period {
			return out, bad
		}
		votes := s.Sig.SignerCount()
		if votes < 342 {
			return out, bad
		}
		if votes < out.MinParticipants {
			out.MinParticipants = votes
		}
		fork := cfg.ForkNameAtSlot(att.Slot)
		if err := merkle.VerifyProof(att.StateRoot, params.StateIndexFinalBlock(fork), s.Proof, merkle.Value(fin.Hash())); err != nil {
			return out, err
		}
		root, err := cfg.Forks.SigningRoot((s.Slot-1)/32, att.Hash())
		if err != nil {
			return out, err
		}
		committee, err := keys.Deserialize()
		if err != nil || !committee.VerifySignature(root, &s.Sig) {
			return out, bad
		}
		// The first signed update may predate the bootstrap within the same
		// period. Only use it to prove the next keys, never as an accepted tip.
		if s.Next == nil {
			if len(s.Branch) != 0 || fin.Slot <= base.Slot || fin.Slot%32 != 0 || dec.Decode(new(any)) != io.EOF {
				return out, bad
			}
			out.Beacon = fin.Hash()
			out.Slot = fin.Slot
			out.SignatureSlot = s.Slot
			out.Participants = votes
			return out, nil
		}
		if err := merkle.VerifyProof(att.StateRoot, params.StateIndexNextSyncCommittee(fork), s.Branch, merkle.Value(s.Next.Root())); err != nil {
			return out, err
		}
		keys = s.Next
		out.Rotations++
	}
	return out, bad
}
func main() {
	report, err := run(os.Stdin)
	if err != nil {
		fmt.Fprintln(os.Stderr, "Incomplete Sepolia committee chain")
		os.Exit(1)
	}
	if json.NewEncoder(os.Stdout).Encode(report) != nil {
		os.Exit(1)
	}
}
