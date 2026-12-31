// The independent observer needs a trusted round and program list, plus their
// own header and proof responses. No ledger reader, endpoint, or user query.
package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"strconv"
	"strings"
	"syscall"
	"unicode/utf8"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
)

const genesis = "0x881bae04f97f2cf9581d7718c2ac6bf326ec5d5d779a0075a377e76aa0cbcc92"
const headerNames = "parentHash sha3Uncles miner stateRoot transactionsRoot receiptsRoot logsBloom difficulty number gasLimit gasUsed timestamp extraData mixHash nonce baseFeePerGas withdrawalsRoot blobGasUsed excessBlobGas parentBeaconBlockRoot"

type object = map[string]json.RawMessage

func must(v bool, s string) {
	if !v {
		panic(s)
	}
}
func read(name string, max int64, private bool) []byte {
	file, err := os.OpenFile(name, os.O_RDONLY|syscall.O_NOFOLLOW|syscall.O_NONBLOCK, 0)
	must(err == nil, "input")
	defer file.Close()
	s, err := file.Stat()
	must(err == nil && s.Mode().IsRegular() && s.Size() > 0 && s.Size() <= max, "input size")
	if private {
		must(s.Mode().Perm()&0077 == 0, "private file")
	}
	data, err := io.ReadAll(io.LimitReader(file, max+1))
	must(err == nil && int64(len(data)) == s.Size(), "unstable input")
	final, err := file.Stat()
	must(err == nil && final.Size() == s.Size() && final.ModTime().Equal(s.ModTime()), "changed input")
	return data
}

// Walk raw tokens first. JSON decoders that keep just the last field can
// disagree across implementations. Reject duplicate keys at every level.
func tokens(d *json.Decoder, depth int) {
	must(depth <= 8, "depth")
	t, err := d.Token()
	must(err == nil, "token")
	switch t {
	case json.Delim('{'):
		seen := map[string]bool{}
		for d.More() {
			k, e := d.Token()
			name, ok := k.(string)
			must(e == nil && ok && len(seen) < 64 && len(name) <= 80 && !seen[name], "fields")
			seen[name] = true
			tokens(d, depth+1)
		}
		end, e := d.Token()
		must(e == nil && end == json.Delim('}'), "object")
	case json.Delim('['):
		for n := 0; d.More(); n++ {
			must(n < 128, "array")
			tokens(d, depth+1)
		}
		end, e := d.Token()
		must(e == nil && end == json.Delim(']'), "array")
	}
}
func decode(raw []byte, dst any) {
	must(len(raw) > 0 && len(raw) <= 1100*1024 && utf8.Valid(raw), "raw")
	d := json.NewDecoder(bytes.NewReader(raw))
	d.UseNumber()
	tokens(d, 0)
	_, err := d.Token()
	must(err == io.EOF, "trailing input")
	must(json.Unmarshal(raw, dst) == nil, "type")
}
func encode(x any) []byte { data, err := json.Marshal(x); must(err == nil, "encode"); return data }
func sha(x any) string    { return fmt.Sprintf("%x", sha256.Sum256(encode(x))) }
func pin(x string) bool {
	b, err := hex.DecodeString(x)
	return err == nil && len(b) == 32 && x == strings.ToLower(x) && x != strings.Repeat("0", 64)
}
func fields(x object, required, optional string) {
	allowed := map[string]bool{}
	for _, key := range strings.Fields(required) {
		must(len(x[key]) > 0 && !bytes.Equal(x[key], []byte("null")), "incomplete")
		allowed[key] = true
	}
	for _, key := range strings.Fields(optional) {
		allowed[key] = true
	}
	for key := range x {
		must(allowed[key], "unknown field")
	}
}
func lines(raw []byte, n int) []object {
	var rows []object
	for _, line := range bytes.Split(raw, []byte{'\n'}) {
		line = bytes.TrimSuffix(line, []byte{'\r'})
		if len(line) == 0 {
			continue
		}
		must(len(rows) < n, "extra records")
		var m object
		decode(line, &m)
		if m["jsonrpc"] != nil || m["result"] != nil {
			fields(m, "jsonrpc result", "id")
			must(string(m["jsonrpc"]) == `"2.0"`, "envelope")
			result := m["result"]
			m = nil
			must(json.Unmarshal(result, &m) == nil, "response")
		}
		must(len(m) > 0, "empty")
		rows = append(rows, m)
	}
	must(len(rows) == n, "missing records")
	return rows
}

func chain(rows []object) *types.Header {
	return chainAt(rows, genesis, false)
}

func chainAt(rows []object, parent string, variable bool) *types.Header {
	headers := make([]*types.Header, len(rows))
	for _, m := range rows {
		fields(m, headerNames+" hash uncles transactions withdrawals", "totalDifficulty size")
		var h types.Header
		// Requiring canonical field names prevents case-insensitive aliases from
		// overriding another value during decoding by the Geth JSON reader.
		must(json.Unmarshal(encode(m), &h) == nil, "header")
		must(h.Number != nil && h.Number.IsUint64() && (variable || h.Time == 1900000000+h.Number.Uint64()), "time")
		height := h.Number.Uint64()
		must(height > 0 && height <= uint64(len(rows)) && headers[height-1] == nil, "height")
		must(h.Difficulty != nil && h.Difficulty.Sign() == 0 && h.GasLimit <= 1000000000 && h.GasUsed <= h.GasLimit &&
			h.BaseFee != nil && h.BaseFee.Sign() >= 0 && len(h.Extra) <= 32 && h.UncleHash == types.EmptyUncleHash &&
			h.WithdrawalsHash != nil && *h.WithdrawalsHash == types.EmptyWithdrawalsHash &&
			h.BlobGasUsed != nil && *h.BlobGasUsed == 0 && h.ExcessBlobGas != nil && h.ParentBeaconRoot != nil, "trial profile")
		for _, key := range []string{"withdrawals", "uncles"} {
			var items []json.RawMessage
			must(json.Unmarshal(m[key], &items) == nil && items != nil && len(items) == 0, "unexpected items")
		}
		var hashes []common.Hash
		must(json.Unmarshal(m["transactions"], &hashes) == nil && hashes != nil && len(hashes) <= 128, "hash-only block")
		must(bytes.Equal(m["hash"], encode(h.Hash().Hex())), "wrong computed header")
		headers[height-1] = &h
	}
	prev := common.HexToHash(parent)
	var lastTime uint64
	for _, h := range headers {
		must(h != nil && h.ParentHash == prev && h.Time > lastTime, "different history")
		lastTime = h.Time
		prev = h.Hash()
	}
	return headers[len(headers)-1]
}

type proofDB struct {
	values map[common.Hash][]byte
	seen   map[common.Hash]bool
}

func (db *proofDB) Get(k []byte) ([]byte, error) {
	id := common.BytesToHash(k)
	b := db.values[id]
	if len(k) != 32 || len(b) == 0 {
		return nil, errors.New("missing path")
	}
	db.seen[id] = true
	return b, nil
}
func (db *proofDB) Has(k []byte) (bool, error) {
	return len(k) == 32 && db.values[common.BytesToHash(k)] != nil, nil
}
func prove(root common.Hash, roles [][]string, rows []object) {
	want := map[common.Address]common.Hash{}
	for _, r := range roles {
		must(len(r) == 2, "role")
		a, code := common.HexToAddress(r[0]), common.HexToHash(r[1])
		must(r[0] == strings.ToLower(a.Hex()) && r[1] == code.Hex() && a != (common.Address{}) &&
			code != (common.Hash{}) && code != types.EmptyCodeHash && want[a] == (common.Hash{}), "program")
		want[a] = code
	}
	for _, m := range rows {
		fields(m, "address codeHash storageHash nonce balance accountProof storageProof", "")
		var p struct {
			Address               common.Address
			CodeHash, StorageHash common.Hash
			Nonce                 *hexutil.Uint64
			Balance               *hexutil.Big
			AccountProof          []hexutil.Bytes
			StorageProof          []json.RawMessage
		}
		must(json.Unmarshal(encode(m), &p) == nil && p.Nonce != nil && p.Balance != nil &&
			p.StorageProof != nil && len(p.StorageProof) == 0 && len(p.AccountProof) > 0 && len(p.AccountProof) <= 64, "account format")
		expected, ok := want[p.Address]
		must(ok && p.CodeHash == expected, "unrecognized role")
		db := proofDB{map[common.Hash][]byte{}, map[common.Hash]bool{}}
		for _, node := range p.AccountProof {
			k := crypto.Keccak256Hash(node)
			must(len(node) > 0 && len(node) <= 8192 && db.values[k] == nil, "path node")
			db.values[k] = node
		}
		data, err := trie.VerifyProof(root, crypto.Keccak256(p.Address.Bytes()), &db)
		must(err == nil && len(data) > 0 && len(db.values) == len(db.seen), "membership")
		var a types.StateAccount
		must(rlp.DecodeBytes(data, &a) == nil && a.Balance != nil && a.Nonce == uint64(*p.Nonce) &&
			a.Root == p.StorageHash && a.Balance.ToBig().Cmp(p.Balance.ToInt()) == 0 &&
			bytes.Equal(a.CodeHash, expected.Bytes()), "leaf")
		delete(want, p.Address)
	}
	must(len(want) == 0, "missing role")
}

// This serialization is the existing cross-reader interchange. Inputs after
// validation are restricted to lowercase hex, two literal labels and integers.
func reference(kind, round string, roleBytes, blocks, proofs []byte) string {
	n := map[string]int{"example": 12, "trial": 170}[kind]
	must(n != 0 && pin(round), "profile")
	var roles [][]string
	decode(roleBytes, &roles)
	must(len(roles) == 4, "four roles required")
	last := chain(lines(blocks, n))
	prove(last.Root, roles, lines(proofs, 4))
	binding := sha([]any{"caw/local-storage/1", roles})
	tip := last.Hash().Hex()
	must(round != binding && round != tip[2:], "reused round")
	return sha([]any{"caw/pre-cutoff-reference/1", kind, round, n, tip, binding})
}

// The reference observer chooses the parent and last height independently.
func rangeReference(round, parent string, n int, roleBytes, blocks, proofs []byte) string {
	must(pin(round) && pin(parent) && round != parent && n >= 5 && n <= 4096, "range domain")
	var roles [][]string
	decode(roleBytes, &roles)
	must(len(roles) == 4, "four roles required")
	last := chainAt(lines(blocks, n), "0x"+parent, true)
	prove(last.Root, roles, lines(proofs, 4))
	binding := sha([]any{"caw/local-storage/1", roles})
	tip := last.Hash().Hex()
	must(round != binding && round != tip[2:] && tip[2:] != parent, "reused value")
	return sha([]any{"caw/local-range/1", round, 11155111, "0x" + parent, n, tip, binding})
}

func run(args []string) {
	variable := len(args) == 9 && args[1] == "range"
	must((len(args) == 7 || variable) && (args[0] == "reference" || args[0] == "match"), "arguments")
	get := func(p string) string {
		b := read(p, 66, true)
		s := string(bytes.TrimSuffix(bytes.TrimSuffix(b, []byte("\n")), []byte("\r")))
		must(pin(s), "private input")
		return s
	}
	round := get(args[2])
	var v string
	if variable {
		n, err := strconv.Atoi(args[8])
		must(err == nil && strconv.Itoa(n) == args[8], "independent height")
		v = rangeReference(round, get(args[7]), n, read(args[3], 2048, false), read(args[4], 8<<20, false), read(args[5], 8<<20, false))
	} else {
		v = reference(args[1], round, read(args[3], 2048, false), read(args[4], 8<<20, false), read(args[5], 8<<20, false))
	}
	if args[0] == "reference" {
		out, err := os.OpenFile(args[6], os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
		must(err == nil, "new private file required")
		count, err := io.WriteString(out, v+"\n")
		syncErr := out.Sync()
		closed := out.Close()
		must(err == nil && count == 65 && syncErr == nil && closed == nil, "private output")
	} else {
		wanted := get(args[6])
		must(wanted != round && v == wanted, "outside fingerprint")
	}
	fmt.Printf("LOCAL_REFERENCE_ONLY mode=%s profile=%s programs=4 transactionHistoryChecked=false initialTrustEstablished=false independentCustody=false outageObserved=false\n", args[0], args[1])
}
func main() {
	defer func() {
		if recover() != nil {
			fmt.Fprintln(os.Stderr, "INCOMPLETE. Check the local profile, independent round, input files, headers, program paths and private reference.")
			os.Exit(2)
		}
	}()
	run(os.Args[1:])
}
