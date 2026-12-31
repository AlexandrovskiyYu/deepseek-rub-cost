import test from 'node:test'
import assert from 'node:assert/strict'

import {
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

test('installCostPlugin registers the tool, the projection and effect-owned cleanup', async () => {
  let disposed = false
  let projectionRegistered
  let registered
  const disposers = []
  const ctx = {
    effect(factory) {
      const result = factory()
      if (typeof result === 'function') disposers.push(result)
      return result
    },
    tools: {
      register(tool) {
        registered = tool
        return () => {
          disposed = true
        }
      },
    },
    sessionProjections: {
      async register(definition) {
        projectionRegistered = definition
        return { dispose: async () => {} }
      },
    },
  }

  await installCostPlugin(ctx, async () => RATE)
  assert.equal(registered.name, 'token_cost_rub')
  assert.equal(registered.host, 'independent')
  assert.equal(typeof registered.execute, 'function')
  assert.equal(projectionRegistered.key, 'deepseekRubCost')
  assert.equal(projectionRegistered.wire.summary, false)
  assert.equal(disposed, false)
  for (const dispose of disposers) dispose()
  assert.equal(disposed, true)
})
