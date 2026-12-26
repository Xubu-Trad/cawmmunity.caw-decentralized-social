package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core"
	"github.com/ethereum/go-ethereum/core/rawdb"
	"github.com/ethereum/go-ethereum/core/tracing"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
	"github.com/ethereum/go-ethereum/triedb"
	"github.com/holiman/uint256"
	"math/big"
	"os"
	"path/filepath"
	"testing"
)

func singleLeaf(index uint64, body []byte) (common.Hash, [][]byte) {
	data := triedb.NewDatabase(rawdb.NewMemoryDatabase(), nil)
	defer data.Close()
	t := trie.NewEmpty(data)
	key := rlp.AppendUint64(nil, index)
	must(t.Update(key, body) == nil, "insert")
	var p openingNodes
	must(t.Prove(key, &p) == nil, "prove")
	return t.Hash(), p
}
func TestRejectInvalidPacket(t *testing.T) {
	for _, bad := range [][]byte{nil, {}, {0x80}, make([]byte, maxOpening+1), value(rlp.EncodeToBytes(opening{Version: openingVersion}))} {
		if got, e := checkOpening(bad, openingPins{}); e == nil || got != (openingResult{}) {
			t.Fatal("unexpected success")
		}
	}
}
func TestIndexedProof(t *testing.T) {
	root, path := singleLeaf(0, []byte{1, 2, 3})
	if !bytes.Equal(fromProof(root, []byte{0x80}, path), []byte{1, 2, 3}) || fromProof(root, []byte{1}, path) != nil {
		t.Fatal("position")
	}
}

// Use the author's public disposable bytes. Reproduce the five deployments
// and initial fixture overrides, then construct two NEW local parent states.
// Nothing here reads a historical parent root or signs any transaction.
func beforeType4(t *testing.T) (world, operation) {
	name := os.Getenv("CAW_E01_FILE")
	if name == "" {
		t.Skip("set CAW_E01_FILE to original locked #6 fixture")
	}
	z := load(name, walletSHA, "issue6-e01/")
	programs := artifacts(z, 6)
	rows := parse[[]row](z.read("TRANSACTIONS"))
	rpc := parse[[]request](z.read("RPC_LOG"))
	stats := totals{Issue: 6}
	w := world{st: db(), when: 1800000000}
	index := 0
	for _, entry := range rpc {
		q := entry.Request.Params
		switch entry.Request.Method {
		case "anvil_setBalance":
			a := parse[common.Address](q[0])
			v := value(hexutil.DecodeBig(parse[string](q[1])))
			w.st.SetBalance(a, uint256.MustFromBig(v), tracing.BalanceChangeUnspecified)
		case "anvil_setCode":
			must(parse[common.Address](q[0]) == token && bytes.Equal(parse[hexutil.Bytes](q[1]), programs["token"].Code), "fixture code")
			w.st.SetCode(token, programs["token"].Code, tracing.CodeChangeUnspecified)
		case "eth_sendRawTransaction":
			op := decode(rows[index])
			must(bytes.Equal(parse[hexutil.Bytes](q[0]), value(op.tx.MarshalBinary())), "fixture order")
			if op.label == "PREREQUISITE-signed-type4" {
				must(index == 5 && op.r.TransactionIndex == 0, "expected first position")
				return w, op
			}
			must(op.tx.To() == nil, "deployment")
			w.apply(op, &stats, programs["probe"].Address)
			index++
		}
	}
	t.Fatal("missing fixture")
	return world{}, operation{}
}

func makeControl(w world, op operation, wei uint64) (opening, openingPins) {
	w.st = w.st.Copy()
	auth := value(op.tx.SetCodeAuthorizations()[0].Authority())
	must(w.st.Empty(auth), "empty before control")
	if wei > 0 {
		w.st.SetBalance(auth, uint256.NewInt(wei), tracing.BalanceChangeUnspecified)
	}
	number, when := op.r.BlockNumber, op.when
	before := bn(number.Uint64() - 1)
	root := w.st.IntermediateRoot(chain.Rules(before, true, when-1))
	var path openingNodes
	must(w.st.GetTrie().Prove(crypto.Keccak256(auth.Bytes()), &path) == nil, "account path")
	price := op.r.EffectiveGasPrice
	base := new(big.Int).Sub(price, op.tx.GasTipCap())
	parent := &types.Header{Number: before, Time: when - 1, Root: root, Difficulty: bn(0), GasLimit: limit,
		UncleHash: types.EmptyUncleHash, TxHash: types.EmptyTxsHash, ReceiptHash: types.EmptyReceiptsHash,
		BaseFee: base, Extra: []byte("synthetic parent")}
	w.height = number.Uint64()
	w.when = when
	msg := value(core.TransactionToMessage(op.tx, types.MakeSigner(&chain, number, when), base))
	env := w.vm(w.st, op.sender, price, base)
	w.st.SetTxContext(op.tx.Hash(), 0, 1)
	receipt, _, err := core.ApplyTransactionWithEVM(context.Background(), msg, core.NewGasPool(limit), w.st, number, common.Hash{}, when, op.tx, env)
	must(err == nil && receipt.Status == 1, "control execution")
	x := opening{Version: openingVersion, Parent: value(rlp.EncodeToBytes(parent)), RawTx: value(op.tx.MarshalBinary()),
		RawReceipt: value(receipt.MarshalBinary()), Account: path}
	child := &types.Header{Number: number, Time: when, ParentHash: parent.Hash(), GasUsed: receipt.GasUsed,
		Root: w.st.IntermediateRoot(chain.Rules(number, true, when)), Difficulty: bn(0), GasLimit: limit,
		UncleHash: types.EmptyUncleHash, BaseFee: base, Extra: []byte("synthetic child"), Bloom: receipt.Bloom}
	child.TxHash, x.Transactions = singleLeaf(0, x.RawTx)
	child.ReceiptHash, x.Receipts = singleLeaf(0, x.RawReceipt)
	x.Child = value(rlp.EncodeToBytes(child))
	must(child.Hash() != op.r.BlockHash, "synthetic history only")
	return x, openingPins{child.Hash(), op.tx.Hash(), auth}
}

func TestControlOpenings(t *testing.T) {
	w, op := beforeType4(t)
	var previous opening
	for i, wei := range []uint64{0, 1, 2} {
		x, p := makeControl(w, op, wei)
		b := value(rlp.EncodeToBytes(x))
		got, e := checkOpening(b, p)
		if e != nil || got.ReceiptGas != []uint64{46000, 36800, 36800}[i] || got.AccountPresent != (i > 0) || got.Empty != (i == 0) ||
			got.BalanceWei != fmt.Sprint(wei) || got.SigningEnabled || got.HistoricalDifferenceResolved || got.InitialTrustEstablished ||
			got.FullBlockExecuted || got.LocalOverridesRuledOut || !got.PositionAndParentChecked {
			t.Fatalf("control %d: %+v %v", i, got, e)
		}
		responses := testRPC(t, x, p, wei, got)
		t.Logf("constructed parent %d wei, gas %d, account path length %d", wei, got.ReceiptGas, len(x.Account))
		// A new temporary private directory may be used to exercise the separate CLI.
		if dir := os.Getenv("CAW_PARENT_CASES"); dir != "" {
			s := value(os.Lstat(dir))
			must(s.IsDir() && s.Mode().Perm()&0077 == 0, "private test folder")
			for ext, raw := range map[string][]byte{"rlp": b, "json": responses, "pins": value(json.Marshal(p))} {
				f := value(os.OpenFile(filepath.Join(dir, fmt.Sprintf("case-%d.%s", i, ext)), os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600))
				n, err := f.Write(raw)
				must(err == nil && n == len(raw) && f.Close() == nil, "write")
			}
		}
		refused := func(x opening, p openingPins) {
			result, err := checkOpening(value(rlp.EncodeToBytes(x)), p)
			if err == nil || result != (openingResult{}) {
				t.Fatal("accepted mismatch")
			}
		}
		for _, edit := range []func(*opening){
			func(y *opening) { y.Account = y.Account[:len(y.Account)-1] },
			func(y *opening) { y.Account = append(y.Account, y.Account[0]) },
			func(y *opening) { y.RawTx[1] ^= 1 }, func(y *opening) { y.RawReceipt[1] ^= 1 },
			func(y *opening) { y.Transactions[0][1] ^= 1 }, func(y *opening) { y.Receipts[0][1] ^= 1 },
			func(y *opening) { y.Child[3] ^= 1 }, func(y *opening) { y.Parent[3] ^= 1 },
			func(y *opening) { y.Version = "other" },
		} {
			var y opening
			must(rlp.DecodeBytes(b, &y) == nil, "decode")
			edit(&y)
			refused(y, p)
		}
		for j := 0; j < 3; j++ {
			pins := p
			switch j {
			case 0:
				pins.Child[0] ^= 1
			case 1:
				pins.Tx[0] ^= 1
			case 2:
				pins.Authority[0] ^= 1
			}
			refused(x, pins)
		}
		// A valid proof under a separately pinned block is still wrong at position one.
		child := headerRLP(x.Child)
		other := x
		child.TxHash, other.Transactions = singleLeaf(1, x.RawTx)
		other.Child = value(rlp.EncodeToBytes(child))
		wrong := p
		wrong.Child = child.Hash()
		refused(other, wrong)
		if i > 0 {
			bad := x
			bad.Account = previous.Account
			refused(bad, p)
		}
		previous = x
	}
}

func testRPC(t *testing.T, x opening, p openingPins, wei uint64, summary openingResult) []byte {
	var receipt types.Receipt
	must(receipt.UnmarshalBinary(x.RawReceipt) == nil, "receipt")
	parent, child := headerRLP(x.Parent), headerRLP(x.Child)
	receipt.TxHash = p.Tx
	receipt.BlockHash = p.Child
	receipt.BlockNumber = child.Number
	receipt.GasUsed = receipt.CumulativeGasUsed
	if receipt.Logs == nil {
		receipt.Logs = []*types.Log{}
	}
	path := []hexutil.Bytes{}
	for _, node := range x.Account {
		path = append(path, node)
	}
	proof := map[string]any{"address": p.Authority, "nonce": "0x0", "balance": hexutil.EncodeUint64(wei),
		"codeHash": types.EmptyCodeHash, "storageHash": types.EmptyRootHash, "accountProof": path, "storageProof": []string{}}
	data := map[string]any{"parent": parent, "child": child, "transactions": []hexutil.Bytes{x.RawTx},
		"receipts": []*types.Receipt{&receipt}, "nonce": "0x0", "balance": hexutil.EncodeUint64(wei), "code": "0x", "proof": proof}
	b := value(json.Marshal(data))
	got, err := checkResponses(b, p)
	summary.Scope = "OFFLINE_LOCAL_PARENT_AND_COMPLETE_BLOCK_RESPONSES"
	if err != nil || got != summary {
		t.Fatalf("RPC mismatch %v %v", got, err)
	}
	reject := func(b []byte) {
		if got, err := checkResponses(b, p); err == nil || got != (openingResult{}) {
			t.Fatal("accepted inconsistent local response")
		}
	}
	for k, v := range map[string]any{"balance": "0x99", "code": "0xfe", "nonce": "0x1", "other": "ignored", "proof": nil,
		"transactions": []string{}, "receipts": []string{}} {
		changed := parse[map[string]json.RawMessage](b)
		changed[k] = value(json.Marshal(v))
		reject(value(json.Marshal(changed)))
	}
	for _, key := range []string{"nonce", "NoNce", "n\\u006fnce"} {
		reject(append([]byte("{\\\""+key+"\\\":\\\"0x0\\\","), b[1:]...))
	}
	proof["balance"] = "0x9"
	reject(value(json.Marshal(data)))
	proof["balance"] = hexutil.EncodeUint64(wei)
	receipt.GasUsed++
	reject(value(json.Marshal(data)))
	return b
}
