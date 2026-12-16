import assert from 'node:assert/strict'
import { balanceSummary, daySummary, observeBalance, reconcileBalance } from '../lib/accounting.mjs'

const day = '2026-12-15'
const t0 = Date.parse(day + 'T01:00:00Z')
function samples(rows) {
  const ledger = {}
  for (const [scope, min, balance, currency = 'CNY'] of rows) {
    observeBalance(ledger, { scope, at: t0 + min * 60000, balance, currency })
  }
  return ledger
}
const ledger = samples([
  ['a', 0, 100], ['b', 5, 100], ['a', 10, 97], ['b', 15, 96],
  ['usd', 16, 100, 'USD'], ['usd', 17, 1, 'USD'], ['active', 20, 100], ['active', 30, 98],
])
const original = JSON.stringify(ledger)
const active = balanceSummary(ledger, day)
const merged = daySummary(ledger, day)
assert.equal(merged.amount, 6)
assert.equal(merged.otherBookAmount, 4)
assert.equal(merged.label, '多账本估算')
assert.equal(merged.currency, 'CNY')
assert.equal(merged.currentBalance, 98)
assert.equal(merged.revision, active.revision)
assert.equal(merged.firstObservedAt, active.firstObservedAt)
assert.equal(JSON.stringify(ledger), original)
const corrected = reconcileBalance(ledger, { day, revision: active.revision, action: 'save', credits: '0', otherDebits: '0', confirmed: true }, t0 + 31 * 60000)
assert.equal(corrected.amount, 2)
assert.equal(daySummary(ledger, day).amount, 6)
assert.equal(daySummary(samples([['a', 1, 10], ['a', 2, 7], ['b', 3, 10], ['b', 4, 8]]), day).amount, 5)
const unknown = samples([['unknown', 1, 10], ['unknown', 2, 1], ['known', 3, 10], ['known', 4, 8]])
unknown.accounting.books['unknown-CNY'].days[day].firstAt = null
assert.equal(daySummary(unknown, day).amount, 9)
assert.equal(daySummary(samples([['only', 1, 10], ['only', 2, 8]]), day).label, '已观测消费')
const chained = samples([['a', 0, 10], ['b', 6, 10], ['a', 10, 7], ['c', 11, 10], ['b', 15, 6], ['c', 20, 5], ['d', 30, 10], ['d', 40, 8]])
assert.equal(daySummary(chained, day).amount, 7)
assert.equal(daySummary(samples([['old', 1, 10], ['old', 2, 7], ['new', 1441, 10]]), day).source, 'balance-observed-other-account')
console.log('✓ 多账本回归：时段合并、币种隔离与现账本校正')
