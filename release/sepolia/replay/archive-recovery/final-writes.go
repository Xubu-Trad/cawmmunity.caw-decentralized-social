//go:build ignore

// Experiment on a bounded sample. Use go run with the adjacent pinned
// module. No files, network, engine state or archive-supplied code are read.
package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"io"
	"os"
	"sort"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/rawdb"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
	"github.com/ethereum/go-ethereum/triedb"
)

type change struct {
	Key   common.Hash
	Value common.Hash
	Index uint64
}

type sample struct {
	Before common.Hash
	After  common.Hash
	Final  []change
	All    []change
}

type experiment struct {
	Base   []hexutil.Bytes
	Extras []hexutil.Bytes
	Sample []sample
}

type checkpoint struct {
	Row   int
	Index uint64
	Root  common.Hash
}

type result struct {
	Mask    int          `json:"mask"`
	Order   string       `json:"order"`
	Missing *common.Hash `json:"missing,omitempty"`
	Steps   int          `json:"steps,omitempty"`
	Trace   *common.Hash `json:"trace,omitempty"`
}

func apply(tree *triedb.Database, row sample, order string, id int, trace *[]checkpoint) error {
	t, err := trie.New(trie.TrieID(row.Before), tree)
	if err != nil {
		return err
	}
	writes := append([]change{}, row.Final...)
	switch order {
	case "write-first":
		sort.SliceStable(writes, func(i, j int) bool {
			return writes[i].Value != (common.Hash{}) && writes[j].Value == (common.Hash{})
		})
	case "clear-first":
		sort.SliceStable(writes, func(i, j int) bool {
			return writes[i].Value == (common.Hash{}) && writes[j].Value != (common.Hash{})
		})
	case "access-list":
	case "after-each-index":
		writes = append([]change{}, row.All...)
		sort.SliceStable(writes, func(i, j int) bool { return writes[i].Index < writes[j].Index })
	default:
		return errors.New("unknown order")
	}
	for i, w := range writes {
		key := crypto.Keccak256(w.Key[:])
		if w.Value == (common.Hash{}) {
			err = t.Delete(key)
		} else {
			var enc []byte
			enc, err = rlp.EncodeToBytes(bytes.TrimLeft(w.Value[:], "\x00"))
			if err == nil {
				err = t.Update(key, enc)
			}
		}
		if err != nil {
			return err
		}
		if order == "after-each-index" && (i+1 == len(writes) || writes[i+1].Index != w.Index) {
			*trace = append(*trace, checkpoint{id, w.Index, t.Hash()})
		}
	}
	if t.Hash() != row.After {
		return errors.New("unexpected sampled storage root")
	}
	return nil
}

// Each trial creates a new database. A missing node counts only if it is
// exactly one of the omitted commitments. Any other error aborts the run.
func trial(x experiment, mask int, order string) (result, error) {
	out := result{Mask: mask, Order: order}
	mem := rawdb.NewMemoryDatabase()
	defer mem.Close()
	for _, node := range x.Base {
		rawdb.WriteLegacyTrieNode(mem, crypto.Keccak256Hash(node), node)
	}
	omitted := make(map[common.Hash]bool)
	for j, node := range x.Extras {
		h := crypto.Keccak256Hash(node)
		if mask&(1<<j) == 0 {
			omitted[h] = true
		} else {
			rawdb.WriteLegacyTrieNode(mem, h, node)
		}
	}
	tree := triedb.NewDatabase(mem, triedb.HashDefaults)
	defer tree.Close()
	var trace []checkpoint
	for id, row := range x.Sample {
		if err := apply(tree, row, order, id, &trace); err != nil {
			var missing *trie.MissingNodeError
			if !errors.As(err, &missing) || !omitted[missing.NodeHash] {
				return out, err
			}
			out.Missing = &missing.NodeHash
			break
		}
	}
	if out.Missing == nil && len(trace) > 0 {
		b, err := json.Marshal(trace)
		if err != nil {
			return out, err
		}
		h := common.Hash(sha256.Sum256(b))
		out.Steps, out.Trace = len(trace), &h
	}
	return out, nil
}

func main() {
	const limit = 36 << 20
	body, err := io.ReadAll(io.LimitReader(os.Stdin, limit+1))
	var x experiment
	if err != nil || len(body) > limit || json.Unmarshal(body, &x) != nil ||
		len(x.Extras) < 3 || len(x.Extras) > 4 || len(x.Base) < 1 ||
		len(x.Sample) < 1 || len(x.Sample) > 400 {
		panic("invalid trial")
	}
	for _, row := range x.Sample {
		if len(row.Final) < 1 || len(row.Final) > 256 || len(row.All) > 65536 {
			panic("invalid writes")
		}
	}
	var out []result
	for mask := 0; mask < 1<<len(x.Extras); mask++ {
		for _, order := range []string{"access-list", "write-first", "clear-first", "after-each-index"} {
			item, err := trial(x, mask, order)
			if err != nil {
				panic(err)
			}
			out = append(out, item)
		}
	}
	if err := json.NewEncoder(os.Stdout).Encode(out); err != nil {
		panic(err)
	}
}
