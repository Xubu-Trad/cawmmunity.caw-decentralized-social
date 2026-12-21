// Offline evidence check for the first, single-authorization type-4 transaction
// in a local Prague block. A pinned child commits its parent, both position-zero
// tries and the authority account. It says nothing about who chose the pin.
package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"os"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
)

const openingVersion = "CAW-LOCAL-FIRST-7702-1"
const maxOpening = 512 << 10

// RLP field order is fixed. No file references, URLs, network IDs selected
// by the archive, signatures to create, or provider-decoded monetary fields.
type opening struct {
	Version                          string
	Parent, Child, RawTx, RawReceipt []byte
	Transactions, Receipts, Account  [][]byte
}
type openingPins struct {
	Child, Tx common.Hash
	Authority common.Address
}
type openingResult struct {
	Scope                                                              string
	ParentHeight, Height                                               uint64
	TransactionIndex                                                   int
	AccountPresent, Empty                                              bool
	BalanceWei                                                         string
	AccountNonce, AuthorizationNonce, ReceiptGas                       uint64
	PositionAndParentChecked                                           bool
	FullBlockExecuted, InitialTrustEstablished, LocalOverridesRuledOut bool
	HistoricalDifferenceResolved, SigningEnabled, PublicDeployment     bool
}

type orderedNodes struct{ rest [][]byte }

func (p *orderedNodes) Has(key []byte) (bool, error) {
	return len(p.rest) > 0 && bytes.Equal(crypto.Keccak256(p.rest[0]), key), nil
}
func (p *orderedNodes) Get(key []byte) ([]byte, error) {
	if ok, _ := p.Has(key); !ok {
		return nil, errors.New("wrong path")
	}
	out := p.rest[0]
	p.rest = p.rest[1:]
	return out, nil
}
func fromProof(root common.Hash, key []byte, nodes [][]byte) []byte {
	must(root != (common.Hash{}) && root != types.EmptyRootHash && len(nodes) > 0 && len(nodes) <= 65, "proof dimensions")
	for _, n := range nodes {
		must(len(n) > 0 && len(n) <= 128<<10, "node size")
	}
	r := &orderedNodes{nodes}
	got := value(trie.VerifyProof(root, key, r))
	must(len(r.rest) == 0, "unused nodes")
	return got
}
func headerRLP(raw []byte) *types.Header {
	must(len(raw) > 0 && len(raw) <= 4096, "header size")
	var h types.Header
	must(rlp.DecodeBytes(raw, &h) == nil && h.Number != nil && h.Number.IsUint64() &&
		h.Number.Uint64() < 1<<52 && h.Difficulty != nil && h.Difficulty.Sign() == 0 &&
		h.BaseFee != nil && h.BaseFee.Sign() >= 0 && h.GasUsed <= h.GasLimit && h.SanityCheck() == nil &&
		h.Root != (common.Hash{}) && bytes.Equal(value(rlp.EncodeToBytes(&h)), raw), "local post-merge header")
	return &h
}
func checkOpening(packet []byte, pins openingPins) (out openingResult, err error) {
	// Fail closed on malformed provider input without rendering any contents.
	defer func() {
		if recover() != nil {
			out = openingResult{}
			err = errors.New("incomplete opening evidence")
		}
	}()
	must(len(packet) > 0 && len(packet) <= maxOpening, "packet length")
	var x opening
	must(rlp.DecodeBytes(packet, &x) == nil && x.Version == openingVersion && bytes.Equal(value(rlp.EncodeToBytes(x)), packet), "record")
	parent, child := headerRLP(x.Parent), headerRLP(x.Child)
	must(child.Hash() == pins.Child && child.ParentHash == parent.Hash() &&
		child.Number.Uint64() == parent.Number.Uint64()+1 && child.Time > parent.Time, "child and parent")
	zero := rlp.AppendUint64(nil, 0)
	must(len(x.RawTx) > 0 && len(x.RawTx) < 65536 && crypto.Keccak256Hash(x.RawTx) == pins.Tx &&
		bytes.Equal(fromProof(child.TxHash, zero, x.Transactions), x.RawTx), "first transaction")
	must(len(x.RawReceipt) > 0 && len(x.RawReceipt) <= 65536 &&
		bytes.Equal(fromProof(child.ReceiptHash, zero, x.Receipts), x.RawReceipt), "first receipt")
	var tx types.Transaction
	must(tx.UnmarshalBinary(x.RawTx) == nil && tx.Type() == types.SetCodeTxType && tx.To() != nil &&
		tx.ChainId().Cmp(chain.ChainID) == 0 && tx.Hash() == pins.Tx &&
		bytes.Equal(value(tx.MarshalBinary()), x.RawTx), "typed envelope")
	sender := value(types.Sender(types.MakeSigner(&chain, child.Number, child.Time), &tx))
	a := tx.SetCodeAuthorizations()
	must(len(a) == 1 && a[0].ChainID.ToBig().Cmp(chain.ChainID) == 0 && a[0].Nonce == 0 &&
		a[0].Address != (common.Address{}), "bounded authorization")
	authority := value(a[0].Authority())
	must(authority != sender && authority == pins.Authority && authority != (common.Address{}), "separate authority")
	var receipt types.Receipt
	must(receipt.UnmarshalBinary(x.RawReceipt) == nil && receipt.Type == tx.Type() && len(receipt.PostState) == 0 &&
		receipt.Status == types.ReceiptStatusSuccessful && receipt.CumulativeGasUsed > 0 &&
		receipt.CumulativeGasUsed <= child.GasUsed && receipt.CumulativeGasUsed <= tx.Gas() &&
		receipt.Bloom == types.CreateBloom(&receipt) &&
		bytes.Equal(value(receipt.MarshalBinary()), x.RawReceipt), "receipt")
	account := types.NewEmptyStateAccount()
	leaf := fromProof(parent.Root, crypto.Keccak256(authority.Bytes()), x.Account)
	if leaf != nil {
		must(rlp.DecodeBytes(leaf, account) == nil && account.Balance != nil &&
			bytes.Equal(value(rlp.EncodeToBytes(account)), leaf) && !account.Balance.IsZero(), "supported present account")
	}
	must(account.Nonce == a[0].Nonce && bytes.Equal(account.CodeHash, types.EmptyCodeHash.Bytes()) &&
		account.Root == types.EmptyRootHash, "first-use account")
	return openingResult{Scope: "OFFLINE_LOCAL_PARENT_UNDER_SUPPLIED_CHILD", ParentHeight: parent.Number.Uint64(),
		Height: child.Number.Uint64(), AccountPresent: leaf != nil, Empty: leaf == nil, BalanceWei: account.Balance.ToBig().String(),
		AccountNonce: account.Nonce, AuthorizationNonce: a[0].Nonce, ReceiptGas: receipt.CumulativeGasUsed,
		PositionAndParentChecked: true}, nil
}
func openingCLI(args []string, responses bool) {
	must(len(args) == 4, "packet, external child hash, transaction hash and authority")
	decodeExact := func(s string, n int) []byte {
		b := value(hexutil.Decode(s))
		must(len(b) == n, "pin length")
		return b
	}
	pins := openingPins{common.BytesToHash(decodeExact(args[1], 32)), common.BytesToHash(decodeExact(args[2], 32)), common.BytesToAddress(decodeExact(args[3], 20))}
	s := value(os.Lstat(args[0]))
	must(s.Mode().IsRegular(), "regular file")
	f := value(os.Open(args[0]))
	defer f.Close()
	must(os.SameFile(s, value(f.Stat())), "regular file")
	bound := int64(maxOpening)
	check := checkOpening
	if responses {
		bound = maxResponses
		check = checkResponses
	}
	result := value(check(value(io.ReadAll(io.LimitReader(f, bound+1))), pins))
	must(json.NewEncoder(os.Stdout).Encode(result) == nil, "output")
}
