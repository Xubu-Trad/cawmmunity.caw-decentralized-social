//go:build return_lab

// Independent arithmetic for this one two-name example. Whole test units,
// two fixed seats and one eligible recipient per payout. Do not use this
// as a general staking, rounding or transaction execution implementation.
package main

import (
	"bytes"
	"encoding/hex"
	"fmt"
	"math/big"
	"strings"
	"unicode/utf8"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/crypto"
)

func label(s string) common.Hash        { return crypto.Keccak256Hash([]byte(s)) }
func word(n int) common.Hash            { return common.BigToHash(big.NewInt(int64(n))) }
func addr(a common.Address) common.Hash { return common.BytesToHash(a[:]) }
func shown(a common.Address) string     { return strings.ToLower(a.Hex()) }
func eventWord(l *types.Log, k int) common.Hash {
	must(k >= 0 && (k+1)*32 <= len(l.Data), "event word")
	return common.BytesToHash(l.Data[k*32 : (k+1)*32])
}
func value(n int64) *big.Int {
	must(n >= 0, "negative balance")
	return new(big.Int).Mul(big.NewInt(n), big.NewInt(1e18))
}
func amount(w common.Hash) int64 {
	n := new(big.Int).Div(w.Big(), big.NewInt(1e18))
	must(n.IsInt64() && n.Int64() > 0 && value(n.Int64()).Cmp(w.Big()) == 0, "whole fixture amount")
	return n.Int64()
}
func at(key, slot common.Hash) common.Hash { return crypto.Keccak256Hash(key[:], slot[:]) }

type accountLab struct {
	id                                      common.Hash
	holder                                  common.Address
	period, written                         int
	liquid, stake, direct, claimed, pending int64
}

func (a *accountLab) amounts() []any {
	return []any{value(a.liquid + a.pending).String(), value(a.stake).String(),
		value(a.direct).String(), value(a.claimed + a.pending).String(), value(a.pending).String()}
}
func (a *accountLab) row() []any {
	return append([]any{shown(a.holder), fmt.Sprint(a.period)}, a.amounts()...)
}

type labPost struct {
	id, token common.Hash
	writer    common.Address
	period    int
	body      string
}

type labBook struct {
	coin, registry, pool, wallet common.Address
	funds                        map[common.Address]int64
	names                        [2]*accountLab
	posts                        []labPost
	payments, stops              [][]any
	transfers                    int
}

func newBook(x labInput) *labBook {
	role := func(i int) common.Address { return common.HexToAddress(x.Roles[i][0]) }
	return &labBook{coin: role(0), registry: role(1), pool: role(2), wallet: role(3),
		funds: map[common.Address]int64{}, names: [2]*accountLab{{id: label("mist")}, {id: label("fern")}}}
}
func (b *labBook) account(key common.Hash) (*accountLab, *accountLab) {
	for i, a := range b.names {
		if a.id == key {
			return a, b.names[1-i]
		}
	}
	panic("unknown test name")
}

func (b *labBook) transfer(l *types.Log, height int) {
	from, to := common.BytesToAddress(l.Topics[1][:]), common.BytesToAddress(l.Topics[2][:])
	must(addr(from) == l.Topics[1] && addr(to) == l.Topics[2] && from != to && to != (common.Address{}), "transfer")
	if l.Address == b.coin {
		must(len(l.Topics) == 3 && len(l.Data) == 32, "asset")
		n := amount(eventWord(l, 0))
		if from != (common.Address{}) {
			must(b.funds[from] >= n, "balance")
			b.funds[from] -= n
		} else {
			must(height == 1 && n == 20000000000000000, "issuance")
		}
		b.funds[to] += n
		return
	}
	must(l.Address == b.registry && len(l.Topics) == 4 && len(l.Data) == 0, "name")
	a, _ := b.account(l.Topics[3])
	must(a.holder == from, "previous owner")
	if a.period > 0 {
		b.transfers++
		must(a == b.names[0] && a.written == a.period && (height == 12 || height == 16), "funded change")
	}
	a.holder = to
	a.period++
}

func (b *labBook) publish(a *accountLab, l *types.Log) {
	must(len(l.Topics) == 4 && l.Topics[2] == a.id && l.Topics[3] == addr(a.holder) &&
		eventWord(l, 0) == word(a.period) && eventWord(l, 1) == word(64), "original author")
	sz := eventWord(l, 2).Big()
	must(sz.IsInt64() && sz.Int64() > 0 && sz.Int64() < 8192, "text length")
	n := int(sz.Int64())
	must(len(l.Data) == 96+32*((n+31)/32) && bytes.Equal(l.Data[96+n:], make([]byte, len(l.Data)-96-n)), "text padding")
	raw := l.Data[96 : 96+n]
	must(utf8.Valid(raw), "text encoding")
	id := crypto.Keccak256Hash(word(11155111).Bytes(), addr(b.pool).Bytes(), word(len(b.posts)+1).Bytes(),
		a.id[:], word(a.period).Bytes(), crypto.Keccak256(raw))
	must(id == l.Topics[1], "post binding")
	b.posts = append(b.posts, labPost{id, a.id, a.holder, a.period, string(raw)})
	a.written++
}

func (b *labBook) apply(logs []*types.Log, height int) {
	var post, paid, reward *types.Log
	for i, l := range logs {
		if l.Topics[0] == label("Transfer(address,address,uint256)") {
			b.transfer(l, height)
			continue
		}
		must(l.Address == b.pool, "event source")
		switch l.Topics[0] {
		case label("Publish(bytes32,uint256,address,uint256,string)"):
			must(post == nil, "one post")
			post = l
		case label("Paid(uint256,uint256,bool)"):
			must(paid == nil && len(l.Topics) == 2 && len(l.Data) == 64 && eventWord(l, 1) == word(0), "direct payment")
			paid = l
		case label("PoolReward(uint256,uint256)"):
			must(reward == nil && len(l.Topics) == 1 && len(l.Data) == 64, "reward")
			reward = l
		case label("Applied(uint256,uint256,uint8,uint256,bytes32,uint256)"):
			must(i == len(logs)-1 && len(l.Topics) == 2 && len(l.Data) == 160, "action")
			a, other := b.account(l.Topics[1])
			k := eventWord(l, 1).Big()
			must(a.period > 0 && eventWord(l, 0) == word(a.period) && k.IsUint64() && k.Uint64() <= 7, "period or operation")
			op := int(k.Uint64())
			n := amount(eventWord(l, 2))
			must((reward != nil) == (op >= 4) && (paid != nil) == (op >= 5) && (post != nil) == (op == 4), "charge effects")
			if op == 0 {
				a.liquid += n
				return
			}
			must(op != 3, "no unstake in sample")
			a.liquid += a.pending - n
			a.claimed += a.pending
			a.pending = 0
			must(a.liquid >= 0, "spending")
			if op == 1 {
				return
			}
			if op == 2 {
				a.stake += n
				return
			}
			direct := int64(0)
			if op == 4 {
				b.publish(a, post)
			} else {
				must(a != b.names[0] && other.period > 0 && eventWord(l, 4) == word(other.period) && paid.Topics[1] == other.id, "recipient")
				var target any
				if op == 7 {
					must(eventWord(l, 3) == other.id, "follow target")
				} else {
					must(len(b.posts) > 0 && b.posts[0].token == other.id && eventWord(l, 3) == b.posts[0].id, "post target")
					target = b.posts[0].id.Hex()
				}
				direct = amount(eventWord(paid, 0))
				other.liquid += direct
				other.direct += direct
				kind := []string{"like", "recaw", "follow"}[op-5]
				b.payments = append(b.payments, []any{kind, height, target, other.id.Hex(), shown(other.holder),
					fmt.Sprint(other.period), nil, value(n).String(), value(direct).String(), value(n - direct).String()})
			}
			must(other.holder != a.holder && amount(eventWord(reward, 1)) == other.stake && amount(eventWord(reward, 0)) == n-direct, "one eligible staker")
			other.pending += n - direct
			return
		default:
			panic("event kind")
		}
	}
	must(paid == nil && reward == nil && post == nil, "unassigned effect")
}

// Check every proved word, including the stored credit (before pending
// earnings), the two reward leaves, program totals and publication metadata.
func (b *labBook) checkpoint(height int, s storageTable) {
	get := func(i int, k common.Hash, want *big.Int) {
		v := s[i][k]
		must(v != nil && v.Cmp(want) == 0, "storage word")
		delete(s[i], k)
	}
	get(0, word(2), value(20000000000000000))
	for who, n := range b.funds {
		get(0, at(addr(who), word(0)), value(n))
	}
	total, stake := int64(0), int64(0)
	for index, a := range b.names {
		get(1, at(a.id, word(2)), addr(a.holder).Big())
		get(1, at(a.id, word(8)), word(a.period).Big())
		for k, n := range []int64{a.liquid, a.stake, a.direct, a.claimed} {
			get(2, at(a.id, word(k+1)), value(n))
		}
		get(2, at(a.id, word(8)), word(index).Big())
		leaf := at(word(index), at(word(0), word(9)))
		packed := new(big.Int).Lsh(value(a.pending), 128)
		get(2, leaf, packed.Add(packed, value(a.stake)))
		total += a.liquid + a.pending
		stake += a.stake
	}
	plus := func(k common.Hash, n int) common.Hash {
		return common.BigToHash(new(big.Int).Add(k.Big(), big.NewInt(int64(n))))
	}
	parent := at(word(0), at(word(1), word(9)))
	get(2, parent, value(stake))
	get(2, plus(parent, 1), big.NewInt(0))
	get(2, word(5), value(total))
	get(2, word(6), value(stake))
	must(b.funds[b.pool] == total+stake, "trial escrow")
	get(2, word(7), big.NewInt(2))
	get(2, word(10), big.NewInt(1))
	get(2, word(11), big.NewInt(int64(len(b.posts))))
	for _, p := range b.posts {
		base := at(p.id, word(12))
		get(2, base, p.token.Big())
		get(2, plus(base, 1), addr(p.writer).Big())
		get(2, plus(base, 2), word(p.period).Big())
	}
	nonce := int64(1)
	if height >= 15 {
		nonce = 4
	}
	get(3, word(0), big.NewInt(nonce))
	for _, table := range s {
		must(len(table) == 0, "unused storage")
	}
	a := b.names[0]
	b.stops = append(b.stops, append(append([]any{height}, a.row()...), a.written))
}

func (b *labBook) display() map[string]any {
	a := b.names[0]
	var posts [][]any
	for i := len(b.posts) - 1; i >= 0; i-- {
		p := b.posts[i]
		if p.token != a.id {
			continue
		}
		body, photo, ok := strings.Cut(p.body, "\n[image:sha256:")
		media, closed := strings.CutSuffix(photo, "]")
		raw, err := hex.DecodeString(media)
		must(ok && closed && err == nil && len(raw) == 32, "photo reference")
		posts = append(posts, []any{p.id.Hex(), shown(p.writer), fmt.Sprint(p.period), shown(a.holder), fmt.Sprint(a.period), body, media})
	}
	var payments [][]any
	for i := len(b.payments) - 1; i >= 0; i-- {
		p := b.payments[i]
		p[6] = shown(a.holder)
		payments = append(payments, p)
	}
	must(len(posts) == 2 && len(b.posts) == 3 && len(payments) == 3 && len(b.stops) == 5 && b.transfers == 2, "social counts")
	for _, j := range []int{0, 2} {
		pre, post := b.stops[j], b.stops[j+1]
		must(pre[1] != post[1] && bytes.Equal(encode(pre[3:]), encode(post[3:])), "funded values changed")
		for _, x := range pre[3:8] {
			must(x != "0", "zero value")
		}
	}
	must(posts[1][1] != payments[1][4] && posts[1][1] != posts[1][3] && payments[1][4] != posts[1][3], "three holders")
	return map[string]any{"stops": b.stops, "last": append([]any{a.id.Hex()}, a.row()...), "posts": posts, "payments": payments}
}
