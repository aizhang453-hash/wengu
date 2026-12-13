// 新闻 (v1.74): 拿新闻、存一份在这台设备上 (断网也能看上次的), 还有页面要用的小工具。
// v1.92 邸报改成打开 Yahoo 新闻, v1.93 财经改成打开雅虎财经: 这里拿的只给首页 (今日一图、历史上的今天, 自动更新断了的提醒; views/homedaily.js) 用
//
// 新闻从哪来: GitHub Actions 每 15 分钟拿一次各家的新闻 (tools/news.mjs), 放在仓库 news 分支:
//   latest.json  所有新闻的标题、时间、链接; 财经新闻在 fin 里 (旧版的温故还在用); 今日一图、历史上的今天在 days 里; 有哪几家见 tools/news.mjs 的 SOURCES
//   a/<编号>.json 邸报能读全文的那几家 (还在拿, 旧版的温故还在用; 新的不读了)
// 先从 GitHub 拿 (raw.githubusercontent.com), 拿不到再试 jsDelivr (同一份文件, 国内有时候更好连)。
// 在自己电脑上跑 (npm start) 时先用本地的 news/ (node tools/news.mjs 生成的)。
// 拿到的存在 IndexedDB (不放 localStorage: 那里放卡片, 空间要留着)。

import { SITE } from './platform.js';

const [, OWNER, REPO] = /^https:\/\/([^.]+)\.github\.io\/([^/]+)\//.exec(SITE) ?? [];
export const NEWS_BASES = [`https://raw.githubusercontent.com/${OWNER}/${REPO}/news/`, `https://cdn.jsdelivr.net/gh/${OWNER}/${REPO}@news/`];
export const FRESH_MS = 5 * 60 * 1000; // 五分钟内拿过的不再拿 (新闻每 15 分钟才更新一次)

// 自动更新断了的提醒 (v1.77): 接力 15 分钟拿一次, 新闻一个小时都没变, 多半是断了。
// 只提醒网站的主人 (同步设置里的 GitHub 账号就是放网站的那个): 只有主人能去 GitHub 点 Run workflow 接上
export const BROKEN_MS = 60 * 60 * 1000;
export const ACTIONS_URL = `https://github.com/${OWNER}/${REPO}/actions/workflows/news.yml`;
// 新闻断了多少分钟 (没断返回 0)
export function brokenMinutes(data, now = Date.now()) {
  const t = Date.parse(data?.at);
  return Number.isFinite(t) && now - t > BROKEN_MS ? Math.round((now - t) / 60000) : 0;
}
// 同步设置 (sync.js 的 loadConfig) 是不是网站主人的
export const ownsSite = (config) => Boolean(config?.owner && OWNER && String(config.owner).toLowerCase() === OWNER.toLowerCase());

// ---- 存在这台设备上 ----

const DB_NAME = 'wengu-news';
const STORE = 'kv';
let dbPromise = null;
function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}
async function idb(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
const idbGet = (key) => idb('readonly', (s) => s.get(key)).catch(() => null);
const idbPut = (key, value) => idb('readwrite', (s) => s.put(value, key)).catch(() => {});
const idbKeys = () => idb('readonly', (s) => s.getAllKeys()).catch(() => []);
const idbDel = (keys) => (keys.length ? idb('readwrite', (s) => keys.forEach((k) => s.delete(k))).catch(() => {}) : Promise.resolve());

// 文件像不像样
export function validIndex(d) {
  return Boolean(d && d.v === 2 && d.sources && typeof d.sources === 'object' && Array.isArray(d.items) && d.items.length);
}

// 从哪几个地方拿 (按先后试)
export function newsBases(loc = globalThis.location) {
  const local = loc && (loc.hostname === 'localhost' || loc.hostname === '127.0.0.1') ? [new URL('news/', loc.href).href] : [];
  return [...local, ...NEWS_BASES];
}

async function fetchJson(url, ms = 10000) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), ms) : null;
  try {
    const res = await fetch(url, { cache: 'no-cache', signal: ctl?.signal });
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// 上次拿到的 { data, at } (没有: null)
export async function cachedIndex() {
  const rec = await idbGet('index');
  return rec && validIndex(rec.data) ? rec : null;
}

// 拿新闻: 五分钟内拿过的直接用存着的 (maxAge 可以改); 不然去拿, 拿不到就用存着的 (stale: true)。
// 返回 { data, at, stale, error }; 一次都没拿到过又没网: data 是 null
export async function loadIndex({ force = false, maxAge = FRESH_MS, now = Date.now(), bases = newsBases(), fetchOne = fetchJson } = {}) {
  const cached = await cachedIndex();
  if (!force && cached && now - cached.at < maxAge) return { ...cached, stale: false };
  let error = null;
  let older = false;
  for (const base of bases) {
    try {
      const data = await fetchOne(`${base}latest.json`);
      if (!validIndex(data)) throw new Error('格式不对');
      // 备用的地方可能还是旧的: 比存着的还旧就不要
      if (cached?.data.at && data.at && data.at < cached.data.at) {
        older = true;
        continue;
      }
      const rec = { data, at: now };
      await idbPut('index', rec);
      dropArticles();
      return { ...rec, stale: false };
    } catch (e) {
      error = e;
    }
  }
  if (cached) return { ...cached, stale: !older, error: older ? null : error };
  return { data: null, at: 0, stale: true, error };
}

// 以前邸报存在这台设备上的全文 (v1.92 起不用了): 删掉
export async function dropArticles() {
  const keys = await idbKeys();
  await idbDel(keys.filter((k) => String(k).startsWith('a:')));
}

const pad = (n) => String(n).padStart(2, '0');
export const localDay = (iso) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// ---- 今日一图、历史上的今天 (v1.81): 新闻里存着 UTC 的昨天、今天、明天三天 (tools/news.mjs 的 wikiDays), 按这台设备的日期挑 ----
export const todayOf = (data, now = Date.now()) => data?.days?.[localDay(new Date(now).toISOString())] ?? null;
