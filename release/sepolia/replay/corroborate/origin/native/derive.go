// Recompute native Sepolia header identifiers before consulting any archive.
// The parent supplies only header fields, without the claimed beacon root,
// execution hash, receipt, observation time or source labels. No fork choice.
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"os"

	beacon "github.com/ethereum/go-ethereum/beacon/types"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	execution "github.com/ethereum/go-ethereum/core/types"
)

type input struct {
	Beacon    []beacon.Header   `json:"beacon"`
	Execution []json.RawMessage `json:"execution"`
}

type summary struct {
	Slot   uint64      `json:"slot"`
	Hash   common.Hash `json:"hash"`
	Number uint64      `json:"number,omitempty"`
}

func require(ok bool) {
	if !ok {
		panic("unavailable")
	}
}

func block(data json.RawMessage) summary {
	var h execution.Header
	var m struct {
		Slot *hexutil.Uint64 `json:"slotNumber"`
	}
	var fields map[string]json.RawMessage
	require(len(data) < 16384 && json.Unmarshal(data, &fields) == nil)
	require(len(fields) == 23 && fields["hash"] == nil)
	require(json.Unmarshal(data, &h) == nil && json.Unmarshal(data, &m) == nil)
	require(m.Slot != nil && *m.Slot < 1<<30 && h.Time == 1655733600+12*uint64(*m.Slot))
	require(h.Number != nil && h.Number.IsUint64() && h.Number.Sign() > 0)
	require(h.ParentBeaconRoot != nil && h.Difficulty != nil && h.Difficulty.Sign() == 0)
	return summary{uint64(*m.Slot), h.Hash(), h.Number.Uint64()}
}

func main() {
	defer func() {
		if recover() != nil {
			fmt.Fprintln(os.Stderr, "INCOMPLETE. No header comparison.")
			os.Exit(1)
		}
	}()
	const limit = 65536
	raw, err := io.ReadAll(io.LimitReader(os.Stdin, limit+1))
	require(err == nil && len(raw) < limit)
	var data input
	reader := json.NewDecoder(bytes.NewReader(raw))
	reader.DisallowUnknownFields()
	require(reader.Decode(&data) == nil && reader.Decode(new(any)) == io.EOF)
	// A single public header is useful only for the standalone old-root check.
	one := len(data.Beacon) == 1 && len(data.Execution) == 0
	terminal := len(os.Args) == 2 && os.Args[1] == "--terminal"
	require(len(os.Args) == 1 || terminal && !one)
	require(one || len(data.Beacon) == 2 && len(data.Execution) == 2)
	var rows []summary
	for _, h := range data.Beacon {
		require(h.Slot > 0 && h.Slot < 1<<30 && h.Slot%32 == 0)
		rows = append(rows, summary{h.Slot, h.Hash(), 0})
	}
	for _, b := range data.Execution {
		rows = append(rows, block(b))
	}
	if !one {
		require(rows[0] == rows[1] && rows[2] == rows[3])
		target := rows[0].Slot + 64
		if terminal {
			// This independent observation is at the end of the span.
			target = rows[0].Slot
		}
		require(target == rows[2].Slot+1 || target == rows[2].Slot+2)
		require(target/8192 == rows[0].Slot/8192)
	}
	require(json.NewEncoder(os.Stdout).Encode(rows) == nil)
}
