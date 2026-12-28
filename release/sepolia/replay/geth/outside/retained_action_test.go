//go:build linux && held_proofs && return_lab

// Optional offline cross-check of the local trial only. The frozen reader,
// the existing observer commands and the public Return Lab do not use it.
package main

import (
	"math/big"
	"strconv"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/types"
)

type heldSocial struct {
	Height          int    `json:"height"`
	Head            string `json:"blockHash"`
	Index           int    `json:"receiptIndex"`
	Kind            string `json:"kind"`
	Actor           string `json:"actor"`
	ActorHolder     string `json:"actorHolder"`
	ActorEpoch      string `json:"actorEpoch"`
	Post            any    `json:"post"`
	Recipient       any    `json:"recipient"`
	RecipientHolder any    `json:"recipientHolder"`
	RecipientEpoch  any    `json:"recipientEpoch"`
	Charge          string `json:"charge"`
	Direct          string `json:"direct"`
	Pool            string `json:"pool"`
}

type heldPayment struct {
	token  common.Hash
	amount *big.Int
}
type heldCash struct {
	who    common.Address
	amount *big.Int
}

func (b *heldLedger) apply(n, j int, head common.Hash, r *types.Receipt) {
	b.receipts++
	must(b.receipts <= 4096, "history size")
	if r.Status == 0 {
		b.failed++
		return
	}
	var entry, exit *heldCash
	var payment *heldPayment
	var posted, action, allocation *types.Log
	for _, l := range r.Logs {
		topic := l.Topics
		must(len(topic) > 0, "topic")
		switch {
		case l.Address == b.registry && topic[0] == label("Transfer(address,address,uint256)"):
			must(len(topic) == 4 && len(l.Data) == 0 && action == nil, "name movement")
			b.move(n, j, topic[3], heldAddress(topic[1]), heldAddress(topic[2]))
		case l.Address == b.asset && topic[0] == label("Transfer(address,address,uint256)"):
			must(len(topic) == 3 && len(l.Data) == 32, "movement")
			from, to, v := heldAddress(topic[1]), heldAddress(topic[2]), eventWord(l, 0).Big()
			b.coins(from, to, v)
			if to == b.pool {
				must(entry == nil, "duplicate entry")
				entry = &heldCash{from, v}
			}
			if from == b.pool {
				must(exit == nil, "duplicate exit")
				exit = &heldCash{to, v}
			}
		case l.Address == b.asset && topic[0] == label("Approval(address,address,uint256)"):
			must(len(topic) == 3 && len(l.Data) == 32, "approval data")
		case l.Address == b.pool:
			must(action == nil, "action order")
			switch topic[0] {
			case label("Publish(bytes32,uint256,address,uint256,string)"):
				must(posted == nil, "duplicate post")
				posted = l
			case label("Paid(uint256,uint256,bool)"):
				must(payment == nil && len(topic) == 2 && len(l.Data) == 64 && eventWord(l, 1) == word(0), "recipient")
				payment = &heldPayment{topic[1], eventWord(l, 0).Big()}
			case label("PoolReward(uint256,uint256)"):
				must(allocation == nil && len(topic) == 1 && len(l.Data) == 64, "reward")
				allocation = l
			case label("Applied(uint256,uint256,uint8,uint256,bytes32,uint256)"):
				must(len(topic) == 2 && len(l.Data) == 160, "applied")
				action = l
			default:
				panic("unknown pool event")
			}
		default:
			panic("unknown contract event")
		}
	}
	if action == nil {
		must(posted == nil && allocation == nil && payment == nil && exit == nil, "orphan effects")
		if entry != nil {
			b.surplus = plus(b.surplus, entry.amount)
		}
	} else {
		a := b.names[action.Topics[1]]
		code, v := eventWord(action, 1).Big(), eventWord(action, 2).Big()
		target, period := eventWord(action, 3), eventWord(action, 4)
		must(a != nil && eventWord(action, 0) == word(a.epoch) && code.BitLen() <= 3 && v.Sign() > 0, "actor")
		op := int(code.Uint64())
		must((op == 0) == (entry != nil) && (op == 1) == (exit != nil) && (op == 4) == (posted != nil) &&
			(op > 4) == (payment != nil) && (op >= 4) == (allocation != nil), "action effects")
		if op <= 4 {
			must(target == word(0) && period == word(0), "unexpected target")
		}
		if op != 0 && op != 3 {
			if a.stake.Sign() > 0 {
				b.rewards.settle(a.seat)
			}
			a.credit = minus(a.credit, v)
		}
		switch op {
		case 0:
			must(entry.who == a.owner && v.Cmp(entry.amount) == 0, "deposit")
			a.credit = plus(a.credit, v)
			b.deposited = plus(b.deposited, v)
		case 1:
			must(exit.who == a.owner && v.Cmp(exit.amount) == 0, "withdrawal")
			b.withdrawn = plus(b.withdrawn, v)
		case 2:
			b.rewards.add(a, v)
		case 3:
			b.rewards.remove(a, v)
		default:
			// These are the existing local trial amounts, not an economic decision.
			fee := value([]int64{5000, 2000, 4000, 30000}[op-4])
			income := value([]int64{0, 1600, 2000, 24000}[op-4])
			share := minus(fee, income)
			must(v.Cmp(fee) == 0 && share.Cmp(eventWord(allocation, 0).Big()) == 0, "charge and split")
			event := heldSocial{Height: n, Head: head.Hex(), Index: j, Kind: []string{"publish", "like", "recaw", "follow"}[op-4],
				Actor: a.token.Hex(), ActorHolder: shown(a.owner), ActorEpoch: strconv.Itoa(a.epoch),
				Charge: fee.String(), Direct: income.String(), Pool: share.String()}
			if op == 4 {
				b.write(a, posted, n)
				event.Post = posted.Topics[1].Hex()
			} else {
				id := target
				if op != 7 {
					id = b.publications[target]
					event.Post = target.Hex()
				}
				recipient := b.names[id]
				must(recipient != nil && recipient.owner != a.owner && period == word(recipient.epoch) && payment.token == id &&
					income.Cmp(payment.amount) == 0, "recipient at payment")
				key := [3]common.Hash{a.token, word(op), target}
				must(!b.actions[key], "duplicate action")
				b.actions[key] = true
				recipient.direct = plus(recipient.direct, income)
				recipient.credit = plus(recipient.credit, income)
				b.direct = plus(b.direct, income)
				event.Recipient = id.Hex()
				event.RecipientHolder = shown(recipient.owner)
				event.RecipientEpoch = strconv.Itoa(recipient.epoch)
			}
			b.events = append(b.events, event)
			b.rewards.distribute(a, share, eventWord(allocation, 1).Big())
			b.allocated = plus(b.allocated, share)
		}
	}
	must(plus(minus(b.deposited, b.withdrawn), b.surplus).Cmp(b.balance(b.pool)) == 0, "pool custody")
}
