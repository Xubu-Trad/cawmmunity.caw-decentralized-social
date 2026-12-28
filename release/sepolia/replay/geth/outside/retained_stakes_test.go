//go:build linux && held_proofs && return_lab

// Optional offline cross-check of the local trial only. The frozen reader,
// the existing observer commands and the public Return Lab do not use it.
package main

import "math/big"

// All amounts use atomic test units. Helpers always allocate a new integer,
// so a later settlement cannot mutate an earlier observation.
func plus(x, y *big.Int) *big.Int {
	z := new(big.Int).Add(x, y)
	must(z.Sign() >= 0 && z.BitLen() <= 256, "overflow")
	return z
}
func minus(x, y *big.Int) *big.Int {
	must(x.Cmp(y) >= 0, "underflow")
	return new(big.Int).Sub(x, y)
}
func units(n int) *big.Int { return big.NewInt(int64(n)) }

type heldNode struct{ weight, owed, remainder *big.Int }
type heldStakes struct {
	depth int
	seats []*heldName
	nodes map[[2]int]*heldNode
}

func (t *heldStakes) node(level, pos int) *heldNode {
	key := [2]int{level, pos}
	if t.nodes == nil {
		t.nodes = map[[2]int]*heldNode{}
	}
	if t.nodes[key] == nil {
		t.nodes[key] = &heldNode{units(0), units(0), units(0)}
	}
	return t.nodes[key]
}
func (t *heldStakes) weight() *big.Int { return t.node(t.depth, 0).weight }

func (p *heldNode) split(amount, left *big.Int) (*big.Int, *big.Int) {
	must(p.weight.Sign() > 0 && left.Cmp(p.weight) <= 0 && p.remainder.Cmp(p.weight) < 0, "reward ratio")
	product := new(big.Int).Mul(amount, left)
	return new(big.Int).QuoRem(product.Add(product, p.remainder), p.weight, new(big.Int))
}

// Compute an unsettled share without touching any parent or sibling.
func (t *heldStakes) pending(a *heldName) *big.Int {
	if a.stake.Sign() == 0 {
		return units(0)
	}
	i := a.seat
	must(i >= 0 && i < len(t.seats) && t.seats[i] == a && t.node(0, i).weight.Cmp(a.stake) == 0, "seat")
	v := units(0)
	for h := t.depth; h > 0; h-- {
		p := t.node(h, i>>h)
		v = plus(v, p.owed)
		left := t.node(h-1, (i>>h)*2)
		half, _ := p.split(v, left.weight)
		if i>>(h-1)&1 == 0 {
			v = half
		} else {
			v = minus(v, half)
		}
	}
	return plus(v, t.node(0, i).owed)
}

func (t *heldStakes) settle(i int) {
	for h := t.depth; h > 0; h-- {
		j := i >> h
		p := t.node(h, j)
		if p.owed.Sign() == 0 {
			continue
		}
		l, r := t.node(h-1, 2*j), t.node(h-1, 2*j+1)
		left, rem := p.split(p.owed, l.weight)
		l.owed = plus(l.owed, left)
		r.owed = plus(r.owed, minus(p.owed, left))
		p.remainder, p.owed = rem, units(0)
	}
	leaf := t.node(0, i)
	if leaf.owed.Sign() > 0 {
		a := t.seats[i]
		a.credit = plus(a.credit, leaf.owed)
		a.rewards = plus(a.rewards, leaf.owed)
		leaf.owed = units(0)
	}
}
func (t *heldStakes) change(i int, next *big.Int) {
	t.settle(i)
	old := t.node(0, i).weight
	for h := 0; h <= t.depth; h++ {
		p := t.node(h, i>>h)
		p.weight = plus(minus(p.weight, old), next)
		must(p.weight.BitLen() <= 128, "stake limit")
		p.remainder = units(0)
	}
}
func (t *heldStakes) add(a *heldName, v *big.Int) {
	if a.stake.Sign() == 0 {
		a.seat = len(t.seats)
		must(a.seat < 4096, "member limit")
		if 1<<t.depth == a.seat {
			old := t.weight()
			t.depth++
			t.node(t.depth, 0).weight = old
		}
		t.seats = append(t.seats, a)
	}
	a.stake = plus(a.stake, v)
	t.change(a.seat, a.stake)
}
func (t *heldStakes) remove(a *heldName, v *big.Int) {
	i := a.seat
	a.stake = minus(a.stake, v)
	t.change(i, a.stake)
	if a.stake.Sign() == 0 {
		j := len(t.seats) - 1
		if i != j {
			moved := t.seats[j]
			t.change(j, units(0))
			moved.seat = i
			t.seats[i] = moved
			t.change(i, moved.stake)
		}
		t.seats = t.seats[:j]
		a.seat = -1
	}
	a.credit = plus(a.credit, v)
}
func (t *heldStakes) distribute(a *heldName, v, eligible *big.Int) {
	prior := t.weight()
	var excluded []*heldName
	for _, b := range t.seats {
		if b.owner == a.owner {
			excluded = append(excluded, b)
			t.change(b.seat, units(0))
		}
	}
	must(eligible.Sign() > 0 && eligible.Cmp(t.weight()) == 0 && v.Sign() > 0, "eligible stake")
	top := t.node(t.depth, 0)
	top.owed = plus(top.owed, v)
	for _, b := range excluded {
		t.change(b.seat, b.stake)
	}
	must(t.weight().Cmp(prior) == 0, "stake restoration")
}
