// Historical continuity only. The old embedded Geth checkpoint is not a
// replacement for the operator's recent weak-subjectivity checkpoint.
package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"strconv"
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
	return validate(input, params.SepoliaLightConfig.Checkpoint, 0, 400)
}
func validate(input io.Reader, expected common.Hash, slot, max uint64) (result, error) {
	var out result
	cfg := params.SepoliaLightConfig
	bad := errors.New("incomplete committee evidence")
	dec := json.NewDecoder(io.LimitReader(input, 32<<20))
	var initial bootstrap
	if err := dec.Decode(&initial); err != nil || initial.Committee == nil {
		return out, bad
	}
	base := initial.Header.Beacon
	if base.Hash() != expected || (slot != 0 && base.Slot != slot) {
		return out, bad
	}
	seed := types.BootstrapData{Header: base, Committee: initial.Committee, CommitteeRoot: initial.Committee.Root(), CommitteeBranch: initial.Branch}
	if err := seed.Validate(cfg); err != nil {
		return out, err
	}
	out.Start = base.Slot
	out.Source = expected
	out.MinParticipants = 512
	keys := initial.Committee
	nowSlot := uint64(time.Now().Unix()-1655733600) / 12
	for period := base.SyncPeriod(); period <= base.SyncPeriod()+max; period++ {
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

// Cold comparisons must be explicitly requested. Preserve the configured
// checkpoint for the original historical reader. This mode only verifies
// signatures relative to a caller pin. The holder checks age and custody.
func caller(input io.Reader, args []string) (result, error) {
	if len(args) == 0 {
		return run(input)
	}
	bad := errors.New("expected separate anchor")
	// Never place the holder's root or slot on the OS command line. The
	// caller provides a bounded, two-line prefix ahead of the same proofs.
	if len(args) == 1 && (args[0] == "--stdin-root" || args[0] == "--stdin-span") {
		const max = (2 << 20) + 80
		data, err := io.ReadAll(io.LimitReader(input, max+1))
		if err != nil || len(data) > max {
			return result{}, bad
		}
		parts := bytes.SplitN(data, []byte{'\n'}, 3)
		if len(parts) != 3 || len(parts[0]) > 10 || len(parts[1]) != 66 || len(parts[2]) == 0 || len(parts[2]) > 2<<20 {
			return result{}, bad
		}
		mode := "--held-root"
		if args[0] == "--stdin-span" {
			mode = "--held-span"
		}
		args = []string{mode, string(parts[0]), string(parts[1])}
		input = bytes.NewReader(parts[2])
	}
	if len(args) != 3 || (args[0] != "--held-root" && args[0] != "--held-span") {
		return result{}, bad
	}
	n, err := strconv.ParseUint(args[1], 10, 64)
	if err != nil || n < 353024*32 || n >= 1<<30 || n%32 != 0 || strconv.FormatUint(n, 10) != args[1] {
		return result{}, bad
	}
	var root common.Hash
	if root.UnmarshalText([]byte(args[2])) != nil || root.Hex() != args[2] || root == (common.Hash{}) {
		return result{}, bad
	}
	if args[0] == "--held-span" {
		// Distinct opt-in historical veto. One-hop callers cannot import a
		// longer gap, and the old embedded checkpoint mode is unchanged.
		const limit = 2 << 20
		b, err := io.ReadAll(io.LimitReader(input, limit+1))
		if err != nil || len(b) > limit {
			return result{}, bad
		}
		r, err := validate(bytes.NewReader(b), root, n, 4)
		if err != nil || r.Rotations < 2 || r.Rotations > 4 {
			return result{}, bad
		}
		return r, nil
	}
	return validate(input, root, n, 1)
}

func main() {
	report, err := caller(os.Stdin, os.Args[1:])
	if err != nil {
		fmt.Fprintln(os.Stderr, "Incomplete Sepolia committee chain")
		os.Exit(1)
	}
	if json.NewEncoder(os.Stdout).Encode(report) != nil {
		os.Exit(1)
	}
}
