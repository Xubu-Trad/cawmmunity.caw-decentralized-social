package main

import (
	"bytes"
	"encoding/json"
	"math/big"
	"os"
	"path/filepath"
	"testing"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/params"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
	"github.com/ethereum/go-ethereum/trie/trienode"
)

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}
func put(t *testing.T, dir, name string, value any) {
	t.Helper()
	data, err := json.Marshal(value)
	must(t, err)
	must(t, os.WriteFile(filepath.Join(dir, name), data, 0600))
}
func request(method string, parts ...any) []any { return []any{method, parts} }
func selector(h common.Hash) any                { return map[string]any{"blockHash": h, "requireCanonical": true} }
func call(addr common.Address, input []byte, at any) []any {
	return request("eth_call", map[string]any{"to": addr, "data": hexutil.Bytes(input)}, at)
}
func requests(t *testing.T, rows ...any) *bytes.Buffer {
	t.Helper()
	input := new(bytes.Buffer)
	for _, row := range rows {
		must(t, json.NewEncoder(input).Encode(row))
	}
	return input
}
func checkBad(t *testing.T, dir string, row any) {
	t.Helper()
	out := new(bytes.Buffer)
	if fixture(dir, requests(t, row), out) == nil || out.Len() != 0 {
		t.Fatal("invalid read was answered")
	}
}

// Construct a real MPT with one synthetic test account. A tiny storage getter
// lets us distinguish a proven zero value from an unavailable trie branch.
func TestPartialState(t *testing.T) {
	dir := t.TempDir()
	address := common.HexToAddress("0x1234567890")
	code := hexutil.Bytes(common.FromHex("0x60005460005260206000f3"))
	slot := common.Hash{}
	build := func(tr *trie.Trie, key []byte, value any) hexutil.Bytes {
		enc, err := rlp.EncodeToBytes(value)
		must(t, err)
		key = crypto.Keccak256(key)
		must(t, tr.Update(key, enc))
		var proof trienode.ProofList
		must(t, tr.Prove(key, &proof))
		if len(proof) != 1 {
			t.Fatal("expected single leaf")
		}
		return hexutil.Bytes(proof[0])
	}
	storage := trie.NewEmpty(nil)
	leaf := build(storage, slot[:], uint64(27))
	accounts := trie.NewEmpty(nil)
	account := build(accounts, address[:], []any{uint64(1), uint64(0), storage.Hash(), crypto.Keccak256Hash(code)})
	root := accounts.Hash()
	first, last := common.HexToHash("0x11"), common.HexToHash("0x22")
	content := map[string]any{
		"before": fixturePoint{first, root, 100, 1797215316}, "after": fixturePoint{last, root, 101, 1797215316},
		"state": []hexutil.Bytes{account, leaf}, "codes": []hexutil.Bytes{code},
	}
	put(t, dir, "fixture.json", content)
	at := selector(first)
	read := request("eth_getProof", address, []common.Hash{slot}, at)
	input := append(crypto.Keccak256([]byte("credit(uint256)"))[:4], slot[:]...)
	getter := call(address, input, at)
	out := new(bytes.Buffer)
	must(t, fixture(dir, requests(t, read, getter), out))
	var proof struct{ Result accountProof }
	var result struct{ Result common.Hash }
	dec := json.NewDecoder(out)
	must(t, dec.Decode(&proof))
	must(t, dec.Decode(&result))
	if proof.Result.StorageProof[0].Value.ToInt().Uint64() != 27 || result.Result.Big().Uint64() != 27 {
		t.Fatal("wrong value")
	}
	for _, bad := range []any{
		request("eth_getProof", address, []common.Hash{slot, slot}, at),
		request("eth_getCode", address, "latest"),
		request("eth_getCode", address, map[string]any{"blockHash": first, "requireCanonical": false}),
		request("eth_getCode", address, selector(common.HexToHash("0x33"))),
		request("eth_getCode", address, map[string]any{"blockHash": first, "requireCanonical": true, "blockNumber": "0x12"}),
		call(address, make([]byte, 36), at),
		request("eth_call", map[string]any{"to": address, "data": hexutil.Bytes(input), "value": "0x1"}, at),
		request("eth_sendTransaction", address, at),
	} {
		checkBad(t, dir, bad)
	}
	content["codes"] = []hexutil.Bytes{{1}}
	put(t, dir, "fixture.json", content)
	checkBad(t, dir, getter)
	checkBad(t, dir, request("eth_getCode", address, at))
	content["codes"] = []hexutil.Bytes{code}
	content["state"] = []hexutil.Bytes{account}
	put(t, dir, "fixture.json", content)
	checkBad(t, dir, read)
	checkBad(t, dir, getter)
}

func TestHistoricalSepolia(t *testing.T) {
	for _, control := range []struct {
		env  string
		hash string
	}{
		{"CAW_CAPTURE", "0xdc1cbfea6d8a45809ba775d0f6f3180018ff1d74c60212f1095e7b0caf3c0ef5"},
		{"CAW_PORTABLE_BLOCK", "0xb15385f8e82e943ef3bc0d79d754b78daf1d172f109715ff2a5bbf43565c17c4"},
	} {
		t.Run(control.env, func(t *testing.T) {
			dir := os.Getenv(control.env)
			if dir == "" {
				t.Skip("requires complete restored Sepolia archive")
			}
			block, err := read(dir, "block.json", 12<<20)
			must(t, err)
			var header types.Header
			must(t, json.Unmarshal(block, &header))
			pinned := common.HexToHash(control.hash)
			at := selector(pinned)
			addr := params.BeaconRootsAddress
			ts := common.BigToHash(new(big.Int).SetUint64(header.Time))
			i := header.Time % 8191
			keys := []common.Hash{common.BigToHash(new(big.Int).SetUint64(i)), common.BigToHash(new(big.Int).SetUint64(i + 8191))}
			rows := requests(t,
				request("eth_getProof", addr, keys, selector(header.ParentHash)),
				request("eth_getProof", addr, keys, at),
				request("eth_getCode", addr, at), call(addr, ts[:], at))
			out := new(bytes.Buffer)
			must(t, public(dir, pinned, false, rows, out))
			dec := json.NewDecoder(out)
			var before, after struct{ Result accountProof }
			var code struct{ Result hexutil.Bytes }
			var root struct{ Result common.Hash }
			must(t, dec.Decode(&before))
			must(t, dec.Decode(&after))
			must(t, dec.Decode(&code))
			must(t, dec.Decode(&root))
			if len(before.Result.AccountProof) == 0 || len(after.Result.AccountProof) == 0 ||
				before.Result.StorageProof[0].Value.ToInt().Uint64() >= header.Time ||
				after.Result.StorageProof[0].Value.ToInt().Uint64() != header.Time ||
				after.Result.StorageProof[1].Value.ToInt().Cmp(header.ParentBeaconRoot.Big()) != 0 ||
				root.Result != *header.ParentBeaconRoot || !bytes.Equal(code.Result, params.BeaconRootsCode) {
				t.Fatal("beacon ring, code or getter disagreement")
			}
			if public(dir, header.ParentHash, false, requests(t, request("eth_getCode", addr, at)), out) == nil {
				t.Fatal("wrong block binding")
			}
			if control.env == "CAW_PORTABLE_BLOCK" {
				t.Run("code supplement", func(t *testing.T) {
					// Omit one committed bytecode blob from a disposable witness.
					// A supplement can supply the missing bytes but cannot replace code.
					copyDir := t.TempDir()
					must(t, os.WriteFile(filepath.Join(copyDir, "block.json"), block, 0600))
					w, err := read(dir, "witness.json", 64<<20)
					must(t, err)
					var raw struct{ Headers, State, Codes []hexutil.Bytes }
					must(t, json.Unmarshal(w, &raw))
					var remaining []hexutil.Bytes
					for _, c := range raw.Codes {
						if !bytes.Equal(c, params.BeaconRootsCode) {
							remaining = append(remaining, c)
						}
					}
					if len(remaining) == len(raw.Codes) {
						t.Fatal("control witness has no beacon code")
					}
					raw.Codes = remaining
					put(t, copyDir, "witness.json", raw)
					readCode := func(optIn bool) error {
						out.Reset()
						return public(copyDir, pinned, optIn, requests(t, request("eth_getCode", addr, at)), out)
					}
					put(t, copyDir, "supplement.json", material{Codes: []hexutil.Bytes{{1, 2, 3}}})
					if readCode(true) == nil || out.Len() != 0 {
						t.Fatal("incorrect code accepted")
					}
					put(t, copyDir, "supplement.json", material{Codes: []hexutil.Bytes{params.BeaconRootsCode}})
					if readCode(false) == nil || out.Len() != 0 {
						t.Fatal("implicit supplement")
					}
					must(t, readCode(true))
					var got struct{ Result hexutil.Bytes }
					must(t, json.NewDecoder(out).Decode(&got))
					if !bytes.Equal(got.Result, params.BeaconRootsCode) {
						t.Fatal("wrong supplemental code")
					}
				})
			}
		})
	}
}
