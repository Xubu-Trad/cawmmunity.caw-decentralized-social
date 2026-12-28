//go:build linux && held_proofs && return_lab

// Optional offline cross-check of the local trial only. The frozen reader,
// the existing observer commands and the public Return Lab do not use it.
package main

import (
	"bytes"
	"encoding/json"
	"math/big"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/types"
)

// The lab's Geth path checks operate on one proof at a time. Count actual
// groups and keys here: neither fixed example heights nor lab nonce values
// are a trusted input. A supplied zero still requires a proof of absence.
func heldStorage(raw []byte, root common.Hash, roles [][]string, count int) storageTable {
	var table storageTable
	for i := range table {
		table[i] = map[common.Hash]*big.Int{}
	}
	must(bytes.Count(raw, []byte{'\n'}) <= 96, "group limit")
	physical := bytes.Split(bytes.TrimSuffix(raw, []byte{'\n'}), []byte{'\n'})
	must(len(physical) > 0 && len(physical) <= 96, "groups")
	for _, line := range physical {
		must(len(line) > 0 && len(line) <= 192<<10, "response size")
		row := lines(line, 1)[0]
		var slots []object
		decode(row["storageProof"], &slots)
		must(len(slots) > 0 && len(slots) <= 16, "paths")
		row["storageProof"] = json.RawMessage("[]")
		var who common.Address
		decode(row["address"], &who)
		k := -1
		for i, r := range roles {
			if r[0] == shown(who) {
				k = i
			}
		}
		must(k >= 0, "unknown account")
		prove(root, roles[k:k+1], []object{row})
		var storage common.Hash
		decode(row["storageHash"], &storage)
		for _, p := range slots {
			key, v := heldSlot(storage, p)
			must(table[k][key] == nil && count > 0, "repeated or extra proof")
			table[k][key] = v
			count--
		}
	}
	must(count == 0, "missing storage paths")
	return table
}

type heldCells struct {
	table storageTable
	used  [4]map[common.Hash]bool
}

func cells(s storageTable) *heldCells {
	c := &heldCells{table: s}
	for i := range c.used {
		c.used[i] = map[common.Hash]bool{}
	}
	return c
}
func (c *heldCells) take(role int, key common.Hash) *big.Int {
	v := c.table[role][key]
	must(v != nil, "missing key")
	c.used[role][key] = true
	return v
}
func (c *heldCells) expect(role int, key common.Hash, v *big.Int) {
	must(c.take(role, key).Cmp(v) == 0, "storage disagrees with receipt reconstruction")
}
func (c *heldCells) complete() {
	for role, table := range c.table {
		must(len(table) > 0 && len(c.used[role]) == len(table), "unused proof")
	}
}

// EIP-1186 may give a zero value and an empty node array for an empty
// storage trie. The account leaf has already authenticated this root. A
// missing row, missing proof field or empty path under any other root fails.
func heldSlot(root common.Hash, row object) (common.Hash, *big.Int) {
	if root != types.EmptyRootHash {
		return storageValue(root, row)
	}
	fields(row, "key value proof", "")
	var key common.Hash
	decode(row["key"], &key)
	var nodes []json.RawMessage
	decode(row["proof"], &nodes)
	must(nodes != nil && len(nodes) == 0 && string(row["value"]) == `"0x0"`, "empty trie proof")
	return key, units(0)
}
