package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	"github.com/ethereum/go-ethereum/common"
)

// CAW_CAPTURE is a read-only source of the three JSON files for Sepolia
// 12332195. Never infer the expected header hash or transaction from the files.
var (
	sepoliaBlock = common.HexToHash("0xdc1cbfea6d8a45809ba775d0f6f3180018ff1d74c60212f1095e7b0caf3c0ef5")
	successTx    = common.HexToHash("0x8fb2d522842ac266882d5c2928ef05fafe9679f21158c8cfc27a9f588309b430")
	failedTx     = common.HexToHash("0xfeddbed75e044d67f39d8bdb6e3b29152642aee2a0030db831fdbde28b4aa66b")
)

func captureDir(t *testing.T) string {
	t.Helper()
	dir := os.Getenv("CAW_CAPTURE")
	if dir == "" {
		t.Skip("set CAW_CAPTURE to the Sepolia 12332195 capture directory")
	}
	return dir
}

func TestSepoliaReceipts(t *testing.T) {
	dir := captureDir(t)
	for _, tc := range []struct {
		name        string
		tx          common.Hash
		index       uint
		status, gas uint64
		logs        int
	}{
		{"success", successTx, 0, 1, 0x58c7a, 3},
		{"failed", failedTx, 82, 0, 0x27b98, 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got, err := replay(dir, sepoliaBlock, &tc.tx)
			if err != nil {
				t.Fatal(err)
			}
			if got.Block != 12332195 || got.Hash != sepoliaBlock || got.Transactions != 105 ||
				got.Successful != 101 || got.Reverted != 4 || got.Logs != 285 || !got.RequiresExternalFinality {
				t.Fatalf("unexpected block summary: %+v", got)
			}
			if got.StateRoot != common.HexToHash("0xd045337c7a3924d2bcac1829ffb32a67fa6e44894b17b0188e3cec142ad24170") ||
				got.TransactionsRoot != common.HexToHash("0x5056144c5cb7f590917c06ef8e6234d5541be7eee0d581f9e3940eedf644d9a3") ||
				got.ReceiptsRoot != common.HexToHash("0x5608cf435c531a6a2fea1a5253702688c91f2d254cc9539ab638c25bcc7d04d1") {
				t.Fatal("unexpected replay roots")
			}
			// Amsterdam block gas and cumulative transaction gas differ.
			if got.BlockGasUsed != 0x2a1d586 || got.ReceiptCumulativeGas != 0x39da4ef {
				t.Fatalf("unexpected gas totals: block %d, cumulative %d", got.BlockGasUsed, got.ReceiptCumulativeGas)
			}
			r := got.Selected
			if got.ParentHash == (common.Hash{}) || got.Sender == nil || got.Sender.Before == got.Sender.After ||
				got.Sender.NonceAfter != got.Sender.NonceBefore+1 || len(got.OtherEmitters) == 0 {
				t.Fatal("missing transaction sender, parent or competing emitter data")
			}
			if r == nil || r.TxHash != tc.tx || r.TransactionIndex != tc.index || r.Status != tc.status ||
				r.GasUsed != tc.gas || len(r.Logs) != tc.logs {
				t.Fatalf("unexpected selected receipt: %+v", r)
			}
		})
	}
	t.Run("absent", func(t *testing.T) {
		absent := common.Hash{1}
		if _, err := replay(dir, sepoliaBlock, &absent); err == nil {
			t.Fatal("accepted a missing transaction")
		}
	})
	t.Run("wrong expected hash", func(t *testing.T) {
		if _, err := replay(dir, common.Hash{1}, &successTx); err == nil {
			t.Fatal("accepted a different block")
		}
	})
}

func TestSepoliaAlteredCapture(t *testing.T) {
	source := captureDir(t)
	files := make(map[string][]byte)
	for _, name := range []string{"block", "receipts", "witness"} {
		data, err := os.ReadFile(filepath.Join(source, name+".json"))
		if err != nil {
			t.Fatal(err)
		}
		files[name] = data
	}
	// Keep all untouched fields, including the RPC labels which geth might
	// discard on a typed round trip. Mutate only the copy in this subtest.
	type object = map[string]any
	tx := func(b object) object { return b["transactions"].([]any)[0].(object) }
	log0 := func(r []object) object { return r[0]["logs"].([]any)[0].(object) }
	wrongAddress := "0x1111111111111111111111111111111111111111"
	for name, alter := range map[string]func(object, []object, object){
		"unchanged round trip":   nil,
		"execution header":       func(b object, _ []object, _ object) { b["stateRoot"] = failedTx.Hex() },
		"transaction label":      func(b object, _ []object, _ object) { tx(b)["hash"] = failedTx.Hex() },
		"signed payload":         func(b object, _ []object, _ object) { tx(b)["nonce"] = "0x7fffffff" },
		"sender":                 func(b object, _ []object, _ object) { tx(b)["from"] = wrongAddress },
		"withdrawal":             func(b object, _ []object, _ object) { b["withdrawals"].([]any)[0].(object)["amount"] = "0x1" },
		"missing receipts":       func(_ object, r []object, _ object) { r[1] = nil },
		"failed status omitted":  func(_ object, r []object, _ object) { delete(r[82], "status") },
		"failed status null":     func(_ object, r []object, _ object) { r[82]["status"] = nil },
		"failed status changed":  func(_ object, r []object, _ object) { r[82]["status"] = "0x1" },
		"zero index omitted":     func(_ object, r []object, _ object) { delete(r[0], "transactionIndex") },
		"receipt transaction":    func(_ object, r []object, _ object) { r[0]["transactionHash"] = failedTx.Hex() },
		"receipt sender":         func(_ object, r []object, _ object) { r[0]["from"] = wrongAddress },
		"receipt recipient":      func(_ object, r []object, _ object) { r[0]["to"] = wrongAddress },
		"blob gas used":          func(_ object, r []object, _ object) { r[0]["blobGasUsed"] = "0x1" },
		"blob gas price":         func(_ object, r []object, _ object) { r[0]["blobGasPrice"] = "0x2" },
		"receipt gas price":      func(_ object, r []object, _ object) { r[0]["effectiveGasPrice"] = "0x1" },
		"receipt contract":       func(_ object, r []object, _ object) { r[0]["contractAddress"] = wrongAddress },
		"log index":              func(_ object, r []object, _ object) { log0(r)["logIndex"] = "0x1" },
		"log content":            func(_ object, r []object, _ object) { log0(r)["address"] = wrongAddress },
		"removed log":            func(_ object, r []object, _ object) { log0(r)["removed"] = true },
		"missing witness parent": func(_ object, _ []object, w object) { w["headers"] = []any{} },
		"missing trie nodes":     func(_ object, _ []object, w object) { w["state"] = []any{} },
		"missing bytecode":       func(_ object, _ []object, w object) { w["codes"] = []any{} },
	} {
		t.Run(name, func(t *testing.T) {
			dir := t.TempDir()
			var block, witness object
			var receipts []object
			documents := map[string]any{"block": &block, "receipts": &receipts, "witness": &witness}
			for key, dst := range documents {
				if err := json.Unmarshal(files[key], dst); err != nil {
					t.Fatal(err)
				}
			}
			if alter != nil {
				alter(block, receipts, witness)
			}
			for key, doc := range documents {
				data, err := json.Marshal(doc)
				if err != nil {
					t.Fatal(err)
				}
				if err = os.WriteFile(filepath.Join(dir, key+".json"), data, 0600); err != nil {
					t.Fatal(err)
				}
			}
			_, err := replay(dir, sepoliaBlock, &failedTx)
			if alter == nil && err != nil {
				t.Fatalf("unchanged JSON round trip rejected: %v", err)
			}
			if alter != nil && err == nil {
				t.Fatal("altered capture accepted")
			}
		})
	}
}
