package main

import (
	"strings"
	"testing"
)

func TestIndependentRange(t *testing.T) {
	b, p := sample()
	const control = "243dc22f478ffcfdf5fe0e69ed55e046092885d40ed9323456ddeda0f1554901"
	run := func(round, parent string, n int, blocks, proofs []byte) string {
		return rangeReference(round, parent, n, []byte(practiceRoles), blocks, proofs)
	}
	if run(practiceRound, genesis[2:], 12, b, p) != control || control == practicePin {
		t.Fatal("different policy or JavaScript observation")
	}
	if run(strings.Repeat("32", 32), genesis[2:], 12, b, p) == control {
		t.Fatal("round not bound")
	}
	for _, n := range []int{0, 4, 11, 13, 4097} {
		refuses(t, func() { run(practiceRound, genesis[2:], n, b, p) })
	}
	for _, parent := range []string{practiceRound, "", strings.Repeat("00", 32), strings.Repeat("11", 32)} {
		refuses(t, func() { run(practiceRound, parent, 12, b, p) })
	}
	blocks := lines(b, 12)
	blocks[0]["timestamp"] = encode("0x1")
	refuses(t, func() { run(practiceRound, genesis[2:], 12, pack(blocks, false), p) })
	refuses(t, func() { run(practiceRound, genesis[2:], 12, b, pack(lines(p, 4)[:3], false)) })
}
