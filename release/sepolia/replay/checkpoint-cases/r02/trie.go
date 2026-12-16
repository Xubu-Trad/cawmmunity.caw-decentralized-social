// Secondary EIP-2935 check with the existing Go Ethereum module. Uses the
// independently checked middle header from the original historical route.
// Run from release/sepolia/replay/geth as described in r02/README.md.
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"math/big"
	"os"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/ethdb/memorydb"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
)

const midHash = "0x01b685aaae4fc7fb90151087a71a7029e1a896064765d2d05ed5506ef58b3954"
const stateRoot = "0xdd24a686197fefbf40f610315673851b670b6bdb1d3f4fc6959c48d5283e2f2a"

type row struct {
	Key   common.Hash
	Value *hexutil.Big
	Proof []hexutil.Bytes
}
type response struct {
	Address      common.Address
	CodeHash     common.Hash
	StorageHash  common.Hash
	Nonce        hexutil.Uint64
	Balance      *hexutil.Big
	AccountProof []hexutil.Bytes
	StorageProof []row
}

func require(b bool, what string) {
	if !b {
		panic(what)
	}
}
func load(name string, v any) {
	file, err := os.Open(name)
	require(err == nil, "file missing")
	defer file.Close()
	stat, err := file.Stat()
	require(err == nil && stat.Mode().IsRegular() && stat.Size() > 0 && stat.Size() <= 1<<20, "file length")
	dec := json.NewDecoder(io.LimitReader(file, 1<<20))
	require(dec.Decode(v) == nil && dec.Decode(&struct{}{}) == io.EOF, "invalid input")
}

func branch(root common.Hash, key []byte, nodes []hexutil.Bytes) []byte {
	db := memorydb.New()
	defer db.Close()
	require(len(nodes) > 0 && len(nodes) <= 65, "proof size")
	for _, b := range nodes {
		require(len(b) > 0 && len(b) <= 4096, "node length")
		require(db.Put(crypto.Keccak256(b), b) == nil, "proof import")
	}
	raw, err := trie.VerifyProof(root, crypto.Keccak256(key), db)
	require(err == nil && len(raw) > 0, "missing trie inclusion")
	return raw
}

func check(header *types.Header, p response) {
	addr := common.HexToAddress("0x0000f90827f1c53a10cb7a02335b175320002935")
	code := common.HexToHash("0x6e49e66782037c0555897870e29fa5e552daf4719552131a0abce779daec0a5d")
	require(header != nil && header.Number != nil && header.Number.Cmp(big.NewInt(12334502)) == 0 &&
		header.Hash() == common.HexToHash(midHash) && header.Root == common.HexToHash(stateRoot), "header mismatch")
	require(p.Address == addr && p.CodeHash == code && len(p.StorageProof) == 2, "identity or word count")
	raw := branch(header.Root, addr.Bytes(), p.AccountProof)
	var account types.StateAccount
	require(rlp.DecodeBytes(raw, &account) == nil && bytes.Equal(account.CodeHash, code.Bytes()) &&
		account.Root == p.StorageHash && account.Nonce == uint64(p.Nonce) && p.Balance != nil &&
		account.Balance != nil && p.Balance.ToInt().Cmp(account.Balance.ToBig()) == 0, "unexpected account")
	expected := map[common.Hash]common.Hash{
		common.BigToHash(big.NewInt(12332134 % 8191)): common.HexToHash("0xdf4f958e02c16f725b4e93ded28ac8223f286341b9ad95af0a64a18f2057dc55"),
		common.BigToHash(big.NewInt(12332195 % 8191)): common.HexToHash("0xdc1cbfea6d8a45809ba775d0f6f3180018ff1d74c60212f1095e7b0caf3c0ef5"),
	}
	for _, w := range p.StorageProof {
		hash, ok := expected[w.Key]
		require(ok && w.Value != nil, "key absent or repeated")
		value := branch(account.Root, w.Key.Bytes(), w.Proof)
		var actual big.Int
		require(rlp.DecodeBytes(value, &actual) == nil && actual.Cmp(w.Value.ToInt()) == 0 &&
			actual.Cmp(hash.Big()) == 0, "wrong storage word")
		delete(expected, w.Key)
	}
	require(len(expected) == 0, "missing storage value")
}

func rejected(h *types.Header, p response) (ok bool) {
	defer func() { ok = recover() != nil }()
	check(h, p)
	return false
}

func main() {
	const folder = "../checkpoint-cases/"
	var path struct{ Headers []*types.Header }
	load(folder+"fixtures/11800224.json", &path)
	require(len(path.Headers) > 1, "history")
	h := path.Headers[1]
	for _, name := range []string{"thirdweb", "panda"} {
		var p response
		load(folder+"r02/fixtures/"+name+"-pair.json", &p)
		check(h, p)
		require(rejected(path.Headers[0], p), "other header accepted")
		q := p
		q.StorageProof = append([]row{}, p.StorageProof...)
		q.StorageProof[1] = q.StorageProof[0]
		require(rejected(h, q), "duplicate word accepted")
		q.StorageProof[1] = p.StorageProof[1]
		q.StorageProof[0].Value = p.StorageProof[1].Value
		require(rejected(h, q), "other value accepted")
		q.StorageProof[0] = p.StorageProof[0]
		q.StorageProof[0].Proof = q.StorageProof[0].Proof[1:]
		require(rejected(h, q), "short proof accepted")
		fmt.Printf("%s: block 12334502, account and words 4679 + 4740 verified, four negative controls rejected\n", name)
	}
}
