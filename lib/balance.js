/**
 * DeepSeek account wallet balance → RUB.
 *
 * Balance data comes from DSH's signed-in account service. This module never
 * reads credentials: it receives the already-projected `normal_wallets` /
 * `bonus_wallets` outcome and converts each wallet with the official CBR rate
 * for its currency.
 */

export const BALANCE_STATUSES = Object.freeze([
  'loading',
  'ready',
  'stale',
  'signed-out',
  'failed',
  'unavailable',
])

const EMPTY_WALLETS = Object.freeze([])

function clean(value) {
  return Number(value.toPrecision(15))
}

function emptyBalance(status) {
  return {
    status,
    total_rub: null,
    recharge_rub: null,
    bonus_rub: null,
    wallets: [],
    updated_at: null,
    source: null,
  }
}

function rateForCurrency(currency, rates) {
  if (rates === null || typeof rates !== 'object') return undefined
  if (currency === 'CNY') return rates.CNY_to_RUB
  if (currency === 'USD') return rates.USD_to_RUB
  return undefined
}

// Platform's documented wallet grammar: decimal strings, optional integer or
// fraction part, optional decimal exponent. Values such as 0E-16 are valid.
const WALLET_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/

/**
 * Parse one wallet amount without throwing on malformed service data.
 * @param {unknown} raw
 * @returns {number | null}
 */
export function parseWalletAmount(raw) {
  if (typeof raw !== 'string') return null
  const text = raw.trim()
  if (!WALLET_NUMBER.test(text)) return null
  const value = Number(text)
  return Number.isFinite(value) ? value : null
}

function normalizeWallets(wallets, kind, rates) {
  if (!Array.isArray(wallets)) return []
  return wallets.map((wallet) => {
    const currency = typeof wallet?.currency === 'string' ? wallet.currency : 'UNKNOWN'
    const balance = parseWalletAmount(wallet?.balance)
    const rate = rateForCurrency(currency, rates)
    const balanceRub = balance !== null && Number.isFinite(rate) && rate > 0
      ? clean(balance * rate)
      : null
    return {
      kind,
      currency,
      balance,
      balance_rub: balanceRub,
      priced: balanceRub !== null,
    }
  })
}

function sumWallets(wallets) {
  if (wallets.some(wallet => !wallet.priced)) return null
  return clean(wallets.reduce((total, wallet) => total + wallet.balance_rub, 0))
}

/**
 * Build an immutable balance snapshot from a DSH account balance outcome.
 *
 * `outcome === null` means the account is signed out. `outcome.status` is
 * `ready` with `value` (recharge wallets) and `bonusWallets`, or `failed`.
 * A missing exchange rate leaves that wallet's RUB value null rather than
 * inventing a conversion.
 *
 * @param {{ status: 'ready' | 'failed', value?: readonly { currency: string, balance: string }[], bonusWallets?: readonly { currency: string, balance: string }[] } | null} outcome
 * @param {{ CNY_to_RUB?: number, USD_to_RUB?: number, source?: string } | null | undefined} rates
 * @param {number} [timestamp]
 */
export function buildAccountBalance(outcome, rates, timestamp = Date.now()) {
  if (outcome === null) return emptyBalance('signed-out')
  if (outcome?.status !== 'ready') return emptyBalance('failed')

  const rechargeWallets = normalizeWallets(outcome.value ?? EMPTY_WALLETS, 'recharge', rates)
  const bonusWallets = normalizeWallets(outcome.bonusWallets ?? EMPTY_WALLETS, 'bonus', rates)
  const rechargeRub = sumWallets(rechargeWallets)
  const bonusRub = sumWallets(bonusWallets)
  const totalRub = rechargeRub === null || bonusRub === null ? null : clean(rechargeRub + bonusRub)
  const hasRateSource = rates !== null && typeof rates === 'object' && typeof rates.source === 'string'

  return {
    status: 'ready',
    total_rub: totalRub,
    recharge_rub: rechargeRub,
    bonus_rub: bonusRub,
    wallets: [...rechargeWallets, ...bonusWallets],
    updated_at: new Date(timestamp).toISOString(),
    source: hasRateSource ? rates.source : null,
  }
}

function failedAfter(previous) {
  if (previous !== null && (previous.status === 'ready' || previous.status === 'stale')) {
    return { ...previous, status: 'stale' }
  }
  return emptyBalance('failed')
}

/**
 * Account metadata for DSH's Platform calls. No credential is included.
 * @param {{ version?: string, locale?: string }} [options]
 */
export function accountClientMetadata({ version = '1.1.0', locale = 'ru' } = {}) {
  return {
    version,
    locale,
    timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
  }
}

/**
 * Track the latest DSH account balance. A refresh failure keeps the last
 * successful snapshot as explicitly `stale`; a signed-out account clears it.
 *
 * @param {{
 *   readBalance?: () => Promise<any>,
 *   getRates?: () => Promise<{ CNY_to_RUB: number, USD_to_RUB: number, source: string, updated_at: string }>,
 *   getRateSnapshot?: () => ({ CNY_to_RUB: number, USD_to_RUB?: number, source: string, updated_at: string } | null | undefined),
 *   now?: () => number,
 * }} [options]
 */
export function createBalanceTracker({
  readBalance,
  getRates,
  getRateSnapshot,
  now = Date.now,
} = {}) {
  let current = emptyBalance('loading')
  let inflight

  async function refresh() {
    if (typeof readBalance !== 'function') {
      current = emptyBalance('unavailable')
      return current
    }
    if (inflight !== undefined) return inflight

    const request = (async () => {
      let outcome
      try {
        outcome = await readBalance()
      } catch {
        current = failedAfter(current)
        return current
      }

      if (outcome === null) {
        current = emptyBalance('signed-out')
        return current
      }
      if (outcome?.status !== 'ready') {
        current = failedAfter(current)
        return current
      }

      let rates = typeof getRateSnapshot === 'function' ? getRateSnapshot() : null
      if (typeof getRates === 'function') {
        try {
          rates = await getRates()
        } catch {
          // Keep the last known CBR rates. Wallet amounts without a usable rate
          // stay marked as unpriced rather than receiving a fabricated value.
        }
      }
      current = buildAccountBalance(outcome, rates, now())
      return current
    })()

    inflight = request
    try {
      return await request
    } finally {
      if (inflight === request) inflight = undefined
    }
  }

  return {
    getSnapshot: () => current,
    refresh,
  }
}
