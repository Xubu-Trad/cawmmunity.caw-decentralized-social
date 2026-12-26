// Data only. The input archives are pinned before opening any member.
// No signer, RPC transport, external service, script runner or on-disk state.
package main

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"os"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
)

const walletSHA = "cca343fbef9277600215f910663b9bf367d5ed47303820a8c7039874187af7b4"
const routeSHA = "216c5ffde44fc6bd07d6c7a61b949ba0999322d51b6a7a205257264f8fd5c939"
const maxFile = 32 << 20

type raw = json.RawMessage
type packet struct {
	prefix  string
	entries map[string]*zip.File
}

func must(ok bool, why string) {
	if !ok {
		panic(why)
	}
}
func value[T any](v T, e error) T {
	if e != nil {
		panic(e)
	}
	return v
}
func parse[T any](data raw) T {
	var v T
	if e := json.Unmarshal(data, &v); e != nil {
		panic(e)
	}
	return v
}

func load(name, digest, prefix string) packet {
	f := value(os.Open(name))
	defer f.Close()
	must(value(f.Stat()).Mode().IsRegular(), "regular file")
	buf := value(io.ReadAll(io.LimitReader(f, maxFile+1)))
	must(len(buf) <= maxFile && fmt.Sprintf("%x", sha256.Sum256(buf)) == digest, "unrecognized evidence archive")
	z := value(zip.NewReader(bytes.NewReader(buf), int64(len(buf))))
	out := packet{prefix, map[string]*zip.File{}}
	for _, e := range z.File {
		must(out.entries[e.Name] == nil, "duplicate file")
		out.entries[e.Name] = e
	}
	return out
}

func (p packet) read(key string) raw {
	f := p.entries[p.prefix+key+".json"]
	must(f != nil && f.Mode().IsRegular() && f.UncompressedSize64 < 8<<20, "pinned member")
	s := value(f.Open())
	defer s.Close()
	b := value(io.ReadAll(io.LimitReader(s, 8<<20)))
	must(uint64(len(b)) == f.UncompressedSize64, "size")
	return b
}

type row struct {
	Label   string
	Signer  common.Address
	Raw     hexutil.Bytes
	Hash    common.Hash
	Receipt raw
}
type request struct {
	Request struct {
		Method string
		Params []raw
	}
	Response struct {
		Result raw
		Error  *struct{ Data hexutil.Bytes }
	}
}
type attempt struct {
	Label, Classification string
	Submitter             common.Address
	Calldata              hexutil.Bytes
	Worker                struct {
		Raw       hexutil.Bytes
		RawHash   common.Hash
		Phase     string
		Submitter common.Address
	}
	Receipt raw
}
type operation struct {
	label  string
	tx     *types.Transaction
	sender common.Address
	r      *types.Receipt
	when   uint64
	outer  bool
}

func decode(t row) operation {
	tx := new(types.Transaction)
	must(len(t.Raw) < 65536 && tx.UnmarshalBinary(t.Raw) == nil, "transaction")
	must((tx.Type() == 2 || tx.Type() == 4) && tx.ChainId().Cmp(chain.ChainID) == 0 && tx.Gas() <= 10000000 &&
		tx.Value().Sign() == 0 && tx.Hash() == t.Hash && crypto.Keccak256Hash(t.Raw) == t.Hash &&
		bytes.Equal(t.Raw, value(tx.MarshalBinary())), "raw binding")
	addr := value(types.Sender(types.LatestSigner(&chain), tx))
	must(addr == t.Signer, "sender")
	x := operation{label: t.Label, tx: tx, sender: addr}
	if len(t.Receipt) == 0 || string(t.Receipt) == "null" {
		return x
	}
	x.r = parse[*types.Receipt](t.Receipt)
	meta := parse[struct {
		BlockTimestamp uint64
		From           common.Address
	}](t.Receipt)
	x.when = meta.BlockTimestamp
	must(x.when >= 1800000000 && x.when < 1800000500 && meta.From == addr && x.r.TxHash == t.Hash &&
		x.r.Type == tx.Type() && x.r.BlockNumber != nil && x.r.BlockNumber.IsUint64() && x.r.BlockNumber.Uint64() <= 64 &&
		x.r.EffectiveGasPrice != nil && x.r.Status <= 1, "receipt metadata")
	return x
}
func routes(p packet) []operation {
	rows := parse[[]attempt](p.read("OBSERVATIONS"))
	must(len(rows) == 26, "observations")
	result := make([]operation, 0, len(rows))
	for i, a := range rows {
		w := a.Worker
		op := decode(row{a.Label, a.Submitter, w.Raw, w.RawHash, a.Receipt})
		op.outer = true
		must(w.Submitter == a.Submitter && bytes.Equal(op.tx.Data(), a.Calldata), "outer attempt")
		switch i {
		case 8:
			must(op.r == nil && w.Phase == "transport_failed_before_node" && a.Classification == "not_sent_to_node", "withheld")
		case 10:
			must(op.r == nil && w.Phase == "node_rpc_rejected" && a.Classification == "node_rejected", "rejected")
		case 12:
			must(op.r == nil && w.Phase == "node_accepted" && a.Classification == "accepted_pending_then_dropped", "dropped")
		default:
			must(op.r != nil && w.Phase == "node_accepted" &&
				a.Classification == []string{"executed_reverted", "executed_settled"}[op.r.Status], "mined")
		}
		result = append(result, op)
	}
	return result
}
