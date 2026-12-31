import test from 'node:test'
import assert from 'node:assert/strict'

import {
  calculateCost,
  MODEL_PRICING,
  resolvePricing,
  splitPromptTokens,
} from '../lib/pricing.js'

const RATE = 12.5

function close(actual, expected, epsilon = 1e-12) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} is not within ${epsilon} of ${expected}`)
}

function costOf(input, rate = RATE) {
  return calculateCost(input, rate)
}

test('legacy deepseek-chat uses hit 0.02, miss 1, output 2 CNY per 1M tokens', () => {
  const result = costOf({
    prompt_tokens: 1_000_000,
    completion_tokens: 500_000,
    model: 'deepseek-chat',
  })

  assert.deepEqual(result.tokens, { prompt: 1_000_000, completion: 500_000, total: 1_500_000 })
  assert.deepEqual(result.cost_cny, { prompt: 1, completion: 1, total: 2 })
  assert.deepEqual(result.cost_rub, { prompt: 12.5, completion: 12.5, total: 25 })
})

test('legacy deepseek-reasoner is supported with its historical tariff', () => {
  const result = costOf({
    prompt_tokens: 2_000_000,
    completion_tokens: 1_000_000,
    model: 'deepseek-reasoner',
  })

  assert.equal(result.cost_cny.prompt, 2)
  assert.equal(result.cost_cny.completion, 2)
  assert.equal(result.cost_cny.total, 4)
  assert.equal(result.cost_rub.total, 50)
})

test('cache hit and miss tokens produce the weighted prompt cost', () => {
  const result = costOf(
    {
      prompt_tokens: 1_000_000,
      completion_tokens: 250_000,
      prompt_cache_hit_tokens: 600_000,
      prompt_cache_miss_tokens: 400_000,
      model: 'deepseek-chat',
    },
    12.4264,
  )

  close(result.cost_cny.prompt, 0.412)
  close(result.cost_cny.completion, 0.5)
  close(result.cost_cny.total, 0.912)
  close(result.cost_rub.prompt, 0.412 * 12.4264)
  close(result.cost_rub.completion, 0.5 * 12.4264)
  close(result.cost_rub.total, 0.912 * 12.4264)
})

test('deepseek-flash current tariffs support off-peak and peak periods', () => {
  const offPeak = costOf({
    prompt_tokens: 1_000_000,
    completion_tokens: 1_000_000,
    model: 'deepseek-flash',
  })
  const peak = costOf({
    prompt_tokens: 1_000_000,
    completion_tokens: 1_000_000,
    model: 'deepseek-flash',
    pricing_period: 'peak',
  })

  assert.deepEqual(offPeak.cost_cny, { prompt: 1, completion: 4, total: 5 })
  assert.deepEqual(peak.cost_cny, { prompt: 2, completion: 8, total: 10 })
})

test('deepseek-v4-pro current tariffs support off-peak and peak periods', () => {
  const offPeak = costOf({
    prompt_tokens: 1_000_000,
    completion_tokens: 1_000_000,
    model: 'deepseek-v4-pro',
  })
  const peak = costOf({
    prompt_tokens: 1_000_000,
    completion_tokens: 1_000_000,
    model: 'deepseek-v4-pro',
    pricing_period: 'peak',
  })

  assert.deepEqual(offPeak.cost_cny, { prompt: 4.5, completion: 13.5, total: 18 })
  assert.deepEqual(peak.cost_cny, { prompt: 9, completion: 27, total: 36 })
})

test('current model cache pricing is weighted in both periods', () => {
  const peak = costOf({
    prompt_tokens: 1_000_000,
    completion_tokens: 0,
    prompt_cache_hit_tokens: 750_000,
    prompt_cache_miss_tokens: 250_000,
    model: 'deepseek-flash',
    pricing_period: 'peak',
  })
  const offPeak = costOf({
    prompt_tokens: 1_000_000,
    completion_tokens: 0,
    prompt_cache_hit_tokens: 750_000,
    prompt_cache_miss_tokens: 250_000,
    model: 'deepseek-flash',
    pricing_period: 'off_peak',
  })

  close(peak.cost_cny.prompt, 0.75 * 0.04 + 0.25 * 2)
  close(offPeak.cost_cny.prompt, 0.75 * 0.02 + 0.25 * 1)
  close(peak.cost_cny.prompt, offPeak.cost_cny.prompt * 2)
})

test('legacy models ignore pricing_period', () => {
  const base = costOf({ prompt_tokens: 1000, completion_tokens: 500, model: 'deepseek-chat' })
  const peak = costOf({
    prompt_tokens: 1000,
    completion_tokens: 500,
    model: 'deepseek-chat',
    pricing_period: 'peak',
  })

  assert.deepEqual(peak, base)
  assert.equal(resolvePricing('deepseek-chat', 'peak').tier, 'standard')
})

test('cache split derives a missing side and defaults to all misses', () => {
  assert.deepEqual(splitPromptTokens(100, 60, undefined), { hit: 60, miss: 40 })
  assert.deepEqual(splitPromptTokens(100, undefined, 25), { hit: 75, miss: 25 })
  assert.deepEqual(splitPromptTokens(100, undefined, undefined), { hit: 0, miss: 100 })
  assert.deepEqual(splitPromptTokens(0, 0, 0), { hit: 0, miss: 0 })
})

test('inconsistent or out-of-range cache counts are rejected', () => {
  assert.throws(
    () => splitPromptTokens(100, 60, 30),
    /must equal prompt_tokens/,
  )
  assert.throws(
    () => splitPromptTokens(100, 101, undefined),
    /must not exceed prompt_tokens/,
  )
  assert.throws(
    () => splitPromptTokens(100, undefined, 101),
    /must not exceed prompt_tokens/,
  )
})

test('invalid input and exchange rates are rejected', () => {
  const base = { prompt_tokens: 100, completion_tokens: 100, model: 'deepseek-chat' }
  for (const patch of [
    { prompt_tokens: -1 },
    { prompt_tokens: 1.5 },
    { prompt_tokens: '100' },
    { completion_tokens: -1 },
    { completion_tokens: 2.2 },
    { model: 'deepseek-unknown' },
    { pricing_period: 'some_time' },
    { prompt_cache_hit_tokens: -1 },
    { prompt_cache_miss_tokens: 1.2 },
  ]) {
    assert.throws(() => costOf({ ...base, ...patch }))
  }
  for (const rate of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => costOf(base, rate), /CNY_to_RUB/)
  }
})

test('the result exposes the required structure and totals add up', () => {
  const input = {
    prompt_tokens: 123_456,
    completion_tokens: 7_890,
    prompt_cache_hit_tokens: 100_000,
    prompt_cache_miss_tokens: 23_456,
    model: 'deepseek-flash',
    pricing_period: 'peak',
  }
  const snapshot = structuredClone(input)
  const result = costOf(input, 12.4264)

  assert.deepEqual(Object.keys(result), ['tokens', 'cost_cny', 'cost_rub', 'exchange_rate'])
  assert.deepEqual(Object.keys(result.tokens), ['prompt', 'completion', 'total'])
  assert.deepEqual(Object.keys(result.cost_cny), ['prompt', 'completion', 'total'])
  assert.deepEqual(Object.keys(result.cost_rub), ['prompt', 'completion', 'total'])
  assert.deepEqual(Object.keys(result.exchange_rate), ['CNY_to_RUB', 'source', 'updated_at'])
  assert.equal(result.tokens.total, input.prompt_tokens + input.completion_tokens)
  close(result.cost_cny.total, result.cost_cny.prompt + result.cost_cny.completion)
  close(result.cost_rub.total, result.cost_cny.total * 12.4264)
  close(result.cost_rub.prompt, result.cost_cny.prompt * 12.4264)
  close(result.cost_rub.completion, result.cost_cny.completion * 12.4264)
  assert.deepEqual(input, snapshot, 'the input must not be mutated')
})

test('zero usage is a valid zero-cost calculation', () => {
  const result = costOf({ prompt_tokens: 0, completion_tokens: 0, model: 'deepseek-v4-pro' })
  assert.deepEqual(result.tokens, { prompt: 0, completion: 0, total: 0 })
  assert.deepEqual(result.cost_cny, { prompt: 0, completion: 0, total: 0 })
  assert.deepEqual(result.cost_rub, { prompt: 0, completion: 0, total: 0 })
})

test('the built-in tariff catalog contains both current and legacy models', () => {
  assert.deepEqual(Object.keys(MODEL_PRICING), [
    'deepseek-flash',
    'deepseek-v4-pro',
    'deepseek-chat',
    'deepseek-reasoner',
  ])
  assert.equal(MODEL_PRICING['deepseek-flash'].status, 'current')
  assert.equal(MODEL_PRICING['deepseek-chat'].status, 'legacy')
})
