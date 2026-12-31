/**
 * Official Bank of Russia CNY→RUB and USD→RUB rates.
 *
 * The daily XML feed is the source of truth. Only the numeric CNY and USD
 * quotes are extracted; the rest of the document is not interpreted as
 * instructions.
 */

export const CBR_DAILY_XML_URL = 'https://www.cbr.ru/scripts/XML_daily.asp'
export const DEFAULT_CACHE_TTL_MS = 6 * 60 * 60 * 1000
export const DEFAULT_STALE_TTL_MS = 72 * 60 * 60 * 1000
export const DEFAULT_FETCH_TIMEOUT_MS = 8_000

const CBR_SOURCE = 'Банк России, официальный курс'

function readXmlField(block, tag) {
  const match = block.match(new RegExp(`<${tag}>\\s*([^<]+?)\\s*</${tag}>`, 'i'))
  return match?.[1]
}

function parseCbrRate(xml, code) {
  if (typeof xml !== 'string' || !xml.trim()) throw new Error('empty CBR response')

  const dateMatch = xml.match(/<ValCurs\b[^>]*\bDate="(\d{2})\.(\d{2})\.(\d{4})"/i)
  if (!dateMatch) throw new Error('CBR response does not contain a rate date')
  const [, day, month, year] = dateMatch
  const effectiveDate = `${year}-${month}-${day}`
  const parsedDate = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  if (
    parsedDate.getUTCFullYear() !== Number(year)
    || parsedDate.getUTCMonth() + 1 !== Number(month)
    || parsedDate.getUTCDate() !== Number(day)
  ) {
    throw new Error('CBR response contains an invalid rate date')
  }

  const blocks = xml.match(/<Valute\b[^>]*>[\s\S]*?<\/Valute>/gi) ?? []
  const block = blocks.find(candidate => readXmlField(candidate, 'CharCode')?.toUpperCase() === code)
  if (!block) throw new Error(`CBR response does not contain a ${code} quote`)

  const parseNumber = (raw, field) => {
    const value = Number(raw?.replace(',', '.'))
    if (!Number.isFinite(value)) throw new Error(`CBR ${code} quote has an invalid ${field}`)
    return value
  }

  const nominal = parseNumber(readXmlField(block, 'Nominal'), 'Nominal')
  const value = parseNumber(readXmlField(block, 'Value'), 'Value')
  if (nominal <= 0 || value <= 0) throw new Error(`CBR ${code} quote must be positive`)

  return { rate: value / nominal, nominal, value, effectiveDate }
}

/**
 * Parse a CNY quote from the CBR daily XML document.
 *
 * @param {string} xml
 * @returns {{ rate: number, nominal: number, value: number, effectiveDate: string }}
 */
export function parseCbrCnyRate(xml) {
  return parseCbrRate(xml, 'CNY')
}

/**
 * Parse a USD quote from the CBR daily XML document.
 *
 * @param {string} xml
 * @returns {{ rate: number, nominal: number, value: number, effectiveDate: string }}
 */
export function parseCbrUsdRate(xml) {
  return parseCbrRate(xml, 'USD')
}

function toError(error) {
  return error instanceof Error ? error : new Error(String(error))
}

function describeFetchFailure(error) {
  const details = toError(error).message
  return `Не удалось получить курс CNY→RUB и USD→RUB с сайта Банка России: ${details}`
}

/**
 * Fetch fresh CNY→RUB and USD→RUB quotes from the official CBR daily XML feed.
 *
 * @param {{
 *   fetchImpl?: typeof fetch,
 *   signal?: AbortSignal,
 *   timeoutMs?: number,
 *   now?: () => number,
 * }} [options]
 * @returns {Promise<{ CNY_to_RUB: number, USD_to_RUB: number, source: string, updated_at: string }>}
 */
export async function fetchCbrRates({
  fetchImpl = globalThis.fetch,
  signal,
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
  now = Date.now,
} = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('this runtime does not provide fetch')
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('timeoutMs must be a positive finite number')

  const controller = new AbortController()
  let timedOut = false
  const onAbort = () => controller.abort(signal?.reason)
  if (signal?.aborted) controller.abort(signal.reason)
  else signal?.addEventListener('abort', onAbort, { once: true })
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  try {
    const response = await fetchImpl(CBR_DAILY_XML_URL, {
      method: 'GET',
      headers: {
        accept: 'application/xml, text/xml;q=0.9, */*;q=0.1',
        'user-agent': 'deepseek-rub-cost-dsh/1.2',
      },
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)

    const bytes = await response.arrayBuffer()
    let xml
    try {
      xml = new TextDecoder('windows-1251').decode(bytes)
    } catch {
      xml = new TextDecoder('utf-8').decode(bytes)
    }
    const cny = parseCbrRate(xml, 'CNY')
    const usd = parseCbrRate(xml, 'USD')
    return {
      CNY_to_RUB: cny.rate,
      USD_to_RUB: usd.rate,
      source: `${CBR_SOURCE} на ${cny.effectiveDate} (${CBR_DAILY_XML_URL})`,
      updated_at: new Date(now()).toISOString(),
    }
  } catch (error) {
    if (signal?.aborted) throw new Error('Получение курса ЦБ РФ отменено', { cause: error })
    if (timedOut) {
      throw new Error(`Не удалось получить курс CNY→RUB и USD→RUB с сайта Банка России: превышен таймаут ${timeoutMs} мс`, { cause: error })
    }
    throw new Error(describeFetchFailure(error), { cause: error })
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

/**
 * Fetch only the CNY→RUB quote. Kept as the stable tool-facing wrapper.
 *
 * @param {Parameters<typeof fetchCbrRates>[0]} [options]
 * @returns {Promise<{ CNY_to_RUB: number, source: string, updated_at: string }>}
 */
export async function fetchCnyRubRate(options) {
  const rates = await fetchCbrRates(options)
  return {
    CNY_to_RUB: rates.CNY_to_RUB,
    source: rates.source,
    updated_at: rates.updated_at,
  }
}

/**
 * Create a memoized rate getter. A successful quote is reused for cacheTtlMs.
 * If a later refresh fails, a previously fetched quote may be served as an
 * explicitly marked stale fallback for up to staleTtlMs. A cold failure never
 * falls back to a hard-coded rate.
 *
 * @param {{
 *   fetchImpl?: typeof fetch,
 *   now?: () => number,
 *   cacheTtlMs?: number,
 *   staleTtlMs?: number,
 *   timeoutMs?: number,
 * }} [options]
 * @returns {(signal?: AbortSignal) => Promise<{ CNY_to_RUB: number, USD_to_RUB: number, source: string, updated_at: string }>}
 */
export function createCnyRubRateProvider({
  fetchImpl = globalThis.fetch,
  now = Date.now,
  cacheTtlMs = DEFAULT_CACHE_TTL_MS,
  staleTtlMs = DEFAULT_STALE_TTL_MS,
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
} = {}) {
  if (!Number.isFinite(cacheTtlMs) || cacheTtlMs < 0) throw new Error('cacheTtlMs must be a non-negative finite number')
  if (!Number.isFinite(staleTtlMs) || staleTtlMs < cacheTtlMs) throw new Error('staleTtlMs must be at least cacheTtlMs')

  /** @type {{ fetchedAtMs: number, value: { CNY_to_RUB: number, USD_to_RUB: number, source: string, updated_at: string } } | undefined} */
  let cached

  return async function getCnyRubRate(signal) {
    const requestedAt = now()
    if (cached && requestedAt - cached.fetchedAtMs < cacheTtlMs) return cached.value

    try {
      const value = await fetchCbrRates({ fetchImpl, signal, timeoutMs, now })
      cached = { fetchedAtMs: now(), value }
      return value
    } catch (error) {
      if (signal?.aborted) throw error
      if (cached && requestedAt - cached.fetchedAtMs <= staleTtlMs) {
        return {
          ...cached.value,
          source: `${cached.value.source}; резервный кэш, ЦБ РФ временно недоступен`,
        }
      }
      throw error
    }
  }
}
