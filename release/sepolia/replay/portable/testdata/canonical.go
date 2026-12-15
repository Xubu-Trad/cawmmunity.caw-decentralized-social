// Test data only. Rebuild two partial, synthetic worlds from the fields
// exercised by disposable local calls. Never use these roots as chain evidence.
package main

import (
	"encoding/json"
	"os"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
	"github.com/ethereum/go-ethereum/trie/trienode"
)

type account struct {
	Nonce, Balance hexutil.Big
	CodeHash       common.Hash
	Slots          map[common.Hash]hexutil.Big
}

type proofs struct {
	StorageHash  common.Hash
	Slots        map[common.Hash][]hexutil.Bytes
	AccountProof []hexutil.Bytes
}

type world struct {
	Root     common.Hash
	Accounts map[common.Address]*proofs
}

func must(err error) {
	if err != nil {
		panic(err)
	}
}

func insert(tree *trie.Trie, key []byte, value any) {
	encoded, err := rlp.EncodeToBytes(value)
	must(err)
	must(tree.Update(crypto.Keccak256(key), encoded))
}

func prove(tree *trie.Trie, key []byte) []hexutil.Bytes {
	var nodes trienode.ProofList
	must(tree.Prove(crypto.Keccak256(key), &nodes))
	path := make([]hexutil.Bytes, len(nodes))
	for i, node := range nodes {
		path[i] = hexutil.Bytes(node)
	}
	return path
}

func rebuild(accounts map[common.Address]account) world {
	state := trie.NewEmpty(nil)
	result := world{Accounts: make(map[common.Address]*proofs)}
	for address, a := range accounts {
		storage := trie.NewEmpty(nil)
		for key, value := range a.Slots {
			// Canonical storage omits zero words. Return a proof of absence.
			if value.ToInt().Sign() != 0 {
				insert(storage, key[:], value.ToInt())
			}
		}
		p := &proofs{StorageHash: storage.Hash(), Slots: make(map[common.Hash][]hexutil.Bytes)}
		for key := range a.Slots {
			p.Slots[key] = prove(storage, key[:])
		}
		insert(state, address[:], []any{a.Nonce.ToInt(), a.Balance.ToInt(), p.StorageHash, a.CodeHash})
		result.Accounts[address] = p
	}
	result.Root = state.Hash()
	for address, p := range result.Accounts {
		p.AccountProof = prove(state, address[:])
	}
	return result
}

func main() {
	var pair [2]map[common.Address]account
	must(json.NewDecoder(os.Stdin).Decode(&pair))
	must(json.NewEncoder(os.Stdout).Encode([2]world{rebuild(pair[0]), rebuild(pair[1])}))
}
