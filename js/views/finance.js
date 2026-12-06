// 财经 (v1.89, 用户 2026-12-05 要的): #/finance 中文新闻、#/finance/en 英文新闻
//   上面金价、汇率两块 (两页一样), 下面财经新闻 (像邸报的快讯: 时间、哪家、标题, 点了去原网站; 按今天、昨天……分开)
//   数据从哪来见 ../finance.js; 新闻跟邸报同一个文件, 页面架子、快讯的一行也跟邸报共用 (./news.js)
// 用户要页面简洁: 不写说明, 出处只在块的右上角写个名字
// v1.89.2: 原来叫「金融经济」(用户随口说的, 我照搬了), 用户说重复, 改叫「财经」(用户选的); 下面那块跟着从「财经新闻」改叫「新闻」

import { h, fill, icon } from '../dom.js';
import { agoText, byDay, dayLabel, seenIds } from '../news.js';
import { newsPage, langTabs, brokenNote, liveRow } from './news.js';
import { loadMarket, cachedMarket, finItems, finHref, rateText, changeText, moneyText, shortDay } from '../finance.js';

const REFRESH_MS = 60 * 1000; // 开着时多久看一次 (金价一分钟; 新闻三分钟内拿过的不再拿, 见 newsPage 的 maxAge)
const NEWS_MAX_AGE = 3 * 60 * 1000 - 10000;
const ECB_URL = 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html';

const ext = (href, cls, ...children) => h('a', { class: cls, href, target: '_blank', rel: 'noopener' }, ...children);

// 块的头: 名字, 右边出处 (没连上网时加一句)
const cardHead = (title, src, href, stale) => h('div', { class: 'fin-head' }, h('h2', {}, title), h('span', { class: 'fin-src small' }, stale ? h('span', { class: 'fin-stale' }, '没连上网') : null, ext(href, '', src)));

function goldBody(g, loading) {
  const head = cardHead('金价', 'gold-api.com', 'https://gold-api.com/', g?.stale);
  if (!g) return [head, h('p', { class: 'muted' }, loading ? '正在拿……' : '没拿到金价。')];
  const row = (n, unit) => h('p', { class: 'fin-price' }, h('strong', {}, moneyText(n)), h('span', { class: 'fin-unit' }, unit));
  return [head, h('div', { class: 'fin-prices' }, row(g.data.usdOz, '美元/盎司'), row(g.data.cnyGram, '元/克'))];
}

function fxBody(f, loading) {
  if (!f) return [cardHead('汇率', '欧洲央行', ECB_URL), h('p', { class: 'muted' }, loading ? '正在拿……' : '没拿到汇率。')];
  const dir = (p) => (p >= 0.005 ? ' up' : p <= -0.005 ? ' down' : '');
  return [
    cardHead('汇率', `欧洲央行 ${shortDay(f.data.date)}`, ECB_URL, f.stale),
    h(
      'table',
      { class: 'fin-fx' },
      h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', { scope: 'col' }, '人民币'), h('th', { scope: 'col' }, '涨跌'))),
      h(
        'tbody',
        {},
        f.data.rows.map((r) => h('tr', {}, h('th', { scope: 'row' }, r.per > 1 ? `${r.per} ${r.name}` : r.name), h('td', {}, rateText(r.cny)), h('td', { class: `fin-chg${dir(r.change)}` }, changeText(r.change)))),
      ),
    ),
  ];
}

// 金价、汇率: 只做一次 (重画新闻时搬过去, 不重新拿)
function marketParts() {
  const gold = h('section', { class: 'fin-card fin-gold', 'aria-label': '金价' });
  const fx = h('section', { class: 'fin-card', 'aria-label': '汇率' });
  const el = h('div', { class: 'fin-market' }, gold, fx);
  const draw = (m, loading = false) => {
    fill(gold, goldBody(m.gold, loading));
    fill(fx, fxBody(m.fx, loading));
  };
  const c = cachedMarket();
  draw({ gold: c.gold?.data ? { ...c.gold, stale: false } : null, fx: c.fx?.data ? { ...c.fx, stale: false } : null }, true);
  const refresh = () => loadMarket().then((m) => draw(m));
  refresh();
  return { el, refresh };
}

function newsBox(data, lang) {
  const items = finItems(data, lang);
  const seen = seenIds();
  return h(
    'section',
    { class: 'news-flash fin-news', 'aria-label': '新闻' },
    h('div', { class: 'fin-news-head' }, h('h2', { class: 'news-flash-head' }, '新闻'), langTabs(lang, finHref)),
    items.length ? h('ul', { class: 'news-live-list news-flash-list fin-news-list' }, byDay(items).map((g) => [h('li', { class: 'fin-day' }, dayLabel(g.day)), g.items.map((x) => liveRow(data, x, seen))])) : h('p', { class: 'muted' }, '还没有财经新闻。'),
  );
}

export function renderFinance(ctx, lang = 'zh') {
  const market = marketParts();
  const page = newsPage(
    'fin-page',
    ({ data, ...rec }, { refresh }) => [
      h(
        'header',
        { class: 'fin-top' },
        h('h1', {}, '财经'),
        h(
          'span',
          { class: 'news-head-tools' },
          h('span', { class: 'news-updated muted small' }, `${agoText(data.at)}更新`),
          h(
            'button',
            {
              class: 'icon-btn',
              type: 'button',
              'aria-label': '刷新',
              title: '刷新',
              onclick: () => {
                market.refresh();
                refresh(true);
              },
            },
            icon('refresh', 18),
          ),
        ),
      ),
      rec.stale ? h('p', { class: 'news-stale' }, '没连上网，这是上次的新闻。') : null,
      brokenNote(data, rec),
      market.el,
      newsBox(data, lang),
    ],
    { maxAge: NEWS_MAX_AGE, title: '财经' },
  );
  const timer = setInterval(() => {
    if (!page.box.isConnected) return;
    market.refresh();
    page.refresh();
  }, REFRESH_MS);
  return { title: '财经', el: page.box, cleanup: () => clearInterval(timer) };
}
