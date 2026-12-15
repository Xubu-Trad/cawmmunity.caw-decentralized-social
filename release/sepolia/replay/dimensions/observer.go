//go:build ignore

// Supplement to the pinned local restore.go driver. All geth packages are
// unmodified. The normal geth run is repeated without this observer.
package main

import (
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/consensus/misc/eip1559"
	"github.com/ethereum/go-ethereum/consensus/misc/eip4844"
	"github.com/ethereum/go-ethereum/core/state"
	"github.com/ethereum/go-ethereum/core/tracing"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/params"
)

type point struct {
	Number  uint64      `json:"number"`
	Hash    common.Hash `json:"hash"`
	Root    common.Hash `json:"stateRoot"`
	GasUsed uint64      `json:"gasUsed"`
}

func checkedParent(dir string, witnessed, child *types.Header) (*types.Header, error) {
	var input struct {
		Carry bool
		Point point
	}
	if err := load(dir, "prior", 1<<14, &input); err != nil {
		return nil, err
	}
	parent := types.CopyHeader(witnessed)
	if input.Carry {
		if input.Point.Number != parent.Number.Uint64() || input.Point.Hash != parent.Hash() {
			return nil, errors.New("unlinked prior result")
		}
		// Use the previous execution result. No fallback to the producer's
		// gas counters or state commitment if the measurements differ.
		parent.Root = input.Point.Root
		parent.GasUsed = input.Point.GasUsed
		if parent.Root != witnessed.Root {
			return nil, errors.New("previous computed state")
		}
		if parent.GasUsed != witnessed.GasUsed {
			return nil, errors.New("previous measured gas")
		}
	}
	if parent.Hash() != child.ParentHash || parent.Time >= child.Time || parent.GasUsed > parent.GasLimit {
		return nil, errors.New("inconsistent fee parent")
	}
	if err := eip1559.VerifyEIP1559Header(params.SepoliaChainConfig, parent, child); err != nil {
		return nil, err
	}
	if err := eip4844.VerifyEIP4844Header(params.SepoliaChainConfig, parent, child); err != nil {
		return nil, err
	}
	return parent, nil
}

func decimal(n uint64) string { return strconv.FormatUint(n, 10) }

type observations struct {
	Rows   [][3]string `json:"rows"`
	Before any         `json:"before"`
	After  any         `json:"after"`
	Point  point       `json:"point"`
}

func (out *observations) record(rc *types.Receipt, usage *tracing.TxGasUsage, err error) {
	if err == nil && rc != nil && usage != nil {
		out.Rows = append(out.Rows, [3]string{decimal(usage.Block.Execution), decimal(usage.Block.State), decimal(rc.GasUsed)})
	}
}

func (out *observations) hooks() *tracing.Hooks {
	return &tracing.Hooks{OnTxEndV2: out.record}
}

func accountFields(s *state.StateDB, addr common.Address) any {
	if !s.Exist(addr) {
		return nil
	}
	value := s.GetBalance(addr)
	return object{"wei": value.String(), "nonce": decimal(s.GetNonce(addr)),
		"codeHash": s.GetCodeHash(addr), "storageRoot": s.GetStorageRoot(addr)}
}

func accounts(s *state.StateDB, height uint64) object {
	var slot common.Hash
	binary.BigEndian.PutUint64(slot[24:], (height-1)%params.HistoryServeWindow)
	addr := params.HistoryStorageAddress
	reply := object{"history": accountFields(s, addr), "key": slot, "word": s.GetState(addr, slot)}
	if height == 12339359 {
		// Previously published #82 test funding target. Public historical
		// observation only. No local account, keystore or RPC interaction.
		reply["funding"] = accountFields(s, common.HexToAddress("0x96a410ea1f13b954a8657ae9fe32c4eb8d6a7cd0"))
	}
	return reply
}

func (out *observations) finish(s *state.StateDB, h *types.Header, gas uint64, count int) error {
	rules := params.SepoliaChainConfig.Rules(h.Number, true, h.Time)
	out.Point = point{h.Number.Uint64(), h.Hash(), s.IntermediateRoot(rules), gas}
	out.After = accounts(s, h.Number.Uint64())
	if err := s.Error(); err != nil {
		return err
	}
	if len(out.Rows) != count || out.Point.Root != h.Root || out.Point.GasUsed != h.GasUsed {
		return errors.New("observation did not match execution")
	}
	data, err := json.Marshal(out)
	if err != nil {
		return err
	}
	fmt.Println(string(data))
	return nil
}
