// Cross-check the two public headers with Geth. The offline caller has to
// authenticate the storage row first. An API header alone is not a checkpoint.
package main

import (
	"bytes"
	"encoding/json"
	"io"
	"os"

	"github.com/ethereum/go-ethereum/beacon/types"
	"github.com/ethereum/go-ethereum/common"
)

type sample struct {
	Row struct {
		Slot uint64      `json:"slot"`
		Root common.Hash `json:"root"`
	} `json:"row"`
	Parent types.Header `json:"parent"`
	Child  types.Header `json:"child"`
}

type answer struct {
	ParentSlot     uint64      `json:"parentSlot"`
	ParentRoot     common.Hash `json:"parentRoot"`
	ChildTimestamp uint64      `json:"childTimestamp"`
}

func read() (answer, bool) {
	var s sample
	b, err := io.ReadAll(io.LimitReader(os.Stdin, 8193))
	if len(os.Args) != 1 || err != nil || len(b) > 8192 {
		return answer{}, false
	}
	d := json.NewDecoder(bytes.NewReader(b))
	d.DisallowUnknownFields()
	if d.Decode(&s) != nil || d.Decode(new(any)) != io.EOF {
		return answer{}, false
	}
	// The slot in the row labels the lookup. Read the actual slot from
	// the parent whose SSZ root is stored at the child's timestamp.
	if s.Row.Slot != 11918432 || s.Child.Slot != s.Row.Slot+1 ||
		s.Parent.Slot != s.Row.Slot-1 || s.Child.ParentRoot != s.Row.Root ||
		s.Parent.Hash() != s.Row.Root {
		return answer{}, false
	}
	return answer{s.Parent.Slot, s.Parent.Hash(), 1655733600 + 12*s.Child.Slot}, true
}

func main() {
	out, ok := read()
	if !ok || json.NewEncoder(os.Stdout).Encode(out) != nil {
		os.Exit(2)
	}
}
