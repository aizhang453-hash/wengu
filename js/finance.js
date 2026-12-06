// 金融经济 (v1.89, 用户 2026-12-05 要的): 汇率、金价、财经新闻。页面在 views/finance.js
//
// 汇率: Frankfurter (api.frankfurter.dev, 不用注册; 数据是欧洲央行每个工作日下午公布的参考汇率, 一天一个数)。
//       问最近两个星期的, 取最后两天: 最后一天的数, 跟前一天比涨跌
// 金价: gold-api.com (国际现货金价, 不用注册; 条款写着网页可以直接用、商用也行, 只是别每秒拿好几次, 价格 30 秒才变一次)。
//       问人民币的 (/price/XAU/CNY): 给每盎司多少元和它用的汇率, 除一下就是美元的
// 财经新闻: 跟邸报同一个文件 (news.js 的 latest.json) 里的 fin, 由 tools/news.mjs 拿; 只有标题和链接, 点了去原网站
// 汇率、金价存在这台设备上 (localStorage wengu:finance, 很小), 断网时显示上次的

export const FX_URL = 'https://api.frankfurter.dev/v1/';
export const GOLD_URL = 'https://api.gold-api.com/price/XAU/CNY';
export const OZ_GRAMS = 31.1034768; // 金价按金衡盎司 (troy ounce) 算, 一盎司 31.1 克
const KEY = 'wengu:finance';
const FX_FRESH_MS = 60 * 60 * 1000; // 汇率一天才变一次, 一小时内拿过的不再拿
export const GOLD_FRESH_MS = 60 * 1000; // 金价一分钟内拿过的不再拿

// 列哪几种外币 (换成人民币); per: 多少个一起算 (日元、韩元一个太小, 跟银行牌价一样按 100 个)
export const CURRENCIES = [
  { code: 'USD', name: '美元' },
  { code: 'EUR', name: '欧元' },
  { code: 'GBP', name: '英镑' },
  { code: 'JPY', name: '日元', per: 100 },
  { code: 'HKD', name: '港币' },
  { code: 'CAD', name: '加元' },
  { code: 'AUD', name: '澳元' },
  { code: 'KRW', name: '韩元', per: 100 },
];

const pad = (n) => String(n).padStart(2, '0');
const ymd = (t) => {
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

// 问汇率的网址: 以美元为底, 最近两个星期 (中间有放假的日子也够两天)
export function fxUrl(now = Date.now()) {
  const symbols = ['CNY', ...CURRENCIES.map((c) => c.code).filter((c) => c !== 'USD')].join(',');
  return `${FX_URL}${ymd(now - 14 * 86400000)}..?base=USD&symbols=${symbols}`;
}

// 一种外币值多少人民币 (rates: 以美元为底的那一天的汇率)
export function cnyOf(code, rates, per = 1) {
  const cny = rates?.CNY;
  const r = code === 'USD' ? 1 : rates?.[code];
  return Number.isFinite(cny) && Number.isFinite(r) && r > 0 ? (cny / r) * per : null;
}

// Frankfurter 的回答 → { date, prevDate, rows: [{ code, name, per, cny, change (百分比, 跟前一天比) }] }; 不像样: null
export function fxFrom(json) {
  const days = Object.keys(json?.rates ?? {}).sort();
  if (!days.length) return null;
  const date = days[days.length - 1];
  const prevDate = days.length > 1 ? days[days.length - 2] : null;
  const rows = CURRENCIES.map(({ code, name, per = 1 }) => {
    const cny = cnyOf(code, json.rates[date], per);
    const prev = prevDate ? cnyOf(code, json.rates[prevDate], per) : null;
    return { code, name, per, cny, change: cny !== null && prev ? ((cny - prev) / prev) * 100 : null };
  }).filter((x) => x.cny !== null);
  return rows.length ? { date, prevDate, rows } : null;
}

// gold-api.com 的回答 → { cnyGram 元/克, usdOz 美元/盎司, at }; 不像样: null
export function goldFrom(json) {
  const price = Number(json?.price);
  const rate = Number(json?.exchangeRate);
  if (!(price > 0) || !(rate > 0)) return null;
  return { cnyGram: price / OZ_GRAMS, usdOz: price / rate, at: json.updatedAt ?? null };
}

// ---- 存在这台设备上 ----
function readCache(storage) {
  try {
    const x = JSON.parse(storage?.getItem(KEY) ?? 'null');
    return x && typeof x === 'object' ? x : {};
  } catch {
    return {};
  }
}
function writeCache(storage, x) {
  try {
    storage?.setItem(KEY, JSON.stringify(x));
  } catch {
    // 存不下就算了
  }
}
// 上次拿到的 { fx, gold } (各自是 { data, got } 或者没有)
export const cachedMarket = (storage = globalThis.localStorage) => readCache(storage);

async function fetchJson(url, ms = 10000) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), ms) : null;
  try {
    const res = await fetch(url, { signal: ctl?.signal });
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// 拿汇率和金价: 不久前拿过的照用 (force 也一样, 别催人家); 拿不到就用上次的 (stale: true)。
// 返回 { fx: { data, got, stale } | null, gold: 同样 }
export async function loadMarket({ now = Date.now(), storage = globalThis.localStorage, fetchOne = fetchJson } = {}) {
  const cache = readCache(storage);
  const one = async (key, url, parse, fresh) => {
    const old = cache[key]?.data ? cache[key] : null;
    if (old && now - old.got < fresh) return { ...old, stale: false };
    try {
      const data = parse(await fetchOne(url));
      if (!data) throw new Error('格式不对');
      cache[key] = { data, got: now };
      return { ...cache[key], stale: false };
    } catch {
      return old ? { ...old, stale: true } : null;
    }
  };
  const [fx, gold] = await Promise.all([one('fx', fxUrl(now), fxFrom, FX_FRESH_MS), one('gold', GOLD_URL, goldFrom, GOLD_FRESH_MS)]);
  writeCache(storage, cache);
  return { fx, gold };
}

// ---- 财经新闻 ----

// 一种语言的财经新闻, 新的在前 (tools/news.mjs 留三天, 美联储留一个星期)
export function finItems(data, lang) {
  return (data?.fin ?? []).filter((x) => x.lang === lang && x.t && x.u).sort((a, b) => b.at.localeCompare(a.at));
}

export const finHref = (lang) => (lang === 'en' ? '#/finance/en' : '#/finance');

// 「6.6706」; 不到 1 的多留一位 (港币 0.8515、100 韩元 0.5054)
export const rateText = (x) => (x >= 100 ? x.toFixed(2) : x.toFixed(4));
// 「+0.18%」「−0.05%」「0.00%」
export function changeText(p) {
  if (!Number.isFinite(p)) return '';
  const v = Math.abs(p).toFixed(2);
  return v === '0.00' ? '0.00%' : `${p > 0 ? '+' : '−'}${v}%`;
}
// 「3,795.15」
export const moneyText = (x) => x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// 'YYYY-MM-DD' → '12月4日'
export const shortDay = (day) => {
  const [, m, d] = String(day).split('-').map(Number);
  return m && d ? `${m}月${d}日` : '';
};
