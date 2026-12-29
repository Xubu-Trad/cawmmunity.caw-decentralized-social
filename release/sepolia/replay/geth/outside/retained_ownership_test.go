//go:build linux && held_proofs && return_lab

// Optional offline cross-check of the local trial only. The frozen reader,
// the existing observer commands and the public Return Lab do not use it.
package main

import (
	"bytes"
	"math/big"
	"strconv"
	"unicode/utf8"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
)

type heldPost struct {
	ID                  string
	Block, Sequence     int
	Writer, Epoch, Body string
}
type heldName struct {
	token                          common.Hash
	owner                          common.Address
	epoch, seat                    int
	credit, stake, direct, rewards *big.Int
	posts                          []heldPost
}
type heldPayments struct {
	Credit, Stake, Direct, Rewards, Pending string
}
type heldPosition struct {
	Token string `json:"tokenId"`
	Owner string `json:"owner"`
	Epoch string
	heldPayments
	Posts []heldPost `json:"posts"`
}
type heldMove struct {
	Block        int
	ID, From, To string
}
type heldChange struct {
	Height  int    `json:"height"`
	Index   int    `json:"index"`
	Token   string `json:"token"`
	From    string `json:"from"`
	To      string `json:"to"`
	Epoch   string `json:"epoch"`
	Credit  string `json:"credit"`
	Stake   string `json:"stake"`
	Direct  string `json:"direct"`
	Rewards string `json:"rewards"`
	Pending string `json:"pending"`
	Posts   int    `json:"posts"`
	Funded  bool   `json:"funded"`
	Writer  bool   `json:"writerAtPriorEpoch"`
}

func (r heldChange) positive() bool {
	return r.Writer && r.Funded && r.Credit != "0" && r.Stake != "0" && r.Direct != "0" && r.Rewards != "0" && r.Pending != "0"
}

type heldLedger struct {
	asset, registry, pool, wallet                            common.Address
	names                                                    map[common.Hash]*heldName
	balances                                                 map[common.Address]*big.Int
	publications                                             map[common.Hash]common.Hash
	actions                                                  map[[3]common.Hash]bool
	rewards                                                  heldStakes
	transfers                                                []heldMove
	changes                                                  []heldChange
	events                                                   []heldSocial
	receipts, failed                                         int
	issued, deposited, withdrawn, surplus, direct, allocated *big.Int
}

func heldNew(m heldMeta) *heldLedger {
	address := func(i int) common.Address { return common.HexToAddress(m.roles[i][0]) }
	return &heldLedger{asset: address(0), registry: address(1), pool: address(2), wallet: address(3),
		names: map[common.Hash]*heldName{}, balances: map[common.Address]*big.Int{},
		publications: map[common.Hash]common.Hash{}, actions: map[[3]common.Hash]bool{},
		issued: units(0), deposited: units(0), withdrawn: units(0), surplus: units(0), direct: units(0), allocated: units(0)}
}
func (b *heldLedger) balance(who common.Address) *big.Int {
	if b.balances[who] == nil {
		return units(0)
	}
	return b.balances[who]
}
func (b *heldLedger) position(a *heldName) heldPayments {
	p := b.rewards.pending(a)
	return heldPayments{plus(a.credit, p).String(), a.stake.String(), a.direct.String(), plus(a.rewards, p).String(), p.String()}
}
func heldAddress(h common.Hash) common.Address {
	a := common.BytesToAddress(h[:])
	must(addr(a) == h, "address padding")
	return a
}
func (b *heldLedger) move(n, index int, token common.Hash, from, to common.Address) {
	must(token != (common.Hash{}) && to != (common.Address{}), "transfer")
	a := b.names[token]
	if from == (common.Address{}) {
		must(a == nil && len(b.names) < 128, "unique mint")
		a = &heldName{token: token, seat: -1, credit: units(0), stake: units(0), direct: units(0), rewards: units(0)}
		b.names[token] = a
	}
	must(a != nil && a.owner == from, "prior owner")
	if from == to {
		return
	}
	a.owner = to
	a.epoch++
	b.transfers = append(b.transfers, heldMove{n, token.Hex(), shown(from), shown(to)})
	if a.epoch == 1 {
		return
	}
	writer := false
	for _, post := range a.posts {
		if post.Writer == shown(from) && post.Epoch == strconv.Itoa(a.epoch-1) {
			writer = true
		}
	}
	p := b.position(a)
	b.changes = append(b.changes, heldChange{n, index, token.Hex(), shown(from), shown(to), strconv.Itoa(a.epoch),
		p.Credit, p.Stake, p.Direct, p.Rewards, p.Pending, len(a.posts), p.Credit != "0" || p.Stake != "0", writer})
}
func (b *heldLedger) coins(from, to common.Address, v *big.Int) {
	must(to != (common.Address{}) && v.Sign() > 0, "token transfer")
	if from == (common.Address{}) {
		must(len(b.balances) == 0 && to == b.asset && v.Cmp(value(20_000_000_000_000_000)) == 0, "trial issuance")
		b.issued = v
	} else {
		b.balances[from] = minus(b.balance(from), v)
	}
	b.balances[to] = plus(b.balance(to), v)
	must(len(b.balances) <= 256, "holder limit")
}
func (b *heldLedger) write(a *heldName, l *types.Log, n int) {
	must(len(l.Topics) == 4 && l.Topics[2] == a.token && l.Topics[3] == addr(a.owner) &&
		eventWord(l, 0) == word(a.epoch) && eventWord(l, 1) == word(64), "writer at publication")
	size := eventWord(l, 2).Big()
	must(size.Sign() > 0 && size.BitLen() <= 14 && size.Uint64() <= 8192, "body size")
	length := int(size.Uint64())
	must(len(l.Data) == 96+32*((length+31)/32), "post data")
	text := l.Data[96 : 96+length]
	must(utf8.Valid(text) && bytes.Equal(l.Data[96+length:], make([]byte, len(l.Data)-96-length)), "post text")
	seq := len(b.publications) + 1
	parts := []common.Hash{word(11155111), addr(b.pool), word(seq), a.token, word(a.epoch), crypto.Keccak256Hash(text)}
	var packed []byte
	for _, k := range parts {
		packed = append(packed, k[:]...)
	}
	id := crypto.Keccak256Hash(packed)
	must(seq <= 256 && id == l.Topics[1] && b.publications[id] == (common.Hash{}), "post identity")
	b.publications[id] = a.token
	a.posts = append(a.posts, heldPost{id.Hex(), n, seq, shown(a.owner), strconv.Itoa(a.epoch), string(text)})
}
