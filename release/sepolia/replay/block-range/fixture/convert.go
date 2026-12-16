// Convert retained JSON range captures to the two *inputs* used by the
// offline RLP trial. Receipt fields are deliberately ignored. This utility
// never verifies a checkpoint or emits a claim about any username.
package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"fmt"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/rlp"
	"io"
	"os"
	"sort"
)

func check(ok bool) {
	if !ok {
		panic("bad fixture")
	}
}
func main() {
	defer func() {
		if recover() != nil {
			fmt.Fprintln(os.Stderr, "INCOMPLETE. Use blocks or nodes with a bounded range fixture.")
			os.Exit(1)
		}
	}()
	check(len(os.Args) == 2)
	data, err := io.ReadAll(io.LimitReader(os.Stdin, (16<<20)+1))
	check(err == nil && len(data) <= 16<<20)
	var p struct {
		Blocks []struct {
			Header  *types.Header
			Entries []struct{ Raw hexutil.Bytes }
		}
		Accounts [][]hexutil.Bytes
	}
	check(json.Unmarshal(data, &p) == nil)
	b := bufio.NewWriter(os.Stdout)
	switch os.Args[1] {
	case "blocks":
		check(len(p.Blocks) >= 4 && len(p.Blocks) <= 4096)
		for _, row := range p.Blocks {
			check(row.Header != nil && len(row.Entries) <= 128)
			body := types.Body{Withdrawals: []*types.Withdrawal{}}
			for _, e := range row.Entries {
				var tx types.Transaction
				check(tx.UnmarshalBinary(e.Raw) == nil)
				body.Transactions = append(body.Transactions, &tx)
			}
			block := types.NewBlockWithHeader(row.Header).WithBody(body)
			check(rlp.Encode(b, block) == nil)
		}
	case "nodes":
		check(len(p.Accounts) == 4)
		set := map[string]bool{}
		var keys [][]byte
		for _, path := range p.Accounts {
			check(len(path) > 0 && len(path) <= 64)
			for _, raw := range path {
				check(len(raw) > 0 && len(raw) <= 8192)
				if !set[string(raw)] {
					keys = append(keys, raw)
					set[string(raw)] = true
				}
			}
		}
		sort.Slice(keys, func(i, j int) bool { return bytes.Compare(keys[i], keys[j]) < 0 })
		for _, node := range keys {
			_, err := b.Write(node)
			check(err == nil)
		}
	default:
		panic("unknown mode")
	}
	check(b.Flush() == nil)
}
