/**
 * DeepSeek token pricing in CNY and the pure cost calculation.
 *
 * Prices are in CNY per 1,000,000 tokens. Current tariffs are the official
 * Chinese pricing page's CNY values as of 2026-12-31. The two legacy names were
 * retired by DeepSeek on 2026-07-24 and keep the last published tariff for
 * historical estimates only.
 */

export const PRICING_AS_OF = '2026-12-31'
export const TOKENS_PER_MILLION = 1_000_000
export const LEGACY_RETIREMENT_DATE = '2026-07-24'

/**
 * @typedef {{ cacheHit: number, cacheMiss: number, output: number }} TokenRates
 * @typedef {{
 *   status: 'current' | 'legacy',
 *   source: string,
 *   retiredAt?: string,
 *   tiers: Record<string, TokenRates>,
 * }} ModelPricing
 */

/** @type {Readonly<Record<string, ModelPricing>>} */
export const MODEL_PRICING = Object.freeze({
  'deepseek-flash': Object.freeze({
    status: 'current',
    source: 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing',
    tiers: Object.freeze({
      off_peak: Object.freeze({ cacheHit: 0.02, cacheMiss: 1, output: 4 }),
      peak: Object.freeze({ cacheHit: 0.04, cacheMiss: 2, output: 8 }),
    }),
  }),
  'deepseek-v4-pro': Object.freeze({
    status: 'current',
    source: 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing',
    tiers: Object.freeze({
      off_peak: Object.freeze({ cacheHit: 0.15, cacheMiss: 4.5, output: 13.5 }),
      peak: Object.freeze({ cacheHit: 0.3, cacheMiss: 9, output: 27 }),
    }),
  }),
  'deepseek-chat': Object.freeze({
    status: 'legacy',
    retiredAt: LEGACY_RETIREMENT_DATE,
    source: 'https://api-docs.deepseek.com/updates/',
    tiers: Object.freeze({
      standard: Object.freeze({ cacheHit: 0.02, cacheMiss: 1, output: 2 }),
    }),
  }),
  'deepseek-reasoner': Object.freeze({
    status: 'legacy',
    retiredAt: LEGACY_RETIREMENT_DATE,
    source: 'https://api-docs.deepseek.com/updates/',
    tiers: Object.freeze({
      standard: Object.freeze({ cacheHit: 0.02, cacheMiss: 1, output: 2 }),
    }),
  }),
})

export const MODEL_NAMES = Object.freeze(Object.keys(MODEL_PRICING))
export const PRICING_PERIODS = Object.freeze(['off_peak', 'peak'])

function isNonNegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0
}

function readTokenCount(input, name, required) {
  const value = input[name]
  if (value === undefined && !required) return undefined
  if (!isNonNegativeInteger(value)) {
    throw new Error(`${name} must be a non-negative safe integer`)
  }
  return value
}

/** Remove binary floating-point noise without rounding away meaningful digits. */
function clean(value) {
  return Number(value.toPrecision(15))
}

/**
 * Resolve the active per-million-token tariff for a model.
 *
 * Legacy models have one historical tier and ignore the period. Current
 * models use off_peak when the caller does not specify a period.
 *
 * @param {string} model
 * @param {'off_peak' | 'peak' | undefined} pricingPeriod
 * @returns {{ pricing: ModelPricing, tier: 'standard' | 'off_peak' | 'peak', rates: TokenRates }}
 */
export function resolvePricing(model, pricingPeriod) {
  const pricing = MODEL_PRICING[model]
  if (!pricing) {
    throw new Error(`unsupported model "${model}"; expected one of: ${MODEL_NAMES.join(', ')}`)
  }
  if (pricingPeriod !== undefined && !PRICING_PERIODS.includes(pricingPeriod)) {
    throw new Error(`pricing_period must be one of: ${PRICING_PERIODS.join(', ')}`)
  }
  if (pricing.status === 'legacy') {
    return { pricing, tier: 'standard', rates: pricing.tiers.standard }
  }
  const tier = pricingPeriod ?? 'off_peak'
  return { pricing, tier, rates: pricing.tiers[tier] }
}

/**
 * Split prompt tokens into cache-hit and cache-miss buckets.
 *
 * With neither field supplied, every prompt token is billed as a cache miss.
 * Supplying either one field derives the other. Supplying both requires their
 * sum to equal prompt_tokens, so an inconsistent usage record is rejected.
 *
 * @param {number} promptTokens
 * @param {number | undefined} cacheHitTokens
 * @param {number | undefined} cacheMissTokens
 * @returns {{ hit: number, miss: number }}
 */
export function splitPromptTokens(promptTokens, cacheHitTokens, cacheMissTokens) {
  if (cacheHitTokens !== undefined && cacheMissTokens !== undefined) {
    if (cacheHitTokens + cacheMissTokens !== promptTokens) {
      throw new Error(
        'prompt_cache_hit_tokens + prompt_cache_miss_tokens must equal prompt_tokens '
        + `(${cacheHitTokens} + ${cacheMissTokens} != ${promptTokens})`,
      )
    }
    return { hit: cacheHitTokens, miss: cacheMissTokens }
  }
  if (cacheHitTokens !== undefined) {
    if (cacheHitTokens > promptTokens) {
      throw new Error('prompt_cache_hit_tokens must not exceed prompt_tokens')
    }
    return { hit: cacheHitTokens, miss: promptTokens - cacheHitTokens }
  }
  if (cacheMissTokens !== undefined) {
    if (cacheMissTokens > promptTokens) {
      throw new Error('prompt_cache_miss_tokens must not exceed prompt_tokens')
    }
    return { hit: promptTokens - cacheMissTokens, miss: cacheMissTokens }
  }
  return { hit: 0, miss: promptTokens }
}

/**
 * Calculate a token usage cost in CNY and RUB.
 *
 * @param {{
 *   prompt_tokens: number,
 *   completion_tokens: number,
 *   model: string,
 *   prompt_cache_hit_tokens?: number,
 *   prompt_cache_miss_tokens?: number,
 *   pricing_period?: 'off_peak' | 'peak',
 * }} input
 * @param {number} cnyToRub Positive CNY→RUB exchange rate.
 * @returns {{
 *   tokens: { prompt: number, completion: number, total: number },
 *   cost_cny: { prompt: number, completion: number, total: number },
 *   cost_rub: { prompt: number, completion: number, total: number },
 *   exchange_rate: { CNY_to_RUB: number, source: string, updated_at: string },
 * }}
 */
export function calculateCost(input, cnyToRub) {
  if (!Number.isFinite(cnyToRub) || cnyToRub <= 0) {
    throw new Error('CNY_to_RUB must be a positive finite number')
  }

  const promptTokens = readTokenCount(input, 'prompt_tokens', true)
  const completionTokens = readTokenCount(input, 'completion_tokens', true)
  const cacheHitTokens = readTokenCount(input, 'prompt_cache_hit_tokens', false)
  const cacheMissTokens = readTokenCount(input, 'prompt_cache_miss_tokens', false)

  const totalTokens = promptTokens + completionTokens
  if (!Number.isSafeInteger(totalTokens)) {
    throw new Error('the total token count exceeds the safe integer range')
  }

  const { hit, miss } = splitPromptTokens(promptTokens, cacheHitTokens, cacheMissTokens)
  const { rates } = resolvePricing(input.model, input.pricing_period)

  const promptCny = (hit * rates.cacheHit + miss * rates.cacheMiss) / TOKENS_PER_MILLION
  const completionCny = (completionTokens * rates.output) / TOKENS_PER_MILLION
  const totalCny = promptCny + completionCny

  return {
    tokens: {
      prompt: promptTokens,
      completion: completionTokens,
      total: totalTokens,
    },
    cost_cny: {
      prompt: clean(promptCny),
      completion: clean(completionCny),
      total: clean(totalCny),
    },
    cost_rub: {
      prompt: clean(promptCny * cnyToRub),
      completion: clean(completionCny * cnyToRub),
      total: clean(totalCny * cnyToRub),
    },
    exchange_rate: {
      CNY_to_RUB: cnyToRub,
      source: '',
      updated_at: '',
    },
  }
}
