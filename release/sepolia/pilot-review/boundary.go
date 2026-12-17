// A fresh, deterministic boundary series. The peer ZIP has expected
// digests, but does not include the recipe for the original input values.
package main

import (
	"bytes"
	"encoding/json"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/trie"
	"os"
)

type list int

func (l list) Len() int { return int(l) }
func (l list) EncodeIndex(i int, w *bytes.Buffer) {
	n := 1 + i%64
	w.Write(bytes.Repeat([]byte{byte(i % 251)}, n))
}
func main() {
	out := map[int]string{}
	for _, n := range []int{1, 2, 3, 16, 17, 127, 128, 129, 255, 256, 257, 4095, 4096} {
		out[n] = types.DeriveSha(list(n), trie.NewStackTrie(nil)).Hex()
	}
	if err := json.NewEncoder(os.Stdout).Encode(out); err != nil {
		panic(err)
	}
}
