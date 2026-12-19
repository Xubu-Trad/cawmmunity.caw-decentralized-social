//go:build ignore

// Extract bounded account and storage proofs from the two local roots.
// Only the paths requested by the committed access list are expanded.
package main

import (
	"encoding/json"
	"errors"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/state"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
)

type pool struct {
	ids   map[common.Hash]int
	nodes []string
}
type proofPath struct {
	table *pool
	refs  []int
}

func (p *proofPath) Put(key, value []byte) error {
	if len(value) == 0 || len(value) > 1024 || len(p.refs) >= 65 {
		return errors.New("proof size")
	}
	digest := crypto.Keccak256Hash(value)
	if len(key) != 32 || common.BytesToHash(key) != digest {
		return errors.New("proof commitment")
	}
	idx, ok := p.table.ids[digest]
	if !ok {
		idx = len(p.table.nodes)
		if idx >= 32768 {
			return errors.New("node budget")
		}
		p.table.nodes = append(p.table.nodes, "0x"+common.Bytes2Hex(value))
		p.table.ids[digest] = idx
	}
	p.refs = append(p.refs, idx)
	return nil
}

func (p *proofPath) Delete(key []byte) error { return errors.New("unexpected deletion") }

func pathFor(t state.Trie, key []byte, table *pool) ([]int, error) {
	path := proofPath{table, []int{}}
	if t != nil {
		if err := t.Prove(crypto.Keccak256(key), &path); err != nil {
			return nil, err
		}
	}
	return path.refs, nil
}

func witnesses(db state.Database, root common.Hash, batches [][]query, table *pool) (object, error) {
	trie, err := db.OpenTrie(root)
	if err != nil {
		return nil, err
	}
	view, err := state.New(root, db)
	if err != nil {
		return nil, err
	}
	rows := []any{}
	proofs := []any{}
	for _, batch := range batches {
		if len(batch) == 0 || len(batch) > 400 {
			return nil, errors.New("account budget")
		}
		total := 0
		for _, q := range batch {
			total += len(q.Keys)
		}
		if total > 1500 {
			return nil, errors.New("storage budget")
		}
		positions, err := observe(db, root, batch)
		if err != nil {
			return nil, err
		}
		rows = append(rows, positions...)
		for _, q := range batch {
			account, err := pathFor(trie, q.Address[:], table)
			if err != nil {
				return nil, err
			}
			var storage state.Trie
			if len(q.Keys) > 0 && view.Exist(q.Address) {
				h := view.GetStorageRoot(q.Address)
				if h != types.EmptyRootHash {
					storage, err = db.OpenStorageTrie(root, q.Address, h, nil)
					if err != nil {
						return nil, err
					}
				}
			}
			slots := make([][]int, len(q.Keys))
			for j, k := range q.Keys {
				slots[j], err = pathFor(storage, k[:], table)
				if err != nil {
					return nil, err
				}
			}
			proofs = append(proofs, []any{account, slots})
		}
	}
	if err := view.Error(); err != nil {
		return nil, err
	}
	return object{"root": root, "rows": rows, "proofs": proofs}, nil
}

func extractViews(dir string, db state.Database, start, end common.Hash) error {
	var batches [][]query
	if err := load(dir, "groups", 512<<10, &batches); err != nil {
		return err
	}
	if len(batches) < 1 || len(batches) > 3 || start == end {
		return errors.New("selection")
	}
	table := pool{ids: make(map[common.Hash]int)}
	before, err := witnesses(db, start, batches, &table)
	if err != nil {
		return err
	}
	after, err := witnesses(db, end, batches, &table)
	if err != nil {
		return err
	}
	encoded, err := json.Marshal(object{"views": []object{before, after}, "nodes": table.nodes})
	if err != nil || len(encoded) > 32<<20 {
		return errors.New("proof report")
	}
	return write(dir, "views", encoded)
}
