// Read a retained, ordered RLP block stream. Emit only to the private caller.
// No RPC, signing, storage provider or operator settings.
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"math/big"
	"os"
	"strconv"
	"strings"

	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
)

type envelope struct {
	Raw, Hash, Payer, Target, Nonce, Gas, Value, FeeCap, Tip string
	Type                                                     uint8
}
type height struct {
	Number                           int
	Block, Parent, Root, ReceiptRoot string
	Packets                          []envelope
}

func check(ok bool) {
	if !ok {
		panic("invalid input")
	}
}

func inspect(data []byte) []height {
	check(len(data) > 0 && len(data) <= 8<<20)
	id := big.NewInt(11155111)
	signer := types.LatestSignerForChainID(id)
	rows := []height{}
	known := make(map[string]bool)
	stream := rlp.NewStream(bytes.NewReader(data), uint64(len(data)))
	var rawSize int
	var canonicalStream bytes.Buffer
	for {
		var b types.Block
		err := stream.Decode(&b)
		if err == io.EOF {
			break
		}
		check(err == nil && len(rows) < 4096)
		n := len(rows) + 1
		h := b.Header()
		check(h.Number != nil && h.Number.IsUint64() && h.Number.Uint64() == uint64(n))
		check(len(b.Uncles()) == 0 && h.UncleHash == types.EmptyUncleHash)
		check(h.WithdrawalsHash != nil && *h.WithdrawalsHash == types.EmptyWithdrawalsHash &&
			b.Withdrawals() != nil && len(b.Withdrawals()) == 0)
		check(h.Difficulty != nil && h.Difficulty.Sign() == 0 && h.BaseFee != nil && h.BaseFee.Sign() >= 0 &&
			h.BlobGasUsed != nil && *h.BlobGasUsed == 0 && h.ExcessBlobGas != nil && h.ParentBeaconRoot != nil && h.RequestsHash == nil)
		check(n == 1 || rows[n-2].Block == h.ParentHash.Hex())
		txs := b.Transactions()
		check(len(txs) <= 128 && types.DeriveSha(txs, trie.NewStackTrie(nil)) == h.TxHash)
		row := height{n, b.Hash().Hex(), b.ParentHash().Hex(), h.TxHash.Hex(), h.ReceiptHash.Hex(), []envelope{}}
		for _, tx := range txs {
			check(tx != nil && tx.Type() <= 2 && tx.Protected() && tx.ChainId().Cmp(id) == 0)
			raw, err := tx.MarshalBinary()
			rawSize += len(raw)
			check(err == nil && len(raw) > 0 && len(raw) <= 131072 && rawSize <= 8<<20)
			digest := crypto.Keccak256Hash(raw)
			check(digest == tx.Hash() && !known[digest.Hex()] && len(known) < 8192)
			known[digest.Hex()] = true
			var reopened types.Transaction
			check(reopened.UnmarshalBinary(raw) == nil && reopened.Hash() == digest && reopened.Type() == tx.Type())
			canonical, err := reopened.MarshalBinary()
			check(err == nil && bytes.Equal(canonical, raw))
			payer, err := types.Sender(signer, &reopened)
			check(err == nil && tx.GasFeeCap().Cmp(tx.GasTipCap()) >= 0 && tx.GasFeeCap().Cmp(h.BaseFee) >= 0)
			target := ""
			if tx.To() != nil {
				target = strings.ToLower(tx.To().Hex())
			}
			row.Packets = append(row.Packets, envelope{hexutil.Encode(raw), digest.Hex(), strings.ToLower(payer.Hex()), target,
				strconv.FormatUint(tx.Nonce(), 10), strconv.FormatUint(tx.Gas(), 10), tx.Value().String(),
				tx.GasFeeCap().String(), tx.GasTipCap().String(), tx.Type()})
		}
		check(rlp.Encode(&canonicalStream, &b) == nil)
		rows = append(rows, row)
	}
	check(len(rows) >= 5 && bytes.Equal(data, canonicalStream.Bytes()))
	return rows
}
func main() {
	defer func() {
		if recover() != nil {
			fmt.Fprintln(os.Stderr, "INCOMPLETE. Invalid local block bodies.")
			os.Exit(2)
		}
	}()
	check(len(os.Args) == 1)
	raw, err := io.ReadAll(io.LimitReader(os.Stdin, (8<<20)+1))
	check(err == nil)
	rows := inspect(raw)
	buf, err := json.Marshal(rows)
	check(err == nil && len(buf) <= 24<<20)
	n, err := os.Stdout.Write(buf)
	check(err == nil && n == len(buf))
}
