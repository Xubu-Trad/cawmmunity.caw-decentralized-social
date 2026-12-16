package main

import (
	"bytes"
	"encoding/json"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
	"os"
	"testing"
)

func TestBackingAndTransferSurplus(t *testing.T) {
	// A balance that merely exceeds the recorded liabilities is insufficient.
	// Require the corresponding transfer, supply and all relevant holder paths.
	s := empty(t)
	c := [4]address{common.HexToAddress("0x21"), common.HexToAddress("0x22"), common.HexToAddress("0x23"), common.HexToAddress("0x24")}
	id, user := word(41), common.HexToAddress("0x25")
	owners := map[hash]address{id: user}
	epochs := map[hash]uint64{id: 4}
	book := new(ledger)
	send := func(src, dst address, n uint64) *types.Log {
		amount := word(n)
		return &types.Log{Address: c[0], Topics: []hash{transfer, encodeWord(src), encodeWord(dst)}, Data: amount[:]}
	}
	action := func(op, n uint64) *types.Log {
		var data []byte
		for _, v := range []uint64{4, op, n, 0, 0} {
			x := word(v)
			data = append(data, x[:]...)
		}
		return &types.Log{Address: c[2], Topics: []hash{applied, id}, Data: data}
	}
	finish := func(events ...*types.Log) { book.observe(events, s, c, owners, epochs) }
	amount := func(holder address, n uint64) { s.SetState(c[0], mapSlot(encodeWord(holder), 0), word(n)) }
	amount(c[0], 200)
	s.SetState(c[0], word(2), word(200))
	pool := c[2]
	c[2] = address{}
	finish(send(address{}, c[0], 200))
	c[2] = pool
	amount(c[0], 120)
	amount(user, 80)
	finish(send(c[0], user, 80))
	amount(user, 65)
	amount(c[2], 15)
	finish(send(user, c[2], 15))
	amount(user, 25)
	amount(c[2], 55)
	s.SetState(c[2], word(5), word(40))
	finish(send(user, c[2], 40), action(0, 40))
	amount(user, 35)
	amount(c[2], 45)
	s.SetState(c[2], word(5), word(30))
	finish(send(c[2], user, 10), action(1, 10))
	a := book.summary
	if a.Surplus != "15" || a.Deposited != "40" || a.Withdrawn != "10" || a.Supply != "200" || a.Applied != 2 || a.Transfers != 5 || a.Checked != 5 {
		t.Fatal("wrong independent accounting", a)
	}
	s.SetState(c[2], word(5), word(31))
	refuse(t, "liabilities", func() { finish() })
	s.SetState(c[2], word(5), word(30))
	amount(user, 34)
	refuse(t, "token balance", func() { finish() })
	amount(user, 35)
	s.SetState(c[0], word(2), word(199))
	refuse(t, "supply conservation", func() { finish() })
	s.SetState(c[0], word(2), word(200))
	refuse(t, "deposit owner", func() { finish(action(0, 1)) })
	refuse(t, "unassigned withdrawal", func() { finish(send(c[2], user, 1)) })
}

// Use only public bytes in the existing archived block range. There is no
// fallback generator. A test run without the retained fixture prints SKIP.
func TestRetainedWalletCalls(t *testing.T) {
	file := os.Getenv("CAW_TEST_RLP")
	if file == "" {
		t.Skip("supply the existing 170-block trial, never a key")
	}
	var end hash
	if end.UnmarshalText([]byte(os.Getenv("CAW_TEST_END"))) != nil {
		t.Fatal("end fingerprint")
	}
	raw := boundedFile(file, 16<<20)
	nodes := boundedFile(os.Getenv("CAW_TEST_NODES"), 2<<20)
	lock := boundedFile(os.Getenv("CAW_TEST_LOCK"), 1<<20)
	if sha(lock) != buildPin {
		t.Fatal("wrong build")
	}
	var meta map[string]artifact
	decode(lock, &meta)
	p, w := blockStream(raw, nodes, 170, end, 170)
	book := new(ledger)
	result := reconstruct(p, w, meta, book)
	if result.WalletNonce != "3" || len(book.summary.Calls) != 3 || book.summary.Checked != 29 || book.summary.Surplus != "0" {
		t.Fatal("incomplete terminal state")
	}
	txAt := func(block, index int) *types.Transaction {
		tx := new(types.Transaction)
		if tx.UnmarshalBinary(p.Blocks[block-1].Entries[index].Raw) != nil {
			t.Fatal("transaction decoding")
		}
		return tx
	}
	var contracts [4]address
	for i := range contracts {
		tx := txAt(i+1, 0)
		head := w.headers[i+1]
		payer, err := types.Sender(types.MakeSigner(w.cfg, head.Number, head.Time), tx)
		if err != nil {
			t.Fatal("sender")
		}
		contracts[i] = crypto.CreateAddress(payer, tx.Nonce())
	}
	credential := readIdentity(txAt(4, 0).Data()[initSizes[3]:])
	id := result.Names["nightjar"].ID
	owners := map[hash]address{id: contracts[3]}
	for index, record := range book.summary.Calls {
		data := txAt(record.Block, record.Index).Data()
		timestamp := w.headers[record.Block].Time
		n := uint64(index)
		epochs := map[hash]uint64{id: record.Epoch}
		checkOne := func(d []byte) authorization {
			return verifyAuthorization(d, credential, contracts, n, timestamp, owners, epochs)
		}
		baseline := checkOne(data)
		if baseline.Message != record.Message || baseline.Operation != record.Operation || record.Epoch != 2 {
			t.Fatal("incorrect public authorization")
		}
		// Change the semantic input after receipt verification. Each alteration
		// tests the independent check itself, not just the block hash boundary.
		n++
		refuse(t, "wallet authorization", func() { checkOne(data) })
		n--
		saved := credential.domain
		credential.domain[0] ^= 1
		refuse(t, "wallet authorization", func() { checkOne(data) })
		credential.domain = saved
		for j := range contracts {
			contracts[j][19] ^= 1
			if j == 3 {
				owners[id] = contracts[3]
			}
			refuse(t, "wallet authorization", func() { checkOne(data) })
			contracts[j][19] ^= 1
			owners[id] = contracts[3]
		}
		epochs[id]++
		refuse(t, "wallet authority at this event", func() { checkOne(data) })
		epochs[id]--
		timestamp = 0
		refuse(t, "execution time", func() { checkOne(data) })
		timestamp = w.headers[record.Block].Time
		call := findCall(data)
		fields, err := call.Args.Unpack(data[4:])
		if err != nil {
			t.Fatal("ABI decode")
		}
		change := func(index int) []byte {
			v := fields[index].([]byte)
			v[0] ^= 1
			edited, err := call.Args.Pack(fields...)
			v[0] ^= 1
			if err != nil {
				t.Fatal("ABI encode")
			}
			return append(bytes.Clone(data[:4]), edited...)
		}
		refuse(t, "credential binding", func() { checkOne(change(call.Fields + 2)) })
		refuse(t, "wallet authorization", func() { checkOne(change(call.Fields + 3)) })
		refuse(t, "wallet canonical encoding", func() { checkOne(append(bytes.Clone(data), 0)) })
		if checkOne(data) != baseline {
			t.Fatal("original changed")
		}
	}
	b, err := json.Marshal(book.summary)
	if err != nil {
		t.Fatal("publication")
	}
	t.Logf("verified %d ML-DSA-65 calls, %d binding checks, summary SHA-256 %s", len(book.summary.Calls), 11*len(book.summary.Calls), sha(b))
}
