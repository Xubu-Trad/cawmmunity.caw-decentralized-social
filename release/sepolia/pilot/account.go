// A second implementation of an EIP-1186 account read. It receives only
// the state root, address and raw nodes. No claimed balance enters Geth.
package main

import (
	"encoding/json"
	"fmt"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/ethdb/memorydb"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
	"io"
	"os"
)

func read() error {
	var in struct {
		Root    common.Hash
		Address common.Address
		Nodes   []hexutil.Bytes
	}
	data, err := io.ReadAll(io.LimitReader(os.Stdin, 1<<20))
	if err != nil || len(data) >= 1<<20 || json.Unmarshal(data, &in) != nil || len(in.Nodes) < 1 || len(in.Nodes) > 65 {
		return fmt.Errorf("proof shape")
	}
	db := memorydb.New()
	for _, n := range in.Nodes {
		if len(n) == 0 || db.Put(crypto.Keccak256(n), n) != nil {
			return fmt.Errorf("node")
		}
	}
	leaf, err := trie.VerifyProof(in.Root, crypto.Keccak256(in.Address[:]), db)
	if err != nil {
		return err
	}
	if leaf == nil {
		fmt.Println("absent")
		return nil
	}
	var a types.StateAccount
	if err = rlp.DecodeBytes(leaf, &a); err != nil || a.Balance == nil || len(a.CodeHash) != 32 {
		return fmt.Errorf("account")
	}
	fmt.Printf("%s %d %s %s\n", a.Balance.ToBig().String(), a.Nonce, hexutil.Encode(a.CodeHash), a.Root.Hex())
	return nil
}

func main() {
	if read() != nil {
		fmt.Fprintln(os.Stderr, "Incomplete account proof")
		os.Exit(1)
	}
}
