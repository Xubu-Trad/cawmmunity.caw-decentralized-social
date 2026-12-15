// Local cost model. Inputs are messages from the two-node disposable
// rehearsal, not serialized transactions. No RPC client or signing interface.
package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"github.com/ethereum/go-ethereum/accounts/abi"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core"
	"github.com/ethereum/go-ethereum/core/state"
	"github.com/ethereum/go-ethereum/core/tracing"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/core/vm"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/params"
	"github.com/holiman/uint256"
	"io"
	"math/big"
	"os"
	"strings"
)

type row struct {
	From    common.Address
	To      *common.Address
	Nonce   uint64
	Input   hexutil.Bytes
	Block   uint64
	Ok      bool
	Runtime *common.Hash
	Events  [][]string
}
type cost struct {
	Charged   uint64 `json:"charged"`
	Execution uint64 `json:"execution"`
	State     uint64 `json:"state"`
	Peak      uint64 `json:"peak"`
	Limit     uint64 `json:"checkedLimit"`
}

func must(ok bool, reason string) {
	if !ok {
		fmt.Fprintln(os.Stderr, reason)
		os.Exit(1)
	}
}
func run(rows []row, limits []uint64) []cost {
	db, err := state.New(types.EmptyRootHash, state.NewDatabaseForTesting())
	must(err == nil, "state")
	cfg := params.SepoliaChainConfig
	funds := new(uint256.Int).Mul(uint256.NewInt(1000), uint256.NewInt(params.Ether))
	for _, r := range rows {
		db.SetBalance(r.From, funds, tracing.BalanceChangeUnspecified)
	}
	rules := cfg.Rules(big.NewInt(12339359), true, 1900000000)
	must(rules.IsAmsterdam, "inactive rules")
	db.Finalise(rules)
	out := make([]cost, len(rows))
	for i, r := range rows {
		require := func(ok bool, reason string) { must(ok, fmt.Sprintf("message %d %s", i+1, reason)) }
		require(r.Block == uint64(i+1) && len(r.Input) > 0, "order")
		slot := r.Block + 12339359
		ctx := vm.BlockContext{CanTransfer: core.CanTransfer, Transfer: core.Transfer, GetHash: func(uint64) common.Hash { panic("unexpected history read") },
			BlockNumber: new(big.Int).SetUint64(slot), Time: 1900000000 + r.Block, Random: new(common.Hash), Difficulty: new(big.Int),
			BaseFee: big.NewInt(1000000), BlobBaseFee: big.NewInt(1), GasLimit: 199999809, CostPerStateByte: params.CostPerStateByte,
			Coinbase: common.HexToAddress("0xbeef")}
		id := crypto.Keccak256Hash(r.Input, ctx.BlockNumber.Bytes())
		db.SetTxContext(id, 0, 1)
		evm := vm.NewEVM(ctx, db, cfg, vm.Config{})
		limit := min(uint64(params.MaxTxTotalGas), ctx.GasLimit, uint64(60_000_000))
		if limits != nil {
			limit = limits[i]
		}
		msg := &core.Message{From: r.From, To: r.To, Nonce: r.Nonce, Data: r.Input, Value: new(uint256.Int), GasLimit: limit,
			GasPrice: uint256.NewInt(2000000), GasFeeCap: uint256.NewInt(2000000), GasTipCap: uint256.NewInt(1000000)}
		result, err := core.ApplyMessage(evm, msg, core.NewGasPool(ctx.GasLimit))
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			require(false, "rejected")
		}
		if result.Failed() == r.Ok {
			fmt.Fprintln(os.Stderr, result.Err)
			require(false, "status")
		}
		require(result.GasUsage != nil, "meter")
		if !r.Ok {
			reason, e := abi.UnpackRevert(result.ReturnData)
			expected := map[int]string{20: "OWNER_EPOCH", 21: "TARGET_OWNER_EPOCH"}[i]
			if len(rows) == 33 {
				expected = map[int]string{28: "OWNER_EPOCH", 29: "OWNER_EPOCH"}[i]
			}
			if !errors.Is(result.Err, vm.ErrExecutionReverted) || e != nil || expected == "" || reason != expected {
				fmt.Fprintln(os.Stderr, "gas", limit, "outcome", result.Err, "reason", reason)
				require(false, "rejection class")
			}
		}
		db.Finalise(evm.GetRules())
		if r.To == nil {
			target := crypto.CreateAddress(r.From, r.Nonce)
			require(r.Runtime != nil && db.GetCodeHash(target) == *r.Runtime, "runtime")
		}
		logs := db.GetLogs(id, slot, common.Hash{}, ctx.Time)
		require(len(logs) == len(r.Events), "event count")
		for j, l := range logs {
			e := r.Events[j]
			require(len(e) == len(l.Topics)+2 && strings.EqualFold(e[0], l.Address.Hex()) && e[len(e)-1] == hexutil.Encode(l.Data), "event")
			for t, v := range l.Topics {
				require(e[t+1] == v.Hex(), "topic")
			}
		}
		out[i] = cost{result.UsedGas, result.GasUsage.Block.Execution, result.GasUsage.Block.State, result.MaxUsedGas, limit}
	}
	return out
}
func main() {
	var rows []row
	expected := 29
	if len(os.Args) == 2 && os.Args[1] == "three" {
		expected = 33
	} else {
		must(len(os.Args) == 1, "arguments")
	}
	data, err := io.ReadAll(io.LimitReader(os.Stdin, 2<<20))
	must(err == nil && len(data) < 2<<20 && json.Unmarshal(data, &rows) == nil && len(rows) == expected, "expected local rehearsal")
	for i, r := range rows {
		negative := expected == 29 && (i == 20 || i == 21) || expected == 33 && (i == 28 || i == 29)
		must(r.Ok != negative, "expected outcomes")
	}
	full := run(rows, nil)
	limits := make([]uint64, len(rows))
	for i, r := range full {
		// Round a 25% margin up to the nearest thousand, then actually execute
		// again with these gas limits. No cap checks are disabled.
		limits[i] = ((max(r.Peak, r.Execution+r.State)*125 + 99999) / 100000) * 1000
		// A reverted SSTORE can return state gas. Keep the original negative
		// controls at 500k rather than sizing from a refunded receipt.
		if !rows[i].Ok {
			limits[i] = max(limits[i], 500000)
		}
	}
	checked := run(rows, limits)
	for i, r := range full {
		c := checked[i]
		r.Limit = c.Limit
		must(r == c, "gas changed at planned limit")
	}
	must(json.NewEncoder(os.Stdout).Encode(checked) == nil, "output")
}
