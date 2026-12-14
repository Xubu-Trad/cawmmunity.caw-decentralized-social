// Offline Sepolia inclusion check. The parent must authenticate the expected
// execution hash. No state witness, execution, finality or account authority
// is inferred from inclusion. Only read a private, bounded archive snapshot.
package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/consensus/misc/eip4844"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/params"
	"github.com/ethereum/go-ethereum/trie"
)

type intent struct {
	SigningHash common.Hash
	Sender      common.Address
}

type selected struct {
	Hash    common.Hash
	Index   int
	Sender  common.Address
	Status  uint64
	GasUsed uint64
	Nonce   uint64
	Logs    int
}

type summary struct {
	Block                                                                        uint64
	Hash, StateRoot, ParentHash, TransactionsRoot, ReceiptsRoot                  common.Hash
	Transactions, Successful, Reverted                                           int
	BlockGasUsed, ReceiptCumulativeGas                                           uint64
	RequiresExternalFinality, ExecutionReplayed, AccountVerified, SigningEnabled bool
	Selected                                                                     *selected `json:",omitempty"`
}

// Pointers preserve the difference between absent metadata and a real zero.
type txLabel struct {
	Hash, BlockHash                                     common.Hash
	From                                                common.Address
	BlockNumber, TransactionIndex, Type, BlockTimestamp *hexutil.Uint64
	ChainID, GasPrice                                   *hexutil.Big
}
type receiptLabel struct {
	From, To                       *common.Address
	Status, TransactionIndex, Type *hexutil.Uint64
	Logs                           []struct {
		TransactionIndex, LogIndex, BlockTimestamp *hexutil.Uint64
		Removed                                    *bool
	}
}

// Go's typed JSON decoder accepts duplicate fields and case aliases. Check
// before unmarshalling the same bytes as both consensus data and RPC labels.
func unique(d *json.Decoder, depth int) error {
	if depth > 32 {
		return errors.New("excess nesting")
	}
	start, err := d.Token()
	if err != nil {
		return err
	}
	if start != json.Delim('{') && start != json.Delim('[') {
		return nil
	}
	keys := make(map[string]bool)
	for d.More() {
		if start == json.Delim('{') {
			tok, err := d.Token()
			name, ok := tok.(string)
			if err != nil || !ok || len(name) > 128 {
				return errors.New("invalid field")
			}
			for _, ch := range name {
				if ch > 127 {
					return errors.New("non-ASCII field")
				}
			}
			name = strings.ToLower(name)
			if keys[name] {
				return errors.New("ambiguous field")
			}
			keys[name] = true
		}
		if err := unique(d, depth+1); err != nil {
			return err
		}
	}
	_, err = d.Token()
	return err
}

func decode(path string, limit int64, targets ...any) error {
	info, err := os.Lstat(path)
	if err != nil || !info.Mode().IsRegular() || info.Size() <= 0 || info.Size() > limit {
		return errors.New("invalid archive entry")
	}
	f, err := os.Open(path)
	if err != nil {
		return err
	}
	defer f.Close()
	data, err := io.ReadAll(io.LimitReader(f, limit+1))
	if err != nil || int64(len(data)) != info.Size() {
		return errors.New("archive read")
	}
	d := json.NewDecoder(bytes.NewReader(data))
	d.UseNumber()
	if err := unique(d, 0); err != nil {
		return err
	}
	for _, target := range targets {
		if err := json.Unmarshal(data, target); err != nil {
			return err
		}
	}
	return nil
}

func matches(field *hexutil.Uint64, value uint64) bool {
	return field != nil && uint64(*field) == value
}

func verify(dir string, expected common.Hash, want *intent) (summary, error) {
	var out summary
	var h types.Header
	var b struct {
		Hash         common.Hash
		Transactions types.Transactions
		Withdrawals  types.Withdrawals
		Uncles       []common.Hash
	}
	var labels struct{ Transactions []txLabel }
	var receipts types.Receipts
	var meta []receiptLabel
	if err := decode(filepath.Join(dir, "block.json"), 12<<20, &h, &b, &labels); err != nil {
		return out, err
	}
	config := params.SepoliaChainConfig
	if expected == (common.Hash{}) || b.Hash != expected || h.Number == nil || !h.Number.IsUint64() ||
		h.Difficulty == nil || h.Difficulty.Sign() != 0 || h.BaseFee == nil || h.ExcessBlobGas == nil ||
		h.BlobGasUsed == nil || h.GasLimit > 500000000 || h.GasUsed > h.GasLimit ||
		!config.IsAmsterdam(h.Number, h.Time) || h.Hash() != expected {
		return out, errors.New("header or profile mismatch")
	}
	txs := b.Transactions
	if len(txs) == 0 || len(txs) > 4096 || len(labels.Transactions) != len(txs) ||
		b.Uncles == nil || len(b.Uncles) != 0 || h.UncleHash != types.EmptyUncleHash ||
		h.WithdrawalsHash == nil || b.Withdrawals == nil {
		return out, errors.New("body shape")
	}
	for _, w := range b.Withdrawals {
		if w == nil {
			return out, errors.New("missing withdrawal")
		}
	}
	if types.DeriveSha(b.Withdrawals, trie.NewStackTrie(nil)) != *h.WithdrawalsHash {
		return out, errors.New("withdrawals root")
	}
	if err := decode(filepath.Join(dir, "receipts.json"), 20<<20, &receipts, &meta); err != nil {
		return out, err
	}
	if len(receipts) != len(txs) || len(meta) != len(txs) {
		return out, errors.New("receipt count")
	}
	signer := types.MakeSigner(config, h.Number, h.Time)
	blobPrice := eip4844.CalcBlobFee(config, &h)
	var cumulative, blobGas uint64
	var logs uint
	var picked *selected
	var successes int
	for i, tx := range txs {
		rc, label, fields := receipts[i], labels.Transactions[i], meta[i]
		if tx == nil || rc == nil || tx.BlobTxSidecar() != nil || !tx.Protected() ||
			tx.ChainId().Cmp(config.ChainID) != 0 || (label.ChainID != nil && label.ChainID.ToInt().Cmp(config.ChainID) != 0) {
			return out, fmt.Errorf("chain or transaction %d", i)
		}
		raw, err := tx.MarshalBinary()
		if err != nil || crypto.Keccak256Hash(raw) != label.Hash || tx.Hash() != label.Hash {
			return out, fmt.Errorf("signed bytes %d", i)
		}
		sender, err := types.Sender(signer, tx)
		if err != nil || sender != label.From || label.BlockHash != expected ||
			!matches(label.BlockNumber, h.Number.Uint64()) || !matches(label.TransactionIndex, uint64(i)) ||
			!matches(label.Type, uint64(tx.Type())) || label.BlockTimestamp != nil && !matches(label.BlockTimestamp, h.Time) {
			return out, fmt.Errorf("transaction binding %d", i)
		}
		to := tx.To()
		if fields.From == nil || *fields.From != sender || (fields.To == nil) != (to == nil) || to != nil && *fields.To != *to ||
			!matches(fields.Status, rc.Status) || !matches(fields.TransactionIndex, uint64(i)) ||
			!matches(fields.Type, uint64(tx.Type())) || len(rc.PostState) != 0 || rc.Status > 1 ||
			rc.Status == 0 && len(rc.Logs) != 0 || len(fields.Logs) != len(rc.Logs) ||
			rc.CumulativeGasUsed <= cumulative || rc.CumulativeGasUsed-cumulative > tx.Gas() {
			return out, fmt.Errorf("receipt metadata %d", i)
		}
		// Reconstruct every derived field from signed data, authenticated
		// header and receipt contents. Keep the supplied labels for comparison.
		derived := types.Receipt{Logs: make([]*types.Log, len(rc.Logs))}
		for j, log := range rc.Logs {
			if log == nil || len(log.Topics) > 4 {
				return out, fmt.Errorf("log %d/%d", i, j)
			}
			derived.Logs[j] = &types.Log{Address: log.Address, Topics: log.Topics, Data: log.Data}
		}
		derived.DeriveFields(signer, types.DeriveReceiptContext{
			BlockHash: expected, BlockNumber: h.Number.Uint64(), BlockTime: h.Time, BaseFee: h.BaseFee,
			BlobGasPrice: blobPrice, GasUsed: rc.CumulativeGasUsed - cumulative, LogIndex: logs, Tx: tx, TxIndex: uint(i),
		})
		if rc.TxHash != derived.TxHash || rc.TransactionIndex != derived.TransactionIndex || rc.Type != derived.Type ||
			rc.BlockHash != derived.BlockHash || rc.BlockNumber == nil || rc.BlockNumber.Cmp(derived.BlockNumber) != 0 ||
			rc.GasUsed != derived.GasUsed || rc.EffectiveGasPrice == nil || rc.EffectiveGasPrice.Cmp(derived.EffectiveGasPrice) != 0 ||
			label.GasPrice != nil && label.GasPrice.ToInt().Cmp(derived.EffectiveGasPrice) != 0 ||
			rc.ContractAddress != derived.ContractAddress || rc.BlobGasUsed != derived.BlobGasUsed ||
			(rc.BlobGasPrice == nil) != (derived.BlobGasPrice == nil) || rc.BlobGasPrice != nil && rc.BlobGasPrice.Cmp(derived.BlobGasPrice) != 0 ||
			rc.Bloom != derived.Bloom {
			return out, fmt.Errorf("receipt binding %d", i)
		}
		for j, log := range rc.Logs {
			tag, d := fields.Logs[j], derived.Logs[j]
			if tag.Removed == nil || *tag.Removed || log.Removed || log.BlockHash != d.BlockHash || log.BlockNumber != d.BlockNumber ||
				log.TxHash != d.TxHash || !matches(tag.TransactionIndex, uint64(d.TxIndex)) || !matches(tag.LogIndex, uint64(d.Index)) ||
				tag.BlockTimestamp != nil && !matches(tag.BlockTimestamp, d.BlockTimestamp) {
				return out, fmt.Errorf("log binding %d/%d", i, j)
			}
		}
		logs += uint(len(rc.Logs))
		blobGas += derived.BlobGasUsed
		cumulative = rc.CumulativeGasUsed
		if rc.Status == types.ReceiptStatusSuccessful {
			successes++
		}
		if want != nil && sender == want.Sender && signer.Hash(tx) == want.SigningHash {
			if picked != nil {
				return out, errors.New("ambiguous selection")
			}
			picked = &selected{label.Hash, i, sender, rc.Status, rc.GasUsed, tx.Nonce(), len(rc.Logs)}
		}
	}
	if types.DeriveSha(txs, trie.NewStackTrie(nil)) != h.TxHash ||
		types.DeriveSha(receipts, trie.NewStackTrie(nil)) != h.ReceiptHash ||
		types.MergeBloom(receipts) != h.Bloom || *h.BlobGasUsed != blobGas {
		return out, errors.New("transaction or receipt commitment")
	}
	if want != nil && picked == nil {
		return out, errors.New("no matching transaction")
	}
	// Amsterdam header gas and the final cumulative receipt gas can differ.
	return summary{Block: h.Number.Uint64(), Hash: expected, StateRoot: h.Root, ParentHash: h.ParentHash,
		TransactionsRoot: h.TxHash, ReceiptsRoot: h.ReceiptHash, Transactions: len(txs),
		Successful: successes, Reverted: len(txs) - successes, BlockGasUsed: h.GasUsed,
		ReceiptCumulativeGas: cumulative, RequiresExternalFinality: true, Selected: picked}, nil
}

func run(args []string) error {
	if len(args) != 2 && (len(args) != 3 || args[2] != "--intent") {
		return errors.New("arguments")
	}
	var hash common.Hash
	if err := hash.UnmarshalText([]byte(args[1])); err != nil {
		return err
	}
	var want *intent
	if len(args) == 3 {
		// Keep the local selector out of command lines and process listings.
		input, err := io.ReadAll(io.LimitReader(os.Stdin, 110))
		if err != nil || len(input) != 109 || input[66] != ' ' {
			return errors.New("intent")
		}
		want = &intent{}
		if err := want.SigningHash.UnmarshalText(input[:66]); err != nil {
			return err
		}
		if err := want.Sender.UnmarshalText(input[67:]); err != nil {
			return err
		}
	}
	report, err := verify(args[0], hash, want)
	if err != nil {
		return err
	}
	return json.NewEncoder(os.Stdout).Encode(report)
}

func main() {
	if run(os.Args[1:]) != nil {
		fmt.Fprintln(os.Stderr, "Incomplete Sepolia inclusion evidence")
		os.Exit(1)
	}
}
