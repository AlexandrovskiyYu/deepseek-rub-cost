import test from 'node:test'
import assert from 'node:assert/strict'

import {
  applySessionCost,
  buildSessionCostView,
  createSessionCostProjection,
  initialSessionCostState,
  pricingPeriodAt,
  SESSION_COST_PROJECTION_KEY,
} from '../lib/session-cost.js'

const RATE = {
  CNY_to_RUB: 12.4264,
  source: 'Банк России, официальный курс на 2026-12-31 (https://www.cbr.ru/scripts/XML_daily.asp)',
  updated_at: '2026-12-31T08:00:00.000Z',
}

const PEAK = Date.parse('2026-12-31T10:00:00+08:00')
const OFF_PEAK = Date.parse('2026-12-31T20:00:00+08:00')

function close(actual, expected, epsilon = 1e-12) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} is not within ${epsilon} of ${expected}`)
}

function usage({ hit = 0, miss = 0, output = 0 }) {
  return {
    inputTokens: miss,
    outputTokens: output,
    cacheReadTokens: hit,
    cacheWriteTokens: 0,
    totalTokens: hit + miss + output,
  }
}

function message(model, usageSample, { turn = 1, step = 1, time = PEAK } = {}) {
  return {
    type: 'assistant/message',
    time,
    data: {
      turn,
      step,
      message: { role: 'assistant', source: { kind: 'model', provider: 'deepseek-account', model } },
      stream: [],
      usage: usageSample,
    },
  }
}

function attempt(usageSample, { turn = 1, step = 1, time = PEAK, finish = false } = {}) {
  return {
    type: 'assistant/attempt',
    time,
    data: {
      turn,
      step,
      stream: [
        { type: 'chunk', time, chunk: { type: 'usage', usage: usageSample } },
        ...finish ? [{ type: 'chunk', time: time + 1, chunk: { type: 'finish', reason: { kind: 'stop' } } }] : [],
      ],
    },
  }
}

function fold(events, initial = initialSessionCostState()) {
  return events.reduce((state, event) => applySessionCost(state, event), initial)
}

test('pricingPeriodAt follows Beijing weekday windows and their boundaries', () => {
  for (const time of [
    '2026-12-31T09:00:00+08:00',
    '2026-12-31T11:59:59+08:00',
    '2026-12-31T14:00:00+08:00',
    '2026-12-31T17:59:59+08:00',
    '2026-03-02T10:00:00+08:00',
  ]) {
    assert.equal(pricingPeriodAt(Date.parse(time)), 'peak', time)
  }
  for (const time of [
    '2026-12-31T08:59:59+08:00',
    '2026-12-31T12:00:00+08:00',
    '2026-12-31T13:59:59+08:00',
    '2026-12-31T18:00:00+08:00',
    '2026-12-31T22:00:00+08:00',
    '2026-11-01T10:00:00+08:00',
    '2026-11-02T08:00:00+08:00',
  ]) {
    assert.equal(pricingPeriodAt(Date.parse(time)), 'off_peak', time)
  }
})

test('pricingPeriodAt treats Chinese public holidays in 2026 and 2027 as off-peak all day', () => {
  for (const time of [
    '2026-01-01T10:00:00+08:00',
    '2026-02-17T15:00:00+08:00',
    '2026-04-06T10:00:00+08:00',
    '2026-05-04T10:00:00+08:00',
    '2026-06-19T10:00:00+08:00',
    '2026-09-25T10:00:00+08:00',
    '2026-10-01T10:00:00+08:00',
    '2026-10-07T15:00:00+08:00',
    '2027-01-01T10:00:00+08:00',
    '2027-02-08T10:00:00+08:00',
    '2027-02-12T15:00:00+08:00',
    '2027-04-05T10:00:00+08:00',
    '2027-05-03T10:00:00+08:00',
    '2027-06-09T10:00:00+08:00',
    '2027-09-15T10:00:00+08:00',
    '2027-10-01T10:00:00+08:00',
  ]) {
    assert.equal(pricingPeriodAt(Date.parse(time)), 'off_peak', time)
  }
  assert.equal(pricingPeriodAt(Date.parse('2027-02-15T10:00:00+08:00')), 'peak', 'first workday after Spring Festival')
})

test('pricingPeriodAt falls back to the weekday rule outside the bundled holiday years', () => {
  assert.equal(pricingPeriodAt(Date.parse('2028-01-03T10:00:00+08:00')), 'peak')
  assert.equal(pricingPeriodAt(Date.parse('2028-01-01T10:00:00+08:00')), 'off_peak')
  assert.equal(pricingPeriodAt(Number.NaN), 'off_peak')
})

test('a peak-time message is split into cache hit, cache miss and output buckets', () => {
  const state = fold([message('deepseek-flash', usage({ hit: 600_000, miss: 400_000, output: 500_000 }))])

  assert.deepEqual(state.buckets['deepseek-flash|peak'], { hit: 600_000, miss: 400_000, output: 500_000 })
  assert.equal(state.currentModel, null)
  assert.deepEqual(state.last, {
    turn: 1,
    step: 1,
    key: 'deepseek-flash|peak',
    hit: 600_000,
    miss: 400_000,
    output: 500_000,
  })
})

test('cache write tokens are treated as uncached prompt input', () => {
  const state = fold([message('deepseek-flash', {
    inputTokens: 100,
    outputTokens: 20,
    cacheReadTokens: 30,
    cacheWriteTokens: 7,
  })])
  assert.deepEqual(state.buckets['deepseek-flash|peak'], { hit: 30, miss: 107, output: 20 })
})

test('messages in peak and off-peak windows accumulate in separate tariff buckets', () => {
  const state = fold([
    message('deepseek-flash', usage({ miss: 1_000_000 }), { step: 1, time: PEAK }),
    message('deepseek-flash', usage({ miss: 2_000_000 }), { step: 2, time: OFF_PEAK }),
  ])

  assert.deepEqual(state.buckets['deepseek-flash|peak'], { hit: 0, miss: 1_000_000, output: 0 })
  assert.deepEqual(state.buckets['deepseek-flash|off_peak'], { hit: 0, miss: 2_000_000, output: 0 })
})

test('legacy models use the historical standard tariff regardless of event time', () => {
  const state = fold([
    message('deepseek-chat', usage({ miss: 1_000_000 }), { step: 1, time: PEAK }),
    message('deepseek-reasoner', usage({ output: 1_000_000 }), { step: 2, time: OFF_PEAK }),
  ])

  assert.deepEqual(state.buckets['deepseek-chat|standard'], { hit: 0, miss: 1_000_000, output: 0 })
  assert.deepEqual(state.buckets['deepseek-reasoner|standard'], { hit: 0, miss: 0, output: 1_000_000 })
})

test('unknown models stay in unpriced buckets instead of being dropped', () => {
  const state = fold([message('some-other-model', usage({ hit: 10, miss: 20, output: 5 }))])
  const view = buildSessionCostView(state, RATE)

  assert.deepEqual(state.buckets['some-other-model|unpriced'], { hit: 10, miss: 20, output: 5 })
  assert.deepEqual(view.models, [])
  assert.deepEqual(view.unpriced.models, ['some-other-model'])
  assert.deepEqual(view.unpriced.tokens, { prompt: 30, completion: 5, total: 35 })
  assert.equal(view.has_usage, true)
  assert.equal(view.cost_rub, 0)
  assert.equal(view.tokens.total, 35)
})

test('a final assistant message replaces an earlier usage sample for the same step', () => {
  const withFinal = fold([
    attempt(usage({ miss: 1_000_000 }), { time: PEAK }),
    message('deepseek-flash', usage({ miss: 1_000_000, output: 250_000 }), { time: PEAK }),
  ])

  assert.deepEqual(withFinal.buckets['deepseek-flash|peak'], { hit: 0, miss: 1_000_000, output: 250_000 })
})

test('an identical final sample does not double-count usage', () => {
  const sample = usage({ hit: 50, miss: 100, output: 25 })
  const state = fold([
    attempt(sample),
    message('deepseek-flash', sample),
  ])
  assert.deepEqual(state.buckets['deepseek-flash|peak'], { hit: 50, miss: 100, output: 25 })
})

test('a retry closes the replacement scope so the next attempt adds to the total', () => {
  const first = usage({ miss: 1_000_000 })
  const second = usage({ miss: 500_000, output: 10 })
  const state = fold([
    { type: 'request/header', time: PEAK, data: { header: { config: { model: 'deepseek-flash', provider: 'deepseek-account' } } } },
    attempt(first),
    { type: 'llm/retry-started', time: PEAK, data: { turn: 1, step: 1 } },
    attempt(second),
    message('deepseek-flash', second),
  ])

  assert.deepEqual(state.buckets['deepseek-flash|peak'], { hit: 0, miss: 1_500_000, output: 10 })
  assert.equal(state.last?.key, 'deepseek-flash|peak')
  assert.equal(fold([attempt(second, { finish: true })]).last, null)
})

test('assistant attempts use the model from the latest request header', () => {
  const state = fold([
    { type: 'request/header', time: PEAK, data: { header: { config: { model: 'deepseek-v4-pro', provider: 'deepseek-account' } } } },
    attempt(usage({ miss: 1_000_000 }), { finish: true }),
  ])

  assert.deepEqual(state.buckets['deepseek-v4-pro|peak'], { hit: 0, miss: 1_000_000, output: 0 })
})

test('invalid usage does not change cost buckets but advances the revision', () => {
  const state = initialSessionCostState()
  for (const event of [
    message('deepseek-flash', undefined),
    message('deepseek-flash', { inputTokens: -1, outputTokens: 0 }),
    message('deepseek-flash', { inputTokens: 1, outputTokens: 1.5 }),
  ]) {
    const next = applySessionCost(state, event)
    assert.notEqual(next, state)
    assert.equal(next.revision, state.revision + 1)
    assert.deepEqual(next.buckets, {})
  }
})

test('unrelated events keep the state reference while lifecycle events advance the revision', () => {
  const state = initialSessionCostState()
  assert.equal(applySessionCost(state, { type: 'session/title', time: PEAK, data: {} }), state)
  assert.equal(applySessionCost(state, { type: 'step/start', time: PEAK, data: {} }), state)

  let next = state
  for (const type of ['turn/start', 'user/message', 'tool/result', 'step/end', 'turn/end']) {
    next = applySessionCost(next, { type, time: PEAK, data: {} })
  }
  assert.equal(next.revision, 5)
  assert.deepEqual(next.buckets, {})
  assert.equal(next.last, null)
})

test('request headers and retry notifications advance the revision for fresh balance views', () => {
  const state = initialSessionCostState()
  const first = applySessionCost(state, {
    type: 'request/header',
    time: PEAK,
    data: { header: { config: { model: 'deepseek-flash', provider: 'deepseek-account' } } },
  })
  assert.equal(first.revision, 1)
  assert.equal(first.currentModel, 'deepseek-flash')
  const sameModel = applySessionCost(first, {
    type: 'request/header',
    time: PEAK,
    data: { header: { config: { model: 'deepseek-flash', provider: 'deepseek-account' } } },
  })
  assert.notEqual(sameModel, first)
  assert.equal(sameModel.revision, 2)
  assert.equal(sameModel.currentModel, 'deepseek-flash')
  const retry = applySessionCost(sameModel, {
    type: 'llm/retry-started',
    time: PEAK,
    data: { turn: 1, step: 1 },
  })
  assert.equal(retry.revision, 3)
})

test('the view prices buckets with their own tier and converts the total at the supplied rate', () => {
  const state = fold([
    message('deepseek-flash', usage({ hit: 600_000, miss: 400_000, output: 500_000 }), { step: 1, time: PEAK }),
    message('deepseek-flash', usage({ miss: 1_000_000 }), { step: 2, time: OFF_PEAK }),
  ])
  const view = buildSessionCostView(state, RATE)

  assert.equal(view.has_usage, true)
  const peak = view.models.find(entry => entry.tier === 'peak')
  const offPeak = view.models.find(entry => entry.tier === 'off_peak')
  assert.ok(peak)
  assert.ok(offPeak)
  close(peak.cost_cny.prompt, 0.6 * 0.04 + 0.4 * 2)
  close(peak.cost_cny.completion, 0.5 * 8)
  close(peak.cost_cny.total, 0.824 + 4)
  close(offPeak.cost_cny.total, 1)
  close(view.cost_cny, 5.824)
  close(view.cost_rub, 5.824 * RATE.CNY_to_RUB)
  close(peak.cost_rub.total, peak.cost_cny.total * RATE.CNY_to_RUB)
  assert.deepEqual(view.tokens, {
    prompt: 2_000_000,
    completion: 500_000,
    total: 2_500_000,
    hit: 600_000,
    miss: 1_400_000,
  })
  assert.deepEqual(view.exchange_rate, RATE)
  assert.equal(typeof view.tariff_as_of, 'string')
})

test('the view sums mixed models and marks legacy groups as historical', () => {
  const state = fold([
    message('deepseek-flash', usage({ miss: 1_000_000 })),
    message('deepseek-chat', usage({ miss: 1_000_000 }), { step: 2 }),
    message('deepseek-v4-pro', usage({ output: 1_000_000 }), { step: 3 }),
  ])
  const view = buildSessionCostView(state, RATE)
  const legacy = view.models.find(entry => entry.model === 'deepseek-chat')

  assert.equal(view.models.length, 3)
  assert.equal(legacy.status, 'legacy')
  assert.equal(legacy.tier, 'standard')
  close(view.cost_cny, 2 + 1 + 27)
  close(view.cost_rub, 30 * RATE.CNY_to_RUB)
})

test('the view carries the account balance snapshot and the USD rate when available', () => {
  const state = fold([message('deepseek-flash', usage({ miss: 1_000_000 }))])
  const balance = {
    status: 'ready',
    total_rub: 1051.5,
    recharge_rub: 900,
    bonus_rub: 151.5,
    wallets: [{ kind: 'recharge', currency: 'CNY', balance: 72.4, balance_rub: 900, priced: true }],
    updated_at: '2026-12-31T18:00:00.000Z',
    source: RATE.source,
  }
  const view = buildSessionCostView(state, { ...RATE, USD_to_RUB: 83.0028 }, balance)

  assert.equal(view.exchange_rate.USD_to_RUB, 83.0028)
  assert.deepEqual(view.balance, balance)
  assert.equal(buildSessionCostView(state, RATE).balance, null)
})

test('the view reports missing or invalid exchange rates without inventing a RUB value', () => {
  const state = fold([message('deepseek-flash', usage({ miss: 1_000_000 }))])
  for (const rate of [null, undefined, { CNY_to_RUB: 0, source: 'x', updated_at: 'y' }, { CNY_to_RUB: '12', source: 'x', updated_at: 'y' }]) {
    const view = buildSessionCostView(state, rate)
    assert.equal(view.cost_rub, null)
    assert.equal(view.models[0].cost_rub, null)
    assert.equal(view.exchange_rate, null)
    close(view.cost_cny, 2)
  }
})

test('the projection definition exposes the expected wire contract and stable view memo', () => {
  let rate = RATE
  let balance = null
  const definition = createSessionCostProjection({ getRate: () => rate, getBalanceSnapshot: () => balance })
  assert.equal(definition.key, SESSION_COST_PROJECTION_KEY)
  assert.equal(definition.wire.summary, false)
  assert.equal(definition.stateVersion, 2)
  assert.equal(typeof definition.stateSchema.parse, 'function')
  assert.equal(typeof definition.wire.viewSchema.parse, 'function')

  const initial = definition.init()
  const state = definition.apply(initial, message('deepseek-flash', usage({ miss: 1_000_000 })))
  const first = definition.wire.view(state)
  assert.equal(definition.wire.view(state), first, 'unchanged state and rate keep the same view reference')

  rate = { ...RATE, CNY_to_RUB: 13 }
  const second = definition.wire.view(state)
  assert.notEqual(second, first)
  close(second.cost_rub, 26)

  assert.equal(definition.wire.view(state), second, 'unchanged state, rate and balance keep the same view')
  balance = { status: 'ready', total_rub: 500 }
  const third = definition.wire.view(state)
  assert.notEqual(third, second)
  assert.deepEqual(third.balance, balance)
})
