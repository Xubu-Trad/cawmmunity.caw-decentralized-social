// A separate receipt-root check for one retained public historical point.
// No keys, execution state, private trial inputs or network client.
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"os"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/trie"
)

func require(ok bool) {
	if !ok {
		fmt.Fprintln(os.Stderr, "INCOMPLETE. Check the public header and receipt inventory.")
		os.Exit(2)
	}
}

func main() {
	b, err := io.ReadAll(io.LimitReader(os.Stdin, 2097153))
	require(err == nil && len(b) <= 2097152)
	var in struct {
		Header   *types.Header
		Receipts types.Receipts
	}
	d := json.NewDecoder(bytes.NewReader(b))
	d.DisallowUnknownFields()
	require(d.Decode(&in) == nil && d.Decode(new(any)) == io.EOF)
	h := in.Header
	require(h != nil && h.Number != nil && h.Number.IsUint64() && h.Number.Uint64() == 12352904)
	require(h.Hash() == common.HexToHash("0x76c98f78e23e1eb798c0cc2880065d21c1f0032d3d172a10948564f5415fffec"))
	require(len(in.Receipts) == 154)
	var previous uint64
	events, failures := 0, 0
	for i, row := range in.Receipts {
		require(row != nil && row.Type <= 4 && len(row.PostState) == 0 && row.Status <= 1)
		require(row.CumulativeGasUsed > previous && row.BlockNumber != nil && row.BlockNumber.Cmp(h.Number) == 0)
		require(row.BlockHash == h.Hash() && row.TransactionIndex == uint(i))
		previous = row.CumulativeGasUsed
		if row.Status == 0 {
			require(len(row.Logs) == 0)
			failures++
		}
		for _, event := range row.Logs {
			require(event != nil && !event.Removed && event.Index == uint(events))
			require(event.BlockHash == h.Hash() && event.TxIndex == uint(i) && event.BlockNumber == h.Number.Uint64())
			events++
		}
		require(types.CreateBloom(row) == row.Bloom)
	}
	require(types.DeriveSha(in.Receipts, trie.NewStackTrie(nil)) == h.ReceiptHash)
	require(types.MergeBloom(in.Receipts) == h.Bloom)
	fmt.Printf("%s %d %d %d %d %d\n", h.ReceiptHash.Hex(), len(in.Receipts), failures, events, h.GasUsed, previous)
}
