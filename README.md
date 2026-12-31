# DeepSeek spend and balance in RUB for DeepSeek Harness

**English** | [Русский](README.ru.md)

[![Tests](https://github.com/AlexandrovskiyYu/deepseek-rub-cost/actions/workflows/tests.yml/badge.svg)](https://github.com/AlexandrovskiyYu/deepseek-rub-cost/actions/workflows/tests.yml)
[![Latest release](https://img.shields.io/github/v/release/AlexandrovskiyYu/deepseek-rub-cost?display_name=tag&sort=semver)](https://github.com/AlexandrovskiyYu/deepseek-rub-cost/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-2ea44f.svg)](LICENSE)

![Illustrative preview: Spend and Balance pills and the reconciliation panel](docs/preview.png)

A [DeepSeek Harness](https://github.com/deepseek-ai/DeepSeek-Harness) (DSH) plugin that turns token usage into a clear ruble estimate and reconciles it with the balance of your signed-in DeepSeek account.

It adds:

- **`token_cost_rub`** — price a given token usage in CNY and convert it to RUB using the official Bank of Russia rate;
- **`deepseek_account_balance`** — refresh the signed-in DeepSeek wallet balance through DSH and compare it with the current session spend;
- **Spend** and **Balance** pills beneath the composer, with a click-open reconciliation panel for tokens, models, tariffs, rates and balance details.

The illustration above is a design preview with fictional figures. The plugin UI itself uses the active DSH theme and locale.

## Supported models

Prices are in **CNY per 1,000,000 tokens**, checked against the official DeepSeek page on **2026-12-31**.

| Model | Status | Tier | Cache-hit input | Cache-miss input | Output |
|---|---|---|---:|---:|---:|
| `deepseek-flash` | current | `off_peak` (default) | 0.02 | 1 | 4 |
| `deepseek-flash` | current | `peak` | 0.04 | 2 | 8 |
| `deepseek-v4-pro` | current | `off_peak` (default) | 0.15 | 4.5 | 13.5 |
| `deepseek-v4-pro` | current | `peak` | 0.3 | 9 | 27 |
| `deepseek-chat` | retired 2026-07-24 | last published | 0.02 | 1 | 2 |
| `deepseek-reasoner` | retired 2026-07-24 | last published | 0.02 | 1 | 2 |

### Why the retired names are still accepted

DeepSeek's [change log](https://api-docs.deepseek.com/updates/) marks `deepseek-chat` and `deepseek-reasoner` as retired on **2026-07-24**. The current [pricing page](https://api-docs.deepseek.com/zh-cn/quick_start/pricing) lists `deepseek-flash` and `deepseek-v4-pro` only.

For compatibility, the plugin still accepts the two retired names, but labels their results as **historical**:

- they use the last published tariff (0.02 / 1 / 2 CNY per 1M tokens) and ignore `pricing_period`;
- current models use their published peak/off-peak tariffs.

The historical tariff is taken from a public [DeepSeek price history](https://github.com/QingYe317/DeepSeek-API-Price-History); it does not replace the official pricing page.

## Installation

Requirements: a DSH profile that provides `tools` and `sessionProjections` (the desktop profile does). The package has no build step, no npm dependencies and no install scripts.

1. Download the ZIP from the [latest release](https://github.com/AlexandrovskiyYu/deepseek-rub-cost/releases/latest).
2. Extract it.
3. Open **Plugins → Add plugin** in DSH and choose the extracted directory. You can also clone this repository and choose its directory there.

After the plugin is enabled, the two tools are available to the agent and the indicators appear in the composer area. The balance pill appears as soon as the projection reaches the page, even in an empty session; the spend pill appears after the first billable assistant response.

## Spend and balance indicators

Both indicators live in DSH's session composer dock (`conversation.composer.dock`), beside the built-in statistics:

- **Spend ≈ 70.00 ₽** — an estimate for this session only;
- **Balance ≈ 480.00 ₽** — the remaining account balance, shared by the whole account.

Clicking either pill opens the same **Spend and balance** panel:

- **DeepSeek account** — total account balance, recharge balance, non-zero bonus balance, balance check time and, for stale data, the rate source used;
- **This session** — estimated spend, token totals, input/cache/output split, CNY cost, CNY and USD rates, and a per-model/per-tier breakdown.

The header labels the two amounts separately, and the footer explains that the account balance is account-wide while spend covers only this session. The panel closes on Escape, an outside click, or a second click on either pill.

### Spend calculation

- Usage is read from the session's recorded `assistant/message` and `assistant/attempt` events. Repeated or intermediate samples for the same step replace each other instead of being counted twice.
- `inputTokens` is uncached input, `cacheReadTokens` is cache-hit input, `cacheWriteTokens` is treated as cache-miss input, and `outputTokens` is output.
- For `deepseek-flash` and `deepseek-v4-pro`, the `peak` or `off_peak` tier is chosen from the event's Beijing timestamp, including weekends and official Chinese public holidays.
- Retired names use their historical standard tariff and are labelled `historical`.
- The total is converted to RUB at the latest successful CBR rate.

The Chinese holiday calendar contains the official ranges for **2026 and 2027**. Events outside those years use only the weekday/time rule: Monday–Friday, 09:00–12:00 and 14:00–18:00 Beijing time. The indicator reprices all events at **current** tariffs, so older sessions are approximations rather than historical bills. Models outside the tariff catalogue are never given a guessed price; they are shown as unpriced, and a partial spend is marked with `*`.

Rates are loaded when the plugin activates. If the CBR is temporarily unavailable, the UI shows “rate unavailable” and retries every five minutes. Successful CNY and USD rates are shared by the tools, balance conversion and UI through a six-hour in-memory cache. When a refresh finishes after the last session event, the new view is picked up at the next session event or check.

### Account balance

The plugin calls DSH's Host-side `deepseekAccount.getBalance()` method, which owns the DeepSeek sign-in and returns only the projected wallets. The plugin never reads or stores account tokens. Each wallet has a currency (`CNY` or `USD`) and a decimal balance string:

- `normal_wallets` — recharge balance;
- `bonus_wallets` — bonus balance.

Each wallet is converted using the official CBR rate for its currency. If a currency has no available rate, that wallet stays unpriced instead of receiving a fabricated value; an incomplete total is never presented as exact.

Statuses:

- `ready` — balance received and converted;
- `stale` — the latest refresh failed; the last successful balance is still shown with `*`, the last check time and its original rate source;
- `signed-out` — DeepSeek sign-in is required;
- `failed` — the account service did not return a balance (a previous successful snapshot, if any, becomes `stale`);
- `unavailable` — the account service is absent from the profile;
- `loading` — the first request is still in progress.

The Balance pill is present in every state: it shows an amount, “Balance: rate unavailable”, “Balance is loading…”, “Balance: sign in” or “Balance unavailable”. Clicking it always opens the explanatory panel. Balance is refreshed on activation, on session events (at most once every 10 seconds), by a five-minute timer, and on demand from `deepseek_account_balance`. If a refresh completes after the last session event, the value appears at the next event or check. The panel always shows the last successful check time.

## `token_cost_rub`

The tool does not read the session log by itself: token counts and the model are explicit inputs.

```json
{
  "prompt_tokens": 1000000,
  "completion_tokens": 500000,
  "prompt_cache_hit_tokens": 600000,
  "prompt_cache_miss_tokens": 400000,
  "model": "deepseek-flash",
  "pricing_period": "off_peak"
}
```

| Parameter | Required | Meaning |
|---|---|---|
| `prompt_tokens` | yes | All input tokens, including cached and uncached prompt tokens |
| `completion_tokens` | yes | Output tokens |
| `model` | yes | `deepseek-flash`, `deepseek-v4-pro`, `deepseek-chat` or `deepseek-reasoner` |
| `prompt_cache_hit_tokens` | no | Input tokens served from cache |
| `prompt_cache_miss_tokens` | no | Input tokens not served from cache |
| `pricing_period` | no | `off_peak` (default) or `peak`; ignored by retired models |

### Rules

- Token values must be non-negative integers.
- If both cache fields are present, their sum must equal `prompt_tokens` exactly; otherwise the call fails.
- If only one cache field is present, the other is derived as the remainder of `prompt_tokens`.
- If neither cache field is present, all input tokens are treated as cache misses.
- `pricing_period="peak"` applies Monday–Friday, 09:00–12:00 and 14:00–18:00 Beijing time, excluding Chinese public holidays; all other times are off-peak.
- `token_cost_rub` does **not** choose the period automatically. The UI indicator is the part that selects it from each event's timestamp.

Formulas:

```text
prompt_CNY = (hit_tokens × hit_price + miss_tokens × miss_price) / 1,000,000
completion_CNY = completion_tokens × output_price / 1,000,000
total_CNY = prompt_CNY + completion_CNY
RUB = CNY × CNY_to_RUB
```

Values are not rounded to kopecks; only binary floating-point noise is removed from the JSON.

### Result

A successful call returns exactly four top-level fields:

```json
{
  "tokens": {
    "prompt": 1000000,
    "completion": 500000,
    "total": 1500000
  },
  "cost_cny": {
    "prompt": 0.412,
    "completion": 2,
    "total": 2.412
  },
  "cost_rub": {
    "prompt": 5.1196768,
    "completion": 24.8528,
    "total": 29.9724768
  },
  "exchange_rate": {
    "CNY_to_RUB": 12.4264,
    "source": "Банк России, официальный курс на 2026-12-31 (https://www.cbr.ru/scripts/XML_daily.asp)",
    "updated_at": "2026-12-31T07:38:20.396Z"
  }
}
```

`updated_at` is when the plugin fetched the rate (ISO 8601 UTC); the CBR effective date is in `source`. After the JSON, the tool may add plain-text notes about a default off-peak tier, a historical model, or an omitted/derived cache split. The first text block remains machine-readable JSON.

## `deepseek_account_balance`

This tool takes no parameters. It forces a balance refresh through DSH and returns `checked_at`, `account_balance`, `session_spend` and `exchange_rate`.

```json
{
  "checked_at": "2026-12-31T12:00:00.000Z",
  "account_balance": {
    "status": "ready",
    "total_rub": 480,
    "recharge_rub": 480,
    "bonus_rub": 0,
    "wallets": [
      {
        "kind": "recharge",
        "currency": "CNY",
        "balance": 38.6278,
        "balance_rub": 480,
        "priced": true
      }
    ],
    "updated_at": "2026-12-31T12:00:00.000Z",
    "source": "Банк России, официальный курс на 2026-12-31 (https://www.cbr.ru/scripts/XML_daily.asp)"
  },
  "session_spend": {
    "spent_rub": 20.1804736,
    "spent_cny": 1.624,
    "tokens": {
      "prompt": 1000000,
      "completion": 100000,
      "total": 1100000,
      "hit": 600000,
      "miss": 400000
    },
    "partial": false,
    "unpriced": {
      "models": [],
      "tokens": { "prompt": 0, "completion": 0, "total": 0 }
    }
  },
  "exchange_rate": {
    "CNY_to_RUB": 12.4264,
    "USD_to_RUB": 83.0028,
    "source": "Банк России, официальный курс на 2026-12-31 (https://www.cbr.ru/scripts/XML_daily.asp)",
    "updated_at": "2026-12-31T11:59:52.000Z"
  }
}
```

Figures above are synthetic. `account_balance` is the remaining account balance. `session_spend` is an estimate for the session that called the tool, not lifetime account spending. If a model is outside the DeepSeek catalogue, `session_spend.partial` is `true` and `unpriced.models` / `unpriced.tokens` show what was excluded from the monetary amount; the token total stays complete. The account API does not expose a full history of all charges, so “spent” here means the current session priced at DeepSeek tariffs, not a lifetime account expense total.

## CNY→RUB and USD→RUB rates

Source: the official Bank of Russia daily XML feed, <https://www.cbr.ru/scripts/XML_daily.asp>. The plugin:

- decodes the XML as windows-1251 and looks up both `CNY` and `USD`, dividing `Value` by `Nominal` (so non-unit nominals work);
- validates the date, positivity and numeric format;
- caches successful rates in memory for six hours;
- uses HTTPS with an 8-second timeout on an empty/expired cache (the plugin's initial lookup is limited to 3 seconds so UI activation is not held up);
- on refresh failure, may return a previous successful rate for up to 72 hours, explicitly marked as a reserve cache;
- fails if no fresh or usable rate exists; there is no hard-coded exchange rate.

`token_cost_rub` still returns only the CNY rate in its four-field `exchange_rate` object. The USD rate is used for account wallets and shown in the reconciliation panel. Token counts, balances and session data are not sent to the CBR. The plugin does not read or save account tokens, does not change the profile and does not create files.

## Limitations

- This is an estimate of model-token costs. Search API, Fetch API, OCR, TTS and ASR are not included.
- Official DeepSeek bills may differ because of rounding, tariff changes, holiday rules and billing policies.
- Tariffs are embedded in `lib/pricing.js` and are not fetched from DeepSeek automatically. Update that file when prices change.
- The UI reprices all session events at current tariffs; it does not reconstruct old tariff periods and does not cover Search/Fetch, OCR or voice APIs.
- The Chinese holiday calendar covers 2026 and 2027; add official dates for later years.
- The account balance is available only when signed in to DeepSeek and only through DSH's account service. The plugin does not show lifetime account spending.
- The balance can differ from the official value at the moment of reading because of Platform delay, other sessions/devices, or the time since the last refresh. A failed refresh is explicitly labelled `stale`.
- Only `CNY` and `USD` wallets can be converted automatically. A wallet in another currency stays unpriced.
- Temporary aliases `deepseek-v4-flash` and `deepseek-v4-flash-vision-exp` are not supported; use the official name `deepseek-flash`.
- The CBR rate is an official accounting rate, not a bank or payment-provider cash rate.

## Development and verification

Requires Node.js 20+ for the test suite; there are no npm dependencies.

```powershell
node --test
node scripts/check-live.mjs
```

The first command runs **80 tests**: tariffs, cache hit/miss, currency conversion, validation, CBR parsing/caching, both Host tools, notes, the holiday calendar, the session-usage fold, retry replacement, projection registration, balance states (`ready`/`stale`/`signed-out`/`failed`/`unavailable`), and browser-free rendering of the client panel in Russian and English, including an empty session with a ready balance. The second performs a live CBR request and prints a calculated result. For a live balance check, call `deepseek_account_balance` in DSH.

GitHub Actions runs the same `node --test` suite on every push and pull request. If `node` is not on `PATH` in a DSH environment, use the bundled Node from DSH's runtime dependencies.

## Sources

- [DeepSeek API — models and pricing (CNY)](https://api-docs.deepseek.com/zh-cn/quick_start/pricing)
- [DeepSeek API — change log and retirement of old model names](https://api-docs.deepseek.com/updates/)
- [Bank of Russia — daily XML exchange rates](https://www.cbr.ru/scripts/XML_daily.asp)
- [DeepSeek API Price History — historical tariffs (third party)](https://github.com/QingYe317/DeepSeek-API-Price-History)
- [Chinese public holidays in 2026 — official notice](https://www.gov.cn/gongbao/2025/issue_12406/202511/content_7048922.html)
- [Chinese public holidays in 2027 — official notice](https://www.gov.cn/gongbao/2026/issue_13106/202611/content_7086651.html)

## License

[MIT](LICENSE)
