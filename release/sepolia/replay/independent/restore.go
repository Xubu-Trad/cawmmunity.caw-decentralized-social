//go:build ignore

// Run from ../geth with go run -mod=readonly ../independent/restore.go DIR HASH.
// Rebuild the RPC-shaped inputs to main.go and roots.go solely from an
// authenticated header, signed block body and execution witness. Receipts are
// local execution results, not an independent receipt source or finality proof.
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
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/consensus"
	"github.com/ethereum/go-ethereum/consensus/beacon"
	"github.com/ethereum/go-ethereum/consensus/ethash"
	"github.com/ethereum/go-ethereum/core"
	"github.com/ethereum/go-ethereum/core/state"
	"github.com/ethereum/go-ethereum/core/stateless"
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

type object map[string]any

func rpc(value any) (object, error) {
	data, err := json.Marshal(value)
	if err != nil {
		return nil, err
	}
	var fields object
	err = json.Unmarshal(data, &fields)
	return fields, err
}

func write(dir, name string, data []byte) error {
	f, err := os.OpenFile(filepath.Join(dir, name+".json"), os.O_CREATE|os.O_WRONLY|os.O_EXCL, 0600)
	if err != nil {
		return err
	}
	if _, err = f.Write(data); err != nil {
		f.Close()
		return err
	}
	return f.Close()
}

func restore(dir string, expected common.Hash) error {
	var header types.Header
	var label struct{ Hash common.Hash }
	var body struct {
		Transactions []hexutil.Bytes
		Withdrawals  types.Withdrawals
	}
	var rawWitness struct{ Headers, Codes, State []hexutil.Bytes }
	for _, item := range []struct {
		name  string
		limit int64
		dst   any
	}{
		{"header", 1, &header}, {"header", 1, &label}, {"body", 12, &body}, {"witness", 64, &rawWitness},
	} {
		if err := load(dir, item.name, item.limit<<20, item.dst); err != nil {
			return fmt.Errorf("invalid %s", item.name)
		}
	}
	cfg := params.SepoliaChainConfig
	if expected == (common.Hash{}) || label.Hash != expected || header.Hash() != expected || header.Number == nil || !header.Number.IsUint64() ||
		header.Difficulty == nil || header.Difficulty.Sign() != 0 || header.BaseFee == nil || header.ExcessBlobGas == nil || header.BlobGasUsed == nil ||
		header.GasLimit > 500000000 || header.GasUsed > header.GasLimit || header.UncleHash != types.EmptyUncleHash || !cfg.IsAmsterdam(header.Number, header.Time) {
		return errors.New("wrong execution header or unsupported profile")
	}
	if len(body.Transactions) == 0 || len(body.Transactions) > 4096 || header.WithdrawalsHash == nil || body.Withdrawals == nil {
		return errors.New("invalid body")
	}
	for _, w := range body.Withdrawals {
		if w == nil {
			return errors.New("missing withdrawal")
		}
	}
	signer := types.MakeSigner(cfg, header.Number, header.Time)
	txs := make(types.Transactions, len(body.Transactions))
	senders := make([]common.Address, len(txs))
	var blobs uint64
	for i, raw := range body.Transactions {
		tx := new(types.Transaction)
		if err := tx.UnmarshalBinary(raw); err != nil || tx.BlobTxSidecar() != nil || !tx.Protected() || tx.ChainId().Cmp(cfg.ChainID) != 0 {
			return fmt.Errorf("invalid transaction %d", i)
		}
		canonical, err := tx.MarshalBinary()
		if err != nil || !bytes.Equal(canonical, raw) || crypto.Keccak256Hash(raw) != tx.Hash() {
			return fmt.Errorf("noncanonical transaction %d", i)
		}
		senders[i], err = types.Sender(signer, tx)
		if err != nil {
			return fmt.Errorf("transaction signature %d", i)
		}
		txs[i] = tx
		blobs += tx.BlobGas()
	}
	if blobs != *header.BlobGasUsed || types.DeriveSha(txs, trie.NewStackTrie(nil)) != header.TxHash ||
		types.DeriveSha(body.Withdrawals, trie.NewStackTrie(nil)) != *header.WithdrawalsHash {
		return errors.New("body commitment")
	}
	if len(rawWitness.Headers) == 0 || len(rawWitness.Headers) > 256 {
		return errors.New("witness header count")
	}
	witness := stateless.ExtWitness{Codes: rawWitness.Codes, State: rawWitness.State}
	for _, enc := range rawWitness.Headers {
		var h types.Header
		if err := rlp.DecodeBytes(enc, &h); err != nil {
			return err
		}
		witness.Headers = append(witness.Headers, &h)
	}
	for _, h := range witness.Headers {
		if h == nil || h.Number == nil || !h.Number.IsUint64() {
			return errors.New("invalid ancestor")
		}
	}
	var w stateless.Witness
	if e := w.FromExtWitness(&witness); e != nil {
		return e
	}
	child := &header
	for _, h := range w.Headers {
		if child.ParentHash != h.Hash() || child.Number.Uint64() != h.Number.Uint64()+1 {
			return errors.New("unlinked witness header")
		}
		child = h
	}
	db := w.MakeHashDB()
	defer db.Close()
	tree := triedb.NewDatabase(db, triedb.HashDefaults)
	defer tree.Close()
	s, err := state.New(w.Root(), state.NewDatabase(tree, state.NewCodeDB(db)))
	if err != nil {
		return err
	}
	block := types.NewBlockWithHeader(&header).WithBody(types.Body{Transactions: txs, Withdrawals: body.Withdrawals})
	chain := history{w.Headers, beacon.New(ethash.NewFaker())}
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	config := vm.Config{DisableParallelExecution: true}
	result, err := core.NewStateProcessor(chain).Process(ctx, block, s, nil, nil, config, nil, nil)
	if err != nil {
		return err
	}
	if err = core.NewBlockValidator(chain.Config(), nil).ValidateState(block, s, result, false, nil); err != nil {
		return err
	}
	if err = s.Error(); err != nil {
		return err
	}

	if len(result.Receipts) != len(txs) {
		return errors.New("receipt count")
	}
	output, err := rpc(&header)
	if err != nil {
		return err
	}
	records := make([]object, len(txs))
	receipts := make([]object, len(txs))
	for i, rc := range result.Receipts {
		if rc.Logs == nil {
			rc.Logs = []*types.Log{}
		}
		for _, log := range rc.Logs {
			if log.Topics == nil {
				log.Topics = []common.Hash{}
			}
		}
		record, err := rpc(txs[i])
		if err != nil {
			return err
		}
		record["from"], record["transactionIndex"] = senders[i], hexutil.Uint64(i)
		record["blockHash"], record["blockNumber"] = expected, hexutil.Uint64(header.Number.Uint64())
		record["gasPrice"] = (*hexutil.Big)(rc.EffectiveGasPrice)
		records[i] = record
		receipt, err := rpc(rc)
		if err != nil {
			return err
		}
		receipt["from"], receipt["to"] = senders[i], txs[i].To()
		// Geth omits the zero type in JSON for legacy transactions. RPC
		// consumers require the explicit type and a null non-creation address.
		receipt["type"] = hexutil.Uint64(rc.Type)
		delete(receipt, "root")
		if rc.ContractAddress == (common.Address{}) {
			receipt["contractAddress"] = nil
		}
		receipts[i] = receipt
	}
	output["transactions"], output["withdrawals"], output["uncles"] = records, body.Withdrawals, []common.Hash{}
	b, err := json.Marshal(output)
	if err != nil || len(b) > 12<<20 {
		return errors.New("block export")
	}
	r, err := json.Marshal(receipts)
	if err != nil || len(r) > 20<<20 {
		return errors.New("receipt export")
	}
	if err = write(dir, "block", b); err != nil {
		return err
	}
	return write(dir, "receipts", r)
}

func main() {
	var expected common.Hash
	if len(os.Args) != 3 || expected.UnmarshalText([]byte(os.Args[2])) != nil {
		fmt.Fprintln(os.Stderr, "expected DIRECTORY EXECUTION_HASH")
		os.Exit(1)
	}
	if err := restore(os.Args[1], expected); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
