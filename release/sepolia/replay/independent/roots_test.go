package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	"github.com/ethereum/go-ethereum/common"
)

// Fixed controls. Do not choose the expected hash or intent from the copy
// under test. These expectations exercise inclusion, not consensus.
var first = common.HexToHash("0xdc1cbfea6d8a45809ba775d0f6f3180018ff1d74c60212f1095e7b0caf3c0ef5")
var second = common.HexToHash("0xb15385f8e82e943ef3bc0d79d754b78daf1d172f109715ff2a5bbf43565c17c4")
var successful = intent{common.HexToHash("0xc59ab5d298866aaac86e0d7bc5cda0ebee76fc6c6e07564c6d48d12e34f087ac"), common.HexToAddress("0x09dcabb2c479312fa55dac128774c26ddafbae20")}
var reverted = intent{common.HexToHash("0x4e6d1e5fb79bd522637ae2e80f5f59904be2910c848e033e75eb2b1d5f2f09e9"), common.HexToAddress("0xc3df77da2b29083dd21bc6ad8ffee15479c1f776")}

func capture(t *testing.T, name string) string {
	t.Helper()
	p := os.Getenv(name)
	if p == "" {
		t.Skip("provide " + name + " to run the historical control")
	}
	return p
}

func TestFirstBlock(t *testing.T) {
	dir := capture(t, "CAW_CAPTURE")
	got, err := verify(dir, first, nil)
	if err != nil || got.Block != 12332195 || got.Transactions != 105 || got.Successful != 101 ||
		got.Reverted != 4 || got.Selected != nil || got.BlockGasUsed != 44160390 || got.ReceiptCumulativeGas != 60663023 {
		t.Fatalf("block 12332195: %v %+v", err, got)
	}
}

func TestSelectedReceipts(t *testing.T) {
	dir := capture(t, "CAW_PORTABLE_BLOCK")
	for _, c := range []struct {
		want     intent
		expected selected
	}{
		{successful, selected{common.HexToHash("0x4f701995e03b5762019b05662ce07846619d25a9938595c2488c545e9fc22d36"), 0, successful.Sender, 1, 150436, 2247, 3}},
		{reverted, selected{common.HexToHash("0x538f51362f656c282d32a89dfcc39a0e7febb61b3ef22d8142a97a1af3cf65c7"), 76, reverted.Sender, 0, 91032, 67536, 0}},
	} {
		got, err := verify(dir, second, &c.want)
		if err != nil || got.Block != 12333044 || got.Transactions != 117 || got.Successful != 114 || got.Reverted != 3 ||
			got.Selected == nil || *got.Selected != c.expected || got.ExecutionReplayed || got.SigningEnabled ||
			got.AccountVerified || !got.RequiresExternalFinality {
			t.Fatalf("block 12333044: %v %+v", err, got)
		}
	}
	if _, err := verify(dir, first, nil); err == nil {
		t.Fatal("wrong checkpoint accepted")
	}
	if _, err := verify(dir, second, &intent{successful.SigningHash, reverted.Sender}); err == nil {
		t.Fatal("different sender accepted")
	}
}

func TestDamagedCopy(t *testing.T) {
	src := capture(t, "CAW_PORTABLE_BLOCK")
	read := func(name string) []byte {
		b, err := os.ReadFile(filepath.Join(src, name+".json"))
		if err != nil {
			t.Fatal(err)
		}
		return b
	}
	block, receipts := read("block"), read("receipts")
	type row = map[string]any
	for label, alter := range map[string]func(row, row, row){
		"unsigned nonce":        func(tx, r, l row) { tx["nonce"] = "0x0" },
		"sender label":          func(tx, r, l row) { tx["from"] = reverted.Sender.Hex() },
		"transaction hash":      func(tx, r, l row) { tx["hash"] = first.Hex() },
		"omitted index zero":    func(tx, r, l row) { delete(tx, "transactionIndex") },
		"receipt sender":        func(tx, r, l row) { r["from"] = successful.Sender.Hex() },
		"receipt type overflow": func(tx, r, l row) { r["type"] = "0x101" },
		"absent revert":         func(tx, r, l row) { delete(r, "status") },
		"receipt status":        func(tx, r, l row) { r["status"] = "0x1" },
		"effective gas":         func(tx, r, l row) { r["effectiveGasPrice"] = "0x0" },
		"gas used":              func(tx, r, l row) { r["gasUsed"] = "0x1" },
		"removed log":           func(tx, r, l row) { l["removed"] = true },
		"omitted log index":     func(tx, r, l row) { delete(l, "logIndex") },
		"event data":            func(tx, r, l row) { l["data"] = "0x9999" },
		"case alias":            func(tx, r, l row) { tx["NonCe"] = tx["nonce"] },
	} {
		t.Run(label, func(t *testing.T) {
			var payload row
			var list []row
			if json.Unmarshal(block, &payload) != nil || json.Unmarshal(receipts, &list) != nil {
				t.Fatal("fixture")
			}
			alter(payload["transactions"].([]any)[0].(row), list[76], list[0]["logs"].([]any)[0].(row))
			dir := t.TempDir()
			for key, object := range map[string]any{"block": payload, "receipts": list} {
				b, err := json.Marshal(object)
				if err != nil || os.WriteFile(filepath.Join(dir, key+".json"), b, 0600) != nil {
					t.Fatal("write")
				}
			}
			// Even when the selected receipt is unchanged, damage elsewhere
			// must prevent any result.
			if got, err := verify(dir, second, &successful); err == nil || got.Selected != nil {
				t.Fatal("accepted damaged copy")
			}
		})
	}
}
