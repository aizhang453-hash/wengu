// 财经页 (./finance.js) 的新闻用的页面架子和一行一条 (v1.74 起是「邸报」的; v1.92 邸报改成打开 Yahoo 新闻 (menu.js), 邸报自己的页面去掉了,
//   天气、今日一图、历史上的今天搬到首页 (./homedaily.js), 每日猜词、文章页、点词查意思不要了)
// 用户要页面简洁: 不写「点了去原网站看」这种说明, 不按来源分

import { h, fill, toast } from '../dom.js';
import { loadConfig } from '../sync.js';
import { loadIndex, cachedIndex, LANGS, brokenMinutes, ownsSite, ACTIONS_URL, clock, markSeen } from '../news.js';

const ext = (href, ...children) => h('a', { href, target: '_blank', rel: 'noopener' }, ...children);

// 一页的架子: 先画存着的, 再去拿新的; 拿来的跟画着的不一样才重画 (停在原来的地方)
export function newsPage(cls, draw, { maxAge, title = '财经' } = {}) {
  const box = h('section', { class: `news-page ${cls}`, 'aria-live': 'polite' }, h('p', { class: 'muted news-wait' }, '正在拿新闻……'));
  let shown = null; // 画着的是哪一份 (data.at)
  let shownStale = null;
  const paint = (rec) => {
    const y = window.scrollY;
    const first = shown === null;
    fill(box, draw(rec, { refresh }));
    if (!first) window.scrollTo(0, y);
    shown = rec.data.at;
    shownStale = rec.stale;
  };
  const refresh = (force = false) =>
    loadIndex({ force, maxAge }).then((rec) => {
      if (!box.isConnected && shown !== null) return;
      if (!rec.data) return shown === null && fill(box, offline(() => refresh(true), title));
      const same = shown === rec.data.at;
      if (!same || rec.stale !== shownStale) paint(rec);
      if (force === true) toast(rec.stale ? '没连上网，还是上次的新闻' : same ? '已经是最新的了' : '新闻更新好了');
    });
  cachedIndex().then((rec) => {
    if (rec && shown === null) paint({ ...rec, stale: false });
    refresh();
  });
  return { box, refresh };
}

function offline(retry, title) {
  return h('div', { class: 'empty' }, h('h1', {}, title), h('p', {}, '还没拿到新闻，连上网再试一次。'), h('button', { class: 'btn primary', type: 'button', onclick: retry }, '再试一次'));
}

const srcName = (data, x) => data.sources[x.src]?.name ?? x.src;

// 中文 | English
export const langTabs = (lang, href) => h('nav', { class: 'news-langs', 'aria-label': '语言' }, Object.entries(LANGS).map(([k, name]) => h('a', { class: `news-lang${k === lang ? ' on' : ''}`, href: href(k), 'aria-current': k === lang ? 'page' : null }, name)));

// 自动更新断了 (一个小时没有新的): 只提醒网站的主人, 给去 GitHub 接上的链接
export function brokenNote(data, rec) {
  const min = rec.stale ? 0 : brokenMinutes(data);
  if (!min || !ownsSite(loadConfig())) return null;
  return h('p', { class: 'news-broken' }, `新闻已经 ${min < 120 ? `${min} 分钟` : `${Math.floor(min / 60)} 小时`}没更新了，自动更新可能断了。`, ext(ACTIONS_URL, '去 GitHub 点「Run workflow」接上'));
}

// 评论文章 (v1.81): 台名后面一个「评论」
const opTag = (x) => (x.op ? h('span', { class: 'news-op' }, '评论') : null);
// 点过的 (v1.81): 记下来, 马上变灰
const seenClick = (x) => (e) => {
  markSeen(x.id);
  e.currentTarget.classList.add('seen');
};

// 新闻的一条: 时间、哪家、标题 (在新的网页里打开原网站)
// v1.81.1: 台名后面灰色小框「外部网站」(用户 v1.75 就要过, 当时没加; 名字用户在 外部网站 / 外部链接 / 原网站 / 站外 里选的)
const externalTag = (x) => (x.full ? null : h('span', { class: 'news-src-tag' }, '外部网站'));
export function liveRow(data, x, seen) {
  return h(
    'li',
    {},
    h('a', { class: `news-live-row${seen.has(x.id) ? ' seen' : ''}`, href: x.u, target: '_blank', rel: 'noopener', onclick: seenClick(x) }, h('time', { class: 'news-live-time', datetime: x.at }, clock(x.at)), h('span', { class: 'news-live-text' }, h('span', { class: 'news-live-src' }, h('span', { class: 'news-src' }, srcName(data, x)), opTag(x), externalTag(x)), h('span', { class: 'news-live-title' }, x.t))),
  );
}
