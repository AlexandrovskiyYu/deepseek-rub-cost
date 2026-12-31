import test from 'node:test'
import assert from 'node:assert/strict'

import {
  CBR_DAILY_XML_URL,
  createCnyRubRateProvider,
  fetchCbrRates,
  fetchCnyRubRate,
  parseCbrCnyRate,
  parseCbrUsdRate,
} from '../lib/cbr.js'

const XML = [
  '<?xml version="1.0" encoding="windows-1251"?>',
  '<ValCurs Date="31.12.2026" name="Foreign Currency Market">',
  '<Valute ID="R01235"><NumCode>840</NumCode><CharCode>USD</CharCode><Nominal>1</Nominal><Name>US Dollar</Name><Value>83,0028</Value></Valute>',
  '<Valute ID="R01375"><NumCode>156</NumCode><CharCode>CNY</CharCode><Nominal>1</Nominal><Name>Yuan</Name><Value>12,4264</Value><VunitRate>12,4264</VunitRate></Valute>',
  '</ValCurs>',
].join('')

const FIXED_NOW = Date.parse('2026-12-31T08:00:00.000Z')

test('CBR XML parser extracts the official CNY quote and effective date', () => {
  assert.deepEqual(parseCbrCnyRate(XML), {
    rate: 12.4264,
    nominal: 1,
    value: 12.4264,
    effectiveDate: '2026-12-31',
  })
})

test('CBR XML parser extracts the official USD quote and checks its own currency', () => {
  assert.deepEqual(parseCbrUsdRate(XML), {
    rate: 83.0028,
    nominal: 1,
    value: 83.0028,
    effectiveDate: '2026-12-31',
  })
  assert.throws(
    () => parseCbrUsdRate(XML.replace('<CharCode>USD</CharCode>', '<CharCode>XXX</CharCode>')),
    /does not contain a USD quote/,
  )
  assert.throws(
    () => parseCbrUsdRate(XML.replace('<Value>83,0028</Value>', '<Value>bad</Value>')),
    /invalid Value/,
  )
})

test('CBR XML parser normalizes a quote with a non-unit nominal', () => {
  const xml = XML.replace(
    '<Nominal>1</Nominal><Name>Yuan</Name><Value>12,4264</Value>',
    '<Nominal>10</Nominal><Name>Yuan</Name><Value>124,264</Value>',
  )
  assert.equal(parseCbrCnyRate(xml).rate, 12.4264)
})

test('CBR XML parser rejects malformed and incomplete documents', () => {
  assert.throws(() => parseCbrCnyRate(''), /empty CBR response/)
  assert.throws(() => parseCbrCnyRate('<ValCurs Date="31.12.2026"/>'), /does not contain a CNY quote/)
  assert.throws(() => parseCbrCnyRate('<ValCurs Date="32.12.2026"><Valute><CharCode>CNY</CharCode></Valute></ValCurs>'), /invalid rate date/)
  assert.throws(
    () => parseCbrCnyRate(XML.replace('<CharCode>CNY</CharCode>', '<CharCode>XXX</CharCode>')),
    /does not contain a CNY quote/,
  )
  assert.throws(
    () => parseCbrCnyRate(XML.replace('<Value>12,4264</Value>', '<Value>not-a-number</Value>')),
    /invalid Value/,
  )
  assert.throws(
    () => parseCbrCnyRate(XML.replace(/<ValCurs[^>]*>/, '<ValCurs>')),
    /rate date/,
  )
})

test('fetches the daily CBR XML and returns the required exchange-rate shape', async () => {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url, init })
    return new Response(XML, { status: 200 })
  }
  const result = await fetchCnyRubRate({ fetchImpl, now: () => FIXED_NOW })

  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, CBR_DAILY_XML_URL)
  assert.equal(calls[0].init.method, 'GET')
  assert.equal(result.CNY_to_RUB, 12.4264)
  assert.match(result.source, /Банк России/)
  assert.match(result.source, /2026-12-31/)
  assert.equal(result.updated_at, '2026-12-31T08:00:00.000Z')
  assert.match(result.updated_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
})

test('fetchCbrRates returns both CNY and USD quotes from the same CBR request', async () => {
  let calls = 0
  const fetchImpl = async () => {
    calls++
    return new Response(XML, { status: 200 })
  }
  const rates = await fetchCbrRates({ fetchImpl, now: () => FIXED_NOW })

  assert.equal(calls, 1)
  assert.equal(rates.CNY_to_RUB, 12.4264)
  assert.equal(rates.USD_to_RUB, 83.0028)
  assert.match(rates.source, /2026-12-31/)
  assert.equal(rates.updated_at, '2026-12-31T08:00:00.000Z')
})

test('a feed without USD fails instead of producing a partial two-currency quote', async () => {
  const withoutUsd = XML.replace(/<Valute ID="R01235">[\s\S]*?<\/Valute>/, '')
  const fetchImpl = async () => new Response(withoutUsd, { status: 200 })
  await assert.rejects(
    () => fetchCbrRates({ fetchImpl, now: () => FIXED_NOW }),
    /does not contain a USD quote/,
  )
})

test('HTTP failures are reported and never produce a fabricated rate', async () => {
  const fetchImpl = async () => new Response('maintenance', { status: 503 })
  await assert.rejects(
    () => fetchCnyRubRate({ fetchImpl, now: () => FIXED_NOW }),
    /HTTP 503/,
  )
})

test('network failures are reported with context', async () => {
  const fetchImpl = async () => {
    throw new TypeError('fetch failed')
  }
  await assert.rejects(
    () => fetchCnyRubRate({ fetchImpl, now: () => FIXED_NOW }),
    /Не удалось получить курс CNY→RUB.*fetch failed/,
  )
})

test('an already-aborted call is reported as cancelled', async () => {
  const controller = new AbortController()
  controller.abort()
  const fetchImpl = async (_url, init) => {
    if (init.signal.aborted) throw new DOMException('aborted', 'AbortError')
    return new Response(XML, { status: 200 })
  }
  await assert.rejects(
    () => fetchCnyRubRate({ fetchImpl, signal: controller.signal, now: () => FIXED_NOW }),
    /отменено/,
  )
})

test('the cached provider fetches once inside the TTL', async () => {
  let clock = FIXED_NOW
  let calls = 0
  const fetchImpl = async () => {
    calls++
    return new Response(XML, { status: 200 })
  }
  const getRate = createCnyRubRateProvider({
    fetchImpl,
    now: () => clock,
    cacheTtlMs: 60_000,
    staleTtlMs: 600_000,
  })

  const first = await getRate()
  clock += 59_999
  const second = await getRate()

  assert.equal(calls, 1)
  assert.deepEqual(second, first)
})

test('the provider refreshes after the TTL and marks a stale fallback explicitly', async () => {
  let clock = FIXED_NOW
  let calls = 0
  let fail = false
  const fetchImpl = async () => {
    calls++
    if (fail) throw new TypeError('network down')
    return new Response(XML, { status: 200 })
  }
  const getRate = createCnyRubRateProvider({
    fetchImpl,
    now: () => clock,
    cacheTtlMs: 60_000,
    staleTtlMs: 600_000,
  })

  const first = await getRate()
  clock += 60_000
  fail = true
  const fallback = await getRate()

  assert.equal(calls, 2)
  assert.equal(fallback.CNY_to_RUB, first.CNY_to_RUB)
  assert.equal(fallback.updated_at, first.updated_at)
  assert.match(fallback.source, /резервный кэш/)

  clock += 600_001
  await assert.rejects(() => getRate(), /network down/)
  assert.equal(calls, 3)
})

test('a cold fetch failure throws instead of using a built-in rate', async () => {
  let calls = 0
  const fetchImpl = async () => {
    calls++
    throw new TypeError('offline')
  }
  const getRate = createCnyRubRateProvider({
    fetchImpl,
    now: () => FIXED_NOW,
    cacheTtlMs: 60_000,
    staleTtlMs: 600_000,
  })

  await assert.rejects(() => getRate(), /offline/)
  assert.equal(calls, 1)
})

test('cancellation is not hidden by a stale fallback', async () => {
  let clock = FIXED_NOW
  let calls = 0
  const fetchImpl = async () => {
    calls++
    if (calls > 1) throw new DOMException('aborted', 'AbortError')
    return new Response(XML, { status: 200 })
  }
  const getRate = createCnyRubRateProvider({
    fetchImpl,
    now: () => clock,
    cacheTtlMs: 1000,
    staleTtlMs: 10_000,
  })

  await getRate()
  clock += 1001
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(() => getRate(controller.signal), /отменено/)
})
