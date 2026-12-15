// Local behavior check only. Public runtime bytes, synthetic contracts, balances
// and call frames. No RPC, private keys, real account, transaction or signature.
package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/big"
	"os"

	"github.com/ethereum/go-ethereum/accounts/abi"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/ethereum/go-ethereum/core/state"
	"github.com/ethereum/go-ethereum/core/tracing"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/core/vm"
	"github.com/ethereum/go-ethereum/core/vm/runtime"
	"github.com/ethereum/go-ethereum/crypto"
)

func ensure(ok bool, why string) {
	if !ok {
		panic(why)
	}
}

var (
	contract = common.HexToAddress("0xcaa001")
	holder   = common.HexToAddress("0xcaa002")
	caller   = common.HexToAddress("0xcaa003")
	sink     = common.HexToAddress("0xdEAD000000000000000042069420694206942069")
	empty    common.Address
)

func word(a common.Address) common.Hash { return common.BytesToHash(a.Bytes()) }

func checkFee(code []byte, price int64) map[string]any {
	fee := new(big.Int).Mul(big.NewInt(price), big.NewInt(1_000_000_000_000_000_000))
	supply, ok := new(big.Int).SetString("666666666666666000000000000000000", 10)
	ensure(ok, "supply")
	db, err := state.New(types.EmptyRootHash, state.NewDatabaseForTesting())
	if err != nil {
		panic(err)
	}
	db.SetCode(contract, code, tracing.CodeChangeGenesis)
	slot := crypto.Keccak256Hash(word(holder).Bytes(), common.Hash{}.Bytes())
	// All modeled supply belongs to the synthetic holder. This is not a
	// claim about historical holder balances or the sink's ownership.
	db.SetState(contract, slot, common.BigToHash(supply))
	db.SetState(contract, common.BigToHash(big.NewInt(2)), common.BigToHash(supply))
	config := &runtime.Config{State: db, GasLimit: 500000}
	call := func(from common.Address, sig string, revert string, args ...common.Hash) *big.Int {
		payload := crypto.Keccak256([]byte(sig))[:4]
		for _, arg := range args {
			payload = append(payload, arg[:]...)
		}
		config.Origin = from
		result, _, err := runtime.Call(contract, payload, config)
		if revert != "" {
			ensure(errors.Is(err, vm.ErrExecutionReverted), sig+" expected revert")
			msg, e := abi.UnpackRevert(result)
			ensure(e == nil && msg == revert, sig+" wrong reason "+msg)
			return nil
		}
		ensure(err == nil && len(result) == 32, sig+" failed")
		return new(big.Int).SetBytes(result)
	}
	verify := func(bal, dest, allow *big.Int) {
		balance := func(a common.Address) *big.Int { return call(holder, "balanceOf(address)", "", word(a)) }
		ensure(balance(holder).Cmp(bal) == 0 && balance(sink).Cmp(dest) == 0 && balance(empty).Sign() == 0, "balance")
		ensure(call(caller, "allowance(address,address)", "", word(holder), word(caller)).Cmp(allow) == 0, "allowance")
		ensure(call(holder, "totalSupply()", "").Cmp(supply) == 0, "supply changed")
	}
	zero := big.NewInt(0)
	verify(supply, zero, zero)
	ensure(call(holder, "decimals()", "").Int64() == 18, "decimals")
	why := "ERC20: transfer to the zero address"
	amount := common.BigToHash(fee)
	call(holder, "transfer(address,uint256)", why, word(empty), amount)
	verify(supply, zero, zero)
	ensure(call(holder, "approve(address,uint256)", "", word(caller), amount).Cmp(big.NewInt(1)) == 0, "approve")
	verify(supply, zero, fee)
	transfer := "transferFrom(address,address,uint256)"
	call(caller, transfer, why, word(holder), word(empty), amount)
	verify(supply, zero, fee)
	ensure(call(caller, transfer, "", word(holder), word(sink), amount).Cmp(big.NewInt(1)) == 0, "sink")
	after := new(big.Int).Sub(supply, fee)
	verify(after, fee, zero)
	call(caller, transfer, "ERC20: transfer amount exceeds allowance", word(holder), word(sink), amount)
	verify(after, fee, zero)
	return map[string]any{"syntheticState": true, "charge": fee.String(), "sinkGain": call(holder, "balanceOf(address)", "", word(sink)).String(),
		"sink": sink.Hex(), "supplyAfter": call(holder, "totalSupply()", "").String(), "allowanceAfter": "0",
		"zeroRejected": true, "delegatedZeroRejected": true, "secondDebitRejected": true, "zeroReason": why}
}

func main() {
	input, err := io.ReadAll(io.LimitReader(os.Stdin, 5000))
	if err != nil {
		panic(err)
	}
	code, err := hexutil.Decode(string(input))
	ensure(err == nil && len(code) == 2278 && crypto.Keccak256Hash(code).Hex() == "0x6ee560d3e6b1f881a8711e0be0b30a0e8e0cf8b915ce8f75ea05002126c94256", "runtime")
	prices := []int64{1_000_000_000_000, 240_000_000_000, 60_000_000_000, 6_000_000_000, 200_000_000, 20_000_000, 10_000_000, 1_000_000}
	var result map[string]any
	for _, price := range prices {
		result = checkFee(code, price)
	}
	result["tiersCheckedWholeCAW"] = prices
	out, err := json.Marshal(result)
	if err != nil {
		panic(err)
	}
	fmt.Println(string(out))
}
