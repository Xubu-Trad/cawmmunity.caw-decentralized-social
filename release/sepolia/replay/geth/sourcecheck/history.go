// A practice source for the frozen logbook reader. This runs EVM messages
// in memory. There are no keys, signed transactions, miner or external node.
// The unsigned bodies and local headers cannot prove origin or finality.
package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core"
	"github.com/ethereum/go-ethereum/core/rawdb"
	"github.com/ethereum/go-ethereum/core/state"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/core/vm"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/params"
	"github.com/ethereum/go-ethereum/trie"
	"github.com/ethereum/go-ethereum/triedb"
	"github.com/holiman/uint256"
	"math/big"
	"strings"
)

const early, end = 19, 26
const chainID = 11155111
const profile = "CAW-PRACTICE-UNSIGNED-1"

// Independent of the file supplied by the compiler. Match the reviewed
// creation code before appending any of the locally chosen arguments.
var builds = [4][2]string{
	{"TestCaw", "382dc1bddea13398d205465a9f87f21103776b4f0774a591acc8b7b6cce00ae9"},
	{"CawUsernameRegistration", "387bbdff54046a4f05e594f4072d099596b09198a3aa529277927433cc9e9944"},
	{"FundedNames", "5f47a4bc99e2c6332ccf043adf3671b556217ccd7eeecc52e54b5663beaf9bc5"},
	{"FundedWallet", "9628a99fcdbcee1575c5e5cc466f8ffbfca6f1b2e445604c09332b0d7b5921ef"},
}

func programs(input []byte) ([4][]byte, error) {
	var codes [4][]byte
	var rows [][]string
	if len(input) > 256<<10 || json.Unmarshal(input, &rows) != nil || len(rows) != 4 {
		return codes, errors.New("expected four compiler rows")
	}
	for i, row := range rows {
		if len(row) != 3 || row[0] != builds[i][0] || row[2] != builds[i][1] {
			return codes, fmt.Errorf("wrong compiler role %d", i)
		}
		code, err := hex.DecodeString(row[1])
		if err != nil || fmt.Sprintf("%x", sha256.Sum256(code)) != row[2] {
			return codes, fmt.Errorf("compiler mismatch %d", i)
		}
		codes[i] = code
	}
	return codes, nil
}

type sample struct {
	h       *types.Header
	tx      common.Hash
	receipt *types.Receipt
}
type archive struct {
	db      state.Database
	tree    *triedb.Database
	cfg     params.ChainConfig
	blocks  []sample
	roles   [4]common.Address
	fiction []byte
}

func newArchive(seed common.Hash) *archive {
	d := rawdb.NewMemoryDatabase()
	tree := triedb.NewDatabase(d, triedb.HashDefaults)
	cfg := *params.AllEthashProtocolChanges
	z := uint64(0)
	cfg.ChainID = big.NewInt(chainID)
	cfg.ShanghaiTime = &z
	cfg.CancunTime = &z
	cfg.TerminalTotalDifficulty = new(big.Int)
	a := &archive{db: state.NewDatabase(tree, state.NewCodeDB(d)), tree: tree, cfg: cfg}
	// The origin is a domain-separated synthetic parent, never a network tip.
	a.blocks = []sample{{h: &types.Header{Number: new(big.Int), Difficulty: new(big.Int), Root: types.EmptyRootHash, Extra: []byte(profile), MixDigest: seed}}}
	return a
}
func (a *archive) step(from common.Address, to *common.Address, data []byte, wantFailure bool) error {
	height := uint64(len(a.blocks))
	prior := a.blocks[height-1].h
	db, err := state.New(prior.Root, a.db)
	if err != nil {
		return err
	}
	nonce := db.GetNonce(from)
	gas := uint64(29000000) - height
	tx := types.NewTx(&types.LegacyTx{To: to, Nonce: nonce, Gas: gas, Data: data, Value: new(big.Int), GasPrice: new(big.Int)})
	id := tx.Hash()
	db.SetTxContext(id, 0, 0)
	zero := uint64(0)
	empty := types.EmptyWithdrawalsHash
	beacon := common.Hash{}
	h := &types.Header{ParentHash: prior.Hash(), UncleHash: types.EmptyUncleHash, Difficulty: new(big.Int),
		Number: new(big.Int).SetUint64(height), GasLimit: 30000000, Time: 1900000000 + height,
		Extra: []byte(profile), MixDigest: prior.Hash(), BaseFee: new(big.Int), WithdrawalsHash: &empty,
		BlobGasUsed: &zero, ExcessBlobGas: &zero, ParentBeaconRoot: &beacon}
	ctx := vm.BlockContext{CanTransfer: core.CanTransfer, Transfer: core.Transfer,
		GetHash: func(n uint64) common.Hash {
			if n >= height {
				return common.Hash{}
			}
			return a.blocks[n].h.Hash()
		},
		GasLimit: h.GasLimit, BlockNumber: h.Number, Time: h.Time, Difficulty: h.Difficulty,
		BaseFee: h.BaseFee, BlobBaseFee: big.NewInt(1), Random: &h.MixDigest}
	evm := vm.NewEVM(ctx, db, &a.cfg, vm.Config{})
	msg := &core.Message{From: from, To: to, Nonce: nonce, GasLimit: gas, Data: data, Value: new(uint256.Int),
		GasPrice: new(uint256.Int), GasFeeCap: new(uint256.Int), GasTipCap: new(uint256.Int)}
	result, err := core.ApplyMessage(evm, msg, nil)
	if err != nil {
		return fmt.Errorf("message %d: %w", height, err)
	}
	if result.Failed() != wantFailure || (wantFailure && (!errors.Is(result.Err, vm.ErrExecutionReverted) ||
		!bytes.Equal(result.Revert(), call("Error(string)", word(32), blob([]byte("OWNER_EPOCH")))))) {
		return fmt.Errorf("unexpected EVM outcome at %d", height)
	}
	rules := a.cfg.Rules(h.Number, true, h.Time)
	logs := db.GetLogs(id, height, common.Hash{}, h.Time)
	if logs == nil {
		logs = []*types.Log{}
	}
	if to == nil && (height > 4 || db.GetCodeSize(a.roles[height-1]) == 0) {
		return fmt.Errorf("role %d", height)
	}
	h.Root, err = db.Commit(rules, height)
	if err != nil {
		return err
	}
	if err = a.tree.Commit(h.Root, false); err != nil {
		return err
	}
	h.GasUsed = result.UsedGas
	r := &types.Receipt{Type: tx.Type(), TxHash: id, Status: types.ReceiptStatusSuccessful, BlockNumber: h.Number,
		CumulativeGasUsed: h.GasUsed, GasUsed: h.GasUsed, Logs: logs, EffectiveGasPrice: new(big.Int)}
	if to == nil {
		r.ContractAddress = a.roles[height-1]
	}
	if result.Failed() {
		r.Status = types.ReceiptStatusFailed
	}
	r.Bloom = types.CreateBloom(r)
	h.Bloom = r.Bloom
	h.TxHash = types.DeriveSha(types.Transactions{tx}, trie.NewStackTrie(nil))
	h.ReceiptHash = types.DeriveSha(types.Receipts{r}, trie.NewStackTrie(nil))
	r.BlockHash = h.Hash()
	for _, l := range logs {
		l.BlockHash = r.BlockHash
	}
	a.blocks = append(a.blocks, sample{h, id, r})
	return nil
}

func join(parts ...[]byte) []byte { return bytes.Join(parts, nil) }
func word(n uint64) []byte        { return common.LeftPadBytes(new(big.Int).SetUint64(n).Bytes(), 32) }
func token(n int64) []byte {
	return common.LeftPadBytes(new(big.Int).Mul(big.NewInt(n), big.NewInt(1e18)).Bytes(), 32)
}
func addr(a common.Address) []byte { return common.LeftPadBytes(a.Bytes(), 32) }
func blob(b []byte) []byte {
	return join(word(uint64(len(b))), common.RightPadBytes(b, 32*((len(b)+31)/32)))
}
func call(signature string, parts ...[]byte) []byte {
	return join(crypto.Keccak256([]byte(signature))[:4], join(parts...))
}
func action(op uint64, account common.Hash, epoch uint64, amount int64, target common.Hash, targetEpoch uint64, message string) []byte {
	return call("execute((uint8,uint256,uint256,uint256,bytes32,uint256,string))",
		word(32), word(op), account[:], word(epoch), token(amount), target[:], word(targetEpoch), word(224), blob([]byte(message)))
}

func build(codes [4][]byte, seed common.Hash) (*archive, error) {
	if seed == (common.Hash{}) {
		return nil, errors.New("empty practice identifier")
	}
	a := newArchive(seed)
	complete := false
	defer func() {
		if !complete {
			a.tree.Close()
		}
	}()
	derive := func(label string) common.Hash { return crypto.Keccak256Hash([]byte(profile), seed[:], []byte(label)) }
	user := func(label string) common.Address { return common.BytesToAddress(derive(label).Bytes()) }
	factory := user("factory")
	for i := range a.roles {
		a.roles[i] = crypto.CreateAddress(factory, uint64(i))
	}
	asset, reg, ledger := a.roles[0], a.roles[1], a.roles[2]
	// Inert public constructor bytes. No signing material or wallet operation.
	args := [][]byte{nil, addr(asset), addr(reg), join(word(96), derive("unused-domain").Bytes(), addr(ledger), blob(make([]byte, 1952)))}
	for i, code := range codes {
		if err := a.step(factory, nil, join(code, args[i]), false); err != nil {
			return nil, err
		}
	}
	var zero common.Hash
	holders := [4]common.Address{user("author"), user("reader"), user("next"), user("last")}
	ids := [2]common.Hash{}
	for i := range ids {
		name := []byte(strings.TrimPrefix(derive(fmt.Sprintf("fiction-%d", i)).Hex(), "0x")[:16])
		if i == 0 {
			a.fiction = name
		}
		ids[i] = crypto.Keccak256Hash(name)
		for _, c := range []struct {
			to   common.Address
			data []byte
		}{
			{asset, call("claim()")},
			{asset, call("approve(address,uint256)", addr(reg), token(1000000))},
			{reg, call("register(string)", word(32), blob(name))},
			{asset, call("approve(address,uint256)", addr(ledger), token(200000))},
			{ledger, action(0, ids[i], 1, 200000, zero, 0, "")},
			{ledger, action(2, ids[i], 1, 10000, zero, 0, "")},
		} {
			if err := a.step(holders[i], &c.to, c.data, false); err != nil {
				return nil, err
			}
		}
	}
	send := func(who int, op, epoch uint64, value int64, target common.Hash, te uint64, body string) error {
		return a.step(holders[who], &ledger, action(op, ids[map[int]int{0: 0, 1: 1, 2: 0, 3: 0}[who]], epoch, value, target, te, body), false)
	}
	first := "The first writer kept a paper map."
	second := "I found the crossing."
	post := func(seq uint64, id common.Hash, body string) common.Hash {
		return crypto.Keccak256Hash(word(chainID), addr(ledger), word(seq), id[:], word(1), crypto.Keccak256([]byte(body)))
	}
	p := post(1, ids[0], first)
	q := post(2, ids[1], second)
	move := func(from, to int) error {
		return a.step(holders[from], &reg, call("transferFrom(address,address,uint256)", addr(holders[from]), addr(holders[to]), ids[0][:]), false)
	}
	for _, step := range []func() error{
		func() error { return send(0, 4, 1, 5000, zero, 0, first) },
		func() error { return send(1, 4, 1, 5000, zero, 0, second) },
		func() error { return send(1, 5, 1, 2000, p, 1, "") },
		func() error { return move(0, 2) },
		func() error { return send(1, 6, 1, 4000, p, 2, "") },
		func() error { return send(2, 4, 2, 5000, zero, 0, "The second writer left the lamp on.") },
		func() error { return send(1, 7, 1, 30000, ids[0], 2, "") },
		func() error { return move(2, 3) },
		func() error { return a.step(holders[2], &ledger, action(1, ids[0], 2, 1, zero, 0, ""), true) },
		func() error { return a.step(holders[3], &ledger, action(5, ids[0], 3, 2000, q, 1, ""), false) },
	} {
		if err := step(); err != nil {
			return nil, err
		}
	}
	if len(a.blocks) != end+1 {
		return nil, errors.New("wrong end")
	}
	complete = true
	return a, nil
}
