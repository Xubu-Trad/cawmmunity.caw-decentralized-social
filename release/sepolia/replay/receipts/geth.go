// Export the consensus bytes from a private, freshly materialized Geth replay.
// The caller must first authenticate the header and run independent/roots.go
// on this same snapshot for signature, RPC label and derived field checks.
package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/params"
	"github.com/ethereum/go-ethereum/trie"
)

type row struct {
	Hash    common.Hash   `json:"transactionHash"`
	Receipt hexutil.Bytes `json:"receipt"`
}

// Derive the trie from the exact ordered bytes sent to the comparator.
// A typed receipt is already prefixed. Do not wrap it in an RLP string.
type rows []row

func (r rows) Len() int                           { return len(r) }
func (r rows) EncodeIndex(i int, w *bytes.Buffer) { w.Write(r[i].Receipt) }

type report struct {
	Block        uint64      `json:"block"`
	Hash         common.Hash `json:"hash"`
	ReceiptsRoot common.Hash `json:"receiptsRoot"`
	Receipts     rows        `json:"receipts"`
}

func load(path string, limit int64, targets ...any) error {
	info, err := os.Lstat(path)
	if err != nil || !info.Mode().IsRegular() || info.Size() <= 0 || info.Size() > limit {
		return errors.New("invalid entry")
	}
	f, err := os.Open(path)
	if err != nil {
		return err
	}
	defer f.Close()
	data, err := io.ReadAll(io.LimitReader(f, info.Size()+1))
	if err != nil || int64(len(data)) != info.Size() {
		return errors.New("incomplete entry")
	}
	for _, v := range targets {
		if err := json.Unmarshal(data, v); err != nil {
			return err
		}
	}
	return nil
}

func export(dir string, expected common.Hash) error {
	var h types.Header
	var body struct {
		Hash         common.Hash
		Transactions types.Transactions
	}
	if err := load(filepath.Join(dir, "block.json"), 12<<20, &h, &body); err != nil {
		return err
	}
	txs := body.Transactions
	cfg := params.SepoliaChainConfig
	if expected == (common.Hash{}) || body.Hash != expected || h.Number == nil || !h.Number.IsUint64() ||
		!cfg.IsAmsterdam(h.Number, h.Time) || h.Hash() != expected || len(txs) == 0 || len(txs) > 4096 {
		return errors.New("unexpected block")
	}
	var receipts types.Receipts
	if err := load(filepath.Join(dir, "receipts.json"), 20<<20, &receipts); err != nil {
		return err
	}
	if len(receipts) != len(txs) {
		return errors.New("receipt count")
	}
	ordered := make(rows, len(txs))
	for i, tx := range txs {
		rc := receipts[i]
		if tx == nil || tx.BlobTxSidecar() != nil || !tx.Protected() || tx.ChainId().Cmp(cfg.ChainID) != 0 ||
			rc == nil || rc.Type != tx.Type() || len(rc.PostState) != 0 || rc.Status > 1 ||
			rc.TransactionIndex != uint(i) || rc.BlockHash != expected || rc.BlockNumber == nil || rc.BlockNumber.Cmp(h.Number) != 0 {
			return errors.New("transaction or receipt binding")
		}
		raw, err := tx.MarshalBinary()
		if err != nil || crypto.Keccak256Hash(raw) != rc.TxHash || tx.Hash() != rc.TxHash {
			return errors.New("transaction bytes")
		}
		for _, log := range rc.Logs {
			if log == nil || log.Removed || log.TxHash != rc.TxHash || log.TxIndex != uint(i) || log.BlockHash != expected {
				return errors.New("log binding")
			}
		}
		encoded, err := rc.MarshalBinary()
		if err != nil {
			return err
		}
		ordered[i] = row{rc.TxHash, encoded}
	}
	if types.DeriveSha(txs, trie.NewStackTrie(nil)) != h.TxHash ||
		types.DeriveSha(ordered, trie.NewStackTrie(nil)) != h.ReceiptHash {
		return errors.New("trie mismatch")
	}
	return json.NewEncoder(os.Stdout).Encode(report{h.Number.Uint64(), expected, h.ReceiptHash, ordered})
}

func main() {
	var expected common.Hash
	if len(os.Args) != 3 || expected.UnmarshalText([]byte(os.Args[2])) != nil || export(os.Args[1], expected) != nil {
		fmt.Fprintln(os.Stderr, "Incomplete Geth receipt export")
		os.Exit(1)
	}
}
