package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"strings"
	"testing"
)

// Public test vectors from the pinned JavaScript implementation. The
// combining acute accent, BOM and joined emoji are intentional bytes.
var vectors = []struct{ text, want string }{
	{"CAW", "b5b223ad61921ffc9d18ea2d02a52865375a69fff54fb31b0114e73ac53f7929"},
	{"\ufeffcafe\u0301 🐦‍⬛", "c4b169193d48514f0a76f92ca2212c8f3f031075f82f3b59ecc6413e738bf320"},
	{strings.Repeat("x", 8192), "8ae5c852d9d495c44424801b9110d492274bb3fa3ad006ce4495d9eaa7431f1a"},
	{"A second keeper. もうひとりの守り手", "c58d8e158cd45945ffb56fb5627a4b1bd26d222ad134c895ffbec22549bebbdb"},
}

func invented(text string) []byte {
	b := make([]byte, 96+32*((len(text)+31)/32))
	b[31], b[63] = 7, 64
	binary.BigEndian.PutUint64(b[88:], uint64(len(text)))
	copy(b[96:], text)
	return b
}

func TestIndependentIDs(t *testing.T) {
	pool := [20]byte(bytes.Repeat([]byte{0x41}, 20))
	token := [32]byte(bytes.Repeat([]byte{0x7c}, 32))
	for i, v := range vectors {
		got, ok := publication(pool, uint64(i+1), token, invented(v.text))
		if !ok || hex.EncodeToString(got) != v.want {
			t.Fatalf("vector %d", i+1)
		}
	}
}

func TestRejectNoncanonicalEvents(t *testing.T) {
	pool, token := [20]byte{1}, [32]byte{2}
	for _, i := range []int{32, 63, 64, 95, 96, 127} {
		b := invented("CAW")
		b[i] = 0xff
		if _, ok := publication(pool, 1, token, b); ok {
			t.Fatalf("event byte %d", i)
		}
	}
	for _, b := range [][]byte{nil, invented(""), invented(strings.Repeat("a", 8193)),
		invented("CAW")[:127], append(invented("CAW"), make([]byte, 32)...)} {
		if _, ok := publication(pool, 1, token, b); ok {
			t.Fatal("invalid event size")
		}
	}
}

func TestNoPartialOrStableResult(t *testing.T) {
	packet := append(make([]byte, 32), bytes.Repeat([]byte{0x41}, 20)...)
	expect := sha256.New()
	expect.Write(packet[:32])
	for _, v := range vectors {
		b := invented(v.text)
		packet = append(packet, bytes.Repeat([]byte{0x7c}, 32)...)
		packet = binary.BigEndian.AppendUint16(packet, uint16(len(b)))
		packet = append(packet, b...)
		id, err := hex.DecodeString(v.want)
		if err != nil {
			t.Fatal("invalid test vector")
		}
		expect.Write(id)
	}
	want := expect.Sum(nil)
	if !bytes.Equal(check(bytes.NewReader(packet)), want) {
		t.Fatal("comparison mismatch")
	}
	for _, i := range []int{0, 1, 31, 32, 51, 52, 84, 85, 86, 213, 214, len(packet) - 1} {
		if check(bytes.NewReader(packet[:i])) != nil {
			t.Fatal("truncated packet")
		}
	}
	if check(bytes.NewReader(append(packet, 0))) != nil {
		t.Fatal("trailing data")
	}
	for _, i := range []int{0, 32, 52, 86 + 31, 86 + 96} {
		packet[i] ^= 1
		got := check(bytes.NewReader(packet))
		if len(got) != 32 || bytes.Equal(got, want) {
			t.Fatalf("input byte %d", i)
		}
		packet[i] ^= 1
	}
}
