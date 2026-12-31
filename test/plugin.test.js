import test from 'node:test'
import assert from 'node:assert/strict'

import {
  createAccountBalanceTool,
  createCostTool,
  inject,
  INPUT_SCHEMA,
  installCostPlugin,
  name,
  OUTPUT_SCHEMA,
} from '../index.js'

const RATE = {
  CNY_to_RUB: 12.4264,
  source: 'Банк России, официальный курс на 2026-12-31 (https://www.cbr.ru/scripts/XML_daily.asp)',
  updated_at: '2026-12-31T08:00:00.000Z',
}

function fakeTool() {
  return createCostTool(async () => RATE)
}

test('plugin exports the named Host API and injects tools', async () => {
  assert.equal(name, 'deepseek-rub-cost')
  assert.deepEqual(inject, ['tools', 'sessionProjections'])
  const plugin = await import('../index.js')
  assert.equal(typeof plugin.apply, 'function')
  assert.equal('default' in plugin, false)
})

test('tool executes with an injected rate and returns the required JSON value', async () => {
  const tool = fakeTool()
  const args = {
    prompt_tokens: 1_000_000,
    completion_tokens: 500_000,
    prompt_cache_hit_tokens: 600_000,
    prompt_cache_miss_tokens: 400_000,
    model: 'deepseek-chat',
  }
  const result = await tool.execute(args, { signal: new AbortController().signal })

  assert.ok(result.cost_cny.prompt > 0)
  assert.equal(result.exchange_rate.CNY_to_RUB, RATE.CNY_to_RUB)
  assert.equal(result.exchange_rate.source, RATE.source)
  assert.equal(result.exchange_rate.updated_at, RATE.updated_at)
  assert.ok(result.cost_rub.total > result.cost_cny.total)
})

test('current-model results use the selected pricing period and default to off-peak', async () => {
  const tool = fakeTool()
  const base = { prompt_tokens: 1_000_000, completion_tokens: 1_000_000, model: 'deepseek-v4-pro' }
  const offPeak = await tool.execute(base, {})
  const peak = await tool.execute({ ...base, pricing_period: 'peak' }, {})

  assert.deepEqual(offPeak.cost_cny, { prompt: 4.5, completion: 13.5, total: 18 })
  assert.deepEqual(peak.cost_cny, { prompt: 9, completion: 27, total: 36 })
})

test('rendering keeps machine-readable JSON first and adds a legacy warning', async () => {
  const tool = fakeTool()
  const args = {
    prompt_tokens: 1000,
    completion_tokens: 100,
    prompt_cache_hit_tokens: 600,
    prompt_cache_miss_tokens: 400,
    model: 'deepseek-chat',
  }
  const value = await tool.execute(args, {})
  const content = tool.output.render(args, value)

  assert.equal(content.length, 2)
  assert.equal(content[0].type, 'text')
  assert.deepEqual(JSON.parse(content[0].text), value)
  assert.match(content[1].text, /историческая оценка/)
  assert.match(content[1].text, /24\.07\.2026/)
})

test('rendering warns about the default off-peak tier for current models', async () => {
  const tool = fakeTool()
  const args = {
    prompt_tokens: 1000,
    completion_tokens: 100,
    prompt_cache_hit_tokens: 600,
    prompt_cache_miss_tokens: 400,
    model: 'deepseek-flash',
  }
  const value = await tool.execute(args, {})
  const content = tool.output.render(args, value)

  assert.equal(content.length, 2)
  assert.match(content[1].text, /off-peak/)
  assert.match(content[1].text, /pricing_period="peak"/)
  assert.match(content[1].text, /09:00–12:00/)
  assert.match(content[1].text, /не определяется автоматически/)

  const peakArgs = { ...args, pricing_period: 'peak' }
  const peakValue = await tool.execute(peakArgs, {})
  assert.equal(tool.output.render(peakArgs, peakValue).length, 1)
})

test('the rendered result discloses omitted or partially supplied cache counts', async () => {
  const tool = fakeTool()
  const base = { prompt_tokens: 1000, completion_tokens: 100, model: 'deepseek-flash' }

  const omittedContent = tool.output.render(base, await tool.execute(base, {}))
  assert.equal(omittedContent.length, 3)
  assert.match(omittedContent[1].text, /off-peak/)
  assert.match(omittedContent[2].text, /все входные токены учтены как cache miss/)

  const oneSided = { ...base, prompt_cache_hit_tokens: 600 }
  const oneSidedContent = tool.output.render(oneSided, await tool.execute(oneSided, {}))
  assert.equal(oneSidedContent.length, 3)
  assert.match(oneSidedContent[2].text, /вычислено из prompt_tokens/)

  const explicit = {
    ...base,
    prompt_cache_hit_tokens: 600,
    prompt_cache_miss_tokens: 400,
    pricing_period: 'peak',
  }
  assert.equal(tool.output.render(explicit, await tool.execute(explicit, {})).length, 1)
})

test('the model-facing contract explains peak hours and the lack of automatic detection', () => {
  const tool = fakeTool()
  assert.match(tool.description, /09:00-12:00 and 14:00-18:00 Beijing time/)
  assert.match(tool.description, /does not detect the period automatically/)
  assert.match(tool.parameters.properties.pricing_period.description, /Monday-Friday/)
  assert.match(tool.parameters.properties.pricing_period.description, /does not detect the period automatically/)
})

test('the async getter receives the execution abort signal', async () => {
  const controller = new AbortController()
  let received
  const tool = createCostTool(async (signal) => {
    received = signal
    return RATE
  })
  await tool.execute(
    { prompt_tokens: 1, completion_tokens: 1, model: 'deepseek-chat' },
    { signal: controller.signal },
  )
  assert.equal(received, controller.signal)
})

test('input and output schemas use raw JSON Schema required arrays and known types', () => {
  assert.equal(INPUT_SCHEMA.type, 'object')
  assert.equal(INPUT_SCHEMA.additionalProperties, false)
  assert.deepEqual(INPUT_SCHEMA.required, ['prompt_tokens', 'completion_tokens', 'model'])
  assert.deepEqual(OUTPUT_SCHEMA.required, ['tokens', 'cost_cny', 'cost_rub', 'exchange_rate'])
  assert.deepEqual(INPUT_SCHEMA.properties.model.enum, [
    'deepseek-flash',
    'deepseek-v4-pro',
    'deepseek-chat',
    'deepseek-reasoner',
  ])
  assert.deepEqual(INPUT_SCHEMA.properties.pricing_period.enum, ['off_peak', 'peak'])
  assert.equal(INPUT_SCHEMA.properties.prompt_tokens.required, undefined)
  assert.equal(OUTPUT_SCHEMA.properties.cost_cny.properties.prompt.required, undefined)
  assert.deepEqual(OUTPUT_SCHEMA.properties.cost_cny.required, ['prompt', 'completion', 'total'])
})

test('the account balance tool returns the refreshed balance, session spend and CBR rates', async () => {
  const balance = {
    status: 'ready',
    total_rub: 1242.64,
    recharge_rub: 1242.64,
    bonus_rub: 0,
    wallets: [{ kind: 'recharge', currency: 'CNY', balance: 100, balance_rub: 1242.64, priced: true }],
    updated_at: '2026-12-31T18:00:00.000Z',
    source: RATE.source,
  }
  let refreshed = 0
  const tool = createAccountBalanceTool({
    refreshBalance: async () => { refreshed++; return balance },
    getRateSnapshot: () => ({ ...RATE, USD_to_RUB: 83.0028 }),
    getSessionView: () => ({
      cost_rub: 50,
      cost_cny: 4,
      tokens: { prompt: 1000, completion: 100, total: 1100, hit: 600, miss: 400 },
      unpriced: {
        models: ['future-model'],
        tokens: { prompt: 500, completion: 0, total: 500 },
      },
    }),
  })

  assert.equal(tool.name, 'deepseek_account_balance')
  assert.deepEqual(tool.parameters, { type: 'object', additionalProperties: false, properties: {} })
  const result = await tool.execute({}, { agent: { session: {} } })
  assert.equal(refreshed, 1)
  assert.match(result.checked_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  assert.deepEqual(result.account_balance, balance)
  assert.deepEqual(result.session_spend, {
    spent_rub: 50,
    spent_cny: 4,
    tokens: { prompt: 1000, completion: 100, total: 1100, hit: 600, miss: 400 },
    partial: true,
    unpriced: {
      models: ['future-model'],
      tokens: { prompt: 500, completion: 0, total: 500 },
    },
  })
  assert.equal(result.exchange_rate.CNY_to_RUB, RATE.CNY_to_RUB)
  assert.equal(result.exchange_rate.USD_to_RUB, 83.0028)
  assert.match(JSON.parse(tool.output.render({}, result)[0].text).account_balance.status, /ready/)

  const withoutSession = await tool.execute({}, {})
  assert.equal(withoutSession.session_spend, null)
  assert.equal(refreshed, 2)
})

test('the account balance tool reports missing rates without inventing an exchange rate', async () => {
  const tool = createAccountBalanceTool({
    refreshBalance: async () => ({ status: 'signed-out', total_rub: null, wallets: [] }),
    getRateSnapshot: () => null,
    getSessionView: () => null,
  })
  const result = await tool.execute({}, {})
  assert.equal(result.account_balance.status, 'signed-out')
  assert.equal(result.exchange_rate, null)
  assert.equal(result.session_spend, null)
})

test('installCostPlugin registers both tools, the projection, balance refresh and cleanup', async () => {
  let disposed = 0
  let projectionRegistered
  let sessionListener
  const registered = []
  const disposers = []
  const account = {
    async getBalance() {
      return {
        status: 'ready',
        value: [{ currency: 'CNY', balance: '100' }],
        bonusWallets: [],
      }
    },
  }
  const ctx = {
    effect(factory) {
      const result = factory()
      if (typeof result === 'function') disposers.push(result)
      return result
    },
    tools: {
      register(tool) {
        registered.push(tool)
        return () => {
          disposed++
        }
      },
    },
    sessionProjections: {
      async register(definition) {
        projectionRegistered = definition
        return { dispose: async () => {} }
      },
    },
    get(name) {
      return name === 'deepseekAccount' ? account : undefined
    },
    on(eventName, listener) {
      if (eventName === 'session/event') sessionListener = listener
      return () => {}
    },
  }

  await installCostPlugin(ctx, async () => ({ ...RATE, USD_to_RUB: 83.0028 }))
  assert.deepEqual(registered.map(tool => tool.name), ['token_cost_rub', 'deepseek_account_balance'])
  for (const tool of registered) {
    assert.equal(tool.host, 'independent')
    assert.equal(typeof tool.execute, 'function')
  }
  assert.equal(projectionRegistered.key, 'deepseekRubCost')
  assert.equal(projectionRegistered.wire.summary, false)
  assert.equal(typeof sessionListener, 'function')
  const initialView = projectionRegistered.wire.view(projectionRegistered.init())
  assert.equal(initialView.balance.status, 'ready')
  assert.ok(Math.abs(initialView.balance.total_rub - 100 * RATE.CNY_to_RUB) < 1e-9)
  assert.equal(initialView.exchange_rate.USD_to_RUB, 83.0028)
  assert.equal(disposed, 0)
  for (const dispose of disposers) dispose()
  assert.equal(disposed, 2)
})
