// Read-only candidate search. Labels are ignored. The parent verifier must
// still authenticate the header, replay the entire block and select this hash.
package main

import (
	"encoding/json"
	"errors"
	"io"
	"os"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/params"
)

type candidate struct {
	Hash        common.Hash
	SigningHash common.Hash
	Sender      common.Address
	To          *common.Address
	Nonce       hexutil.Uint64
	Raw         hexutil.Bytes
}

func index() error {
	const limit = 12 << 20
	input, err := io.ReadAll(io.LimitReader(os.Stdin, limit+1))
	if err != nil || len(input) > limit {
		return errors.New("block read")
	}
	var block struct{ Transactions types.Transactions }
	var header types.Header
	if json.Unmarshal(input, &block) != nil || json.Unmarshal(input, &header) != nil ||
		header.Number == nil || !header.Number.IsUint64() || len(block.Transactions) == 0 || len(block.Transactions) > 4096 {
		return errors.New("block data")
	}
	cfg := params.SepoliaChainConfig
	signer := types.MakeSigner(cfg, header.Number, header.Time)
	out := make([]candidate, 0, len(block.Transactions))
	for _, tx := range block.Transactions {
		if tx == nil || !tx.Protected() || tx.ChainId().Cmp(cfg.ChainID) != 0 || tx.BlobTxSidecar() != nil {
			return errors.New("transaction format")
		}
		raw, err := tx.MarshalBinary()
		if err != nil || crypto.Keccak256Hash(raw) != tx.Hash() {
			return errors.New("signed transaction")
		}
		sender, err := types.Sender(signer, tx)
		if err != nil {
			return err
		}
		out = append(out, candidate{tx.Hash(), signer.Hash(tx), sender, tx.To(), hexutil.Uint64(tx.Nonce()), raw})
	}
	return json.NewEncoder(os.Stdout).Encode(out)
}
func main() {
	if index() != nil {
		os.Exit(1)
	}
}
