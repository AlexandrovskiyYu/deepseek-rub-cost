import { createCostTool } from '../index.js'

const tool = createCostTool()
const args = {
  prompt_tokens: 1_000_000,
  completion_tokens: 500_000,
  prompt_cache_hit_tokens: 600_000,
  prompt_cache_miss_tokens: 400_000,
  model: 'deepseek-flash',
  pricing_period: 'off_peak',
}

const value = await tool.execute(args, { signal: AbortSignal.timeout(15_000) })
const rendered = tool.output.render(args, value)
console.log(rendered[0].text)
for (const block of rendered.slice(1)) console.log(`\n${block.text}`)
