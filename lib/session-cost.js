/**
 * Session cost projection: folds provider-reported token usage into per-model,
 * per-pricing-period buckets and converts them to rubles for the Web indicator.
 *
 * State is plain JSON and pure-foldable so DSH can checkpoint and replay it.
 * The wire view is computed from that state and the latest CBR rate held by
 * the plugin; a view cache keeps object identity stable between changes.
 */

import { MODEL_PRICING, PRICING_AS_OF, TOKENS_PER_MILLION } from './pricing.js'

export const SESSION_COST_PROJECTION_KEY = 'deepseekRubCost'
const SESSION_COST_STATE_VERSION = 2

const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Chinese public holidays, inclusive, from the State Council notices for
 * 2026 and 2027. Weekends and these dates are off-peak all day. Only the
 * official holiday ranges are needed here: DeepSeek's schedule excludes
 * holidays and weekend make-up workdays still fall on a weekend.
 */
const CHINA_PUBLIC_HOLIDAY_RANGES = Object.freeze({
  2026: Object.freeze([
    ['2026-01-01', '2026-01-03'],
    ['2026-02-15', '2026-02-23'],
    ['2026-04-04', '2026-04-06'],
    ['2026-05-01', '2026-05-05'],
    ['2026-06-19', '2026-06-21'],
    ['2026-09-25', '2026-09-27'],
    ['2026-10-01', '2026-10-07'],
  ]),
  2027: Object.freeze([
    ['2027-01-01', '2027-01-03'],
    ['2027-02-05', '2027-02-13'],
    ['2027-04-03', '2027-04-05'],
    ['2027-05-01', '2027-05-05'],
    ['2027-06-09', '2027-06-09'],
    ['2027-09-15', '2027-09-15'],
    ['2027-10-01', '2027-10-07'],
  ]),
})

function expandDateRange(start, end) {
  const result = []
  const first = Date.parse(`${start}T00:00:00Z`)
  const last = Date.parse(`${end}T00:00:00Z`)
  for (let time = first; time <= last; time += DAY_MS) result.push(new Date(time).toISOString().slice(0, 10))
  return result
}

const CHINA_PUBLIC_HOLIDAYS = new Set(
  Object.values(CHINA_PUBLIC_HOLIDAY_RANGES).flatMap(ranges => ranges.flatMap(([start, end]) => expandDateRange(start, end))),
)

function pad2(value) {
  return String(value).padStart(2, '0')
}

/**
 * DeepSeek's published schedule: Monday-Friday 09:00-12:00 and 14:00-18:00
 * Beijing time, excluding Chinese public holidays; all other times off-peak.
 * Dates outside the bundled 2026-2027 holiday calendar use the weekday/time
 * rule only.
 *
 * @param {number} timestamp Epoch milliseconds of the usage event.
 * @returns {'peak' | 'off_peak'}
 */
export function pricingPeriodAt(timestamp) {
  if (!Number.isFinite(timestamp)) return 'off_peak'
  const beijing = new Date(timestamp + BEIJING_OFFSET_MS)
  const year = beijing.getUTCFullYear()
  const month = beijing.getUTCMonth() + 1
  const day = beijing.getUTCDate()
  const weekday = beijing.getUTCDay()
  if (weekday === 0 || weekday === 6) return 'off_peak'
  const date = `${year}-${pad2(month)}-${pad2(day)}`
  if (CHINA_PUBLIC_HOLIDAYS.has(date)) return 'off_peak'
  const minuteOfDay = beijing.getUTCHours() * 60 + beijing.getUTCMinutes()
  return (minuteOfDay >= 9 * 60 && minuteOfDay < 12 * 60)
    || (minuteOfDay >= 14 * 60 && minuteOfDay < 18 * 60)
    ? 'peak'
    : 'off_peak'
}

function emptyTokens() {
  return { hit: 0, miss: 0, output: 0 }
}

function isNonNegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0
}

/** Normalize one provider usage sample into disjoint billing buckets. */
function normalizeUsage(usage) {
  if (usage === null || typeof usage !== 'object') return undefined
  const input = usage.inputTokens
  const output = usage.outputTokens
  const hit = usage.cacheReadTokens ?? 0
  const write = usage.cacheWriteTokens ?? 0
  if (![input, output, hit, write].every(isNonNegativeInteger)) return undefined
  const miss = input + write
  if (!Number.isSafeInteger(miss + output + hit)) return undefined
  return { hit, miss, output }
}

function streamUsage(stream) {
  if (!Array.isArray(stream)) return undefined
  for (let index = stream.length - 1; index >= 0; index--) {
    const record = stream[index]
    if (record?.type === 'usage' && record.usage !== undefined) return record.usage
    if (record?.type === 'chunk' && record.chunk?.type === 'usage') return record.chunk.usage
  }
  return undefined
}

function streamFinished(stream) {
  if (!Array.isArray(stream)) return false
  for (let index = stream.length - 1; index >= 0; index--) {
    const record = stream[index]
    if (record?.type === 'finish') return true
    if (record?.type === 'chunk' && record.chunk?.type === 'finish') return true
  }
  return false
}

function sameTokens(left, right) {
  return left.hit === right.hit && left.miss === right.miss && left.output === right.output
}

function isZero(bucket) {
  return bucket.hit === 0 && bucket.miss === 0 && bucket.output === 0
}

function addTo(buckets, key, tokens) {
  const current = buckets[key] ?? emptyTokens()
  buckets[key] = {
    hit: current.hit + tokens.hit,
    miss: current.miss + tokens.miss,
    output: current.output + tokens.output,
  }
}

function subtractFrom(buckets, key, tokens) {
  const current = buckets[key]
  if (current === undefined) return
  const next = {
    hit: Math.max(0, current.hit - tokens.hit),
    miss: Math.max(0, current.miss - tokens.miss),
    output: Math.max(0, current.output - tokens.output),
  }
  if (isZero(next)) delete buckets[key]
  else buckets[key] = next
}

/**
 * The projection's initial state. `last` mirrors the last accepted usage
 * sample so a retried or recovered attempt replaces rather than double-counts.
 */
export function initialSessionCostState() {
  return { buckets: {}, last: null, currentModel: null, revision: 0 }
}

// These lifecycle events do not change token buckets, but they advance the
// projection so a newer account balance / exchange-rate snapshot reaches the
// Client. request/header and assistant events advance it in their own branches.
const REVISION_EVENTS = new Set([
  'turn/start',
  'turn/end',
  'step/end',
  'tool/result',
  'user/message',
])

/**
 * Pure projection fold.
 * Mirrors token-meter's replacement semantics: a sample for the same turn and
 * step replaces that step's previous sample unless a retry or finished attempt
 * explicitly closed the scope.
 *
 * @param {ReturnType<typeof initialSessionCostState>} state
 * @param {{ type: string, time?: number, data?: any }} event
 * @returns {ReturnType<typeof initialSessionCostState>}
 */
export function applySessionCost(state, event) {
  if (event === null || typeof event !== 'object') return state
  const revision = (Number.isSafeInteger(state.revision) ? state.revision : 0) + 1
  const nextState = { ...state, revision }

  if (event.type === 'request/header') {
    const model = event.data?.header?.config?.model
    if (typeof model !== 'string' || model === state.currentModel) return nextState
    return { ...nextState, currentModel: model }
  }

  if (event.type === 'llm/retry-started') {
    const { turn, step } = event.data ?? {}
    return state.last !== null && state.last.turn === turn && state.last.step === step
      ? { ...nextState, last: null }
      : nextState
  }

  if (REVISION_EVENTS.has(event.type)) return nextState
  if (event.type !== 'assistant/message' && event.type !== 'assistant/attempt') return state
  const data = event.data ?? {}
  const rawUsage = event.type === 'assistant/message' ? data.usage : streamUsage(data.stream)
  const tokens = normalizeUsage(rawUsage)
  if (tokens === undefined) return nextState

  const model = event.type === 'assistant/message' && typeof data.message?.source?.model === 'string'
    ? data.message.source.model
    : (typeof state.currentModel === 'string' ? state.currentModel : 'unknown')
  const pricing = MODEL_PRICING[model]
  const tier = pricing === undefined
    ? 'unpriced'
    : pricing.status === 'legacy'
      ? 'standard'
      : pricingPeriodAt(event.time)
  const key = `${model}|${tier}`

  const previous = state.last !== null && state.last.turn === data.turn && state.last.step === data.step
    ? state.last
    : null
  const finishedAttempt = event.type === 'assistant/attempt' && streamFinished(data.stream)

  if (previous !== null && previous.key === key && sameTokens(previous, tokens)) {
    return finishedAttempt ? { ...nextState, last: null } : nextState
  }

  const buckets = { ...state.buckets }
  if (previous !== null) subtractFrom(buckets, previous.key, previous)
  addTo(buckets, key, tokens)

  return {
    ...nextState,
    buckets,
    last: finishedAttempt ? null : { turn: data.turn, step: data.step, key, ...tokens },
  }
}

function clean(value) {
  return Number(value.toPrecision(15))
}

function validRate(rate) {
  if (rate === null || typeof rate !== 'object') return null
  if (!(Number.isFinite(rate.CNY_to_RUB) && rate.CNY_to_RUB > 0
    && typeof rate.source === 'string' && typeof rate.updated_at === 'string')) return null
  return {
    CNY_to_RUB: rate.CNY_to_RUB,
    ...(Number.isFinite(rate.USD_to_RUB) && rate.USD_to_RUB > 0 ? { USD_to_RUB: rate.USD_to_RUB } : {}),
    source: rate.source,
    updated_at: rate.updated_at,
  }
}

function splitBucketKey(key) {
  const separator = key.lastIndexOf('|')
  return separator === -1
    ? { model: key, tier: 'unpriced' }
    : { model: key.slice(0, separator), tier: key.slice(separator + 1) }
}

/**
 * Build the client-facing cost view for one projection state.
 * Known models are priced by their contemporary tariff bucket; unknown models
 * stay visible as unpriced token usage instead of silently disappearing.
 *
 * @param {ReturnType<typeof initialSessionCostState>} state
 * @param {{ CNY_to_RUB: number, USD_to_RUB?: number, source: string, updated_at: string } | null} [rate]
 * @param {object | null} [balanceSnapshot] Latest account balance snapshot, if any.
 */
export function buildSessionCostView(state, rate, balanceSnapshot = null) {
  const exchange = validRate(rate)
  const totalTokens = emptyTokens()
  const unpricedTokens = emptyTokens()
  const unpricedModels = new Set()
  const models = []
  let totalCny = 0

  for (const [key, bucket] of Object.entries(state?.buckets ?? {})) {
    if (bucket === null || typeof bucket !== 'object') continue
    const hit = isNonNegativeInteger(bucket.hit) ? bucket.hit : 0
    const miss = isNonNegativeInteger(bucket.miss) ? bucket.miss : 0
    const output = isNonNegativeInteger(bucket.output) ? bucket.output : 0
    totalTokens.hit += hit
    totalTokens.miss += miss
    totalTokens.output += output

    const { model, tier } = splitBucketKey(key)
    const pricing = MODEL_PRICING[model]
    const rates = pricing?.tiers?.[tier]
    if (pricing === undefined || rates === undefined) {
      unpricedModels.add(model)
      unpricedTokens.hit += hit
      unpricedTokens.miss += miss
      unpricedTokens.output += output
      continue
    }

    const promptCny = (hit * rates.cacheHit + miss * rates.cacheMiss) / TOKENS_PER_MILLION
    const completionCny = (output * rates.output) / TOKENS_PER_MILLION
    const totalCnyForModel = promptCny + completionCny
    totalCny += totalCnyForModel
    models.push({
      model,
      tier,
      status: pricing.status,
      prompt_tokens: hit + miss,
      completion_tokens: output,
      total_tokens: hit + miss + output,
      hit_tokens: hit,
      miss_tokens: miss,
      cost_cny: {
        prompt: clean(promptCny),
        completion: clean(completionCny),
        total: clean(totalCnyForModel),
      },
      cost_rub: exchange === null ? null : {
        prompt: clean(promptCny * exchange.CNY_to_RUB),
        completion: clean(completionCny * exchange.CNY_to_RUB),
        total: clean(totalCnyForModel * exchange.CNY_to_RUB),
      },
    })
  }

  const statusRank = status => (status === 'current' ? 0 : 1)
  const tierRank = tier => (tier === 'peak' ? 0 : tier === 'off_peak' ? 1 : 2)
  models.sort((left, right) => (
    statusRank(left.status) - statusRank(right.status)
    || left.model.localeCompare(right.model)
    || tierRank(left.tier) - tierRank(right.tier)
  ))

  const promptTokens = totalTokens.hit + totalTokens.miss
  const unpricedPrompt = unpricedTokens.hit + unpricedTokens.miss
  return {
    has_usage: promptTokens + totalTokens.output > 0,
    tokens: {
      prompt: promptTokens,
      completion: totalTokens.output,
      total: promptTokens + totalTokens.output,
      hit: totalTokens.hit,
      miss: totalTokens.miss,
    },
    cost_cny: clean(totalCny),
    cost_rub: exchange === null ? null : clean(totalCny * exchange.CNY_to_RUB),
    models,
    unpriced: {
      models: [...unpricedModels].sort(),
      tokens: {
        prompt: unpricedPrompt,
        completion: unpricedTokens.output,
        total: unpricedPrompt + unpricedTokens.output,
      },
    },
    exchange_rate: exchange,
    balance: balanceSnapshot ?? null,
    tariff_as_of: PRICING_AS_OF,
  }
}

const PASS_THROUGH_SCHEMA = Object.freeze({
  parse(value) { return value },
  safeParse(value) { return { success: true, data: value } },
})

/**
 * Create the DSH projection definition consumed by `sessionProjections`.
 *
 * @param {{
 *   getRate?: () => ({ CNY_to_RUB: number, USD_to_RUB?: number, source: string, updated_at: string } | null | undefined),
 *   getBalanceSnapshot?: () => (object | null | undefined),
 * }} [options]
 */
export function createSessionCostProjection({ getRate, getBalanceSnapshot } = {}) {
  let cachedState
  let cachedRate
  let cachedBalance
  let cachedView

  return {
    key: SESSION_COST_PROJECTION_KEY,
    stateVersion: SESSION_COST_STATE_VERSION,
    stateSchema: PASS_THROUGH_SCHEMA,
    init: () => initialSessionCostState(),
    apply: applySessionCost,
    wire: {
      viewSchema: PASS_THROUGH_SCHEMA,
      view(state) {
        const rate = typeof getRate === 'function' ? getRate() : null
        const balance = typeof getBalanceSnapshot === 'function' ? getBalanceSnapshot() : null
        if (state === cachedState && rate === cachedRate && balance === cachedBalance) return cachedView
        cachedState = state
        cachedRate = rate
        cachedBalance = balance
        cachedView = buildSessionCostView(state, rate, balance)
        return cachedView
      },
      summary: false,
    },
  }
}
