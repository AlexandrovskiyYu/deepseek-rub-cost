import test from 'node:test'
import assert from 'node:assert/strict'

import {
  accountClientMetadata,
  buildAccountBalance,
  createBalanceTracker,
  parseWalletAmount,
} from '../lib/balance.js'

const RATES = {
  CNY_to_RUB: 12.4264,
  USD_to_RUB: 83.0028,
  source: 'Банк России, официальный курс на 2026-12-31 (https://www.cbr.ru/scripts/XML_daily.asp)',
  updated_at: '2026-12-31T08:00:00.000Z',
}
const NOW = Date.parse('2026-12-31T18:00:00.000Z')

function close(actual, expected, epsilon = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} is not within ${epsilon} of ${expected}`)
}

function readyOutcome({
  recharge = [{ currency: 'CNY', balance: '100.5' }, { currency: 'USD', balance: '10' }],
  bonus = [{ currency: 'CNY', balance: '0.5' }],
} = {}) {
  return { status: 'ready', value: recharge, bonusWallets: bonus }
}

test('parseWalletAmount accepts Platform decimal strings, including exponent notation', () => {
  assert.equal(parseWalletAmount('100.50'), 100.5)
  assert.equal(parseWalletAmount('0E-16'), 0)
  assert.equal(parseWalletAmount('5.0000000000000000'), 5)
  assert.equal(parseWalletAmount(' 1e2 '), 100)
  assert.equal(parseWalletAmount('.5'), 0.5)
  assert.equal(parseWalletAmount('-1.5'), -1.5)
})

test('parseWalletAmount rejects malformed, non-string and non-finite values', () => {
  for (const raw of ['', 'NaN', 'Infinity', '1,5', '10 USD', null, undefined, 10, {}, []]) {
    assert.equal(parseWalletAmount(raw), null, String(raw))
  }
})

test('buildAccountBalance converts recharge and bonus wallets at their currency rates', () => {
  const balance = buildAccountBalance(readyOutcome(), RATES, NOW)
  const recharge = 100.5 * RATES.CNY_to_RUB + 10 * RATES.USD_to_RUB
  const bonus = 0.5 * RATES.CNY_to_RUB

  assert.equal(balance.status, 'ready')
  close(balance.recharge_rub, recharge)
  close(balance.bonus_rub, bonus)
  close(balance.total_rub, recharge + bonus)
  assert.equal(balance.updated_at, new Date(NOW).toISOString())
  assert.equal(balance.source, RATES.source)
  assert.deepEqual(balance.wallets.map(wallet => ({
    kind: wallet.kind,
    currency: wallet.currency,
    balance: wallet.balance,
    priced: wallet.priced,
  })), [
    { kind: 'recharge', currency: 'CNY', balance: 100.5, priced: true },
    { kind: 'recharge', currency: 'USD', balance: 10, priced: true },
    { kind: 'bonus', currency: 'CNY', balance: 0.5, priced: true },
  ])
  close(balance.wallets[0].balance_rub, 100.5 * RATES.CNY_to_RUB)
  close(balance.wallets[1].balance_rub, 10 * RATES.USD_to_RUB)
})

test('a wallet without a usable currency rate stays unpriced instead of receiving a guessed value', () => {
  const outcome = readyOutcome({
    recharge: [{ currency: 'CNY', balance: '10' }, { currency: 'USD', balance: '5' }],
    bonus: [{ currency: 'EUR', balance: '7' }],
  })
  const balance = buildAccountBalance(outcome, { CNY_to_RUB: RATES.CNY_to_RUB, source: RATES.source }, NOW)

  assert.equal(balance.recharge_rub, null)
  assert.equal(balance.bonus_rub, null)
  assert.equal(balance.total_rub, null)
  assert.deepEqual(balance.wallets.map(wallet => wallet.priced), [true, false, false])
  assert.equal(balance.wallets[1].balance_rub, null)
})

test('empty wallet arrays are a valid zero balance', () => {
  const balance = buildAccountBalance(readyOutcome({ recharge: [], bonus: [] }), RATES, NOW)
  assert.equal(balance.status, 'ready')
  assert.equal(balance.recharge_rub, 0)
  assert.equal(balance.bonus_rub, 0)
  assert.equal(balance.total_rub, 0)
  assert.deepEqual(balance.wallets, [])
})

test('null, failed and malformed account outcomes map to signed-out or failed states', () => {
  assert.deepEqual(buildAccountBalance(null, RATES, NOW), {
    status: 'signed-out',
    total_rub: null,
    recharge_rub: null,
    bonus_rub: null,
    wallets: [],
    updated_at: null,
    source: null,
  })
  assert.equal(buildAccountBalance({ status: 'failed' }, RATES, NOW).status, 'failed')
  assert.equal(buildAccountBalance(undefined, RATES, NOW).status, 'failed')
  assert.equal(buildAccountBalance({ status: 'ready' }, null, NOW).total_rub, 0)
})

test('accountClientMetadata carries no credential and reports the UTC offset in seconds', () => {
  const metadata = accountClientMetadata({ version: '1.1.0', locale: 'ru' })
  assert.deepEqual(Object.keys(metadata).sort(), ['locale', 'timezoneOffsetSeconds', 'version'])
  assert.equal(metadata.version, '1.1.0')
  assert.equal(metadata.locale, 'ru')
  assert.equal(metadata.timezoneOffsetSeconds, -new Date().getTimezoneOffset() * 60)
})

test('balance tracker starts loading and publishes a ready snapshot', async () => {
  let calls = 0
  const tracker = createBalanceTracker({
    readBalance: async () => { calls++; return readyOutcome() },
    getRates: async () => RATES,
    now: () => NOW,
  })

  assert.equal(tracker.getSnapshot().status, 'loading')
  const state = await tracker.refresh()
  assert.equal(calls, 1)
  assert.equal(state.status, 'ready')
  assert.equal(tracker.getSnapshot(), state)
  assert.match(state.updated_at, /^2026-12-31T18:00:00\.000Z$/)
})

test('balance tracker deduplicates overlapping refreshes', async () => {
  let resolveBalance
  let calls = 0
  const pending = new Promise((resolve) => { resolveBalance = resolve })
  const tracker = createBalanceTracker({
    readBalance: async () => { calls++; return pending },
    getRates: async () => RATES,
    now: () => NOW,
  })

  const first = tracker.refresh()
  const second = tracker.refresh()
  resolveBalance(readyOutcome())
  const [firstState, secondState] = await Promise.all([first, second])
  assert.equal(firstState, secondState)
  assert.equal(calls, 1)
  assert.equal(tracker.getSnapshot().status, 'ready')
})

test('a failed refresh preserves the last known balance as stale', async () => {
  let mode = 'ready'
  const tracker = createBalanceTracker({
    readBalance: async () => {
      if (mode === 'throw') throw new Error('platform unavailable')
      if (mode === 'failed') return { status: 'failed' }
      return readyOutcome({ recharge: [{ currency: 'CNY', balance: mode }], bonus: [] })
    },
    getRates: async () => RATES,
    now: () => NOW,
  })

  const first = await tracker.refresh()
  assert.equal(first.status, 'ready')

  mode = 'throw'
  const staleAfterThrow = await tracker.refresh()
  assert.equal(staleAfterThrow.status, 'stale')
  assert.equal(staleAfterThrow.total_rub, first.total_rub)
  assert.equal(staleAfterThrow.updated_at, first.updated_at)

  mode = 'failed'
  const staleAfterFailedOutcome = await tracker.refresh()
  assert.equal(staleAfterFailedOutcome.status, 'stale')
  assert.equal(staleAfterFailedOutcome.total_rub, first.total_rub)

  mode = '200'
  const refreshed = await tracker.refresh()
  assert.equal(refreshed.status, 'ready')
  close(refreshed.total_rub, 200 * RATES.CNY_to_RUB)
})

test('signed-out clears the cached balance, while cold failure is failed and no service is unavailable', async () => {
  let outcome = readyOutcome()
  const tracker = createBalanceTracker({
    readBalance: async () => outcome,
    getRates: async () => RATES,
    now: () => NOW,
  })
  assert.equal((await tracker.refresh()).status, 'ready')
  outcome = null
  const signedOut = await tracker.refresh()
  assert.equal(signedOut.status, 'signed-out')
  assert.equal(signedOut.total_rub, null)
  assert.deepEqual(signedOut.wallets, [])

  const cold = createBalanceTracker({
    readBalance: async () => { throw new Error('platform unavailable') },
    getRates: async () => RATES,
    now: () => NOW,
  })
  assert.equal((await cold.refresh()).status, 'failed')
  assert.equal(cold.getSnapshot().status, 'failed')

  const absent = createBalanceTracker()
  assert.equal((await absent.refresh()).status, 'unavailable')
})

test('a rate-fetch failure keeps the balance ready and falls back to the last known CBR snapshot', async () => {
  let ratesCalls = 0
  const tracker = createBalanceTracker({
    readBalance: async () => readyOutcome({ recharge: [{ currency: 'CNY', balance: '10' }], bonus: [] }),
    getRates: async () => { ratesCalls++; throw new Error('CBR unavailable') },
    getRateSnapshot: () => RATES,
    now: () => NOW,
  })
  const state = await tracker.refresh()
  assert.equal(ratesCalls, 1)
  assert.equal(state.status, 'ready')
  close(state.total_rub, 10 * RATES.CNY_to_RUB)
  assert.equal(state.source, RATES.source)

  const noRates = createBalanceTracker({
    readBalance: async () => readyOutcome({ recharge: [{ currency: 'CNY', balance: '10' }], bonus: [] }),
    getRates: async () => { throw new Error('CBR unavailable') },
    now: () => NOW,
  })
  const unpriced = await noRates.refresh()
  assert.equal(unpriced.status, 'ready')
  assert.equal(unpriced.total_rub, null)
  assert.equal(unpriced.source, null)
})
