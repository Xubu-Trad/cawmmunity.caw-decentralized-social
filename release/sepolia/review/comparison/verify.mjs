// Independent arithmetic examples for the draft, never a transaction submitter.
// With two optional local repositories, also verify every cited Git blob offline.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'

const bytes = readFileSync(new URL('./COMPARISON.json', import.meta.url))
const data = JSON.parse(bytes)
const { files, repos, rows, vectors: v } = data
const [community, gilgamesh] = process.argv.slice(2)
assert.ok([2, 4].includes(process.argv.length), 'Use node verify.mjs [community-checkout gilgamesh-checkout]')
const dirs = { community, gilgamesh }
const digest = (algo, b) => createHash(algo).update(b).digest('hex')
let blobs = 0
for (const [id, file] of Object.entries(files)) {
  assert.match(file.gitBlob, /^[0-9a-f]{40}$/)
  assert.match(repos[file.repo].commit, /^[0-9a-f]{40}$/)
  if (!community) continue
  const raw = execFileSync('git', ['-C', dirs[file.repo], 'cat-file', 'blob', repos[file.repo].commit + ':' + file.path], {
    env: { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0' }
  })
  assert.equal(raw.byteLength, file.bytes, id)
  assert.equal(digest('sha1', Buffer.concat([Buffer.from('blob ' + raw.length + '\0'), raw])), file.gitBlob, id)
  assert.equal(raw.toString('utf8').trimEnd().split('\n').length, file.lines, id)
  blobs++
}
assert.equal(data.pinnedSources.manifesto.blob, files.M.gitBlob)
assert.equal(data.pinnedSources.r2.blob, files.R.gitBlob)
assert.equal(rows.length, 14)
assert.equal(rows[0].scope, 'EXCLUDED')
assert.deepEqual([...new Set(rows.flatMap(r => r.conflicts))].sort(),
  Array.from({ length: 16 }, (_, i) => 'C-' + String(i + 1).padStart(3, '0')))
for (const [i, row] of rows.entries()) {
  assert.equal(row.id, String(i + 1).padStart(2, '0'))
  assert.equal(row.decision, 'OPEN')
  assert.equal(row.sources.question, 'Rules:' + (19 + i))
  for (const source of ['manifesto', 'r2', 'community', 'gilgamesh']) {
    assert.ok(row.sources[source].length > 0)
    for (const ref of row.sources[source]) {
      const [key] = ref.split(':')
      assert.equal(files[key].repo, source === 'gilgamesh' ? 'gilgamesh' : 'community', ref)
    }
  }
  for (const ref of Object.values(row.sources).flat()) {
    const [key, range] = ref.split(':')
    const [a, b = a] = range.split('-').map(Number)
    assert.ok(a >= 1 && b >= a && b <= files[key].lines, ref)
  }
}
const { units, tiers, eligibility, branchRoundingRaw: split, journey } = v
assert.equal(units.burnDestination, null)
assert.equal(units.realFunds, false)
assert.equal(units.signing, false)
assert.equal(units.decimals, 18)
const scale = 10n ** BigInt(units.decimals)
const raw = n => BigInt(n) * scale
assert.deepEqual(tiers, ['1000000000000', '240000000000', '60000000000', '6000000000', '200000000', '20000000', '10000000', '1000000'])
const quote = n => n.length && !/[^a-z0-9]/.test(n) ? tiers[Math.min(8, n.length) - 1] : null
for (const { name, fee, gilgameshAcceptsSyntax: syntax } of v.quotes) {
  assert.equal(quote(name), fee)
  if (syntax !== undefined) assert.equal(fee !== null && name.length <= 255, syntax)
}
for (const a of Object.values({ ...v.actions, ...v.alternatives })) {
  assert.equal(raw(a.direct) + raw(a.pool), raw(a.total))
}
const decode = bytes => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
for (const t of v.text) {
  const original = t.unit.repeat(t.repetitions)
  const utf8 = Buffer.from(original)
  assert.equal(decode(utf8), original)
  assert.equal(utf8.length, t.bytes)
  const scalars = Array.from(original).length
  assert.equal(scalars, t.scalars)
  assert.equal(scalars > 0 && scalars <= 420 && utf8.length <= 1680, t.accept)
}
for (const hex of v.invalidUtf8Hex) assert.throws(() => decode(Buffer.from(hex, 'hex')), TypeError)
for (const { start, end, now, accept } of v.windows) {
  assert.equal(start <= now && now <= end && end - start <= 86400, accept)
}
// This helper deliberately refuses inexact shares. Exercise branch carries separately.
function distribute (payer, names, pool) {
  const weights = names.map(([owner, weight]) => owner === payer ? 0n : BigInt(weight))
  const total = weights.reduce((s, n) => s + n, 0n)
  if (!total) throw new Error('NO_ELIGIBLE_STAKE')
  return weights.map(w => {
    assert.equal(w * pool % total, 0n, 'fixture requires exact division')
    return w * pool / total
  })
}
for (const t of eligibility) {
  const get = () => distribute(t.payer, t.names, BigInt(t.pool))
  if (t.error) assert.throws(get, { message: t.error })
  else assert.deepEqual(get().map(String), t.shares)
}
let carry = 0n
function branch (weights, amount) {
  const [left, right] = weights.map(BigInt)
  const n = BigInt(amount) * left + carry
  const share = n / (left + right)
  carry = n % (left + right)
  return [share, BigInt(amount) - share].map(String)
}
for (const [i, amount] of split.amounts.entries()) {
  assert.deepEqual(branch(split.weights, amount), split.shares[i])
  assert.equal(String(carry), split.carry[i])
}
carry = BigInt(split.onChange.fromCarry)
if (split.newWeights.some((w, i) => w !== split.weights[i])) carry = 0n
assert.equal(String(carry), split.onChange.reset)
assert.deepEqual(branch(split.newWeights, split.onChange.nextAmount), split.onChange.shares)

// Independent model of the three equal-stake examples in acceptance.md.
// A, B and C always index names. The owner field indexes a separate wallet.
function replay (steps) {
  const keys = Object.keys(journey.accounts)
  const names = {}, wallets = {}, posts = [], paid = new Set(), issued = new Set()
  let vault = 0n, quoted = 0n, withdrawal
  const accounts = () => keys.map(k => names[k])
  function register (k, name) {
    assert.ok(!issued.has(name) && quote(name) !== null, 'UNAVAILABLE')
    issued.add(name)
    wallets[k] = raw(units.grant) - raw(quote(name))
    quoted += raw(quote(name))
    names[k] = { owner: k, epoch: 1, credit: 0n, stake: 0n, direct: 0n, staking: 0n }
  }
  for (const k of keys) register(k, journey.accounts[k])
  assert.throws(() => register('D', journey.accounts.A), /UNAVAILABLE/)
  const authorized = (name, owner, epoch) => names[name].owner === owner && names[name].epoch === epoch
  function transfer (k, next) {
    const n = names[k]
    if (next === n.owner) return
    n.owner = next
    n.epoch++
  }
  function social (op, actor, recipient, targetEpoch, id) {
    const payer = names[actor]
    const fee = v.actions[op]
    const target = names[recipient]
    const key = JSON.stringify([op, actor, op === 'follow' ? recipient : id])
    if (op !== 'publish') {
      assert.ok(target && target.owner !== payer.owner && targetEpoch === target.epoch, 'TARGET_OWNER_EPOCH')
      if (op !== 'follow') assert.equal(posts[id]?.account, recipient, 'UNKNOWN_POST')
      assert.ok(!paid.has(key), 'DUPLICATE')
    }
    assert.ok(payer.credit >= raw(fee.total), 'CREDIT')
    const reward = distribute(payer.owner, accounts().map(n => [n.owner, n.stake]), raw(fee.pool))
    payer.credit -= raw(fee.total)
    if (target) {
      paid.add(key)
      target.credit += raw(fee.direct)
      target.direct += raw(fee.direct)
    } else posts.push({ account: actor, writer: payer.owner, writerEpoch: payer.epoch })
    accounts().forEach((n, i) => {
      n.credit += reward[i]
      n.staking += reward[i]
    })
  }
  for (const { action, inputs, expected } of steps) {
    const [a, b] = inputs
    const n = names[a]
    if (action === 'fund') {
      for (const k of inputs) {
        const deposit = raw(journey.depositPerName), stake = raw(journey.stakePerName)
        wallets[k] -= deposit
        vault += deposit
        names[k].credit += deposit - stake
        names[k].stake += stake
      }
    } else if (action === 'publish') {
      for (const k of inputs) social(action, k)
    } else if (action === 'transfer') {
      const before = { ...wallets }
      const former = n.owner, epoch = n.epoch
      transfer(a, b)
      assert.deepEqual(wallets, before)
      assert.ok(!authorized(a, former, epoch))
      assert.ok(!authorized(a, former, n.epoch))
      assert.ok(authorized(a, b, n.epoch))
      assert.throws(() => social('like', 'A', a, epoch, 1), /TARGET_OWNER_EPOCH/)
      assert.throws(() => social('like', b, a, n.epoch, 1), /TARGET_OWNER_EPOCH/)
      for (const op of ['follow', 'like', 'recaw']) {
        assert.throws(() => social(op, 'A', a, n.epoch, 1), /DUPLICATE/)
      }
    } else if (action === 'unstake') {
      n.credit += n.stake
      n.stake = 0n
    } else if (action === 'withdraw') {
      withdrawal = { wallet: n.owner, amount: n.credit }
      wallets[n.owner] += n.credit
      vault -= n.credit
      n.credit = 0n
    } else social(action, a, b, names[b].epoch, posts.findIndex(post => post.account === b))
    assert.deepEqual(accounts().map(n => n.credit), expected.nameCredits.map(raw), action)
    assert.equal(accounts().reduce((s, n) => s + n.stake, 0n), raw(expected.totalStake), action)
    assert.equal(vault, raw(expected.vault), action)
    assert.equal(vault, accounts().reduce((s, n) => s + n.stake + n.credit, 0n), action)
    assert.equal(vault + quoted + Object.values(wallets).reduce((s, x) => s + x, 0n), BigInt(keys.length) * raw(units.grant))
  }
  return { names, wallets, posts, paid, withdrawal, vault, transfer, authorized }
}
const result = replay(journey.states)
const { names, wallets, posts, withdrawal, transfer, authorized } = result
const { nameB, withdrawalAmount, withdrawalWallet, walletBalanceAfter } = journey.expected
assert.equal(names.B.owner, nameB.currentOwner)
assert.equal(names.B.epoch, nameB.currentEpoch)
assert.equal(posts[1].writer, nameB.writer)
assert.equal(posts[1].writerEpoch, nameB.writerEpoch)
assert.equal(names.B.direct, raw(nameB.directEarned))
assert.equal(names.B.staking, raw(nameB.stakingEarned))
assert.equal(withdrawal.amount, raw(withdrawalAmount))
assert.equal(withdrawal.wallet, withdrawalWallet)
for (const [key, balance] of Object.entries(walletBalanceAfter)) assert.equal(wallets[key], raw(balance))
const { names: again, posts: history, vault: backing } = replay(JSON.parse(JSON.stringify(journey.states)))
assert.deepEqual(again, names)
assert.deepEqual(history, posts)
assert.equal(backing, result.vault)
// A return to the original owner does not revive earlier authority.
transfer('B', 'B')
assert.ok(!authorized('B', 'B', 1))
assert.ok(authorized('B', 'B', 3))
console.log(JSON.stringify({
  status: 'PASS', evidence: 'offline comparison and arithmetic only', decisionsOpen: rows.length,
  vectors: { quotes: v.quotes.length, text: v.text.length + v.invalidUtf8Hex.length, windows: v.windows.length, journey: journey.states.length },
  sourceBlobsCheckedFromLocalGit: blobs, jsonSha256: digest('sha256', bytes)
}))
