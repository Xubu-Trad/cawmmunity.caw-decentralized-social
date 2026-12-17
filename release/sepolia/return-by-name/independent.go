// Independent reconstruction from the raw synthetic RPC rows. The only
// lookup values are name, height and hash. No browser report or getters.
package main

import (
	"bytes"
	"encoding/json"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/ethdb/memorydb"
	"github.com/ethereum/go-ethereum/rlp"
	"github.com/ethereum/go-ethereum/trie"
	"io"
	"math/big"
	"os"
	"regexp"
	"strconv"
)

type raw = json.RawMessage
type hash = common.Hash
type address = common.Address
type number = *big.Int

var keccak = crypto.Keccak256Hash

func check(ok bool, why string) {
	if !ok {
		panic(why)
	}
}
func decode(data []byte, dst any)   { check(json.Unmarshal(data, dst) == nil, "encoding") }
func uintWord(n uint64) hash        { return common.BigToHash(new(big.Int).SetUint64(n)) }
func pair(k, b hash) hash           { return keccak(k[:], b[:]) }
func mapSlot(k hash, n uint64) hash { return pair(k, uintWord(n)) }
func tree(level uint64, index number) hash {
	return pair(common.BigToHash(index), mapSlot(uintWord(level), 9))
}
func next(k hash) hash              { return common.BigToHash(new(big.Int).Add(k.Big(), big.NewInt(1))) }
func add(a, b number) number        { return new(big.Int).Add(a, b) }
func mul(a, b number) number        { return new(big.Int).Mul(a, b) }
func shift(a number, n uint) number { return new(big.Int).Rsh(a, n) }

var mask = new(big.Int).Sub(new(big.Int).Lsh(big.NewInt(1), 128), big.NewInt(1))

func low(x number) number { return new(big.Int).And(x, mask) }

type storage map[hash]hash

func (s storage) value(k hash) number {
	x, ok := s[k]
	check(ok, "missing verified storage slot")
	return x.Big()
}

// Decode the reward path with exact integer division. A pending share is
// part of credit and rewards. Do not add the lifetime counters to credit.
func (s storage) due(account hash, stake number) number {
	value := new(big.Int)
	if stake.Sign() == 0 {
		return value
	}
	h := s.value(uintWord(10))
	i := s.value(mapSlot(account, 8))
	check(h.IsUint64() && h.Uint64() <= 64 && uint64(i.BitLen()) <= h.Uint64(), "tree dimensions")
	for depth := h.Uint64(); depth > 0; depth-- {
		parent := tree(depth, shift(i, uint(depth)))
		packed := s.value(parent)
		weight, carry := low(packed), low(s.value(next(parent)))
		branch := shift(i, uint(depth-1))
		left := new(big.Int).SetBit(branch, 0, 0)
		w := low(s.value(tree(depth-1, left)))
		check(weight.Sign() > 0 && w.Cmp(weight) <= 0 && carry.Cmp(weight) < 0, "reward branch")
		value.Add(value, shift(packed, 128))
		share := new(big.Int).Div(add(mul(value, w), carry), weight)
		if branch.Bit(0) == 0 {
			value = share
		} else {
			value.Sub(value, share)
		}
	}
	leaf := s.value(tree(0, i))
	check(low(leaf).Cmp(stake) == 0, "reward leaf")
	return add(value, shift(leaf, 128))
}

type proof struct {
	Address               address
	Balance               *hexutil.Big
	Nonce                 hexutil.Uint64
	CodeHash, StorageHash hash
	AccountProof          []hexutil.Bytes
	StorageProof          []struct {
		Key   hash
		Value *hexutil.Big
		Proof []hexutil.Bytes
	}
}

func open(root hash, index []byte, nodes []hexutil.Bytes) []byte {
	if root == types.EmptyRootHash {
		// This Anvil build returns the RLP of the empty trie itself.
		// Check its complete bytes and commitment. It has no branch to walk.
		check(len(nodes) == 1 && bytes.Equal(nodes[0], []byte{0x80}) && keccak(nodes[0]) == root, "empty trie encoding")
		return nil
	}
	db := memorydb.New()
	check(len(nodes) > 0 && len(nodes) <= 128, "node count")
	for _, node := range nodes {
		check(db.Put(crypto.Keccak256(node), node) == nil, "proof input")
	}
	v, err := trie.VerifyProof(root, crypto.Keccak256(index), db)
	check(err == nil, "trie path")
	return v
}

type accountKey struct {
	Block hash
	Addr  address
}
type state map[accountKey]storage
type read struct {
	block hash
	proof proof
}

func (from state) absorb(r read, h *types.Header, code map[accountKey]hash) int {
	p := r.proof
	blob := open(h.Root, p.Address[:], p.AccountProof)
	var row types.StateAccount
	check(len(blob) > 0 && rlp.DecodeBytes(blob, &row) == nil, "account")
	check(bytes.Equal(p.CodeHash[:], row.CodeHash) && p.StorageHash == row.Root && uint64(p.Nonce) == row.Nonce &&
		p.Balance != nil && row.Balance.ToBig().Cmp(p.Balance.ToInt()) == 0, "account metadata")
	k := accountKey{r.block, p.Address}
	if c, ok := code[k]; ok {
		check(p.CodeHash == c, "code mismatch")
	}
	if from[k] == nil {
		from[k] = storage{}
	}
	count := 0
	for _, slot := range p.StorageProof {
		data := open(row.Root, slot.Key[:], slot.Proof)
		v := new(big.Int)
		if data != nil {
			// The isolated Anvil fixture can retain explicit 0x80 leaves.
			check(rlp.DecodeBytes(data, v) == nil && v.BitLen() <= 256, "storage word")
		}
		check(slot.Value != nil && slot.Value.ToInt().Cmp(v) == 0, "storage metadata")
		item := common.BigToHash(v)
		if prior, ok := from[k][slot.Key]; ok {
			check(prior == item, "conflicting slot")
		}
		from[k][slot.Key] = item
		count++
	}
	return count
}

type frame struct {
	Header *types.Header
	Hashes []hash
	ID     hash
}
type history struct {
	Frames       map[hash]frame
	Transactions map[hash]hexutil.Bytes
	Receipts     map[hash]raw
	Proofs       []read
	Code         map[accountKey]hash
}

func parse(data []byte) history {
	var rows [][]raw
	decode(data, &rows)
	check(len(rows) > 0 && len(rows) <= 2048, "row count")
	a := history{map[hash]frame{}, map[hash]hexutil.Bytes{}, map[hash]raw{}, nil, map[accountKey]hash{}}
	seen := map[string]bool{}
	for _, row := range rows {
		check(len(row) == 2, "row")
		var key, method string
		var parts, params []raw
		decode(row[0], &key)
		check(!seen[key], "repeated row")
		seen[key] = true
		decode([]byte(key), &parts)
		check(len(parts) == 2, "key")
		decode(parts[0], &method)
		decode(parts[1], &params)
		result := row[1]
		switch method {
		case "eth_chainId":
			var chain string
			decode(result, &chain)
			check(chain == "0xaa36a7", "chain")
		case "eth_getBlockByHash":
			var id hash
			var h types.Header
			var b struct {
				Hash         hash
				Transactions []hash
			}
			decode(params[0], &id)
			decode(result, &h)
			decode(result, &b)
			check(h.Hash() == id && id == b.Hash && len(b.Transactions) <= 1, "header")
			a.Frames[id] = frame{&h, b.Transactions, id}
		case "eth_getRawTransactionByHash":
			var id hash
			var wire hexutil.Bytes
			decode(params[0], &id)
			decode(result, &wire)
			check(keccak(wire) == id, "wire hash")
			a.Transactions[id] = wire
		case "eth_getTransactionReceipt":
			var id hash
			decode(params[0], &id)
			a.Receipts[id] = result
		case "eth_getProof", "eth_getCode":
			var who address
			var pin struct {
				BlockHash        hash
				RequireCanonical bool
			}
			decode(params[0], &who)
			decode(params[len(params)-1], &pin)
			check(pin.RequireCanonical, "historical read")
			if method == "eth_getProof" {
				var p proof
				var requested []hash
				decode(result, &p)
				decode(params[1], &requested)
				check(p.Address == who && len(p.StorageProof) == len(requested), "proof subject")
				need := map[hash]bool{}
				for _, slot := range requested {
					need[slot] = true
				}
				for _, slot := range p.StorageProof {
					check(need[slot.Key], "proof key")
					delete(need, slot.Key)
				}
				check(len(need) == 0, "proof omitted")
				a.Proofs = append(a.Proofs, read{pin.BlockHash, p})
			} else {
				var code hexutil.Bytes
				decode(result, &code)
				a.Code[accountKey{pin.BlockHash, who}] = keccak(code)
			}
		case "eth_call", "eth_getBlockByNumber": // deliberately unused
		default:
			panic("unsupported method")
		}
	}
	return a
}

type summary struct {
	Headers      int              `json:"headers"`
	Transactions int              `json:"transactions"`
	Reverted     int              `json:"reverted"`
	Accounts     int              `json:"accounts"`
	Words        int              `json:"words"`
	Snapshots    []map[string]any `json:"snapshots"`
}

func verify(a history, head hash, n int, name string) summary {
	check(len(a.Frames) == n, "header count")
	r := summary{Headers: n}
	tip := head
	order := make([]frame, n+1)
	for j := n; j > 0; j-- {
		f, ok := a.Frames[tip]
		check(ok && f.Header.Number.Cmp(big.NewInt(int64(j))) == 0 && f.Header.Time == 1900000000+uint64(j), "chain")
		order[j] = f
		tip = f.Header.ParentHash
	}
	check(tip == common.HexToHash("0x881bae04f97f2cf9581d7718c2ac6bf326ec5d5d779a0075a377e76aa0cbcc92"), "genesis")
	chain := big.NewInt(11155111)
	signer := types.LatestSignerForChainID(chain)
	var creator address
	var contracts [4]address
	for i, f := range order[1:] {
		h := f.Header
		if len(f.Hashes) == 0 {
			check(i >= 4 && h.TxHash == types.EmptyTxsHash && h.ReceiptHash == types.EmptyReceiptsHash && h.GasUsed == 0, "missing entry")
			continue
		}
		txid := f.Hashes[0]
		var tx types.Transaction
		check(tx.UnmarshalBinary(a.Transactions[txid]) == nil && tx.Hash() == txid && tx.ChainId().Cmp(chain) == 0 && tx.Value().Sign() == 0, "transaction")
		from, err := types.Sender(signer, &tx)
		check(err == nil, "sender")
		var receipt types.Receipt
		decode(a.Receipts[txid], &receipt)
		check(receipt.TxHash == txid && receipt.Type == tx.Type() && receipt.BlockHash == f.ID && receipt.BlockNumber.Cmp(h.Number) == 0 &&
			receipt.TransactionIndex == 0 && receipt.GasUsed == receipt.CumulativeGasUsed && receipt.GasUsed == h.GasUsed, "receipt")
		check(types.DeriveSha(types.Transactions{&tx}, trie.NewStackTrie(nil)) == h.TxHash &&
			types.DeriveSha(types.Receipts{&receipt}, trie.NewStackTrie(nil)) == h.ReceiptHash, "ordered commitment")
		r.Transactions++
		if receipt.Status == 0 {
			r.Reverted++
			check(len(receipt.Logs) == 0, "logs on revert")
		}
		if i < 4 {
			if i == 0 {
				creator = from
			}
			check(receipt.Status == 1 && from == creator && tx.To() == nil && tx.Nonce() == uint64(i), "creation order")
			contracts[i] = crypto.CreateAddress(from, tx.Nonce())
			check(contracts[i] == receipt.ContractAddress, "creation address")
		}
	}
	check(len(a.Transactions) == r.Transactions && len(a.Receipts) == r.Transactions, "incomplete entries")
	words := state{}
	for _, p := range a.Proofs {
		f, ok := a.Frames[p.block]
		check(ok, "proof outside history")
		r.Words += words.absorb(p, f.Header, a.Code)
		r.Accounts++
	}
	nameID := keccak([]byte(name))
	token, registry, pool, wallet := contracts[0], contracts[1], contracts[2], contracts[3]
	for _, f := range order[1:] {
		vault := words[accountKey{f.ID, pool}]
		if _, ok := vault[mapSlot(nameID, 1)]; !ok {
			continue
		}
		for _, addr := range contracts {
			_, ok := a.Code[accountKey{f.ID, addr}]
			check(ok, "missing runtime")
		}
		reg := words[accountKey{f.ID, registry}]
		owner := reg.value(mapSlot(nameID, 2))
		check(owner.Sign() > 0 && owner.BitLen() <= 160, "owner")
		credit, stake := vault.value(mapSlot(nameID, 1)), vault.value(mapSlot(nameID, 2))
		accrued := vault.due(nameID, stake)
		custody := words[accountKey{f.ID, token}].value(mapSlot(common.BytesToHash(wallet[:]), 0))
		nonce := words[accountKey{f.ID, wallet}].value(hash{})
		r.Snapshots = append(r.Snapshots, map[string]any{
			"block": f.Header.Number.Uint64(), "owner": common.BigToAddress(owner).Hex(),
			"epoch": reg.value(mapSlot(nameID, 8)).String(), "credit": add(credit, accrued).String(),
			"stake": stake.String(), "direct": vault.value(mapSlot(nameID, 3)).String(),
			"rewards": add(vault.value(mapSlot(nameID, 4)), accrued).String(),
			"pending": accrued.String(), "walletTokens": custody.String(), "walletNonce": nonce.String(),
		})
	}
	check(len(r.Snapshots) > 0 && r.Snapshots[len(r.Snapshots)-1]["block"] == uint64(n), "missing end state")
	return r
}

func main() {
	defer func() {
		if why := recover(); why != nil {
			if reason, ok := why.(string); ok {
				println(reason)
			}
			os.Exit(1)
		}
	}()
	// Consume the bounded input before returning any control result to the pipe.
	data, err := io.ReadAll(io.LimitReader(os.Stdin, (16<<20)+1))
	check(err == nil && len(data) <= 16<<20, "bounded input")
	check(len(os.Args) == 4 && regexp.MustCompile("^[a-z0-9]{1,64}$").MatchString(os.Args[1]), "name")
	height, err := strconv.Atoi(os.Args[2])
	check(err == nil && height >= 4 && height <= 192, "height")
	var end hash
	check(end.UnmarshalText([]byte(os.Args[3])) == nil, "head")
	result := verify(parse(data), end, height, os.Args[1])
	check(json.NewEncoder(os.Stdout).Encode(&result) == nil, "output")
}
