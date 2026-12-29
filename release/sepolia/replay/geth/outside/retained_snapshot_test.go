//go:build linux && held_proofs && return_lab

// Optional offline cross-check of the local trial only. The frozen reader,
// the existing observer commands and the public Return Lab do not use it.
package main

import (
	"math/big"
	"sort"
	"strconv"

	"github.com/ethereum/go-ethereum/common"
)

type heldPool struct {
	Credit string `json:"totalCredit"`
	Stake  string `json:"totalStaked"`
	Escrow string `json:"escrow"`
}
type heldStop struct {
	height    int
	head      string
	count     int
	positions []heldPosition
	counter   *big.Int
	pool      heldPool
}

func (s heldStop) account(token string) heldPosition {
	for _, a := range s.positions {
		if a.Token == token {
			return a
		}
	}
	panic("unobserved account")
}
func heldOffset(base common.Hash, n int) common.Hash {
	return common.BigToHash(plus(base.Big(), units(n)))
}

// Compare complete stored node words, including unassigned rewards and
// division remainders, on the paths selected by all active names.
func (t *heldStakes) checkRoute(c *heldCells, a *heldName) {
	position := a.seat
	c.expect(2, at(a.token, word(8)), units(position))
	c.expect(2, word(10), units(t.depth))
	check := func(h, j int) common.Hash {
		key := at(word(j), at(word(h), word(9)))
		p := t.node(h, j)
		must(p.weight.BitLen() <= 128 && p.owed.BitLen() <= 128, "packed stake")
		c.expect(2, key, plus(new(big.Int).Lsh(p.owed, 128), p.weight))
		return key
	}
	for h := t.depth; h > 0; h-- {
		j := position >> h
		p := check(h, j)
		c.expect(2, heldOffset(p, 1), t.node(h, j).remainder)
		check(h-1, j*2)
	}
	check(0, position)
}

func (b *heldLedger) snapshot(n int, head common.Hash, num int, table storageTable) heldStop {
	must(len(b.names) > 0 && b.issued.Sign() > 0, "empty ledger")
	c := cells(table)
	held := units(0)
	c.expect(0, word(2), b.issued)
	for who, v := range b.balances {
		c.expect(0, at(addr(who), word(0)), v)
		held = plus(held, v)
	}
	must(held.Cmp(b.issued) == 0, "token supply")
	for _, who := range []common.Address{b.pool, b.wallet} {
		c.expect(0, at(addr(who), word(0)), b.balance(who))
	}
	credit, stake, paid, earned := units(0), units(0), units(0), units(0)
	active := 0
	stop := heldStop{height: n, head: head.Hex(), count: num}
	for token, a := range b.names {
		c.expect(1, at(token, word(2)), addr(a.owner).Big())
		c.expect(1, at(token, word(8)), units(a.epoch))
		for k, v := range []*big.Int{a.credit, a.stake, a.direct, a.rewards} {
			c.expect(2, at(token, word(k+1)), v)
		}
		if a.stake.Sign() != 0 {
			active++
			b.rewards.checkRoute(c, a)
		}
		pending := b.rewards.pending(a)
		credit = plus(credit, plus(a.credit, pending))
		stake = plus(stake, a.stake)
		paid = plus(paid, a.direct)
		earned = plus(earned, plus(a.rewards, pending))
		for _, post := range a.posts {
			start := at(common.HexToHash(post.ID), word(12))
			epoch, e := strconv.Atoi(post.Epoch)
			must(e == nil, "post epoch")
			c.expect(2, start, token.Big())
			c.expect(2, heldOffset(start, 1), addr(common.HexToAddress(post.Writer)).Big())
			c.expect(2, heldOffset(start, 2), units(epoch))
		}
		stop.positions = append(stop.positions, heldPosition{token.Hex(), shown(a.owner), strconv.Itoa(a.epoch), b.position(a), append([]heldPost(nil), a.posts...)})
	}
	sort.Slice(stop.positions, func(i, j int) bool { return stop.positions[i].Token < stop.positions[j].Token })
	c.expect(2, word(5), credit)
	c.expect(2, word(6), stake)
	c.expect(2, word(7), units(active))
	c.expect(2, word(11), units(len(b.publications)))
	must(plus(credit, stake).Cmp(minus(b.deposited, b.withdrawn)) == 0 && stake.Cmp(b.rewards.weight()) == 0 &&
		active == len(b.rewards.seats) && b.direct.Cmp(paid) == 0 && b.allocated.Cmp(earned) == 0, "outstanding claims")
	stop.pool = heldPool{credit.String(), stake.String(), b.balance(b.pool).String()}
	// No receipt-derived expectation. The fourth program's storage word zero
	// is an observation at this block end, not the Ethereum account nonce.
	stop.counter = new(big.Int).Set(c.take(3, word(0)))
	c.complete()
	return stop
}

func heldHandoff(prior, after heldPosition, m heldChange) {
	before, _ := strconv.Atoi(prior.Epoch)
	must(prior.Owner == m.From && after.Owner == m.To && m.From != m.To && after.Epoch == m.Epoch &&
		after.Epoch == strconv.Itoa(before+1), "handover attribution")
	must(prior.heldPayments == after.heldPayments && prior.heldPayments == (heldPayments{
		m.Credit, m.Stake, m.Direct, m.Rewards, m.Pending}), "amounts moved within handover block")
	must(m.Posts == len(prior.Posts) && m.Posts == len(after.Posts), "post set")
	found := false
	for i, p := range prior.Posts {
		must(p == after.Posts[i], "changed post")
		if p.Writer == prior.Owner && p.Epoch == prior.Epoch && p.Block < m.Height {
			found = true
		}
	}
	must(found, "prior publication")
}
