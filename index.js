/**
 * DSH Host plugin: token_cost_rub.
 *
 * The plugin exports named values only. A default export would make the
 * Loader unwrap the module and drop the tools injection metadata.
 */

import { createCnyRubRateProvider } from './lib/cbr.js'
import {
  calculateCost,
  MODEL_NAMES,
  MODEL_PRICING,
  PRICING_AS_OF,
  PRICING_PERIODS,
} from './lib/pricing.js'
import { createSessionCostProjection } from './lib/session-cost.js'

export const name = 'deepseek-rub-cost'
export const inject = ['tools', 'sessionProjections']

/** How often the Host checks whether the six-hour rate cache needs refresh. */
const RATE_REFRESH_POLL_MS = 5 * 60 * 1000

const COST_OBJECT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['prompt', 'completion', 'total'],
  properties: {
    prompt: { type: 'number' },
    completion: { type: 'number' },
    total: { type: 'number' },
  },
}

/** Raw JSON Schema in the DSH tools subset. */
export const OUTPUT_SCHEMA = Object.freeze({
  type: 'object',
  additionalProperties: false,
  required: ['tokens', 'cost_cny', 'cost_rub', 'exchange_rate'],
  properties: {
    tokens: {
      type: 'object',
      additionalProperties: false,
      required: ['prompt', 'completion', 'total'],
      properties: {
        prompt: { type: 'integer' },
        completion: { type: 'integer' },
        total: { type: 'integer' },
      },
    },
    cost_cny: COST_OBJECT_SCHEMA,
    cost_rub: COST_OBJECT_SCHEMA,
    exchange_rate: {
      type: 'object',
      additionalProperties: false,
      required: ['CNY_to_RUB', 'source', 'updated_at'],
      properties: {
        CNY_to_RUB: { type: 'number' },
        source: { type: 'string' },
        updated_at: { type: 'string' },
      },
    },
  },
})

export const INPUT_SCHEMA = Object.freeze({
  type: 'object',
  additionalProperties: false,
  required: ['prompt_tokens', 'completion_tokens', 'model'],
  properties: {
    prompt_tokens: {
      type: 'integer',
      description: 'Input tokens for the request, including cached and uncached prompt tokens.',
    },
    completion_tokens: {
      type: 'integer',
      description: 'Output tokens for the request.',
    },
    model: {
      type: 'string',
      enum: MODEL_NAMES,
      description:
        'Official API model name. deepseek-flash and deepseek-v4-pro are current; '
        + 'deepseek-chat and deepseek-reasoner were retired on 2026-07-24 and use the last published tariff.',
    },
    prompt_cache_hit_tokens: {
      type: 'integer',
      description:
        'Prompt tokens served from cache. If prompt_cache_miss_tokens is omitted, it is derived as '
        + 'prompt_tokens minus this value.',
    },
    prompt_cache_miss_tokens: {
      type: 'integer',
      description:
        'Prompt tokens not served from cache. If prompt_cache_hit_tokens is omitted, it is derived as '
        + 'prompt_tokens minus this value. If neither is supplied, all prompt tokens are cache misses.',
    },
    pricing_period: {
      type: 'string',
      enum: PRICING_PERIODS,
      default: 'off_peak',
      description:
        'Current models only: off_peak (default) or peak. Peak is Monday-Friday 09:00-12:00 and '
        + '14:00-18:00 Beijing time, excluding Chinese public holidays; all other times are off_peak. '
        + 'The plugin does not detect the period automatically: pass peak for usage in a peak window. '
        + 'Legacy models ignore this field.',
    },
  },
})

const DESCRIPTION =
  'Calculate the cost of DeepSeek token usage in CNY and RUB. Fetches the official Bank of Russia '
  + 'CNY→RUB rate when needed (cached up to 6 hours; stale cache only as a marked fallback on a failed refresh). '
  + 'Current CNY tariffs per 1M tokens: deepseek-flash off_peak (cache hit 0.02, cache miss 1, output 4) '
  + 'and peak (0.04, 2, 8); deepseek-v4-pro off_peak (0.15, 4.5, 13.5) and peak (0.3, 9, 27). '
  + `Tariffs checked ${PRICING_AS_OF}. 'off_peak' is the default when pricing_period is omitted. `
  + 'Peak windows are Monday-Friday 09:00-12:00 and 14:00-18:00 Beijing time, excluding Chinese public '
  + 'holidays; all other times are off_peak. The plugin does not detect the period automatically: pass '
  + 'pricing_period="peak" for usage in a peak window. '
  + 'deepseek-chat and deepseek-reasoner are retired legacy names (2026-07-24) priced only for historical '
  + 'estimates at their last published tariff (cache hit 0.02, cache miss 1, output 2). '
  + 'If cache hit/miss counts are omitted, all prompt tokens are charged as cache misses. '
  + 'Costs are estimates and do not replace the official DeepSeek bill.'

function addRenderedNotes(content, args) {
  const selected = MODEL_NAMES.includes(args.model) ? args.model : undefined
  const notes = []

  if (selected && MODEL_PRICING[selected].status === 'legacy') {
    notes.push(
      'Примечание: это историческая оценка по последнему опубликованному тарифу. '
      + 'Модель выведена из DeepSeek API 24.07.2026; эти имена не являются действующими.',
    )
  } else if (selected && MODEL_PRICING[selected].status === 'current' && args.pricing_period === undefined) {
    notes.push(
      'Примечание: использован тариф off-peak. Пиковые окна — понедельник–пятница 09:00–12:00 и '
      + '14:00–18:00 по Пекину, кроме праздников Китая. Период не определяется автоматически: '
      + 'для пикового времени укажите pricing_period="peak".',
    )
  }

  if (args.prompt_cache_hit_tokens === undefined && args.prompt_cache_miss_tokens === undefined) {
    notes.push(
      'Примечание: разбивка кэша не передана, поэтому все входные токены учтены как cache miss.',
    )
  } else if (args.prompt_cache_hit_tokens === undefined || args.prompt_cache_miss_tokens === undefined) {
    notes.push(
      'Примечание: одно из значений кэша не передано и вычислено из prompt_tokens.',
    )
  }

  for (const text of notes) {
    content.push({ type: 'text', text })
  }
  return content
}

/**
 * Build the tool definition. Exported separately so tests can exercise the
 * model-facing contract without mounting a DSH profile.
 *
 * @param {(signal?: AbortSignal) => Promise<{ CNY_to_RUB: number, source: string, updated_at: string }>} getRate
 */
export function createCostTool(getRate = createCnyRubRateProvider()) {
  return {
    name: 'token_cost_rub',
    description: DESCRIPTION,
    parameters: INPUT_SCHEMA,
    host: 'independent',
    output: {
      schema: OUTPUT_SCHEMA,
      render(args, value) {
        return addRenderedNotes([{ type: 'text', text: JSON.stringify(value, null, 2) }], args)
      },
    },
    isConcurrencySafe(args) {
      return typeof args?.model === 'string'
    },
    async execute(args, exec) {
      const rate = await getRate(exec?.signal)
      const value = calculateCost(args, rate.CNY_to_RUB)
      value.exchange_rate = {
        CNY_to_RUB: rate.CNY_to_RUB,
        source: rate.source,
        updated_at: rate.updated_at,
      }
      return value
    },
  }
}

/**
 * Register the tool and the Session cost projection.
 *
 * The initial rate fetch is awaited so the first projection view can price
 * usage in rubles; a failure doesn't prevent the tool or projection from
 * registering. The five-minute poll reuses the provider's six-hour cache and
 * retries sooner when the initial fetch failed.
 *
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {(signal?: AbortSignal) => Promise<{ CNY_to_RUB: number, source: string, updated_at: string }>} [getRawRate]
 */
export async function installCostPlugin(ctx, getRawRate = createCnyRubRateProvider({ timeoutMs: 3_000 })) {
  let latestRate = null

  const getRate = async (signal) => {
    try {
      const rate = await getRawRate(signal)
      latestRate = rate
      return rate
    } catch (error) {
      // The provider throws only when neither a fresh nor a stale (<=72h) quote
      // exists. Do not leave the UI showing that expired quote as current; an
      // abort of a tool call, however, must not discard a usable rate.
      if (!signal?.aborted) latestRate = null
      throw error
    }
  }

  try {
    await getRate()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.warn(`[${name}] initial CNY→RUB rate unavailable; the UI will show the rate as loading: ${message}`)
  }

  const timer = setInterval(() => {
    void getRate().catch(() => {})
  }, RATE_REFRESH_POLL_MS)
  timer.unref?.()
  ctx.effect(() => () => clearInterval(timer))

  ctx.effect(() => ctx.tools.register(createCostTool(getRate)))
  await ctx.sessionProjections.register(createSessionCostProjection({ getRate: () => latestRate }))
}

/**
 * DSH Host entry point. The registrations are owned by this plugin's fiber
 * and effects, so they are removed when the plugin unloads.
 */
export function apply(ctx) {
  return installCostPlugin(ctx)
}
