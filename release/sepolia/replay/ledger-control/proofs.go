// Reconstruct the selected headers with the repository's pinned Geth implementation.
// Verify each consumed account and storage path, including absence, independently.
// Only the digest of the checked (key, value) rows leaves this process.
package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"math/big"
	"os"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
)

func need(cond bool) {
	if !cond {
		panic("invalid archive")
	}
}

type hash = common.Hash
type db map[hash][]byte

func (d db) Get(key []byte) ([]byte, error) {
	need(len(key) == 32)
	h := common.BytesToHash(key)
	b, ok := d[h]
	need(ok)
	delete(d, h)
	return b, nil
}
func (d db) Has(key []byte) (bool, error) {
	_, ok := d[common.BytesToHash(key)]
	return len(key) == 32 && ok, nil
}
func read(root hash, key []byte, nodes []hexutil.Bytes) []byte {
	need(len(nodes) > 0 && len(nodes) <= 64)
	store := db{}
	for _, b := range nodes {
		h := crypto.Keccak256Hash(b)
		need(len(b) > 0 && len(b) <= 8192 && store[h] == nil)
		store[h] = b
	}
	v, err := trie.VerifyProof(root, crypto.Keccak256(key), store)
	need(err == nil && len(store) == 0)
	return v
}

type slot struct {
	Key   hash
	Value *hexutil.Big
	Proof []hexutil.Bytes
}
type proof struct {
	Address               common.Address
	Balance               *hexutil.Big
	Nonce                 *hexutil.Uint64
	StorageHash, CodeHash hash
	StorageProof          []slot
	AccountProof          []hexutil.Bytes
}
type packet struct {
	Headers []json.RawMessage
	Proofs  []proof
}

func word(x int64) hash { return common.BigToHash(big.NewInt(x)) }
func field(id, slot int64) hash {
	a, b := word(id), word(slot)
	return crypto.Keccak256Hash(a[:], b[:])
}
func main() {
	defer func() {
		if recover() != nil {
			fmt.Fprintln(os.Stderr, "INCOMPLETE public control")
			os.Exit(1)
		}
	}()
	raw, err := io.ReadAll(io.LimitReader(os.Stdin, 2<<20))
	need(err == nil && len(raw) < 2<<20)
	var in packet
	matched := len(os.Args) == 4 && os.Args[1] == "--matched"
	need(matched || len(os.Args) == 1)
	need(json.Unmarshal(raw, &in) == nil && len(in.Proofs) == 22)
	need((matched && len(in.Headers) == 4) || (!matched && len(in.Headers) == 3))
	chosen := []hash{
		common.HexToHash("0x704e05ead4112ad3cdbcc42c33c677962fa7d85e09c81af6cd5495b3b88d780a"),
		common.HexToHash("0xbb06702dc83ddf5851640f0f489f48c92b38484006b50c2d39346398d0121ce8")}
	if matched {
		// Hashes come from the caller, never the supplied data stream.
		for i, s := range os.Args[2:] {
			need(chosen[i].UnmarshalText([]byte(s)) == nil && chosen[i] != (hash{}))
		}
		need(chosen[0] != chosen[1])
	}
	var roots [3]hash
	var second, baseNumber uint64
	var parent hash
	for i, h := range in.Headers {
		var block types.Header
		var label struct{ Hash hash }
		need(json.Unmarshal(h, &block) == nil && json.Unmarshal(h, &label) == nil)
		need(block.Hash() == label.Hash && block.Number != nil && block.Number.IsUint64())
		if matched {
			switch i {
			case 0:
				second = block.Time
			case 1:
				need(block.Time == second)
				parent, baseNumber = block.ParentHash, block.Number.Uint64()
			case 2:
				need(block.Time == second && block.ParentHash == parent && block.Number.Uint64() == baseNumber)
			case 3:
				need(label.Hash == parent && baseNumber > 0 && block.Number.Uint64() == baseNumber-1 && block.Time < second)
				continue
			}
		}
		need(label.Hash == chosen[min(i, 1)])
		roots[i] = block.Root
	}
	need(roots[1] == roots[2])
	addresses := []string{"0x3ba577936ff6cfe07dc2d00e6669436c6dace319", "0x617ef7b3ced96d277693c530da3ea410de92df72", "0x93593a023629eb84b389770d76a81c5f982f02a9"}
	codes := []string{
		"0x661423eb0069d803e5461af53ea11812ced5486cb627b9e92401ccfdc8010ad8",
		"0x3bd46cba440767b71a349b2384d092fe86960926afd7134caf9ff8bf284e774e",
		"0x24788d05c5212f57a08f2b9857eeb715db5bc27d0e447a5c7df7ac48d70f28ba"}
	fields := [][]hash{{word(8), word(15)}, {word(13), word(14)}, {word(13), word(14)}}
	a := word(15)
	start := crypto.Keccak256Hash(a[:]).Big()
	for id := int64(1); id <= 77; id++ {
		fields[0] = append(fields[0], field(id, 2), common.BigToHash(new(big.Int).Add(start, big.NewInt(id-1))))
		fields[1] = append(fields[1], field(id, 12))
		fields[2] = append(fields[2], field(id, 6), field(id, 7), field(id, 12))
	}
	out := sha256.New()
	index := 0
	for i, keys := range fields {
		width := []int{18, 79, 20}[i]
		for offset := 0; offset < len(keys); offset += width {
			p := in.Proofs[index]
			index++
			need(p.Address == common.HexToAddress(addresses[i]) && p.CodeHash == common.HexToHash(codes[i]))
			path := read(roots[i/2], p.Address[:], p.AccountProof)
			var acct types.StateAccount
			need(rlp.DecodeBytes(path, &acct) == nil)
			need(acct.Nonce == uint64(*p.Nonce) && acct.Balance.ToBig().Cmp(p.Balance.ToInt()) == 0)
			need(bytes.Equal(acct.CodeHash, p.CodeHash[:]) && acct.Root == p.StorageHash)
			need(len(p.StorageProof) == min(width, len(keys)-offset))
			for j, v := range p.StorageProof {
				need(v.Key == keys[offset+j])
				raw := read(acct.Root, v.Key[:], v.Proof)
				var value big.Int
				if raw != nil {
					need(rlp.DecodeBytes(raw, &value) == nil && value.Sign() > 0 && value.BitLen() <= 256)
				}
				need(value.Cmp(v.Value.ToInt()) == 0)
				fmt.Fprintf(out, "%s %s\n", v.Key.Hex(), common.BigToHash(&value).Hex())
			}
		}
	}
	need(index == len(in.Proofs))
	fmt.Printf("%x\n", out.Sum(nil))
}
