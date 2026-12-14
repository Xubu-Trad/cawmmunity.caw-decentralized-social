// Offline Sepolia block replay. The caller must authenticate the execution
// hash independently. Only replay-finalized.mjs supplies the consensus check.
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"reflect"
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/consensus"
	"github.com/ethereum/go-ethereum/consensus/beacon"
	"github.com/ethereum/go-ethereum/consensus/ethash"
	"github.com/ethereum/go-ethereum/core"
	"github.com/ethereum/go-ethereum/core/state"
	"github.com/ethereum/go-ethereum/core/stateless"
	"github.com/ethereum/go-ethereum/core/tracing"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/core/vm"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/params"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
	"github.com/ethereum/go-ethereum/triedb"
)

type history struct {
	headers []*types.Header
	engine  consensus.Engine
}

func (c history) Config() *params.ChainConfig  { return params.SepoliaChainConfig }
func (c history) Engine() consensus.Engine     { return c.engine }
func (c history) CurrentHeader() *types.Header { return c.headers[0] }
func (c history) GetHeaderByHash(h common.Hash) *types.Header {
	for _, p := range c.headers {
		if p.Hash() == h {
			return p
		}
	}
	return nil
}
func (c history) GetHeaderByNumber(n uint64) *types.Header {
	for _, p := range c.headers {
		if p.Number.Uint64() == n {
			return p
		}
	}
	return nil
}
func (c history) GetHeader(h common.Hash, n uint64) *types.Header {
	p := c.GetHeaderByNumber(n)
	if p != nil && p.Hash() == h {
		return p
	}
	return nil
}

func load(dir, name string, limit int64, out any) error {
	f, e := os.Open(filepath.Join(dir, name+".json"))
	if e != nil {
		return e
	}
	defer f.Close()
	b, e := io.ReadAll(io.LimitReader(f, limit+1))
	if e != nil {
		return e
	}
	if int64(len(b)) > limit {
		return fmt.Errorf("%s too large", name)
	}
	return json.Unmarshal(b, out)
}

type payload struct {
	Hash         common.Hash
	Transactions types.Transactions
	Withdrawals  types.Withdrawals
	Uncles       []common.Hash
}
type txLabel struct {
	Hash             common.Hash
	From             common.Address
	BlockHash        common.Hash
	BlockNumber      hexutil.Uint64
	TransactionIndex hexutil.Uint64
}
type receiptLabel struct {
	From                     *common.Address
	To                       *common.Address
	Status, TransactionIndex *hexutil.Uint64
}
type summary struct {
	ParentHash                                                   common.Hash
	Sender                                                       *senderChange `json:",omitempty"`
	OtherEmitters                                                []common.Address
	Block                                                        uint64
	Hash, ParentState, StateRoot, TransactionsRoot, ReceiptsRoot common.Hash
	Transactions, Successful, Reverted, Logs                     int
	BlockGasUsed, ReceiptCumulativeGas                           uint64
	RequiresExternalFinality                                     bool
	Selected                                                     *types.Receipt `json:",omitempty"`
}

// These are transaction boundaries, not a comparison of two block tips.
type senderChange struct {
	Address                 common.Address
	Before, After           string
	NonceBefore, NonceAfter uint64
}

func replay(dir string, expected common.Hash, selected *common.Hash) (summary, error) {
	var out summary
	var header types.Header
	var body payload
	var labels struct{ Transactions []txLabel }
	var supplied types.Receipts
	var receiptLabels []receiptLabel
	var rawWitness struct{ Headers, Codes, State []hexutil.Bytes }
	for _, item := range []struct {
		name  string
		limit int64
		dst   any
	}{
		{"block", 12, &header}, {"block", 12, &body}, {"block", 12, &labels}, {"receipts", 20, &supplied}, {"receipts", 20, &receiptLabels}, {"witness", 64, &rawWitness}} {
		if err := load(dir, item.name, item.limit<<20, item.dst); err != nil {
			return out, fmt.Errorf("%s: %w", item.name, err)
		}
	}
	if header.Difficulty == nil || header.Hash() != expected || body.Hash != expected || header.Number == nil || !header.Number.IsUint64() || !params.SepoliaChainConfig.IsAmsterdam(header.Number, header.Time) || header.GasLimit > 500000000 || header.Difficulty.Sign() != 0 {
		return out, errors.New("wrong execution header or unsupported profile")
	}
	txs := body.Transactions
	if len(txs) == 0 || len(txs) > 4096 || len(supplied) != len(txs) || len(body.Uncles) != 0 || header.UncleHash != types.EmptyUncleHash {
		return out, errors.New("invalid body size or uncle list")
	}
	if header.WithdrawalsHash == nil || body.Withdrawals == nil {
		return out, errors.New("missing withdrawals")
	}
	for _, w := range body.Withdrawals {
		if w == nil {
			return out, errors.New("nil withdrawal")
		}
	}
	if types.DeriveSha(body.Withdrawals, trie.NewStackTrie(nil)) != *header.WithdrawalsHash {
		return out, errors.New("withdrawal trie mismatch")
	}
	signer := types.MakeSigner(params.SepoliaChainConfig, header.Number, header.Time)
	var logIndex uint
	var cumulative uint64
	var blobs uint64
	for i, tx := range txs {
		rc := supplied[i]
		label := labels.Transactions[i]
		if tx == nil || rc == nil || tx.BlobTxSidecar() != nil || !tx.Protected() || tx.ChainId().Cmp(params.SepoliaChainConfig.ChainID) != 0 {
			return out, fmt.Errorf("unsupported transaction %d", i)
		}
		raw, e := tx.MarshalBinary()
		if e != nil || crypto.Keccak256Hash(raw) != label.Hash || tx.Hash() != label.Hash {
			return out, fmt.Errorf("transaction hash %d", i)
		}
		sender, e := types.Sender(signer, tx)
		if e != nil || sender != label.From || label.BlockHash != expected || uint64(label.BlockNumber) != header.Number.Uint64() || uint64(label.TransactionIndex) != uint64(i) {
			return out, fmt.Errorf("transaction binding %d", i)
		}
		blobs += uint64(len(tx.BlobHashes()))
		meta := receiptLabels[i]
		if meta.From == nil || *meta.From != sender || !reflect.DeepEqual(meta.To, tx.To()) || meta.Status == nil || meta.TransactionIndex == nil {
			return out, fmt.Errorf("receipt metadata %d", i)
		}
		if rc.TxHash != label.Hash || rc.BlockHash != expected || rc.BlockNumber == nil || rc.BlockNumber.Cmp(header.Number) != 0 || rc.TransactionIndex != uint(i) || rc.Type != tx.Type() || rc.Status > 1 || len(rc.PostState) != 0 || rc.CumulativeGasUsed <= cumulative || rc.CumulativeGasUsed-cumulative != rc.GasUsed {
			return out, fmt.Errorf("receipt binding %d", i)
		}
		cumulative = rc.CumulativeGasUsed
		for _, l := range rc.Logs {
			if l == nil || l.Removed || l.Index != logIndex || l.TxHash != label.Hash || l.TxIndex != uint(i) || l.BlockHash != expected || l.BlockNumber != header.Number.Uint64() {
				return out, fmt.Errorf("log binding %d", i)
			}
			logIndex++
		}
	}
	if header.BlobGasUsed == nil || *header.BlobGasUsed != blobs*params.BlobTxBlobGasPerBlob {
		return out, errors.New("blob count mismatch")
	}
	if types.DeriveSha(txs, trie.NewStackTrie(nil)) != header.TxHash {
		return out, errors.New("transaction trie mismatch")
	}
	if types.DeriveSha(supplied, trie.NewStackTrie(nil)) != header.ReceiptHash {
		return out, errors.New("receipt trie mismatch")
	}

	if len(rawWitness.Headers) == 0 || len(rawWitness.Headers) > 256 {
		return out, errors.New("witness header count")
	}
	witness := stateless.ExtWitness{Codes: rawWitness.Codes, State: rawWitness.State}
	for _, enc := range rawWitness.Headers {
		var h types.Header
		if err := rlp.DecodeBytes(enc, &h); err != nil {
			return out, err
		}
		witness.Headers = append(witness.Headers, &h)
	}
	for _, h := range witness.Headers {
		if h == nil || h.Number == nil || !h.Number.IsUint64() {
			return out, errors.New("invalid ancestor")
		}
	}
	var w stateless.Witness
	if e := w.FromExtWitness(&witness); e != nil {
		return out, e
	}
	child := &header
	for _, h := range w.Headers {
		if child.ParentHash != h.Hash() || child.Number.Uint64() != h.Number.Uint64()+1 {
			return out, errors.New("unlinked witness header")
		}
		child = h
	}
	db := w.MakeHashDB()
	defer db.Close()
	tree := triedb.NewDatabase(db, triedb.HashDefaults)
	defer tree.Close()
	s, err := state.New(w.Root(), state.NewDatabase(tree, state.NewCodeDB(db)))
	if err != nil {
		return out, err
	}
	block := types.NewBlockWithHeader(&header).WithBody(types.Body{Transactions: txs, Withdrawals: body.Withdrawals})
	chain := history{w.Headers, beacon.New(ethash.NewFaker())}
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	var change *senderChange
	config := vm.Config{DisableParallelExecution: true}
	if selected != nil {
		var active bool
		config.Tracer = &tracing.Hooks{
			OnTxStart: func(_ *tracing.VMContext, tx *types.Transaction, from common.Address) {
				active = tx.Hash() == *selected
				if active {
					change = &senderChange{Address: from, Before: s.GetBalance(from).Dec(), NonceBefore: s.GetNonce(from)}
				}
			},
			OnTxEnd: func(_ *types.Receipt, _ error) {
				if active {
					change.After = s.GetBalance(change.Address).Dec()
					change.NonceAfter = s.GetNonce(change.Address)
					active = false
				}
			},
		}
	}
	result, err := core.NewStateProcessor(chain).Process(ctx, block, s, nil, nil, config, nil, nil)
	if err != nil {
		return out, err
	}
	if err = core.NewBlockValidator(chain.Config(), nil).ValidateState(block, s, result, false, nil); err != nil {
		return out, err
	}
	if err = s.Error(); err != nil {
		return out, err
	}
	if len(result.Receipts) != len(supplied) {
		return out, errors.New("receipt count mismatch")
	}
	out = summary{RequiresExternalFinality: true, Block: block.NumberU64(), Hash: expected, ParentState: w.Root(), StateRoot: header.Root, TransactionsRoot: header.TxHash, ReceiptsRoot: header.ReceiptHash, Transactions: len(txs), Logs: int(logIndex), BlockGasUsed: result.GasUsed, ReceiptCumulativeGas: cumulative}
	out.ParentHash = header.ParentHash
	out.OtherEmitters = []common.Address{}
	seen := make(map[common.Address]bool)
	for i, got := range result.Receipts {
		want := supplied[i]
		a, ea := got.MarshalBinary()
		b, eb := want.MarshalBinary()
		if ea != nil || eb != nil || !bytes.Equal(a, b) || got.TxHash != want.TxHash || got.GasUsed != want.GasUsed || got.ContractAddress != want.ContractAddress || got.BlobGasUsed != want.BlobGasUsed || !reflect.DeepEqual(got.BlobGasPrice, want.BlobGasPrice) || !reflect.DeepEqual(got.EffectiveGasPrice, want.EffectiveGasPrice) {
			return out, fmt.Errorf("local receipt %d differs", i)
		}
		if got.Status == types.ReceiptStatusSuccessful {
			out.Successful++
		} else {
			out.Reverted++
		}
		if selected != nil && got.TxHash == *selected {
			out.Selected = got
			if change == nil || change.After == "" || change.Address != labels.Transactions[i].From {
				return out, errors.New("missing replay sender boundaries")
			}
			out.Sender = change
		} else if selected != nil {
			for _, log := range got.Logs {
				if !seen[log.Address] {
					out.OtherEmitters = append(out.OtherEmitters, log.Address)
					seen[log.Address] = true
				}
			}
		}
	}
	if selected != nil && out.Selected == nil {
		return out, errors.New("selected transaction absent")
	}
	return out, nil
}

func run() error {
	if len(os.Args) != 3 && len(os.Args) != 4 {
		return errors.New("expected DIRECTORY EXECUTION_HASH [TRANSACTION_HASH]")
	}
	var expected common.Hash
	if err := expected.UnmarshalText([]byte(os.Args[2])); err != nil {
		return err
	}
	var tx *common.Hash
	if len(os.Args) == 4 {
		tx = new(common.Hash)
		if err := tx.UnmarshalText([]byte(os.Args[3])); err != nil {
			return err
		}
	}
	report, err := replay(os.Args[1], expected, tx)
	if err != nil {
		return err
	}
	return json.NewEncoder(os.Stdout).Encode(report)
}
func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
