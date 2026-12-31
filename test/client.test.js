import test from 'node:test'
import assert from 'node:assert/strict'

import { buildAccountBalance } from '../lib/balance.js'
import { buildSessionCostView, initialSessionCostState } from '../lib/session-cost.js'

let definition
globalThis.window = {
  __ModuleLoader__: {
    load(value) { definition = value },
  },
}
await import('../client.js?client-test')

const RATE = {
  CNY_to_RUB: 12.4264,
  USD_to_RUB: 83.0028,
  source: 'Банк России, официальный курс на 2026-12-31 (https://www.cbr.ru/scripts/XML_daily.asp)',
  updated_at: '2026-12-31T12:00:00.000Z',
}
const CHECKED = Date.parse('2026-12-31T12:34:56.000Z')

function createView() {
  const state = {
    ...initialSessionCostState(),
    buckets: { 'deepseek-flash|peak': { hit: 0, miss: 1_000_000, output: 0 } },
    revision: 1,
  }
  const balance = buildAccountBalance({
    status: 'ready',
    value: [{ currency: 'CNY', balance: '15.09668704' }],
    bonusWallets: [{ currency: 'USD', balance: '0' }],
  }, RATE, CHECKED)
  return buildSessionCostView(state, RATE, balance)
}

function createHarness(open) {
  const dictionaries = {}
  const registered = {}
  let created = 0
  let stateCalls = 0

  const React = {
    Fragment: Symbol('Fragment'),
    createElement(type, props, ...children) {
      created++
      return { type, props: { ...(props ?? {}), children: children.flat(Infinity) } }
    },
    useCallback(fn) { return fn },
    useEffect() {},
    useId() { return ':r0:' },
    useRef(initial) { return { current: initial } },
    useState(initial) {
      const first = stateCalls++ === 0
      return [first && typeof initial === 'boolean' ? open : initial, () => {}]
    },
  }
  const ReactDOM = {
    createPortal(node) { return node },
  }

  globalThis.document = {
    createElement() { return { dataset: {}, remove() {} } },
    head: { appendChild() {} },
  }

  const locale = {
    register(ns, localeId, dict) {
      dictionaries[localeId] = dict
      return () => {}
    },
    bind() {
      return (key, params = {}) => translate(dictionaries.ru ?? {}, key, params)
    },
  }
  const ctx = {
    effect(factory) { factory() },
    locale,
    slots: {
      inject(_slot, callback) { callback() },
      register(options, component) {
        registered.options = options
        registered.component = component
        return () => {}
      },
    },
  }

  const plugin = definition.factory(id => id === 'react' ? React : ReactDOM)
  assert.deepEqual(plugin.inject, ['slots', 'locale'])
  plugin.apply(ctx)
  return { ...registered, dictionaries, createdCount: () => created }
}

function translate(dict, key, params) {
  const template = dict[key] ?? key
  return template.replace(/\{(\w+)\}/g, (_match, name) => String(params[name] ?? ''))
}

function walk(node, visit) {
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit)
    return
  }
  if (node === null || node === undefined || typeof node !== 'object') return
  visit(node)
  if (node.props && node.props.children !== undefined) walk(node.props.children, visit)
}

function textOf(node) {
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  return textOf(node.props?.children)
}

function clean(text) {
  return text.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim()
}

function render(element, dictionaries, localeId = 'ru') {
  const dict = dictionaries[localeId]
  const t = (key, params = {}) => translate(dict, key, params)
  return element.component({ useProjection: () => element.view, t })
}

test('client factory registers one composer-dock entry with both dictionaries and all locale keys', () => {
  const harness = createHarness(false)
  assert.equal(definition.id, '@local/deepseek-rub-cost')
  assert.deepEqual(harness.options, {
    name: 'conversation.composer.dock',
    id: 'deepseek-cost',
    order: 2,
    locale: 'deepseekRubCost',
  })
  assert.deepEqual(Object.keys(harness.dictionaries).sort(), ['en', 'ru'])
  assert.deepEqual(Object.keys(harness.dictionaries.en).sort(), Object.keys(harness.dictionaries.ru).sort())
})

test('the closed indicator shows separate spend and balance pills', () => {
  const harness = createHarness(false)
  harness.view = createView()
  const tree = render(harness, harness.dictionaries)
  const text = clean(textOf(tree))
  const buttons = []
  walk(tree, node => { if (node.type === 'button') buttons.push(node) })

  assert.match(text, /Расход ≈ 24,85 ₽/)
  assert.match(text, /Остаток ≈ 187,60 ₽/)
  assert.equal(buttons.length, 2)
  assert.equal(buttons[0].props['data-deepseek-rub-cost'], 'spend-pill')
  assert.equal(buttons[1].props['data-deepseek-rub-cost'], 'balance-pill')
  assert.match(buttons[1].props['aria-label'], /Остаток на аккаунте DeepSeek/)
  assert.equal(buttons.every(button => button.props['aria-haspopup'] === 'dialog'), true)
})

test('the open panel reconciles account balance and session spend with both CBR rates', () => {
  const harness = createHarness(true)
  harness.view = createView()
  const tree = render(harness, harness.dictionaries)
  const text = clean(textOf(tree))
  let dialog
  walk(tree, node => { if (node.props?.role === 'dialog') dialog = node })

  assert.ok(dialog)
  assert.equal(dialog.props.tabIndex, -1)
  assert.equal(dialog.props['aria-label'], 'Расход и баланс')
  let headerFigures
  walk(tree, node => { if (node.props?.className === 'dsrc-head-figures') headerFigures = node })
  const headerText = clean(textOf(headerFigures))
  assert.match(headerText, /Расход ≈ 24,85 ₽/)
  assert.match(headerText, /Остаток ≈ 187,60 ₽/)
  assert.match(text, /Аккаунт DeepSeek/)
  assert.match(text, /Остаток на аккаунте/)
  assert.match(text, /Пополняемый остаток/)
  assert.match(text, /Баланс проверен/)
  const checkedText = new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  }).format(new Date(CHECKED))
  assert.ok(text.includes(checkedText), `expected checked time ${checkedText}`)
  assert.match(text, /Эта сессия/)
  assert.match(text, /1 CNY = 12,4264 ₽/)
  assert.match(text, /1 USD = 83,0028 ₽/)
  assert.match(text, /Баланс аккаунта общий для всех сессий/)
  assert.match(text, /Источник курса: Банк России/)
})

test('English copy renders both pills and the reconciliation sections', () => {
  const harness = createHarness(true)
  harness.view = createView()
  const tree = render(harness, harness.dictionaries, 'en')
  const text = clean(textOf(tree))
  assert.match(text, /Spend ≈/)
  assert.match(text, /Balance ≈/)
  assert.match(text, /24\.85/)
  assert.match(text, /187\.60/)
  assert.match(text, /DeepSeek account/)
  assert.match(text, /This session/)
  assert.match(text, /USD rate/)
})

test('a stale balance keeps the last amount with a visible and accessible stale marker', () => {
  const harness = createHarness(false)
  const view = createView()
  harness.view = { ...view, balance: { ...view.balance, status: 'stale' } }
  const tree = render(harness, harness.dictionaries)
  const text = clean(textOf(tree))
  let balanceButton
  walk(tree, node => {
    if (node.type === 'button' && node.props['data-deepseek-rub-cost'] === 'balance-pill') balanceButton = node
  })

  assert.match(text, /Остаток ≈ 187,60 ₽\*/)
  assert.match(balanceButton.props['aria-label'], /последней успешной проверке/)
  assert.match(balanceButton.props['aria-label'], /последнее обновление не удалось/)

  const openHarness = createHarness(true)
  openHarness.view = harness.view
  const openText = clean(textOf(render(openHarness, openHarness.dictionaries)))
  assert.match(openText, /Последнее обновление не удалось; показан прежний остаток/)
  assert.match(openText, /Источник курса остатка: Банк России/)
})

test('balance status pills stay available and explain signed-out, failed, unavailable and loading states', () => {
  for (const [status, message, pillLabel] of [
    ['signed-out', /Войдите в DeepSeek, чтобы видеть остаток аккаунта/, /Остаток: войдите/],
    ['failed', /Не удалось получить баланс аккаунта/, /Остаток недоступен/],
    ['unavailable', /Сервис аккаунта DeepSeek недоступен/, /Остаток недоступен/],
    ['loading', /Баланс загружается/, /Остаток загружается/],
  ]) {
    const closed = createHarness(false)
    const view = createView()
    closed.view = {
      ...view,
      balance: { status, total_rub: null, recharge_rub: null, bonus_rub: null, wallets: [], updated_at: null, source: null },
    }
    const closedTree = render(closed, closed.dictionaries)
    const buttons = []
    walk(closedTree, node => { if (node.type === 'button') buttons.push(node) })
    assert.equal(buttons.length, 2, status)
    assert.equal(buttons[0].props['data-deepseek-rub-cost'], 'spend-pill')
    assert.equal(buttons[1].props['data-deepseek-rub-cost'], 'balance-pill')
    assert.match(clean(textOf(buttons[1])), pillLabel)

    const open = createHarness(true)
    open.view = closed.view
    assert.match(clean(textOf(render(open, open.dictionaries))), message)
  }
})

test('a missing balance snapshot still leaves the controls usable and explains the unavailable account state', () => {
  const harness = createHarness(true)
  const view = createView()
  harness.view = { ...view, balance: null }
  const text = clean(textOf(render(harness, harness.dictionaries)))
  assert.match(text, /Сервис аккаунта DeepSeek недоступен/)
})

test('an empty session with a ready balance shows the balance pill and an empty-spend explanation', () => {
  const view = createView()
  const noUsage = createHarness(false)
  noUsage.view = {
    ...view,
    has_usage: false,
    tokens: { prompt: 0, completion: 0, total: 0, hit: 0, miss: 0 },
    cost_cny: 0,
    cost_rub: 0,
    models: [],
    unpriced: { models: [], tokens: { prompt: 0, completion: 0, total: 0 } },
  }
  const buttons = []
  const closedTree = render(noUsage, noUsage.dictionaries)
  walk(closedTree, node => { if (node.type === 'button') buttons.push(node) })
  assert.equal(buttons.length, 1)
  assert.equal(buttons[0].props['data-deepseek-rub-cost'], 'balance-pill')
  assert.match(clean(textOf(buttons[0])), /Остаток ≈ 187,60 ₽/)

  const open = createHarness(true)
  open.view = noUsage.view
  const tree = render(open, open.dictionaries)
  const text = clean(textOf(tree))
  assert.match(text, /Остаток на аккаунте/)
  assert.match(text, /Оплачиваемого расхода в этой сессии пока нет/)
  let headerFigures
  walk(tree, node => { if (node.props?.className === 'dsrc-head-figures') headerFigures = node })
  assert.match(clean(textOf(headerFigures)), /Остаток ≈ 187,60 ₽/)
  assert.doesNotMatch(clean(textOf(headerFigures)), /Расход/)
})

test('the component renders nothing until the session projection arrives', () => {
  const harness = createHarness(false)
  harness.view = undefined
  assert.equal(render(harness, harness.dictionaries), null)
})
