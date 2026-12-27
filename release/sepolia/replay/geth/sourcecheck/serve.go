// Only the bounded requests needed by the receipt and storage readers.
// This is not a forwarder. It has no destination, URL parameter or write API.
package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/state"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"io"
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
)

type proof []hexutil.Bytes

func (p *proof) Put(_ []byte, b []byte) error { *p = append(*p, bytes.Clone(b)); return nil }
func (p *proof) Delete([]byte) error          { return errors.New("proof is append only") }

var invalid = errors.New("unsupported read")

type object = map[string]any

func (a *archive) path(n int, address common.Address, slots []common.Hash) (object, error) {
	root := a.blocks[n].h.Root
	db, err := state.New(root, a.db)
	if err != nil {
		return nil, err
	}
	account, err := a.db.OpenTrie(root)
	if err != nil {
		return nil, err
	}
	branch := proof{}
	if err = account.Prove(crypto.Keccak256(address.Bytes()), &branch); err != nil {
		return nil, err
	}
	storageRoot := db.GetStorageRoot(address)
	paths := []object{}
	var storage state.Trie
	if len(slots) > 0 && storageRoot != types.EmptyRootHash {
		storage, err = a.db.OpenStorageTrie(root, address, storageRoot, nil)
		if err != nil {
			return nil, err
		}
	}
	for _, slot := range slots {
		p := proof{}
		if storage != nil {
			if err = storage.Prove(crypto.Keccak256(slot.Bytes()), &p); err != nil {
				return nil, err
			}
		}
		value := db.GetState(address, slot)
		paths = append(paths, object{"key": slot, "value": hexutil.EncodeBig(value.Big()), "proof": p})
	}
	return object{"address": address, "accountProof": branch, "storageProof": paths, "codeHash": db.GetCodeHash(address),
		"storageHash": storageRoot, "nonce": hexutil.Uint64(db.GetNonce(address)),
		"balance": hexutil.EncodeBig(db.GetBalance(address).ToBig())}, db.Error()
}
func (a *archive) number(tag any) int {
	s, ok := tag.(string)
	if !ok {
		return 0
	}
	n, err := hexutil.DecodeUint64(s)
	if err != nil || s != hexutil.EncodeUint64(n) || n < 1 || n >= uint64(len(a.blocks)) {
		return 0
	}
	return int(n)
}
func (a *archive) read(method string, args []any) (any, error) {
	switch method {
	case "eth_chainId":
		if len(args) == 0 {
			return "0xaa36a7", nil
		}
	case "eth_getBlockByNumber", "eth_getBlockReceipts":
		if len(args) == 0 {
			return nil, invalid
		}
		n := a.number(args[0])
		if n == 0 {
			return nil, invalid
		}
		block := a.blocks[n]
		if method == "eth_getBlockReceipts" {
			if len(args) == 1 {
				// Geth's struct encoder omits legacy zero. The standard RPC returns it explicitly.
				raw, err := block.receipt.MarshalJSON()
				if err != nil {
					return nil, err
				}
				fields := map[string]json.RawMessage{}
				if err = json.Unmarshal(raw, &fields); err != nil {
					return nil, err
				}
				fields["type"], err = json.Marshal(hexutil.Uint64(block.receipt.Type))
				return []map[string]json.RawMessage{fields}, err
			}
			return nil, invalid
		}
		if len(args) == 2 && args[1] == false {
			// Header has its own MarshalJSON. Embed the exact encoded fields before adding the body list.
			raw, err := block.h.MarshalJSON()
			if err != nil {
				return nil, err
			}
			fields := map[string]json.RawMessage{}
			if err = json.Unmarshal(raw, &fields); err != nil {
				return nil, err
			}
			fields["withdrawals"] = json.RawMessage("[]")
			fields["uncles"] = json.RawMessage("[]")
			fields["transactions"], err = json.Marshal([]common.Hash{block.tx})
			return fields, err
		}
	case "eth_getProof":
		if len(args) != 3 {
			return nil, invalid
		}
		var address common.Address
		for _, addr := range a.roles {
			if args[0] == strings.ToLower(addr.Hex()) {
				address = addr
			}
		}
		group, ok := args[1].([]any)
		if address == (common.Address{}) || !ok || len(group) > 16 {
			return nil, invalid
		}
		n := a.number(args[2])
		if sel, ok := args[2].(object); ok && len(sel) == 2 && sel["requireCanonical"] == true {
			for i := 1; i < len(a.blocks); i++ {
				if sel["blockHash"] == a.blocks[i].h.Hash().Hex() {
					n = i
					break
				}
			}
		} else if len(group) > 0 {
			return nil, invalid
		}
		if n == 0 {
			return nil, invalid
		}
		slots := make([]common.Hash, len(group))
		seen := map[common.Hash]bool{}
		for i, key := range group {
			s, ok := key.(string)
			if !ok || len(s) != 66 || common.HexToHash(s).Hex() != s || seen[common.HexToHash(s)] {
				return nil, invalid
			}
			slots[i] = common.HexToHash(s)
			seen[slots[i]] = true
		}
		return a.path(n, address, slots)
	}
	return nil, invalid
}

func (a *archive) handler() http.Handler {
	var mu sync.Mutex
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		deny := func() { http.Error(w, "unsupported practice read", 400) }
		host, port, err := net.SplitHostPort(r.Host)
		pn, e := strconv.ParseUint(port, 10, 16)
		ip, _, e2 := net.SplitHostPort(r.RemoteAddr)
		if err != nil || e != nil || e2 != nil || ip != "127.0.0.1" || host != "127.0.0.1" || pn < 1024 ||
			r.Method != http.MethodPost || r.RequestURI != "/" || r.ContentLength < 1 || r.ContentLength > 4096 ||
			r.Header.Get("Content-Type") != "application/json" ||
			r.Header.Get("Origin") != "" || r.Header.Get("Cookie") != "" || r.Header.Get("Authorization") != "" {
			deny()
			return
		}
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 4096))
		var ask map[string]any
		dec := json.NewDecoder(bytes.NewReader(body))
		dec.UseNumber()
		if err != nil || !json.Valid(body) || dec.Decode(&ask) != nil || len(ask) != 4 || ask["jsonrpc"] != "2.0" {
			deny()
			return
		}
		id, ok := ask["id"].(json.Number)
		num, err := strconv.ParseUint(string(id), 10, 31)
		method, m := ask["method"].(string)
		params, p := ask["params"].([]any)
		if !ok || !m || !p || err != nil {
			deny()
			return
		}
		mu.Lock()
		result, err := a.read(method, params)
		mu.Unlock()
		if err != nil {
			deny()
			return
		}
		w.Header().Set("Content-Type", "application/json")
		if err = json.NewEncoder(w).Encode(object{"jsonrpc": "2.0", "id": num, "result": result}); err != nil {
			return
		}
	})
}

func (a *archive) manifest() ([][2]string, error) {
	db, err := state.New(a.blocks[end].h.Root, a.db)
	if err != nil {
		return nil, err
	}
	pairs := make([][2]string, 4)
	for i, addr := range a.roles {
		code := db.GetCodeHash(addr)
		if code == (common.Hash{}) || code == types.EmptyCodeHash {
			return nil, fmt.Errorf("missing role %d", i)
		}
		pairs[i] = [2]string{strings.ToLower(addr.Hex()), code.Hex()}
	}
	return pairs, db.Error()
}
