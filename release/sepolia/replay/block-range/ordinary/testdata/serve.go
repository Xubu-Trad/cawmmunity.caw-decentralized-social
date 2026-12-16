// Independent test servers for ordinary numbered JSON-RPC reads. Bodies
// and state run in separate processes with disjoint, anonymous input pipes.
// No name, address list, expected answer, application logic or receipt index.
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"math/big"
	"net"
	"net/http"
	"os"
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
)

func check(v bool) {
	if !v {
		panic("unsupported")
	}
}
func decode(x []byte, v any) { check(json.Unmarshal(x, v) == nil) }
func encode(v any) []byte    { b, e := json.Marshal(v); check(e == nil); return b }

type pool map[common.Hash]hexutil.Bytes
type route struct {
	pool
	path []hexutil.Bytes
}

func (p *route) Get(key []byte) ([]byte, error) {
	n := p.pool[common.BytesToHash(key)]
	if len(n) == 0 {
		return nil, fmt.Errorf("unavailable")
	}
	p.path = append(p.path, n)
	return n, nil
}
func (p *route) Has(key []byte) (bool, error) {
	_, ok := p.pool[common.BytesToHash(key)]
	return ok, nil
}

type source struct {
	chain  map[uint64]*types.Block
	state  pool
	height uint64
	root   common.Hash
}

func load() source {
	var s source
	b, e := io.ReadAll(io.LimitReader(os.Stdin, (16<<20)+1))
	check(e == nil && len(b) > 0 && len(b) <= 16<<20)
	check(len(os.Args) > 1)
	if os.Args[1] == "blocks" {
		check(len(os.Args) == 2)
		s.chain = map[uint64]*types.Block{}
		r := rlp.NewStream(bytes.NewReader(b), uint64(len(b)))
		for {
			var block types.Block
			e := r.Decode(&block)
			if e == io.EOF {
				break
			}
			check(e == nil && block.NumberU64() == uint64(len(s.chain)+1))
			s.chain[block.NumberU64()] = &block
		}
	} else {
		check(os.Args[1] == "proofs" && len(os.Args) == 4)
		s.height, e = hexutil.DecodeUint64(os.Args[2])
		check(e == nil && s.height > 0)
		check(s.root.UnmarshalText([]byte(os.Args[3])) == nil)
		s.state = pool{}
		for len(b) > 0 {
			_, _, rest, e := rlp.Split(b)
			check(e == nil && len(rest) < len(b))
			item := b[:len(b)-len(rest)]
			s.state[crypto.Keccak256Hash(item)] = item
			b = rest
		}
	}
	return s
}

type obj map[string]any

func (s source) block(params []json.RawMessage) obj {
	check(s.chain != nil && len(params) == 2 && string(params[1]) == "true")
	var n hexutil.Uint64
	decode(params[0], &n)
	b := s.chain[uint64(n)]
	check(b != nil)
	var result obj
	decode(encode(b.Header()), &result)
	result["uncles"] = []string{}
	result["withdrawals"] = b.Withdrawals()
	txs := []obj{}
	for i, t := range b.Transactions() {
		a, e := types.Sender(types.LatestSignerForChainID(t.ChainId()), t)
		check(e == nil)
		var tx obj
		decode(encode(t), &tx)
		tx["blockNumber"] = n
		tx["blockHash"] = b.Hash()
		tx["transactionIndex"] = hexutil.Uint64(i)
		tx["from"] = a
		txs = append(txs, tx)
	}
	result["transactions"] = txs
	return result
}

func (s source) proof(params []json.RawMessage) obj {
	check(s.state != nil && len(params) == 3 && string(params[1]) == "[]")
	var n hexutil.Uint64
	decode(params[2], &n)
	check(s.height == uint64(n))
	var a common.Address
	decode(params[0], &a)
	trial := &route{pool: s.state}
	raw, err := trie.VerifyProof(s.root, crypto.Keccak256(a[:]), trial)
	check(err == nil && len(raw) > 0)
	var account types.StateAccount
	check(rlp.DecodeBytes(raw, &account) == nil)
	return obj{"address": a, "nonce": hexutil.Uint64(account.Nonce), "balance": hexutil.EncodeBig(account.Balance.ToBig()),
		"storageHash": account.Root, "codeHash": common.BytesToHash(account.CodeHash), "storageProof": []any{}, "accountProof": trial.path}
}

func (s source) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	defer func() {
		if recover() != nil {
			http.Error(w, "unavailable", 400)
		}
	}()
	check(r.Method == "POST" && r.URL.RequestURI() == "/")
	raw, e := io.ReadAll(io.LimitReader(r.Body, 4097))
	check(e == nil && len(raw) <= 4096)
	var q struct {
		JSONRPC, Method string
		ID              int
		Params          []json.RawMessage
	}
	decode(raw, &q)
	check(q.JSONRPC == "2.0" && q.ID > 0)
	var response any
	switch q.Method {
	case "eth_chainId":
		check(len(q.Params) == 0)
		response = hexutil.EncodeBig(big.NewInt(11155111))
	case "eth_getBlockByNumber":
		response = s.block(q.Params)
	case "eth_getProof":
		response = s.proof(q.Params)
	default:
		panic("method")
	}
	w.Header().Set("Content-Type", "application/json")
	_, _ = w.Write(encode(obj{"jsonrpc": "2.0", "id": q.ID, "result": response}))
}
func main() {
	data := load()
	ln, e := net.Listen("tcp4", "127.0.0.1:0")
	check(e == nil)
	fmt.Println("http://" + ln.Addr().String())
	server := http.Server{Handler: data, ReadHeaderTimeout: 3 * time.Second, ReadTimeout: 5 * time.Second,
		WriteTimeout: 6 * time.Second, IdleTimeout: 5 * time.Second, MaxHeaderBytes: 8192}
	check(server.Serve(ln) == nil)
}
