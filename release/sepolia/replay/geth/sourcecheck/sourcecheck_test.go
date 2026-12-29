package main

import (
	"bytes"
	"encoding/json"
	"github.com/ethereum/go-ethereum/common"
	"net/http/httptest"
	"os"
	"testing"
)

func TestRequestLimits(t *testing.T) {
	a := &archive{}
	handler := a.handler()
	good := `{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}`
	ask := func(body, host, origin, verb, path string) int {
		r := httptest.NewRequest(verb, path, bytes.NewBufferString(body))
		r.RemoteAddr = "127.0.0.1:30123"
		r.Host = host
		r.Header.Set("Content-Type", "application/json")
		if origin != "" {
			r.Header.Set("Origin", origin)
		}
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Header().Get("Cache-Control") != "no-store" || w.Header().Get("Access-Control-Allow-Origin") != "" {
			t.Fatal("cache or CORS")
		}
		return w.Code
	}
	here := "127.0.0.1:23456"
	if ask(good, here, "", "POST", "/") != 200 {
		t.Fatal("expected loopback")
	}
	for _, call := range [][5]string{
		{good, "localhost.example:7777", "", "POST", "/"},
		{good, here, "https://example.invalid", "POST", "/"},
		{good, here, "", "GET", "/"},
		{good, here, "", "POST", "/?name=test"},
		{good + good, here, "", "POST", "/"},
		{"[" + good + "]", here, "", "POST", "/"},
		{good + string(bytes.Repeat([]byte(" "), 4100)), here, "", "POST", "/"},
		{`{"jsonrpc":"2.0","id":"private","method":"eth_chainId","params":[]}`, here, "", "POST", "/"},
		{`{"jsonrpc":"2.0","id":1,"method":"eth_sendRawTransaction","params":[]}`, here, "", "POST", "/"},
		{`{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":["name"]}`, here, "", "POST", "/"},
	} {
		if ask(call[0], call[1], call[2], call[3], call[4]) != 400 {
			t.Fatal("unexpected acceptance")
		}
	}
}
func TestOnlyBoundedReads(t *testing.T) {
	a := &archive{blocks: make([]sample, 3)}
	a.roles[0] = common.Address{1}
	role := "0x0100000000000000000000000000000000000000"
	for _, method := range []string{"eth_getBlockByHash", "eth_getTransactionReceipt", "eth_getCode", "eth_call", "eth_accounts", "eth_sign", "eth_sendRawTransaction", "eth_subscribe", "admin_nodeInfo", "debug_traceBlock"} {
		if _, err := a.read(method, nil); err == nil {
			t.Fatal(method)
		}
	}
	for _, tag := range []any{"latest", "0x0", "0x01", "0x3", "0x10000000000000000", nil, 1} {
		if _, err := a.read("eth_getBlockReceipts", []any{tag}); err == nil {
			t.Fatal("bad height")
		}
	}
	if _, err := a.read("eth_getBlockByNumber", []any{"0x1", true}); err == nil {
		t.Fatal("full bodies")
	}
	for _, p := range [][]any{
		{"unknown", []any{}, "0x1"},
		{role, make([]any, 17), "0x1"},
		{role, []any{"username"}, "0x1"},
		{role, []any{common.Hash{}.Hex()}, "0x1"},
		{role, []any{}, object{"requireCanonical": false, "blockHash": common.Hash{}.Hex()}},
	} {
		if _, err := a.read("eth_getProof", p); err == nil {
			t.Fatal("bad proof query")
		}
	}
}
func TestProgramPin(t *testing.T) {
	rows := make([][]string, 4)
	for i, b := range builds {
		rows[i] = []string{b[0], "00", b[1]}
	}
	wrong, _ := json.Marshal(rows)
	for _, input := range [][]byte{nil, []byte("[]"), wrong, bytes.Repeat([]byte("0"), (256<<10)+1)} {
		if _, err := programs(input); err == nil {
			t.Fatal("untrusted bytes")
		}
	}
	if _, err := build([4][]byte{}, common.Hash{}); err == nil {
		t.Fatal("empty practice ID")
	}
	if _, err := loadFile(t.TempDir()); err == nil {
		t.Fatal("directory")
	}
	tmp := t.TempDir()
	if err := os.Symlink(tmp, tmp+"/alias"); err != nil {
		t.Fatal(err)
	}
	if _, err := loadFile(tmp + "/alias"); err == nil {
		t.Fatal("symlink")
	}
}
