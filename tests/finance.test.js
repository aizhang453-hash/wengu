// 财经新闻怎么拿、怎么存 (tools/news.mjs; v1.89 起)。v1.93 温故的财经页改成打开雅虎财经, 不再显示这些; 旧版的温故还在用, 照常拿
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemFrom, merge, collect, options, SOURCES } from '../tools/news.mjs';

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
