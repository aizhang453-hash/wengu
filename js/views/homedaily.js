// 首页最下面的天气、今日一图、历史上的今天 (v1.92: 原来在邸报页上; 邸报改成去 Yahoo 新闻, 这三样用户要放首页)
// 天气数据: Open-Meteo (见 ../weather.js); 今日一图、历史上的今天: 新闻的文件 (../news.js 的 latest.json, tools/news.mjs 的 wikiDays)
// v1.93: 财经页改成去雅虎财经, 原来在财经页上的「自动更新可能断了」提醒 (只给网站主人看) 搬到这里 (用户选的)

import { h, fill, openDialog } from '../dom.js';
import { cachedIndex, loadIndex, todayOf, brokenMinutes, ownsSite, ACTIONS_URL, FRESH_MS } from '../news.js';
import { loadConfig } from '../sync.js';
import { savedPlace, savePlace, loadWeather, loadWorld, locate, searchPlaces, weatherText, windText, uvText, aqiText, moonPhase, lifeTips } from '../weather.js';

const WIKI_MAX_AGE = 60 * 60 * 1000; // 维基的这两样 6 小时才换一次, 一个小时内拿过的不再拿

const ext = (href, ...children) => h('a', { href, target: '_blank', rel: 'noopener' }, ...children);

// ---- 天气 (v1.76 在邸报上, v1.80 照报纸的天气版做成一块; v1.92 搬到首页) ----
const round = (x) => Math.round(Number(x));
const WEEK = '日一二三四五六';
const dayName = (iso, i) => {
  const [y, m, d] = String(iso).split('-').map(Number);
  if (!y) return '';
  return `${i === 0 ? '明天' : `周${WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}`} ${d}日`;
};
const md = (date) => `${date.getMonth() + 1}月${date.getDate()}日`;

function weatherBoxBody(place, w, world, change) {
  if (!place) return [h('div', { class: 'wx-head' }, h('h2', {}, '天气')), h('button', { class: 'btn small', type: 'button', onclick: change }, '填城市看天气')];
  if (!w) return [h('div', { class: 'wx-head' }, h('h2', {}, '天气'), h('button', { class: 'link-btn', type: 'button', onclick: change }, `${place.name} · 换城市`)), h('p', { class: 'muted' }, '天气拿不到，等一下再看。')];
  const t = w.today ?? {};
  const moon = moonPhase();
  const fact = (k, v) => (v ? h('div', {}, h('dt', {}, k), h('dd', {}, v)) : null);
  const tips = lifeTips(t);
  return [
    h('div', { class: 'wx-head' }, h('h2', {}, '天气'), h('button', { class: 'link-btn', type: 'button', onclick: change }, `${place.name} · 换城市`)),
    h(
      'div',
      { class: 'wx-main' },
      h(
        'div',
        { class: 'wx-today' },
        h('div', { class: 'wx-now' }, h('span', { class: 'wx-temp' }, `${round(w.now.t)}°`), h('span', { class: 'wx-now-text' }, h('strong', {}, weatherText(w.now.code) || weatherText(t.code)), h('span', { class: 'muted' }, [w.now.feels !== null && w.now.feels !== undefined ? `体感 ${round(w.now.feels)}°` : '', `今天 ${round(t.min)}° ～ ${round(t.max)}°`].filter(Boolean).join(' · ')))),
        h(
          'dl',
          { class: 'wx-facts' },
          fact('降水概率', t.rain !== null && t.rain !== undefined ? `${round(t.rain)}%` : ''),
          fact('风', windText(w.now.wind, w.now.windDir)),
          fact('湿度', w.now.humidity !== null && w.now.humidity !== undefined ? `${round(w.now.humidity)}%` : ''),
          fact('紫外线', t.uv !== null && t.uv !== undefined ? `${uvText(t.uv)}（${round(t.uv)}）` : ''),
          fact('空气', w.air ? `${aqiText(w.air.aqi)}（AQI ${w.air.aqi}${w.air.pm25 !== null ? `，PM2.5 ${round(w.air.pm25)}` : ''}）` : ''),
          fact('日出 · 日落', t.sunrise && t.sunset ? `${t.sunrise} · ${t.sunset}` : ''),
          fact('月相', `${moon.name} · ${md(moon.nextFull)}满月`),
          fact('昨天', w.yesterday ? `${round(w.yesterday.min)}° ～ ${round(w.yesterday.max)}°` : ''),
        ),
        tips.length ? h('p', { class: 'wx-tips' }, tips.map(([k, v]) => h('span', {}, h('b', {}, k), v))) : null,
      ),
      w.days?.length
        ? h(
            'ol',
            { class: 'wx-days', 'aria-label': '未来几天' },
            w.days.map((d, i) => h('li', {}, h('span', { class: 'wx-day' }, dayName(d.date, i)), h('span', { class: 'wx-day-text' }, weatherText(d.code)), h('span', { class: 'wx-day-temp' }, `${round(d.min)}° ～ ${round(d.max)}°`), h('span', { class: 'wx-day-rain muted' }, d.rain !== null && d.rain !== undefined ? `${round(d.rain)}%` : ''))),
          )
        : null,
    ),
    world?.length ? h('div', { class: 'wx-world' }, h('h3', {}, '世界各地'), h('ul', {}, world.map((c) => h('li', {}, h('span', { class: 'wx-city' }, c.name), h('span', { class: 'muted' }, weatherText(c.code)), h('span', {}, `${round(c.min)}° ～ ${round(c.max)}°`))))) : null,
  ];
}

let located = false; // 自动定位的: 打开温故以后只再定位一次 (首页常常重画, 不用每次都定位)
function weatherBox() {
  const box = h('section', { class: 'wx', 'aria-label': '天气' });
  const show = (place, w, world) => fill(box, weatherBoxBody(place, w, world, () => placeDialog()));
  const update = async (place) => {
    if (!place) return show(null, null, null);
    const [w, world] = await Promise.all([loadWeather(place), loadWorld()]);
    show(place, w, world);
  };
  // 没填过地方的不自动定位 (不一打开首页就问要不要给位置), 点「填城市看天气」里有「用我现在的位置」
  const start = async () => {
    const place = savedPlace();
    if (!place || !place.auto || located) return update(place);
    located = true;
    try {
      const here = await locate();
      savePlace(here);
      update(here);
    } catch {
      update(place);
    }
  };
  function placeDialog() {
    const input = h('input', { type: 'search', class: 'input', placeholder: '城市名，比如 纽约、上海、London', enterkeyhint: 'search' });
    const list = h('div', { class: 'weather-results' });
    const pick = (place) => {
      savePlace(place);
      dialog.close();
      update(place);
    };
    const search = async () => {
      const q = input.value.trim();
      if (!q) return;
      fill(list, h('p', { class: 'muted' }, '正在找……'));
      try {
        const found = await searchPlaces(q);
        fill(list, found.length ? found.map((p) => h('button', { class: 'weather-place', type: 'button', onclick: () => pick({ name: p.name, lat: p.lat, lon: p.lon, auto: false }) }, h('strong', {}, p.name), p.detail ? h('span', { class: 'muted small' }, ` ${p.detail}`) : null)) : h('p', { class: 'muted' }, '没找到这个地方。'));
      } catch {
        fill(list, h('p', { class: 'muted' }, '没连上网，等一下再试。'));
      }
    };
    // 中文输入法正在选字时的回车不算 (不然拼音还没变成字就去搜了)
    input.addEventListener('keydown', (e) => e.key === 'Enter' && !e.isComposing && (e.preventDefault(), search()));
    const here = h('button', { class: 'btn small', type: 'button', onclick: async () => {
      fill(list, h('p', { class: 'muted' }, '正在定位……'));
      try {
        pick(await locate());
      } catch (e) {
        fill(list, h('p', { class: 'muted' }, e?.code === 1 ? '没有位置权限，可以在上面填城市。' : '定位不了，可以在上面填城市。'));
      }
    } }, '用我现在的位置');
    const place = savedPlace();
    const dialog = openDialog({
      title: '天气',
      // Open-Meteo 的数据是 CC BY 4.0, 要写出处
      body: [place ? h('p', { class: 'muted small' }, `现在是：${place.name}${place.auto ? '（自动定位）' : ''}`) : null, h('div', { class: 'row weather-search' }, input, h('button', { class: 'btn primary small', type: 'button', onclick: search }, '找')), here, list, h('p', { class: 'muted small weather-credit' }, '天气数据：', ext('https://open-meteo.com/', 'Open-Meteo.com'), '　地名：', ext('https://www.openstreetmap.org/copyright', '© OpenStreetMap'))],
    });
    input.focus();
  }
  start();
  return box;
}

// ---- 今日一图、历史上的今天 (v1.81 在邸报上, v1.92 搬到首页): 维基百科每天的; 写明作者、许可、来自维基百科 ----
const LICENSES = { 'Public domain': '公有领域' };
function pictureBox(today) {
  const p = today?.pic;
  if (!p?.src) return null;
  const cap = p.zh;
  const lic = LICENSES[p.lic] ?? p.lic;
  return h(
    'section',
    { class: 'news-potd', 'aria-label': '今日一图' },
    h('h2', {}, '今日一图'),
    h(
      'figure',
      {},
      h('a', { class: 'news-potd-pic', href: p.page, target: '_blank', rel: 'noopener' }, h('img', { src: p.src, alt: cap ?? '', width: p.w, height: p.h, loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', onerror: (e) => e.target.closest('.news-potd')?.remove() })),
      h('figcaption', {}, cap ? h('p', { class: 'news-potd-cap' }, cap) : null, h('p', { class: 'news-credit' }, `图：${p.by ?? '佚名'} · `, p.licUrl ? ext(p.licUrl, lic) : lic, ' · ', ext(p.page, '维基共享资源'))),
    ),
  );
}

function historyBox(today) {
  const list = today?.zh;
  if (!list?.length) return null;
  const now = new Date();
  const [m, d] = [now.getMonth() + 1, now.getDate()];
  const page = `https://zh.wikipedia.org/wiki/${m}月${d}日`;
  return h(
    'section',
    { class: 'news-otd', 'aria-label': '历史上的今天' },
    h('div', { class: 'news-otd-head' }, h('h2', {}, '历史上的今天'), h('span', { class: 'news-credit' }, ext(page, '维基百科'), ' · CC BY-SA')),
    h('ul', { class: 'news-otd-list' }, list.map((x) => h('li', {}, h('span', { class: 'news-otd-year' }, x.y < 0 ? `前${-x.y}年` : `${x.y}年`), h('span', {}, x.t)))),
  );
}

// 自动更新断了 (一个小时没有新的, v1.77): 只提醒网站的主人, 给去 GitHub 接上的链接
function brokenNote(rec) {
  const min = rec?.data && !rec.stale ? brokenMinutes(rec.data) : 0;
  if (!min) return null;
  return h('p', { class: 'news-broken' }, `新闻已经 ${min < 120 ? `${min} 分钟` : `${Math.floor(min / 60)} 小时`}没更新了，自动更新可能断了。`, ext(ACTIONS_URL, '去 GitHub 点「Run workflow」接上'));
}

// 首页用的: 天气一块, 下面今日一图、历史上的今天 (先画存着的, 再去拿新的)
export function homeDaily() {
  const owner = ownsSite(loadConfig());
  const note = h('div', { class: 'home-broken' });
  const wiki = h('div', { class: 'home-wiki' });
  let shown = null;
  const paint = (rec, fresh = false) => {
    if (owner && fresh) fill(note, brokenNote(rec));
    const today = rec?.data ? todayOf(rec.data) : null;
    const key = JSON.stringify(today);
    if (!today || key === shown) return;
    shown = key;
    fill(wiki, pictureBox(today), historyBox(today));
  };
  cachedIndex()
    .then((rec) => {
      paint(rec);
      // 网站主人要看自动更新断没断: 五分钟内拿过的才算数
      return loadIndex({ maxAge: owner ? FRESH_MS : WIKI_MAX_AGE });
    })
    .then((rec) => paint(rec, true))
    .catch(() => {});
  return h('div', { class: 'home-daily' }, weatherBox(), note, wiki);
}
