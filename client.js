window.__ModuleLoader__.load({
  id: '@local/deepseek-rub-cost',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement
    const { Fragment, useCallback, useEffect, useId, useRef, useState } = React

    const NS = 'deepseekRubCost'

    const EN = {
      'cost.locale': 'en-US',
      'cost.numberLocale': 'en-US',
      'cost.pill': 'Spend {amount}',
      'cost.pillAria': 'Session spend {amount}. Open the cost breakdown.',
      'cost.pillPartial': 'Spend {amount}*',
      'cost.pillAriaPartial': 'Session spend {amount} for priced models; some usage is not priced. Open the cost breakdown.',
      'cost.title': 'Session cost',
      'cost.estimate': 'Estimate at current DeepSeek tariffs and the Bank of Russia rate.',
      'cost.rateUnavailable': 'rate unavailable',
      'cost.notPriced': 'not priced',
      'cost.rate': 'CBR rate',
      'cost.rateSource': 'Rate source',
      'cost.tariffsAsOf': 'Tariffs as of',
      'cost.breakdown': 'By model and tariff',
      'cost.tokens': 'Tokens',
      'cost.prompt': 'Input',
      'cost.completion': 'Output',
      'cost.cacheHit': 'Cache hit',
      'cost.cacheMiss': 'Cache miss',
      'cost.costCny': 'Cost, CNY',
      'cost.model': 'Model',
      'cost.peak': 'peak',
      'cost.offPeak': 'off-peak',
      'cost.standard': 'standard',
      'cost.historical': 'historical',
      'cost.unpricedSummary': 'Some usage is not priced: {tokens} tokens ({models}).',
      'cost.footnote': 'Peak windows: Mon-Fri 09:00-12:00 and 14:00-18:00 Beijing time, excluding Chinese public holidays. Older sessions are repriced at current tariffs.',
      'cost.million': 'M',
      'cost.thousand': 'K',
      'cost.noPricing': 'Token usage is present, but none of its models are in the DeepSeek tariff catalog.',
      'cost.rateLoading': 'The Bank of Russia rate is not loaded yet; CNY costs are still shown.',
      'cost.allGood': 'The total is a RUB estimate; the panel below shows the underlying tokens, tariffs and rate.',
      'cost.open': 'Open the cost breakdown',
    }

    const RU = {
      'cost.locale': 'ru-RU',
      'cost.numberLocale': 'ru-RU',
      'cost.pill': 'Расход {amount}',
      'cost.pillAria': 'Расход сессии {amount}. Открыть расшифровку стоимости.',
      'cost.pillPartial': 'Расход {amount}*',
      'cost.pillAriaPartial': 'Расход сессии {amount} по оценённым моделям; часть расхода не оценена. Открыть расшифровку стоимости.',
      'cost.title': 'Стоимость сессии',
      'cost.estimate': 'Оценка по текущим тарифам DeepSeek и курсу Банка России.',
      'cost.rateUnavailable': 'курс недоступен',
      'cost.notPriced': 'не оценён',
      'cost.rate': 'Курс ЦБ',
      'cost.rateSource': 'Источник курса',
      'cost.tariffsAsOf': 'Тарифы на',
      'cost.breakdown': 'По моделям и тарифам',
      'cost.tokens': 'Токены',
      'cost.prompt': 'Вход',
      'cost.completion': 'Выход',
      'cost.cacheHit': 'Из кэша',
      'cost.cacheMiss': 'Без кэша',
      'cost.costCny': 'Стоимость, CNY',
      'cost.model': 'Модель',
      'cost.peak': 'пиковый',
      'cost.offPeak': 'льготный',
      'cost.standard': 'стандартный',
      'cost.historical': 'исторический',
      'cost.unpricedSummary': 'Часть расхода не оценена: {tokens} ток. ({models}).',
      'cost.footnote': 'Пиковые окна: Пн–Пт 09:00–12:00 и 14:00–18:00 по Пекину, кроме праздников Китая. Старые сессии пересчитываются по текущим тарифам.',
      'cost.million': 'млн',
      'cost.thousand': 'тыс.',
      'cost.noPricing': 'Токены израсходованы, но ни одна из моделей не входит в каталог тарифов DeepSeek.',
      'cost.rateLoading': 'Курс Банка России ещё не загружен; стоимость в юанях уже показана.',
      'cost.allGood': 'Итог — оценка в рублях; ниже видны токены, тарифы и курс, по которым она получена.',
      'cost.open': 'Открыть расшифровку стоимости',
    }

    const CSS = `
.dsrc-anchor {
  display: inline-flex;
  min-width: 0;
  font-size: calc(var(--dsh-content-font-size-secondary, 13px) - 1px);
  line-height: calc(20px + var(--dsh-content-font-delta-secondary, 0px));
}
.dsrc-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  box-sizing: border-box;
  max-width: 100%;
  padding: 1px 8px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-variant-numeric: tabular-nums;
  line-height: inherit;
  white-space: nowrap;
  cursor: pointer;
}
.dsrc-pill:hover,
.dsrc-pill[aria-expanded='true'] {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
.dsrc-pill:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsrc-pill svg {
  width: 14px;
  height: 14px;
  flex: none;
}
.dsrc-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dsrc-panel {
  position: fixed;
  z-index: 1100;
  box-sizing: border-box;
  width: max-content;
  min-width: min(320px, calc(100vw - 24px));
  max-width: min(460px, calc(100vw - 24px));
  max-height: calc(100dvh - 12px - max(12px, var(--dsh-frame-overlay-top, 12px)));
  overflow-x: hidden;
  overflow-y: auto;
  padding: 16px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-lg, 14px);
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  cursor: default;
  position-area: none;
  top: max(12px, var(--dsh-frame-overlay-top, 12px));
  bottom: calc(anchor(top) + 8px);
  left: anchor(left);
  right: 12px;
  position-try-fallbacks: --dsrc-window, --dsrc-opposite, --dsrc-wide-opposite, --dsrc-tall, --dsrc-viewport;
  align-self: end;
  justify-self: start;
  height: fit-content;
  min-height: 0;
  margin: 0;
}
.dsrc-panel:focus {
  outline: none;
}
.dsrc-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 16px;
  margin-bottom: 8px;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsrc-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.dsrc-title svg {
  width: 14px;
  height: 14px;
  flex: none;
}
.dsrc-total {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.dsrc-rule {
  margin-bottom: 10px;
  border-top: 0.5px solid var(--dsw-alias-border-l2);
}
.dsrc-sub {
  margin: 0 0 10px;
  color: var(--dsw-alias-label-secondary);
}
.dsrc-grid {
  display: grid;
  grid-template-columns: minmax(86px, auto) minmax(0, 1fr);
  gap: 5px 16px;
  margin: 0;
}
.dsrc-grid dt,
.dsrc-grid dd {
  min-width: 0;
  margin: 0;
}
.dsrc-grid dt {
  color: var(--dsw-alias-label-secondary);
}
.dsrc-grid dd {
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.dsrc-section {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 0.5px solid var(--dsw-alias-border-l1);
}
.dsrc-section-title {
  margin-bottom: 8px;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsrc-model {
  padding: 9px 0;
  border-top: 1px solid var(--dsw-alias-border-l1);
}
.dsrc-model:first-of-type {
  border-top: none;
  padding-top: 0;
}
.dsrc-model-head,
.dsrc-model-money {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 10px;
}
.dsrc-model-name {
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
  overflow-wrap: anywhere;
}
.dsrc-chip {
  padding: 0 6px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 999px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 17px;
  white-space: nowrap;
}
.dsrc-model-money {
  margin-top: 3px;
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums;
}
.dsrc-model-cny {
  color: var(--dsw-alias-label-secondary);
}
.dsrc-model-meta {
  margin-top: 3px;
  color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.dsrc-note {
  margin: 10px 0 0;
  color: var(--dsw-alias-state-warn-primary);
}
.dsrc-foot {
  margin: 12px 0 0;
  padding-top: 10px;
  border-top: 0.5px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary);
}
.dsrc-source {
  margin: 6px 0 0;
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
@position-try --dsrc-window {
  position-area: none;
  top: max(12px, var(--dsh-frame-overlay-top, 12px));
  bottom: calc(anchor(top) + 8px);
  left: 12px;
  right: 12px;
  margin: 0;
  align-self: safe end;
  justify-self: safe end;
}
@position-try --dsrc-opposite {
  top: calc(anchor(bottom) + 8px);
  bottom: 12px;
  align-self: start;
}
@position-try --dsrc-wide-opposite {
  top: calc(anchor(bottom) + 8px);
  bottom: 12px;
  left: 12px;
  right: 12px;
  align-self: start;
  justify-self: safe end;
}
@position-try --dsrc-tall {
  position-area: none;
  top: max(12px, var(--dsh-frame-overlay-top, 12px));
  bottom: 12px;
  left: anchor(left);
  right: 12px;
  margin: 0;
  align-self: safe start;
  justify-self: start;
}
@position-try --dsrc-viewport {
  position-area: none;
  inset: max(12px, var(--dsh-frame-overlay-top, 12px)) 12px 12px;
  margin: 0;
  align-self: safe start;
  justify-self: safe end;
}
`

    const ICON = h(
      'svg',
      {
        viewBox: '0 0 16 16',
        width: 14,
        height: 14,
        'aria-hidden': 'true',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.35,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
      h('circle', { cx: 8, cy: 8, r: 6.2 }),
      h('path', { d: 'M6.4 4.7v6.6M6.4 5.1h1.8a1.75 1.75 0 0 1 0 3.5H6.4M5.3 9.9h3.8' }),
    )

    function money(t, currency, value, maxDigits) {
      if (!Number.isFinite(value)) return '—'
      const digits = value > 0 && value < 1 ? maxDigits : 2
      return new Intl.NumberFormat(t('cost.numberLocale'), {
        style: 'currency',
        currency,
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(value)
    }

    function formatRub(t, value) {
      return money(t, 'RUB', value, 4)
    }

    function formatCny(t, value) {
      return money(t, 'CNY', value, 5)
    }

    function exactRate(t, value) {
      return new Intl.NumberFormat(t('cost.numberLocale'), {
        minimumFractionDigits: 4,
        maximumFractionDigits: 4,
      }).format(value)
    }

    function formatTokens(t, value) {
      const locale = t('cost.numberLocale')
      if (value >= 1_000_000) {
        return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value / 1_000_000)} ${t('cost.million')}`
      }
      if (value >= 10_000) {
        return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value / 1_000)} ${t('cost.thousand')}`
      }
      return new Intl.NumberFormat(locale).format(value)
    }

    function tierLabel(t, group) {
      if (group.status === 'legacy') return t('cost.historical')
      if (group.tier === 'peak') return t('cost.peak')
      if (group.tier === 'off_peak') return t('cost.offPeak')
      return t('cost.standard')
    }

    function makeCostPill(fallbackT) {
      return function CostPill({ useProjection, t }) {
        const tr = typeof t === 'function' ? t : fallbackT
        const view = useProjection('deepseekRubCost')
        const [open, setOpen] = useState(false)
        const rootRef = useRef(null)
        const buttonRef = useRef(null)
        const panelRef = useRef(null)
        const instanceId = useId().replace(/[^\w-]/g, '')
        const anchorName = `--dsrc-${instanceId}`
        const panelId = `dsrc-panel-${instanceId}`

        const close = useCallback(() => { setOpen(false) }, [])

        useEffect(() => {
          if (!open) return undefined
          const onKeyDown = (event) => {
            if (event.key === 'Escape') {
              setOpen(false)
              buttonRef.current?.focus()
            }
          }
          const onPointerDown = (event) => {
            const target = event.target
            if (!(target instanceof Node)) return
            if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return
            setOpen(false)
          }
          document.addEventListener('keydown', onKeyDown)
          document.addEventListener('pointerdown', onPointerDown, true)
          return () => {
            document.removeEventListener('keydown', onKeyDown)
            document.removeEventListener('pointerdown', onPointerDown, true)
          }
        }, [open])

        const hasUsage = view !== undefined && view !== null && view.has_usage === true
        useEffect(() => {
          if (open && !hasUsage) setOpen(false)
        }, [open, hasUsage])
        useEffect(() => {
          if (open) panelRef.current?.focus()
        }, [open])

        if (!hasUsage) return null

        const models = Array.isArray(view.models) ? view.models : []
        const unpriced = view.unpriced ?? { models: [], tokens: { total: 0 } }
        const exchange = view.exchange_rate
        const priced = models.length > 0
        const partial = priced && unpriced.tokens.total > 0
        const amount = !priced && unpriced.tokens.total > 0
          ? tr('cost.notPriced')
          : view.cost_rub !== null && view.cost_rub !== undefined
            ? `≈ ${formatRub(tr, view.cost_rub)}`
            : tr('cost.rateUnavailable')
        const displayAmount = partial ? `${amount}*` : amount
        const pillLabel = tr(partial ? 'cost.pillPartial' : 'cost.pill', { amount })
        const ariaLabel = tr(partial ? 'cost.pillAriaPartial' : 'cost.pillAria', { amount })
        const rateText = exchange === null || exchange === undefined
          ? tr('cost.rateUnavailable')
          : `1 CNY = ${exactRate(tr, exchange.CNY_to_RUB)} ₽`

        const rows = [
          [tr('cost.tokens'), formatTokens(tr, view.tokens.total)],
          [tr('cost.prompt'), formatTokens(tr, view.tokens.prompt)],
          [tr('cost.cacheHit'), formatTokens(tr, view.tokens.hit)],
          [tr('cost.cacheMiss'), formatTokens(tr, view.tokens.miss)],
          [tr('cost.completion'), formatTokens(tr, view.tokens.completion)],
          [tr('cost.costCny'), formatCny(tr, view.cost_cny)],
          [tr('cost.rate'), rateText],
        ]

        return h(
          Fragment,
          null,
          h(
            'span',
            {
              ref: rootRef,
              className: 'dsrc-anchor',
              style: { anchorName },
              'data-deepseek-rub-cost': 'pill',
            },
            h(
              'button',
              {
                ref: buttonRef,
                type: 'button',
                className: 'dsrc-pill',
                'aria-label': ariaLabel,
                'aria-haspopup': 'dialog',
                'aria-expanded': open,
                'aria-controls': open ? panelId : undefined,
                title: ariaLabel,
                onClick: () => { setOpen(value => !value) },
              },
              ICON,
              h('span', { className: 'dsrc-label' }, pillLabel),
            ),
          ),
          open && ReactDOM.createPortal(
            h(
              'div',
              {
                ref: panelRef,
                id: panelId,
                tabIndex: -1,
                className: 'dsrc-panel',
                role: 'dialog',
                'aria-label': tr('cost.title'),
                style: { positionAnchor: anchorName },
                'data-deepseek-rub-cost': 'panel',
              },
              h(
                'div',
                { className: 'dsrc-head' },
                h('span', { className: 'dsrc-title' }, ICON, tr('cost.title')),
                h('strong', { className: 'dsrc-total' }, displayAmount),
              ),
              h('div', { className: 'dsrc-rule' }),
              h('p', { className: 'dsrc-sub' }, tr('cost.estimate')),
              h(
                'dl',
                { className: 'dsrc-grid' },
                rows.flatMap(([label, value]) => [
                  h('dt', { key: `dt-${label}` }, label),
                  h('dd', { key: `dd-${label}` }, value),
                ]),
              ),
              priced
                ? h(
                    'div',
                    { className: 'dsrc-section' },
                    h('div', { className: 'dsrc-section-title' }, tr('cost.breakdown')),
                    models.map(group => h(
                      'div',
                      { className: 'dsrc-model', key: `${group.model}|${group.tier}` },
                      h(
                        'div',
                        { className: 'dsrc-model-head' },
                        h('span', { className: 'dsrc-model-name' }, group.model),
                        h('span', { className: 'dsrc-chip' }, tierLabel(tr, group)),
                      ),
                      h(
                        'div',
                        { className: 'dsrc-model-money' },
                        h('span', null, group.cost_rub === null ? tr('cost.rateUnavailable') : `≈ ${formatRub(tr, group.cost_rub.total)}`),
                        h('span', { className: 'dsrc-model-cny' }, formatCny(tr, group.cost_cny.total)),
                      ),
                      h(
                        'div',
                        { className: 'dsrc-model-meta' },
                        `${tr('cost.tokens')}: ${formatTokens(tr, group.total_tokens)} · ${tr('cost.prompt')}: ${formatTokens(tr, group.prompt_tokens)} · ${tr('cost.cacheHit')}: ${formatTokens(tr, group.hit_tokens)} · ${tr('cost.completion')}: ${formatTokens(tr, group.completion_tokens)}`,
                      ),
                    )),
                  )
                : h('p', { className: 'dsrc-note' }, tr('cost.noPricing')),
              unpriced.tokens.total > 0 && h(
                'p',
                { className: 'dsrc-note' },
                tr('cost.unpricedSummary', {
                  tokens: formatTokens(tr, unpriced.tokens.total),
                  models: unpriced.models.join(', ') || '—',
                }),
              ),
              view.cost_rub === null && h('p', { className: 'dsrc-note' }, tr('cost.rateLoading')),
              h('p', { className: 'dsrc-foot' }, tr('cost.footnote')),
              exchange !== null && exchange !== undefined && h(
                'p',
                { className: 'dsrc-source' },
                `${tr('cost.rateSource')}: ${exchange.source}`,
              ),
              h('p', { className: 'dsrc-source' }, `${tr('cost.tariffsAsOf')}: ${view.tariff_as_of}`),
            ),
            document.body,
          ),
        )
      }
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, 'en', EN))
        ctx.effect(() => ctx.locale.register(NS, 'ru', RU))

        const style = document.createElement('style')
        style.dataset.deepseekRubCost = 'styles'
        style.textContent = CSS
        document.head.appendChild(style)
        ctx.effect(() => () => { style.remove() })

        const CostPill = makeCostPill(ctx.locale.bind(NS))
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'deepseek-cost',
          order: 2,
          locale: NS,
        }, CostPill))
      },
    }
  },
})
