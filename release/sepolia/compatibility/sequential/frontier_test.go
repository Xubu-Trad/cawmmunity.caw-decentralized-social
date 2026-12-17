// Exercise the complete rectangle grid against the pinned Geth GasPool.
// Each order gets a new pool. These charges and prerequisites are invented.
package main

import (
	"encoding/json"
	"os"
	"testing"
)

func TestPairs(t *testing.T) {
	read := func(path string, dst any) {
		b, err := os.ReadFile("../" + path)
		if err != nil {
			t.Fatal(err)
		}
		if err := json.Unmarshal(b, dst); err != nil {
			t.Fatal(err)
		}
	}
	var seq struct {
		Rows         []proposal
		Permutations []permutation
	}
	var f struct {
		Grid []struct {
			Execution, State uint64
			Orders           []string
		}
	}
	read("sequential.json", &seq)
	read("frontier.json", &f)
	if len(f.Grid) != 36 || len(seq.Rows) != 4 || len(seq.Permutations) != 24 {
		t.Fatal("wrong grid or workload")
	}
	const limit = 200000000
	seen := map[[2]uint64]bool{}
	n := 0
	for _, p := range f.Grid {
		key := [2]uint64{p.Execution, p.State}
		if seen[key] {
			t.Fatal("duplicate point")
		}
		seen[key] = true
		want := map[string]bool{}
		for _, w := range p.Orders {
			if want[w] {
				t.Fatal("duplicate witness")
			}
			want[w] = true
		}
		tested := map[string]bool{}
		for _, o := range seq.Permutations {
			var id []byte
			for _, i := range o.Order {
				id = append(id, byte('0'+i))
			}
			name := string(id)
			if tested[name] || try(limit, p.Execution, p.State, seq.Rows, o.Order) != want[name] {
				t.Fatalf("unexpected result for %s at %v", name, key)
			}
			tested[name] = true
			delete(want, name)
			n++
		}
		if len(want) != 0 {
			t.Fatal("unknown witness")
		}
	}
	if n != 864 {
		t.Fatal("incomplete")
	}
	fixed := []int{0, 1, 2, 3}
	if !try(limit, 22777216, 36704000, seq.Rows, fixed) ||
		try(limit, 22777215, 36704000, seq.Rows, fixed) ||
		try(limit, 22777216, 36703999, seq.Rows, fixed) {
		t.Fatal("fixed-order boundary")
	}
	tiny := []proposal{{"a", 8, 0, 5}, {"b", 8, 5, 0}}
	for _, order := range [][]int{{0, 1}, {1, 0}} {
		if try(limit, 8, 8, tiny, order) || !try(limit, 13, 13, tiny, order) {
			t.Fatal("independent minima")
		}
	}
	t.Logf("Geth matched all %d order/room choices, the fixed-order boundary and the two-item example", n)
}
