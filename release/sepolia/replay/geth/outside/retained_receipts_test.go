//go:build linux && held_proofs && return_lab

// Optional offline cross-check of the local trial only. The frozen reader,
// the existing observer commands and the public Return Lab do not use it.
package main

import (
	"bytes"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/trie"
)

// Non-consensus RPC annotations (for example, the reported transaction
// hash or sender) are never used for attribution. A receipt proves neither.
func heldBatches(raw []byte, limit int) map[int][]object {
	must(bytes.Count(raw, []byte{'\n'}) <= 16384, "receipt lines")
	batches := map[int][]object{}
	groups := 0
	for _, line := range bytes.Split(raw, []byte{'\n'}) {
		line = bytes.TrimSuffix(line, []byte{'\r'})
		if len(line) == 0 {
			continue
		}
		groups++
		must(groups <= 16384, "group bound")
		if bytes.HasPrefix(bytes.TrimSpace(line), []byte("{")) {
			var wrapper object
			decode(line, &wrapper)
			fields(wrapper, "jsonrpc result", "id")
			must(string(wrapper["jsonrpc"]) == `"2.0"`, "receipt envelope")
			line = wrapper["result"]
		}
		var rows []object
		decode(line, &rows)
		must(rows != nil && len(rows) <= 128, "receipt array")
		if len(rows) == 0 {
			continue
		} // empty sets are inferred from committed headers
		var n hexutil.Uint64
		decode(rows[0]["blockNumber"], &n)
		must(n > 0 && uint64(n) <= uint64(limit) && batches[int(n)] == nil, "receipt height")
		batches[int(n)] = rows
	}
	return batches
}

func heldReceipts(h *types.Header, rows []object) types.Receipts {
	must((len(rows) == 0) == (h.GasUsed == 0) && (h.TxHash == types.EmptyTxsHash) == (len(rows) == 0), "body shape")
	n, head := h.Number.Uint64(), h.Hash()
	if n <= 4 {
		must(len(rows) == 1, "deployment schedule")
	}
	var gas uint64
	var logIndex uint64
	group := make(types.Receipts, 0, len(rows))
	for i, m := range rows {
		fields(m, "type blockNumber blockHash transactionIndex status cumulativeGasUsed logsBloom logs",
			"from to gasUsed effectiveGasPrice contractAddress transactionHash root blobGasUsed blobGasPrice")
		var row struct {
			Type, BlockNumber, TransactionIndex, Status, CumulativeGasUsed hexutil.Uint64
			BlockHash                                                      common.Hash
			LogsBloom                                                      types.Bloom
			Logs                                                           []object
		}
		decode(encode(m), &row)
		must(row.Type <= 2 && uint64(row.BlockNumber) == n && row.BlockHash == head && int(row.TransactionIndex) == i, "receipt position")
		must(row.Status <= 1 && row.Logs != nil && (row.Status == 1 || (n > 4 && len(row.Logs) == 0)), "failed call")
		must(uint64(row.CumulativeGasUsed) > gas && uint64(row.CumulativeGasUsed) <= h.GasUsed, "cumulative gas")
		gas = uint64(row.CumulativeGasUsed)
		r := &types.Receipt{Type: uint8(row.Type), Status: uint64(row.Status), CumulativeGasUsed: gas, Bloom: row.LogsBloom}
		for _, event := range row.Logs {
			fields(event, "address topics data", "removed blockHash blockNumber transactionIndex logIndex transactionHash blockTimestamp")
			for k, want := range map[string]any{"removed": false, "blockHash": head, "blockNumber": row.BlockNumber, "transactionIndex": row.TransactionIndex, "logIndex": hexutil.Uint64(logIndex)} {
				if v, ok := event[k]; ok {
					must(bytes.Equal(v, encode(want)), "log position")
				}
			}
			var l struct {
				Address common.Address
				Topics  []common.Hash
				Data    hexutil.Bytes
			}
			decode(encode(event), &l)
			must(logIndex < 1024 && len(l.Topics) > 0 && len(l.Topics) <= 4 && len(l.Data) <= 16384, "log budget")
			r.Logs = append(r.Logs, &types.Log{Address: l.Address, Topics: l.Topics, Data: l.Data})
			logIndex++
		}
		must(types.CreateBloom(r) == r.Bloom, "receipt bloom")
		group = append(group, r)
	}
	must(gas == h.GasUsed && types.MergeBloom(group) == h.Bloom &&
		types.DeriveSha(group, trie.NewStackTrie(nil)) == h.ReceiptHash, "receipt root")
	return group
}
