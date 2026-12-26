package main

import (
	"bytes"
	"math/big"
	"testing"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
)

// Empty invented bodies exercise framing, not funded history. No signing.
func invented(t *testing.T, alter func(*types.Header, *types.Body)) []byte {
	t.Helper()
	var raw bytes.Buffer
	parent := common.HexToHash("0x01")
	for i := int64(1); i <= 5; i++ {
		zero := uint64(0)
		w := types.EmptyWithdrawalsHash
		root := common.Hash{}
		h := &types.Header{Number: big.NewInt(i), ParentHash: parent, UncleHash: types.EmptyUncleHash,
			Difficulty: big.NewInt(0), BaseFee: big.NewInt(1), Time: uint64(i), GasLimit: 30000000,
			TxHash: types.EmptyTxsHash, ReceiptHash: types.EmptyReceiptsHash, WithdrawalsHash: &w,
			BlobGasUsed: &zero, ExcessBlobGas: &zero, ParentBeaconRoot: &root}
		body := &types.Body{Withdrawals: types.Withdrawals{}}
		if i == 5 && alter != nil {
			alter(h, body)
		}
		block := types.NewBlockWithHeader(h).WithBody(*body)
		if e := rlp.Encode(&raw, block); e != nil {
			t.Fatal(e)
		}
		parent = block.Hash()
	}
	return raw.Bytes()
}

func refuses(t *testing.T, raw []byte) {
	t.Helper()
	defer func() {
		if recover() == nil {
			t.Error("bad block accepted")
		}
	}()
	inspect(raw)
}

func TestSequence(t *testing.T) {
	s := invented(t, nil)
	if a := inspect(s); len(a) != 5 || len(a[4].Packets) > 0 || a[4].Parent != a[3].Block {
		t.Fatal("sequence")
	}
	refuses(t, s[:len(s)-1])
	refuses(t, append(s, 0))
	refuses(t, nil)
	refuses(t, make([]byte, (16<<20)+1))
}
func TestHeaderBodyAgreement(t *testing.T) {
	for _, edit := range []func(*types.Header, *types.Body){
		func(h *types.Header, b *types.Body) { h.Number = big.NewInt(6) },
		func(h *types.Header, b *types.Body) { h.ParentHash = common.Hash{} },
		func(h *types.Header, b *types.Body) { h.TxHash = common.Hash{} },
		func(h *types.Header, b *types.Body) { b.Withdrawals = nil },
		func(h *types.Header, b *types.Body) { b.Withdrawals = append(b.Withdrawals, &types.Withdrawal{}) },
		func(h *types.Header, b *types.Body) { h.RequestsHash = &common.Hash{} },
		func(h *types.Header, b *types.Body) { n := uint64(1); h.BlobGasUsed = &n },
		func(h *types.Header, b *types.Body) { h.Difficulty = big.NewInt(1) },
	} {
		refuses(t, invented(t, edit))
	}
}
func TestNoUnsignedOrigin(t *testing.T) {
	for _, id := range []int64{1, 11155111} {
		raw := invented(t, func(h *types.Header, b *types.Body) {
			// The ordered transaction trie is correct. An unsigned packet cannot
			// establish a payer, even when its claimed chain ID is correct.
			b.Transactions = types.Transactions{types.NewTx(&types.DynamicFeeTx{
				ChainID: big.NewInt(id), Gas: 50000, GasFeeCap: big.NewInt(20), GasTipCap: big.NewInt(1)})}
			h.TxHash = types.DeriveSha(types.Transactions(b.Transactions), trie.NewStackTrie(nil))
		})
		refuses(t, raw)
	}
}
