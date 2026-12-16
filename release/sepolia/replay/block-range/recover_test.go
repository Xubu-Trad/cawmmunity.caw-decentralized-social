package main

import (
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/state"
	"github.com/ethereum/go-ethereum/core/tracing"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/params"
	"github.com/holiman/uint256"
	"math/big"
	"testing"
)

func empty(t *testing.T) *state.StateDB {
	t.Helper()
	s, err := state.New(types.EmptyRootHash, state.NewDatabaseForTesting())
	if err != nil {
		t.Fatal(err)
	}
	return s
}
func refuse(t *testing.T, why string, f func()) {
	t.Helper()
	defer func() {
		if r := recover(); r != why {
			t.Fatalf("want %s, got %v", why, r)
		}
	}()
	f()
}
func TestStoredZeroBoundary(t *testing.T) {
	rules := params.AllDevChainProtocolChanges.Rules(big.NewInt(1), true, 1900000001)
	db := state.NewDatabaseForTesting()
	s, err := state.New(types.EmptyRootHash, db)
	if err != nil {
		t.Fatal(err)
	}
	addr := common.HexToAddress("0x0110")
	// Make this synthetic storage-bearing account nonempty under EIP-161.
	s.SetBalance(addr, uint256.NewInt(1), tracing.BalanceChangeUnspecified)
	m := slots{addr: map[hash]struct{}{word(0): {}, word(3): {}}}
	s.SetState(addr, word(3), word(5))
	s.SetState(addr, word(0), word(1))
	s.Finalise(rules)
	s.SetState(addr, word(0), word(0))
	s.Finalise(rules)
	root, err := s.Commit(rules, 1)
	if err != nil {
		t.Fatal(err)
	}
	s, err = state.New(root, db)
	if err != nil {
		t.Fatal(err)
	}
	canonical := m.derive(s, addr, false)
	local := m.derive(s, addr, true)
	if canonical != s.GetStorageRoot(addr) || canonical == local || canonical == types.EmptyRootHash {
		t.Fatal("a cleared slot belongs only in the local touched-key commitment")
	}
	delete(m[addr], word(0))
	if canonical != m.derive(s, addr, true) {
		t.Fatal("nonzero commitments must agree")
	}
}
func TestRewardRemainder(t *testing.T) {
	s := empty(t)
	a := common.HexToAddress("0x0922")
	pool := storage{s, a}
	one, two := word(80), word(81)
	s.SetState(a, word(10), word(1))
	s.SetState(a, mapSlot(two, 8), word(1))
	s.SetState(a, tree(0, big.NewInt(0)), word(1))
	s.SetState(a, tree(0, big.NewInt(1)), word(2))
	parent := tree(1, big.NewInt(0))
	// five pending, prior carry one and weights 1:2 => two left and three right
	s.SetState(a, parent, common.BigToHash(add(big.NewInt(3), new(big.Int).Lsh(big.NewInt(5), 128))))
	s.SetState(a, next(parent), word(1))
	if pool.due(one, big.NewInt(1)).Int64() != 2 || pool.due(two, big.NewInt(2)).Int64() != 3 {
		t.Fatal("remainder lost")
	}
	s.SetState(a, next(parent), word(3))
	refuse(t, "reward branch", func() { pool.due(one, big.NewInt(1)) })
}
func TestNameAndAuthor(t *testing.T) {
	id := keccak([]byte("nightjar"))
	packed := func(parts ...hash) []byte {
		var b []byte
		for _, p := range parts {
			b = append(b, p[:]...)
		}
		return b
	}
	data := append([]byte{}, register...)
	data = append(data, packed(word(32), word(8))...)
	data = append(data, []byte("nightjar")...)
	data = append(data, make([]byte, 24)...)
	tx := types.NewTx(&types.LegacyTx{Data: data})
	if registration(tx, id) != "nightjar" {
		t.Fatal("wrong name")
	}
	refuse(t, "username id", func() { registration(tx, word(0)) })
	writer := common.HexToAddress("0x9876")
	who := common.BytesToHash(writer.Bytes())
	code := word(123)
	post := keccak(packed(word(11155111), code, word(1), id, word(2), keccak([]byte("echo"))))
	body := append(packed(word(2), word(64), word(4)), []byte("echo")...)
	l := types.Log{Address: common.BytesToAddress(code[:]), Topics: []hash{publish, post, id, who}, Data: append(body, make([]byte, 28)...)}
	if readPost(&l, 1, id, 17, writer, 2).Body != "echo" {
		t.Fatal("lost body")
	}
	refuse(t, "historical writer", func() { readPost(&l, 1, id, 17, address{}, 2) })
	refuse(t, "post commitment", func() { readPost(&l, 2, id, 17, writer, 2) })
	l.Data[96] = 'E'
	refuse(t, "post commitment", func() { readPost(&l, 1, id, 17, writer, 2) })
}
