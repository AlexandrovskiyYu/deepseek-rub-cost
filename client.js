window.__ModuleLoader__.load({
  id: '@local/deepseek-rub-cost',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement
    const { Fragment, useEffect, useId, useRef, useState } = React

    const NS = 'deepseekRubCost'

    const EN = {
      'cost.locale': 'en-US',
      'cost.numberLocale': 'en-US',
      'cost.pill': 'Spend {amount}',
      'cost.pillAria': 'Session spend {amount}. Open the spend and balance breakdown.',
      'cost.pillPartial': 'Spend {amount}*',
      'cost.pillAriaPartial': 'Session spend {amount} for priced models; some usage is not priced. Open the spend and balance breakdown.',
      'cost.title': 'Spend and balance',
      'cost.estimate': 'Estimate at current DeepSeek tariffs and the Bank of Russia rate.',
      'cost.accountSection': 'DeepSeek account',
      'cost.sessionSection': 'This session',
      'cost.balance': 'Account balance',
      'cost.recharge': 'Recharge balance',
      'cost.bonus': 'Bonus balance',
      'cost.balanceUpdated': 'Balance checked',
      'cost.balanceRateSource': 'Balance rate source',
      'cost.balanceLoading': 'Balance is loading…',
      'cost.balanceSignedOut': 'Sign in to DeepSeek to see the account balance.',
      'cost.balanceUnavailable': 'The DeepSeek account service is unavailable.',
      'cost.balanceFailed': 'Could not read the account balance. Try again later.',
      'cost.balanceStale': 'Latest refresh failed; showing the last known balance from {time}.',
      'cost.balancePartial': 'Some wallets were not converted because their CBR rate is unavailable.',
      'cost.balancePill': 'Balance {amount}',
      'cost.balancePillAria': 'DeepSeek account balance {amount}. Open the spend and balance breakdown.',
      'cost.balancePillAriaStale': 'DeepSeek account balance {amount} from the last successful check; the latest refresh failed. Open the spend and balance breakdown.',
      'cost.balancePillNoRate': 'Balance: rate unavailable',
      'cost.balancePillNoRateAria': 'DeepSeek account balance could not be converted: the CBR rate is unavailable. Open the spend and balance breakdown.',
      'cost.balancePillLoading': 'Balance is loading…',
      'cost.balancePillLoadingAria': 'DeepSeek account balance is loading. Open the spend and balance breakdown.',
      'cost.balancePillSignedOut': 'Balance: sign in',
      'cost.balancePillSignedOutAria': 'DeepSeek account balance is unavailable because you are signed out. Open the spend and balance breakdown.',
      'cost.balancePillUnavailable': 'Balance unavailable',
      'cost.balancePillUnavailableAria': 'DeepSeek account balance is unavailable. Open the spend and balance breakdown.',
      'cost.scopeNote': 'The account balance is shared across the whole account; spend covers only this session.',
      'cost.rateUnavailable': 'rate unavailable',
      'cost.notPriced': 'not priced',
      'cost.rate': 'CBR rate',
      'cost.rateUsd': 'USD rate',
      'cost.rateSource': 'Rate source',
      'cost.tariffsAsOf': 'Tariffs as of',
      'cost.breakdown': 'By model and tariff',
      'cost.tokens': 'Tokens',
      'cost.prompt': 'Input',
      'cost.completion': 'Output',
      'cost.cacheHit': 'Cache hit',
      'cost.cacheMiss': 'Cache miss',
      'cost.costCny': 'Cost, CNY',
      'cost.peak': 'peak',
      'cost.offPeak': 'off-peak',
      'cost.standard': 'standard',
      'cost.historical': 'historical',
      'cost.unpricedSummary': 'Some usage is not priced: {tokens} tokens ({models}).',
      'cost.footnote': 'Peak windows: Mon-Fri 09:00-12:00 and 14:00-18:00 Beijing time, excluding Chinese public holidays. Older sessions are repriced at current tariffs.',
      'cost.million': 'M',
      'cost.thousand': 'K',
      'cost.noPricing': 'Token usage is present, but none of its models are in the DeepSeek tariff catalog.',
      'cost.empty': 'No priced usage in this session yet.',
      'cost.rateLoading': 'The Bank of Russia rate is not loaded yet; CNY costs are still shown.',
    }

    const RU = {
      'cost.locale': 'ru-RU',
      'cost.numberLocale': 'ru-RU',
      'cost.pill': 'Расход {amount}',
      'cost.pillAria': 'Расход сессии {amount}. Открыть сверку расхода и баланса.',
      'cost.pillPartial': 'Расход {amount}*',
      'cost.pillAriaPartial': 'Расход сессии {amount} по оценённым моделям; часть расхода не оценена. Открыть сверку расхода и баланса.',
      'cost.title': 'Расход и баланс',
      'cost.estimate': 'Оценка по текущим тарифам DeepSeek и курсам Банка России.',
      'cost.accountSection': 'Аккаунт DeepSeek',
      'cost.sessionSection': 'Эта сессия',
      'cost.balance': 'Остаток на аккаунте',
      'cost.recharge': 'Пополняемый остаток',
      'cost.bonus': 'Бонусный остаток',
      'cost.balanceUpdated': 'Баланс проверен',
      'cost.balanceRateSource': 'Источник курса остатка',
      'cost.balanceLoading': 'Баланс загружается…',
      'cost.balanceSignedOut': 'Войдите в DeepSeek, чтобы видеть остаток аккаунта.',
      'cost.balanceUnavailable': 'Сервис аккаунта DeepSeek недоступен.',
      'cost.balanceFailed': 'Не удалось получить баланс аккаунта. Попробуйте позже.',
      'cost.balanceStale': 'Последнее обновление не удалось; показан прежний остаток на {time}.',
      'cost.balancePartial': 'Часть кошельков не пересчитана: для их валюты нет курса ЦБ.',
      'cost.balancePill': 'Остаток {amount}',
      'cost.balancePillAria': 'Остаток на аккаунте DeepSeek {amount}. Открыть сверку расхода и баланса.',
      'cost.balancePillAriaStale': 'Остаток на аккаунте DeepSeek {amount} по последней успешной проверке; последнее обновление не удалось. Открыть сверку расхода и баланса.',
      'cost.balancePillNoRate': 'Остаток: курс недоступен',
      'cost.balancePillNoRateAria': 'Баланс аккаунта DeepSeek не пересчитан: курс ЦБ недоступен. Открыть сверку расхода и баланса.',
      'cost.balancePillLoading': 'Остаток загружается…',
      'cost.balancePillLoadingAria': 'Баланс аккаунта DeepSeek загружается. Открыть сверку расхода и баланса.',
      'cost.balancePillSignedOut': 'Остаток: войдите',
      'cost.balancePillSignedOutAria': 'Баланс аккаунта DeepSeek недоступен: войдите в DeepSeek. Открыть сверку расхода и баланса.',
      'cost.balancePillUnavailable': 'Остаток недоступен',
      'cost.balancePillUnavailableAria': 'Баланс аккаунта DeepSeek недоступен. Открыть сверку расхода и баланса.',
      'cost.scopeNote': 'Баланс аккаунта общий для всех сессий; расход показан только по этой сессии.',
      'cost.rateUnavailable': 'курс недоступен',
      'cost.notPriced': 'не оценён',
      'cost.rate': 'Курс ЦБ',
      'cost.rateUsd': 'Курс USD',
      'cost.rateSource': 'Источник курса',
      'cost.tariffsAsOf': 'Тарифы на',
      'cost.breakdown': 'По моделям и тарифам',
      'cost.tokens': 'Токены',
      'cost.prompt': 'Вход',
      'cost.completion': 'Выход',
      'cost.cacheHit': 'Из кэша',
      'cost.cacheMiss': 'Без кэша',
      'cost.costCny': 'Стоимость, CNY',
      'cost.peak': 'пиковый',
      'cost.offPeak': 'льготный',
      'cost.standard': 'стандартный',
      'cost.historical': 'исторический',
      'cost.unpricedSummary': 'Часть расхода не оценена: {tokens} ток. ({models}).',
      'cost.footnote': 'Пиковые окна: Пн–Пт 09:00–12:00 и 14:00–18:00 по Пекину, кроме праздников Китая. Старые сессии пересчитываются по текущим тарифам.',
      'cost.million': 'млн',
      'cost.thousand': 'тыс.',
      'cost.noPricing': 'Токены израсходованы, но ни одна из моделей не входит в каталог тарифов DeepSeek.',
      'cost.empty': 'Оплачиваемого расхода в этой сессии пока нет.',
      'cost.rateLoading': 'Курс Банка России ещё не загружен; стоимость в юанях уже показана.',
    }

    const CSS = `
.dsrc-group {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  max-width: 100%;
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
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 8px;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsrc-head-figures {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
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
.dsrc-subtitle {
  margin: 12px 0 8px;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsrc-explainer {
  margin: 0;
  color: var(--dsw-alias-label-secondary);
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

    const WALLET_ICON = h(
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
      h('path', { d: 'M2.2 4.6h9.4a1.9 1.9 0 0 1 1.9 1.9v5.2a1.9 1.9 0 0 1-1.9 1.9H3.4a1.6 1.6 0 0 1-1.6-1.6V5.8a1.2 1.2 0 0 1 1.2-1.2' }),
      h('path', { d: 'M2.2 6.8h11.3' }),
      h('circle', { cx: 11.2, cy: 9.7, r: 0.9, fill: 'currentColor', stroke: 'none' }),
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

    function formatCheckedAt(t, value) {
      if (typeof value !== 'string') return null
      const date = new Date(value)
      if (!Number.isFinite(date.getTime())) return null
      return new Intl.DateTimeFormat(t('cost.numberLocale'), {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date)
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
        const openerRef = useRef(null)
        const panelRef = useRef(null)
        const instanceId = useId().replace(/[^\w-]/g, '')
        const anchorName = `--dsrc-${instanceId}`
        const panelId = `dsrc-panel-${instanceId}`

        useEffect(() => {
          if (!open) return undefined
          const onKeyDown = (event) => {
            if (event.key === 'Escape') {
              setOpen(false)
              openerRef.current?.focus()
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

        const hasView = view !== undefined && view !== null
        useEffect(() => {
          if (open && !hasView) setOpen(false)
        }, [open, hasView])
        useEffect(() => {
          if (open) panelRef.current?.focus()
        }, [open])

        if (!hasView) return null

        const toggle = (event) => {
          if (open) {
            setOpen(false)
            return
          }
          openerRef.current = event.currentTarget
          setOpen(true)
        }

        const hasUsage = view.has_usage === true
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
        const pillLabel = tr(partial ? 'cost.pillPartial' : 'cost.pill', { amount })
        const ariaLabel = tr(partial ? 'cost.pillAriaPartial' : 'cost.pillAria', { amount })
        const rateText = exchange === null || exchange === undefined
          ? tr('cost.rateUnavailable')
          : `1 CNY = ${exactRate(tr, exchange.CNY_to_RUB)} ₽`
        const rateUsdText = exchange !== null && exchange !== undefined && Number.isFinite(exchange.USD_to_RUB)
          ? `1 USD = ${exactRate(tr, exchange.USD_to_RUB)} ₽`
          : null

        const rows = [
          [tr('cost.tokens'), formatTokens(tr, view.tokens.total)],
          [tr('cost.prompt'), formatTokens(tr, view.tokens.prompt)],
          [tr('cost.cacheHit'), formatTokens(tr, view.tokens.hit)],
          [tr('cost.cacheMiss'), formatTokens(tr, view.tokens.miss)],
          [tr('cost.completion'), formatTokens(tr, view.tokens.completion)],
          [tr('cost.costCny'), formatCny(tr, view.cost_cny)],
          [tr('cost.rate'), rateText],
          ...(rateUsdText === null ? [] : [[tr('cost.rateUsd'), rateUsdText]]),
        ]

        const balance = view.balance !== null && typeof view.balance === 'object'
          ? view.balance
          : { status: 'unavailable' }
        const balanceReady = balance.status === 'ready' || balance.status === 'stale'
        const balanceStale = balance.status === 'stale'
        const balanceTime = formatCheckedAt(tr, balance.updated_at)
        const totalBalanceFinite = Number.isFinite(balance.total_rub)
        const balanceAmount = totalBalanceFinite
          ? `≈ ${formatRub(tr, balance.total_rub)}`
          : tr('cost.rateUnavailable')
        let balancePillLabel
        let balanceAriaLabel
        if (balanceReady && totalBalanceFinite) {
          balancePillLabel = `${tr('cost.balancePill', { amount: balanceAmount })}${balanceStale ? '*' : ''}`
          balanceAriaLabel = tr(balanceStale ? 'cost.balancePillAriaStale' : 'cost.balancePillAria', { amount: balanceAmount })
        } else if (balanceReady) {
          balancePillLabel = tr('cost.balancePillNoRate')
          balanceAriaLabel = tr('cost.balancePillNoRateAria')
        } else if (balance.status === 'loading') {
          balancePillLabel = tr('cost.balancePillLoading')
          balanceAriaLabel = tr('cost.balancePillLoadingAria')
        } else if (balance.status === 'signed-out') {
          balancePillLabel = tr('cost.balancePillSignedOut')
          balanceAriaLabel = tr('cost.balancePillSignedOutAria')
        } else {
          balancePillLabel = tr('cost.balancePillUnavailable')
          balanceAriaLabel = tr('cost.balancePillUnavailableAria')
        }
        const balanceMessageKey = {
          loading: 'cost.balanceLoading',
          'signed-out': 'cost.balanceSignedOut',
          unavailable: 'cost.balanceUnavailable',
          failed: 'cost.balanceFailed',
        }[balance.status] ?? 'cost.balanceFailed'
        const balanceRows = []
        if (balanceReady) {
          balanceRows.push([tr('cost.balance'), `${balanceAmount}${balanceStale ? '*' : ''}`])
          if (Number.isFinite(balance.recharge_rub)) {
            balanceRows.push([tr('cost.recharge'), `≈ ${formatRub(tr, balance.recharge_rub)}`])
          }
          if (Number.isFinite(balance.bonus_rub) && balance.bonus_rub > 0) {
            balanceRows.push([tr('cost.bonus'), `≈ ${formatRub(tr, balance.bonus_rub)}`])
          }
          if (balanceTime !== null) {
            balanceRows.push([tr('cost.balanceUpdated'), balanceTime])
          }
        }

        const accountSection = h(
          'div',
          { className: 'dsrc-section' },
          h('div', { className: 'dsrc-section-title' }, tr('cost.accountSection')),
          balanceReady
            ? h(
                Fragment,
                null,
                h(
                  'dl',
                  { className: 'dsrc-grid' },
                  balanceRows.flatMap(([label, value]) => [
                    h('dt', { key: `dt-${label}` }, label),
                    h('dd', { key: `dd-${label}` }, value),
                  ]),
                ),
                balanceStale && h(
                  'p',
                  { className: 'dsrc-note' },
                  tr('cost.balanceStale', { time: balanceTime ?? '—' }),
                ),
                !totalBalanceFinite && h('p', { className: 'dsrc-note' }, tr('cost.balancePartial')),
                balanceReady && balanceStale && typeof balance.source === 'string' && h(
                  'p',
                  { className: 'dsrc-source' },
                  `${tr('cost.balanceRateSource')}: ${balance.source}`,
                ),
              )
            : h('p', { className: 'dsrc-explainer' }, tr(balanceMessageKey)),
        )

        const sessionSection = h(
          'div',
          { className: 'dsrc-section' },
          h('div', { className: 'dsrc-section-title' }, tr('cost.sessionSection')),
          hasUsage
            ? h(
                Fragment,
                null,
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
                      Fragment,
                      null,
                      h('div', { className: 'dsrc-subtitle' }, tr('cost.breakdown')),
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
              )
            : h('p', { className: 'dsrc-explainer' }, tr('cost.empty')),
        )

        return h(
          Fragment,
          null,
          h(
            'span',
            {
              ref: rootRef,
              className: 'dsrc-group',
              style: { anchorName },
              'data-deepseek-rub-cost': 'controls',
            },
            hasUsage && h(
              'button',
              {
                type: 'button',
                className: 'dsrc-pill',
                'aria-label': ariaLabel,
                'aria-haspopup': 'dialog',
                'aria-expanded': open,
                'aria-controls': open ? panelId : undefined,
                title: ariaLabel,
                onClick: toggle,
                'data-deepseek-rub-cost': 'spend-pill',
              },
              ICON,
              h('span', { className: 'dsrc-label' }, pillLabel),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dsrc-pill',
                'aria-label': balanceAriaLabel,
                'aria-haspopup': 'dialog',
                'aria-expanded': open,
                'aria-controls': open ? panelId : undefined,
                title: balanceAriaLabel,
                onClick: toggle,
                'data-deepseek-rub-cost': 'balance-pill',
              },
              WALLET_ICON,
              h('span', { className: 'dsrc-label' }, balancePillLabel),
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
                h(
                  'span',
                  { className: 'dsrc-head-figures' },
                  hasUsage && h('span', null, pillLabel),
                  h('span', null, balancePillLabel),
                ),
              ),
              h('div', { className: 'dsrc-rule' }),
              h('p', { className: 'dsrc-sub' }, tr('cost.estimate')),
              accountSection,
              sessionSection,
              h('p', { className: 'dsrc-foot' }, tr('cost.scopeNote')),
              h('p', { className: 'dsrc-source' }, tr('cost.footnote')),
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
