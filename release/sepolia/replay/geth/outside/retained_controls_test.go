//go:build linux && held_proofs && return_lab

// Optional offline cross-check of the local trial only. The frozen reader,
// the existing observer commands and the public Return Lab do not use it.
package main

import (
	"bytes"
	"encoding/json"
	"math/big"
	"os"
	"path/filepath"
	"testing"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/rlp"
)

func TestHeldArithmetic(t *testing.T) {
	// 42 independent positions. A second name has the payer's holder. Test
	// indivisible rewards, settlement, last-seat moves and re-entry.
	var seats heldStakes
	names := make([]*heldName, 42)
	total := 0
	for i := range names {
		a := &heldName{credit: units(0), rewards: units(0), stake: units(0), owner: common.BigToAddress(units(i + 1))}
		if i == 40 {
			a.owner = names[0].owner
		}
		names[i] = a
		seats.add(a, units(i+1))
		total += i + 1
	}
	check := func(allocated int) {
		sum, staked := units(0), units(0)
		for i, a := range names {
			staked = plus(staked, a.stake)
			claim := plus(a.rewards, seats.pending(a))
			sum = plus(sum, claim)
			if (i == 0 || i == 40) && claim.Sign() != 0 {
				t.Fatal("holder excluded twice")
			}
		}
		if sum.Cmp(units(allocated)) != 0 || staked.Cmp(units(total)) != 0 || staked.Cmp(seats.weight()) != 0 {
			t.Fatal("conservation")
		}
	}
	amount := 0
	for i := 1; i <= 19; i++ {
		seats.distribute(names[0], units(2*i+1), units(total-42))
		amount += 2*i + 1
		check(amount)
		if i == 5 {
			seats.remove(names[6], units(7))
			total -= 7
			if names[41].seat != 6 {
				t.Fatal("last seat was not moved")
			}
		}
		if i == 8 {
			seats.add(names[6], units(11))
			total += 11
			seats.remove(names[8], units(3))
			total -= 3
		}
		check(amount)
	}
	for i := range seats.seats {
		seats.settle(i)
	}
	check(amount)
	for _, a := range names {
		if seats.pending(a).Sign() != 0 {
			t.Fatal("unpaid amount")
		}
	}
	var pair heldStakes
	for i := 0; i < 2; i++ {
		pair.add(&heldName{credit: units(0), rewards: units(0), stake: units(0)}, units(i+1))
	}
	// Three successive 1-unit allocations split 1 to 2 with a carried remainder.
	for i := 0; i < 3; i++ {
		pair.distribute(&heldName{owner: common.BigToAddress(units(1))}, units(1), units(3))
		pair.settle(0)
		pair.settle(1)
	}
	must(pair.seats[0].credit.Cmp(units(1)) == 0 && pair.seats[1].credit.Cmp(units(2)) == 0, "rounding")
}

func TestHeldCounter(t *testing.T) {
	empty := object{"key": encode(word(0)), "value": encode("0x0"), "proof": json.RawMessage("[]")}
	_, absent := heldSlot(types.EmptyRootHash, empty)
	must(absent.Sign() == 0, "empty storage")
	empty["value"] = encode("0x1")
	holdBad(t, "invented value", "empty trie proof", func() { heldSlot(types.EmptyRootHash, empty) })
	delete(empty, "proof")
	holdBad(t, "no proof field", "incomplete", func() { heldSlot(types.EmptyRootHash, empty) })
	// A real single-leaf trie, independent of the two fictional nonce values.
	// The fourth program's slot zero may be proven absent, but never omitted.
	for _, example := range []struct {
		slot   int
		amount *big.Int
	}{{0, units(9)}, {0, new(big.Int).Lsh(units(1), 134)}, {1, units(27)}} {
		slot := word(example.slot)
		stored, e := rlp.EncodeToBytes(example.amount)
		must(e == nil, "stored amount")
		leaf, e := rlp.EncodeToBytes([]any{append([]byte{0x20}, crypto.Keccak256(slot[:])...), stored})
		must(e == nil, "trie leaf")
		root := crypto.Keccak256Hash(leaf)
		want := example.amount
		if example.slot != 0 {
			want = units(0)
		}
		proof := object{"key": encode(word(0)), "value": encode(hexutil.EncodeBig(want)), "proof": encode([]hexutil.Bytes{leaf})}
		k, v := storageValue(root, proof)
		must(k == word(0) && v.Cmp(want) == 0, "counter proof")
		proof["proof"] = json.RawMessage("[]")
		holdBad(t, "missing path", "storage path", func() { storageValue(root, proof) })
	}
}

func TestHeldIsolation(t *testing.T) {
	heldIsolated()
	dir := t.TempDir()
	file := filepath.Join(dir, "pin")
	write := func(p string) { must(os.WriteFile(p, []byte("test"), 0600) == nil, "private test") }
	write(file)
	ids := heldIDs{}
	must(string(ids.file(file, 4)) == "test", "readback")
	holdBad(t, "alias", "aliased input", func() { ids.file(file, 4) })
	holdBad(t, "overlength", "size", func() { heldIDs{}.file(file, 3) })
	link := filepath.Join(dir, "link")
	must(os.Symlink(file, link) == nil, "test symlink")
	holdBad(t, "linked input", "component", func() { heldIDs{}.file(link, 4) })
	parent := filepath.Join(dir, "parent")
	must(os.Symlink(dir, parent) == nil, "test symlink")
	holdBad(t, "linked directory", "component", func() { heldIDs{}.file(filepath.Join(parent, "pin"), 4) })
	must(os.Chmod(file, 0644) == nil, "test mode")
	holdBad(t, "public input", "private input", func() { heldIDs{}.file(file, 4) })
	must(os.Chmod(file, 0600) == nil && os.Link(file, filepath.Join(dir, "copy")) == nil, "test hard link")
	holdBad(t, "hard link", "owned input", func() { heldIDs{}.file(file, 4) })
	holdBad(t, "extra entry", "folder", func() { heldIDs{}.exactDir(dir, []string{"pin"}) })
	holdBad(t, "overlapping", "overlap", func() {
		p := filepath.Join(dir, "paths")
		must(os.WriteFile(p, encode([]string{dir, file, link, parent, p, p, p, p}), 0600) == nil, "locator")
		f, e := os.Open(p)
		must(e == nil, "locator")
		defer f.Close()
		heldRead(f)
	})
}
func TestHeldEncoding(t *testing.T) {
	body := "\u2028\\u2028\u2029<>&\\\u2029日本語"
	want := "\"\u2028\\\\u2028\u2029<>&\\\\\u2029日本語\""
	must(bytes.Equal(heldJSON(body), []byte(want)), "post serialization")
	holdBad(t, "duplicate JSON key", "fields", func() { var m object; decode([]byte(`{"v":1,"v":2}`), &m) })
}
