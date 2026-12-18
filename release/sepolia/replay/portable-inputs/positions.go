//go:build ignore

// Read-only companion to the local replay driver. Parent and post-state use
// distinct state roots in an ephemeral hash database.
package main

import (
	"encoding/json"
	"errors"
	"fmt"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/state"
)

type query struct {
	Address common.Address `json:"address"`
	Keys    []common.Hash  `json:"keys"`
}

func observe(db state.Database, root common.Hash, queries []query) ([]any, error) {
	view, err := state.New(root, db)
	if err != nil {
		return nil, err
	}
	rows := make([]any, len(queries))
	for i, q := range queries {
		if len(q.Keys) > 256 {
			return nil, errors.New("storage bound")
		}
		addr := q.Address
		var fields any
		if view.Exist(addr) {
			fields = []any{
				view.GetBalance(addr).String(), fmt.Sprint(view.GetNonce(addr)),
				view.GetCodeHash(addr), view.GetStorageRoot(addr),
			}
		}
		words := make([][2]common.Hash, len(q.Keys))
		for j, key := range q.Keys {
			words[j] = [2]common.Hash{key, view.GetState(addr, key)}
		}
		rows[i] = []any{addr, fields, words}
	}
	return rows, view.Error()
}

func positions(dir string, db state.Database, parent, after common.Hash) error {
	var queries []query
	if err := load(dir, "readset", 256<<10, &queries); err != nil {
		return err
	}
	if len(queries) == 0 || len(queries) > 400 || parent == after {
		return errors.New("state selection")
	}
	before, err := observe(db, parent, queries)
	if err != nil {
		return err
	}
	end, err := observe(db, after, queries)
	if err != nil {
		return err
	}
	report := object{"anchors": []common.Hash{parent, after}, "rows": []any{before, end}}
	b, err := json.Marshal(report)
	if err != nil || len(b) > 2<<20 {
		return errors.New("bounded observations")
	}
	fmt.Println(string(b))
	return nil
}
