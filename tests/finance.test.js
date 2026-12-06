// 金融经济 (v1.89): 财经新闻怎么拿、怎么存 (tools/news.mjs), 汇率、金价怎么算 (js/finance.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemFrom, merge, collect, options, SOURCES } from '../tools/news.mjs';
import { fxUrl, fxFrom, cnyOf, goldFrom, loadMarket, cachedMarket, finItems, finHref, rateText, changeText, moneyText, shortDay, CURRENCIES, GOLD_URL, OZ_GRAMS } from '../js/finance.js';

options.gap = 0; // 测试不用等

const rss = (items) => `<?xml version="1.0"?><rss><channel>${items}</channel></rss>`;

// ---- 财经新闻 (tools/news.mjs) ----

test('财经新闻: 来源都标着 fin, 只有标题; 中英文都有; 美联储留一个星期', () => {
  const fin = Object.entries(SOURCES).filter(([, s]) => s.fin);
  assert.ok(fin.length >= 8);
  assert.ok(fin.every(([, s]) => !s.full && s.rss?.length && /^https:\/\//.test(s.home)));
  assert.deepEqual([...new Set(fin.map(([, s]) => s.lang))].sort(), ['en', 'zh']);
  assert.equal(SOURCES.ffed.keepH, 7 * 24);
});

test('财经新闻: CNBC 只要普通文章 (付费的 Investing Club、购物推荐、栏目首页不要); 繁体转简体', () => {
  const r = (link) => ({ title: 'Stocks rise', link, at: '2026-12-05T12:00:00.000Z', cats: [] });
  assert.ok(itemFrom('fcnbc', r('https://www.cnbc.com/2026/12/05/stocks-rise.html')));
  assert.ok(itemFrom('fcnbc', r('https://www.cnbc.com/make-it/2026/12/05/save-money.html')));
  assert.equal(itemFrom('fcnbc', r('https://www.cnbc.com/investingclub/2026/12/05/x.html')), null);
  assert.equal(itemFrom('fcnbc', r('https://www.cnbc.com/select/best-1-year-cds/')), null);
  assert.equal(itemFrom('fcnbc', r('https://www.cnbc.com/economy/')), null);
  assert.equal(itemFrom('fcnbc', r('https://www.cnbc.com/video/2026/12/05/x.html')), null);
  const x = itemFrom('fcna', { title: '台股開盤', link: 'https://www.cna.com.tw/news/afe/1.aspx', at: '2026-12-05T01:00:00.000Z', cats: [] }, { tw: () => '台股开盘' });
  assert.deepEqual([x.src, x.lang, x.t, x.full], ['fcna', 'zh', '台股开盘', undefined]);
});

test('财经新闻: 留三天, 美联储留一个星期; 上次存着的 CNBC 付费文章也去掉', () => {
  const now = Date.parse('2026-12-06T00:00:00Z');
  const h = (n) => new Date(now - n * 3600000).toISOString();
  const prev = [
    { id: 'fcns-a', src: 'fcns', t: '两天前', u: 'https://www.chinanews.com.cn/cj/a.shtml', at: h(48) },
    { id: 'fcns-b', src: 'fcns', t: '四天前', u: 'https://www.chinanews.com.cn/cj/b.shtml', at: h(96) },
    { id: 'ffed-a', src: 'ffed', t: 'FOMC statement', u: 'https://www.federalreserve.gov/a.htm', at: h(120) },
    { id: 'ffed-b', src: 'ffed', t: 'Old minutes', u: 'https://www.federalreserve.gov/b.htm', at: h(24 * 8) },
    { id: 'fcnbc-a', src: 'fcnbc', t: 'Club', u: 'https://www.cnbc.com/investingclub/2026/12/05/x.html', at: h(1) },
  ];
  assert.deepEqual(
    merge({ prev, now }).map((x) => x.id),
    ['fcns-a', 'ffed-a'],
  );
});

// 假的网站: 一家新闻、两家财经新闻 (failFin: 财经的都拿不到)
function fakeWeb(now, { failFin = false } = {}) {
  const at = (h) => new Date(now - h * 3600000).toUTCString();
  const pages = {
    'https://www.chinanews.com.cn/rss/importnews.xml': rss(`<item><title>中新 要闻</title><link>https://www.chinanews.com.cn/1.shtml</link><pubDate>${at(1)}</pubDate></item>`),
    'https://www.chinanews.com.cn/rss/finance.xml': rss(`<item><title>中新 财经</title><link>https://www.chinanews.com.cn/cj/1.shtml</link><pubDate>${at(2)}</pubDate></item>`),
    'https://www.federalreserve.gov/feeds/press_monetary.xml': rss(`<item><title>Federal Reserve issues FOMC statement</title><link>https://www.federalreserve.gov/newsevents/pressreleases/monetary1.htm</link><pubDate>${at(50)}</pubDate></item>`),
  };
  return async (url) => {
    if (failFin && url !== 'https://www.chinanews.com.cn/rss/importnews.xml') return new Response('', { status: 404 });
    return pages[url] !== undefined ? new Response(pages[url]) : new Response('', { status: 404 });
  };
}

test('财经新闻: 放在 fin 里, 不混进邸报的 items; 拿不到时用上次的', async () => {
  const realFetch = globalThis.fetch;
  const log = () => {};
  try {
    const now = Date.parse('2026-12-05T12:00:00Z');
    globalThis.fetch = fakeWeb(now);
    const first = await collect({ now, guardianKey: '', log });
    assert.deepEqual(
      first.index.items.map((x) => x.src),
      ['cns'],
    );
    assert.deepEqual(
      first.index.fin.map((x) => [x.src, x.lang, x.t]),
      [
        ['fcns', 'zh', '中新 财经'],
        ['ffed', 'en', 'Federal Reserve issues FOMC statement'],
      ],
    );
    assert.equal(first.index.sources.ffed.name, 'Federal Reserve');

    // 一小时后财经的都拿不到: 上次的留着
    const later = now + 3600000;
    globalThis.fetch = fakeWeb(later, { failFin: true });
    const second = await collect({ prev: first.index, prevArticles: first.articles, now: later, guardianKey: '', log });
    assert.deepEqual(
      second.index.fin.map((x) => x.src),
      ['fcns', 'ffed'],
    );
    assert.ok(!second.index.items.some((x) => SOURCES[x.src].fin));
  } finally {
    globalThis.fetch = realFetch;
  }
});

// ---- 汇率、金价 (js/finance.js) ----

const FX = {
  amount: 1,
  base: 'USD',
  rates: {
    '2026-12-03': { CNY: 6.6587, EUR: 0.92362, GBP: 0.7703, JPY: 160.35, HKD: 7.8329, CAD: 1.426, AUD: 1.5113, KRW: 1321.5 },
    '2026-12-04': { CNY: 6.6706, EUR: 0.92584, GBP: 0.77227, JPY: 161.05, HKD: 7.8338, CAD: 1.4269, AUD: 1.5225, KRW: 1319.85 },
    '2026-12-02': { CNY: 6.6605, EUR: 0.92115, GBP: 0.7681, JPY: 161.36, HKD: 7.8364, CAD: 1.4257, AUD: 1.5094, KRW: 1327.39 },
  },
};
const GOLD = { currency: 'CNY', exchangeRate: 6.6806, price: 25353.8784353012, symbol: 'XAU', updatedAt: '2026-12-06T01:56:47Z' };

test('汇率: 问最近两个星期 (以美元为底); 外币换成人民币, 日元韩元按 100 个; 跟前一天比涨跌', () => {
  assert.equal(fxUrl(Date.parse('2026-12-06T02:00:00Z')), 'https://api.frankfurter.dev/v1/2026-11-22..?base=USD&symbols=CNY,EUR,GBP,JPY,HKD,CAD,AUD,KRW');
  assert.equal(cnyOf('USD', FX.rates['2026-12-04']), 6.6706);
  assert.ok(Math.abs(cnyOf('EUR', FX.rates['2026-12-04']) - 6.6706 / 0.92584) < 1e-9);
  assert.equal(cnyOf('TWD', FX.rates['2026-12-04']), null);
  const fx = fxFrom(FX);
  assert.equal(fx.date, '2026-12-04'); // 日子没按次序也认得出最后一天
  assert.equal(fx.prevDate, '2026-12-03');
  assert.deepEqual(
    fx.rows.map((r) => r.code),
    CURRENCIES.map((c) => c.code),
  );
  const jpy = fx.rows.find((r) => r.code === 'JPY');
  assert.equal(jpy.per, 100);
  assert.equal(rateText(jpy.cny), '4.1419');
  const usd = fx.rows[0];
  assert.equal(changeText(usd.change), '+0.18%');
  assert.equal(changeText(fx.rows.find((r) => r.code === 'EUR').change), '−0.06%');
  assert.equal(changeText(0.0001), '0.00%');
  assert.equal(changeText(null), '');
  assert.equal(fxFrom({ rates: {} }), null);
  assert.equal(fxFrom(null), null);
  // 只有一天: 没有涨跌
  assert.equal(fxFrom({ rates: { '2026-12-04': FX.rates['2026-12-04'] } }).rows[0].change, null);
});

test('金价: 人民币每盎司 → 元/克; 除以它用的汇率就是美元/盎司', () => {
  assert.equal(GOLD_URL, 'https://api.gold-api.com/price/XAU/CNY');
  const g = goldFrom(GOLD);
  assert.equal(moneyText(g.usdOz), '3,795.15');
  assert.equal(moneyText(g.cnyGram), '815.15');
  assert.ok(Math.abs(g.cnyGram * OZ_GRAMS - GOLD.price) < 1e-6);
  assert.equal(g.at, '2026-12-06T01:56:47Z');
  assert.equal(goldFrom({ price: 0, exchangeRate: 7 }), null);
  assert.equal(goldFrom({}), null);
  assert.equal(shortDay('2026-12-04'), '12月4日');
  assert.equal(rateText(816.123), '816.12');
});

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test('汇率、金价: 存在这台设备上; 金价一分钟、汇率一小时内不再拿; 拿不到用上次的', async () => {
  const storage = memStorage();
  const calls = [];
  let fail = false;
  const fetchOne = async (url) => {
    calls.push(url);
    if (fail) throw new Error('断网');
    return url.includes('gold-api') ? GOLD : FX;
  };
  const now = Date.parse('2026-12-06T02:00:00Z');
  const a = await loadMarket({ now, storage, fetchOne });
  assert.equal(calls.length, 2);
  assert.equal(a.fx.data.date, '2026-12-04');
  assert.equal(a.gold.stale, false);
  assert.deepEqual(Object.keys(cachedMarket(storage)).sort(), ['fx', 'gold']);

  // 半分钟后: 都不拿
  await loadMarket({ now: now + 30000, storage, fetchOne });
  assert.equal(calls.length, 2);
  // 两分钟后: 只拿金价
  await loadMarket({ now: now + 120000, storage, fetchOne });
  assert.deepEqual(calls.slice(2), [GOLD_URL]);
  // 两小时后断网: 用上次的, 标上 stale
  fail = true;
  const c = await loadMarket({ now: now + 7200000, storage, fetchOne });
  assert.equal(c.fx.stale, true);
  assert.equal(c.gold.stale, true);
  assert.equal(c.gold.data.usdOz, a.gold.data.usdOz);
  // 一次都没拿到过又断网: null
  const none = await loadMarket({ now, storage: memStorage(), fetchOne });
  assert.deepEqual(none, { fx: null, gold: null });
});

test('财经新闻页: 一种语言的, 新的在前; 旧的新闻文件没有 fin 也不出错', () => {
  const data = {
    fin: [
      { id: 'a', src: 'fcns', lang: 'zh', t: '旧', u: 'https://a', at: '2026-12-04T01:00:00.000Z' },
      { id: 'b', src: 'fnpr', lang: 'en', t: 'B', u: 'https://b', at: '2026-12-05T01:00:00.000Z' },
      { id: 'c', src: 'fcna', lang: 'zh', t: '新', u: 'https://c', at: '2026-12-05T02:00:00.000Z' },
    ],
  };
  assert.deepEqual(
    finItems(data, 'zh').map((x) => x.id),
    ['c', 'a'],
  );
  assert.deepEqual(
    finItems(data, 'en').map((x) => x.id),
    ['b'],
  );
  assert.deepEqual(finItems({ items: [] }, 'zh'), []);
  assert.equal(finHref('en'), '#/finance/en');
  assert.equal(finHref('zh'), '#/finance');
});
