//go:build return_lab

// A second implementation for two public, fictional histories only. No reader
// output supplies a required header, account, receipt or storage value.
package main

import (
	"bytes"
	"encoding/json"
	"math/big"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
)

type labInput struct {
	Roles                              [][]string
	Chain, Headers, Receipts, Programs []byte
	Stops                              [][]byte
	Display                            object
}

const earlyTip = "0x396cb0601df0772508427670d8eb8e5361b0f4618e82d69294247229eae40aee"

var labTips = []string{
	"0x9407aa7070792160cea41c56454050fd79fc5b6a498c8727f2aa86b3b8871915",
	"0x44f7c92abe691bfff598f28d36d60334f31753ae8e093e828c624c30ec94ede4",
}
var labHeights = []int{11, 12, 15, 16, 17}

func (x labInput) headers(branch int) []types.Header {
	must(string(x.Chain) == "\"0xaa36a7\"\n" && sha(x.Roles) == "b49cd77f6fed9ed5d9c63d07849cb5a92f925574ddbefefad56425e296877d8f", "fictional chain and roles")
	blocks := lines(x.Headers, 17)
	last := chain(blocks)
	must(last.Hash().Hex() == labTips[branch], "retained end")
	prove(last.Root, x.Roles, lines(x.Programs, 4))
	headers := make([]types.Header, 18)
	for i, b := range blocks {
		header := &headers[i+1]
		decode(encode(b), header)
		must(header.Number.Uint64() == uint64(i+1), "ordered headers")
	}
	must(headers[11].Hash().Hex() == earlyTip, "retained earlier stop")
	return headers
}

// Rebuild the receipt trie with Geth. These examples have no transaction
// bodies. This checks order within each block, never a sender or input.
func receiptBatch(raw []byte, n int, h types.Header) types.Receipts {
	var group []object
	decode(raw, &group)
	must(len(group) > 0 && len(group) <= 5, "receipt count")
	receipts := types.Receipts{}
	var gas uint64
	for j, item := range group {
		fields(item, "type blockNumber blockHash transactionIndex status cumulativeGasUsed logsBloom logs", "")
		var r struct {
			Type, BlockNumber, TransactionIndex, Status, CumulativeGasUsed hexutil.Uint64
			BlockHash                                                      common.Hash
			LogsBloom                                                      types.Bloom
			Logs                                                           []object
		}
		decode(encode(item), &r)
		must(r.Type <= 2 && int(r.BlockNumber) == n && int(r.TransactionIndex) == j && r.BlockHash == h.Hash(), "position")
		must(r.Status <= 1 && r.Logs != nil && (r.Status == 1 || len(r.Logs) == 0) && uint64(r.CumulativeGasUsed) > gas, "receipt")
		gas = uint64(r.CumulativeGasUsed)
		receipt := &types.Receipt{Type: uint8(r.Type), Status: uint64(r.Status), CumulativeGasUsed: gas, Bloom: r.LogsBloom}
		for _, event := range r.Logs {
			fields(event, "address topics data", "")
			var l struct {
				Address common.Address
				Topics  []common.Hash
				Data    hexutil.Bytes
			}
			decode(encode(event), &l)
			must(len(l.Topics) > 0 && len(l.Topics) <= 4 && len(l.Data) <= 8192, "event")
			receipt.Logs = append(receipt.Logs, &types.Log{Address: l.Address, Topics: l.Topics, Data: l.Data})
		}
		must(receipt.Bloom == types.CreateBloom(receipt), "receipt bloom")
		receipts = append(receipts, receipt)
	}
	must(gas == h.GasUsed && types.MergeBloom(receipts) == h.Bloom &&
		types.DeriveSha(receipts, trie.NewStackTrie(nil)) == h.ReceiptHash, "receipt commitment")
	return receipts
}

func (x labInput) receipts(headers []types.Header) []types.Receipts {
	rows := bytes.Split(bytes.TrimSuffix(x.Receipts, []byte("\n")), []byte("\n"))
	must(len(rows) == 16, "missing receipt group")
	result := make([]types.Receipts, len(headers))
	j, total, failed := 0, 0, 0
	for i := 1; i < len(headers); i++ {
		h := headers[i]
		if i == 11 {
			must(h.ReceiptHash == types.EmptyReceiptsHash && h.GasUsed == 0 && h.Bloom == (types.Bloom{}), "empty block")
			continue
		}
		result[i] = receiptBatch(rows[j], i, h)
		for _, r := range result[i] {
			total++
			if r.Status == 0 {
				failed++
				must(i == 10, "failure moved")
			}
		}
		j++
	}
	must(total == 24 && failed == 1, "history")
	return result
}

type storageTable [4]map[common.Hash]*big.Int

// Verify values including zero (proven absence). Missing input is never zero.
func storageValue(root common.Hash, m object) (common.Hash, *big.Int) {
	fields(m, "key value proof", "")
	var p struct {
		Key   common.Hash
		Value hexutil.Big
		Proof []hexutil.Bytes
	}
	decode(encode(m), &p)
	must(len(p.Proof) > 0 && len(p.Proof) <= 64, "storage path")
	db := proofDB{map[common.Hash][]byte{}, map[common.Hash]bool{}}
	for _, node := range p.Proof {
		k := crypto.Keccak256Hash(node)
		must(len(node) > 0 && len(node) <= 8192 && db.values[k] == nil, "storage node")
		db.values[k] = node
	}
	leaf, err := trie.VerifyProof(root, crypto.Keccak256(p.Key[:]), &db)
	must(err == nil && len(db.values) == len(db.seen), "storage membership")
	v := new(big.Int)
	if leaf != nil {
		must(rlp.DecodeBytes(leaf, v) == nil && v.Sign() > 0 && v.BitLen() <= 256, "stored integer")
	}
	must(v.Cmp(p.Value.ToInt()) == 0, "claimed value")
	return p.Key, v
}

// Each response must prove the account at this height, even if the
// address has already appeared in another group.
func labState(raw []byte, root common.Hash, roles [][]string, count int) storageTable {
	var result storageTable
	for i := range result {
		result[i] = map[common.Hash]*big.Int{}
	}
	for _, row := range lines(raw, 6) {
		var slots []object
		decode(row["storageProof"], &slots)
		must(len(slots) > 0 && len(slots) <= 16, "group")
		row["storageProof"] = json.RawMessage("[]")
		index := -1
		for i, role := range roles {
			if bytes.Equal(row["address"], encode(role[0])) {
				index = i
			}
		}
		must(index >= 0, "program")
		prove(root, roles[index:index+1], []object{row})
		var storage common.Hash
		decode(row["storageHash"], &storage)
		for _, slot := range slots {
			key, v := storageValue(storage, slot)
			must(result[index][key] == nil, "duplicate key")
			result[index][key] = v
			count--
		}
	}
	must(count == 0, "incomplete coverage")
	return result
}
