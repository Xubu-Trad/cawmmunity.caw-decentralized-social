// Read one bounded JSON file of ordinary local RPC results. No RPC is made.
package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"math/big"
	"strings"
	"unicode/utf8"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/rawdb"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
	"github.com/ethereum/go-ethereum/triedb"
)

const maxResponses = 8 << 20

// Reject duplicate or case-aliased JSON keys before any typed decoding.
// Archive replies are never instructions. Only canonical field names used
// by the checker select observations.
func scanResponse(data []byte) {
	must(len(data) > 0 && len(data) <= maxResponses && utf8.Valid(data), "size and encoding")
	d := json.NewDecoder(bytes.NewReader(data))
	d.UseNumber()
	remaining := 200000
	var walk func(int)
	walk = func(depth int) {
		remaining--
		must(remaining >= 0 && depth <= 24, "bounded JSON")
		c, ok := value(d.Token()).(json.Delim)
		if !ok {
			return
		}
		must(c == '{' || c == '[', "object or array")
		names := map[string]bool{}
		for d.More() {
			if c == '{' {
				k := value(d.Token()).(string)
				must(len(k) > 0 && len(k) < 128, "key")
				for _, r := range k {
					must(r >= 33 && r < 127, "ASCII RPC fields")
				}
				k = strings.ToLower(k)
				must(!names[k], "duplicate field")
				names[k] = true
			}
			walk(depth + 1)
		}
		_ = value(d.Token())
	}
	walk(0)
	_, err := d.Token()
	must(err == io.EOF, "trailing data")
}
func fields(raw []byte, required string, closed bool) map[string]json.RawMessage {
	m := parse[map[string]json.RawMessage](raw)
	names := strings.Fields(required)
	if closed {
		must(len(m) == len(names), "exact field set")
	}
	for _, k := range names {
		must(len(m[k]) > 0 && !bytes.Equal(m[k], []byte("null")), "required value")
	}
	return m
}

type openingNodes [][]byte

func (n *openingNodes) Put(k, v []byte) error {
	must(bytes.Equal(crypto.Keccak256(v), k), "proof label")
	*n = append(*n, bytes.Clone(v))
	return nil
}
func (n *openingNodes) Delete([]byte) error { return errors.New("read only") }
func firstPath(bodies [][]byte) (common.Hash, [][]byte) {
	data := triedb.NewDatabase(rawdb.NewMemoryDatabase(), nil)
	defer data.Close()
	t := trie.NewEmpty(data)
	for i, body := range bodies {
		must(t.Update(rlp.AppendUint64(nil, uint64(i)), body) == nil, "trie leaf")
	}
	var p openingNodes
	must(t.Prove(rlp.AppendUint64(nil, 0), &p) == nil, "proof")
	return t.Hash(), p
}
func fromHeader(raw json.RawMessage) *types.Header {
	m := fields(raw, "number hash parentHash stateRoot receiptsRoot transactionsRoot timestamp gasUsed gasLimit baseFeePerGas", false)
	h := parse[*types.Header](raw)
	must(h.Hash() == parse[common.Hash](m["hash"]), "header hash")
	return h
}

// Rebuild both complete ordered tries and independently compare the account
// fields against the value proven under the parent. Only index zero is used.
func checkResponses(data []byte, pins openingPins) (out openingResult, err error) {
	defer func() {
		if recover() != nil {
			out = openingResult{}
			err = errors.New("incomplete RPC evidence")
		}
	}()
	scanResponse(data)
	m := fields(data, "parent child transactions receipts proof balance nonce code", true)
	parent, child := fromHeader(m["parent"]), fromHeader(m["child"])
	must(child.Hash() == pins.Child && parent.Hash() == child.ParentHash, "wrong block")
	txs := parse[[]hexutil.Bytes](m["transactions"])
	rs := parse[[]json.RawMessage](m["receipts"])
	must(len(txs) > 0 && len(txs) <= 512 && len(txs) == len(rs), "one complete bounded block")
	var before uint64
	var bodies, receipts [][]byte
	var bloom types.Bloom
	for i, r := range rs {
		fields(r, "blockHash blockNumber transactionIndex transactionHash status type gasUsed cumulativeGasUsed logs logsBloom", false)
		tx := new(types.Transaction)
		must(tx.UnmarshalBinary(txs[i]) == nil && bytes.Equal(value(tx.MarshalBinary()), txs[i]), "transaction")
		rec := parse[*types.Receipt](r)
		must(rec.BlockHash == pins.Child && rec.BlockNumber.Cmp(child.Number) == 0 &&
			rec.TransactionIndex == uint(i) && rec.Type == tx.Type() && rec.TxHash == tx.Hash() &&
			len(rec.PostState) == 0 && rec.Status <= 1 && rec.CumulativeGasUsed > before &&
			rec.CumulativeGasUsed-before == rec.GasUsed && rec.GasUsed <= tx.Gas() &&
			rec.Bloom == types.CreateBloom(rec), "receipt binding")
		before = rec.CumulativeGasUsed
		for j, k := range rec.Bloom {
			bloom[j] |= k
		}
		bodies = append(bodies, txs[i])
		receipts = append(receipts, value(rec.MarshalBinary()))
	}
	must(before == child.GasUsed && bloom == child.Bloom, "gas and bloom")
	th, txPath := firstPath(bodies)
	rh, rPath := firstPath(receipts)
	must(th == child.TxHash && rh == child.ReceiptHash, "transaction and receipt roots")
	p := fields(m["proof"], "address balance nonce storageHash codeHash accountProof storageProof", true)
	must(parse[common.Address](p["address"]) == pins.Authority &&
		len(parse[[]json.RawMessage](p["storageProof"])) == 0, "account request")
	x := opening{Version: openingVersion, Parent: value(rlp.EncodeToBytes(parent)), Child: value(rlp.EncodeToBytes(child)),
		RawTx: bodies[0], RawReceipt: receipts[0], Transactions: txPath, Receipts: rPath}
	for _, v := range parse[[]hexutil.Bytes](p["accountProof"]) {
		x.Account = append(x.Account, v)
	}
	got := value(checkOpening(value(rlp.EncodeToBytes(x)), pins))
	for _, set := range []map[string]json.RawMessage{m, p} {
		balance := parse[hexutil.Big](set["balance"])
		must((*big.Int)(&balance).String() == got.BalanceWei &&
			uint64(parse[hexutil.Uint64](set["nonce"])) == got.AccountNonce, "separate observations")
	}
	code := parse[hexutil.Bytes](m["code"])
	ch, sh := parse[common.Hash](p["codeHash"]), parse[common.Hash](p["storageHash"])
	must(len(code) == 0 && ((ch == types.EmptyCodeHash && sh == types.EmptyRootHash) ||
		(!got.AccountPresent && ch == (common.Hash{}) && sh == (common.Hash{}))), "code and storage")
	got.Scope = "OFFLINE_LOCAL_PARENT_AND_COMPLETE_BLOCK_RESPONSES"
	return got, nil
}
