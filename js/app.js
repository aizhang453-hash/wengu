// 入口: 按网址 # 后面的部分决定显示哪一页
//   #/                    首页 (所有卡片集)
//   #/new                 新建卡片集
//   #/import              新建卡片集, 打开「导入」
//   #/search/<字>         搜索
//   #/games               学习游戏 (#/games/<游戏>: 先选上那个游戏), 再挑拿哪个卡片集玩
//   #/arcade              游戏厅 (学累了玩的), #/arcade/pinball 弹珠台, #/arcade/draft 人生草稿
//   #/mistakes            错题集: 所有题目集 (#/mistakes/set/<题目集> 一个题目集;
//                         #/mistakes/new 记一道, #/mistakes/import 拍照让 AI 记 (后面加 /<题目集>: 先选上那个题目集), #/mistakes/<id>/edit 改,
//                         #/mistakes/review 重做今天该做的, /review/all 还没掌握的全做, /review/<id> 只做一道,
//                         /review/set:<题目集> 这个题目集今天该做的 (再加 /all 还没掌握的全做, /kind:<题型> 这类的))
//   #/sat                 SAT 题库 (v1.88, 照官方题库): 选科目、分类; #/sat/results 题目表 (按难度、技能筛, 勾选); #/sat/q/<题> 做一道; #/sat/import 导入 (官方题库的 PDF 给 AI 认)
//   #/share/<..>          打开别人分享的卡片集
//   #/quizlet             从 Quizlet 一键搬 (书签小工具)
//   #/read                书斋 (书库): 古代启蒙读物 (#/read/<书> 目录, #/read/<书>/<第几篇> 读一篇)
//   #/read/author/<作者>  作者页: 书斋里他的所有作品
//   #/news...             以前的邸报 (v1.92 邸报改成 ☰ 菜单里打开 Yahoo 新闻, 这些网址现在打开首页)
//   #/finance...          以前的财经页 (v1.93 财经改成 ☰ 菜单里打开雅虎财经, 这些网址现在打开首页)
//   #/radio               广播 (v1.78): 全世界的网络电台, 搜、收藏; 底下的播放条换页面接着响
//   #/health              公共卫生 (v1.94): 传染病模型 (#/health/epidemic); 页面代码用到才加载 (views/health.js)
//   #/chess               国际象棋 (v1.82): 跟电脑下 (#/chess/play)、复盘 (#/chess/review/<编号>); 页面代码用到才加载 (views/chess.js)
//   #/settings            设置 (复习、同步、备份、温温)
//   #/pet                 小乌龟温温的小窝 (长大、心情、装扮、起名字)
//   #/sync                多设备同步 (#/sync/connect/<..>: 手机扫码连接)
//   #/review              今天的复习 (#/review/<卡片集或 folder:文件夹>: 只复习那里的; #/review/practice:leech 直接练难记卡、:starred 星标的)
//   #/stats               统计 (#/stats/<卡片集或 folder:文件夹>: 只看那里的)
//   #/folder/<id>         文件夹 (#/set/folder:<id>/... 是把文件夹里的卡片集合起来学)
//   #/set/<id>            一个卡片集
//   #/set/<id>/edit       编辑
//   #/set/<id>/cards      单词卡
//   #/set/<id>/learn      学习
//   #/set/<id>/test       测试
//   #/set/<id>/match      配对游戏
//   #/set/<id>/blast      打陨石游戏
//   #/set/<id>/blocks     方块游戏
//   #/set/<id>/gems       宝石游戏
//   #/set/<id>/wordle     (v1.75 以前的 Wordle; 每日猜词 v1.92 去掉了) 现在打开这个卡片集
//   #/set/<id>/diagram    标注图练习

import { Store, KEY, VER_KEY } from './store.js';
import { radioNow } from './views/radiobar.js';
import { cleanMedia } from './media.js';
import { inApp, watchModals } from './platform.js';
import { h, fill, toast, icon, dialogOpen, fitDialogsToKeyboard } from './dom.js';
import { renderHome } from './views/home.js';
import { renderSet } from './views/set.js';
import { renderEdit } from './views/edit.js';
import { renderCards } from './views/cards.js';
import { renderLearn } from './views/learn.js';
import { renderExam } from './views/exam.js';
import { renderMatch } from './views/match.js';
import { renderBlast } from './views/blast.js';
import { renderBlocks } from './views/blocks.js';
import { renderGems } from './views/gems.js';
import { renderRadio } from './views/radio.js';
import { renderDiagramPractice } from './views/diagram.js';
import { renderSearch } from './views/search.js';
import { renderFolder } from './views/folder.js';
import { renderReview } from './views/review.js';
import { renderStats } from './views/stats.js';
import { setupMenu } from './views/menu.js';
import { setupSuggest } from './views/suggest.js';
import { setupPet } from './views/pet.js';
import { renderSync } from './views/sync.js';
import { renderShareImport } from './views/share.js';
import { renderQuizlet } from './views/quizlet.js';
import { renderGames } from './views/gamehub.js';
import { renderArcade } from './views/arcade.js';
import { renderPinball } from './views/pinball.js';
import { renderDraft } from './views/draft.js';
import { renderMistakes, renderQset } from './views/mistakes.js';
import { renderMistakeEdit } from './views/mistakeedit.js';
import { renderMistakeReview } from './views/mistakereview.js';
import { renderMistakeImport } from './views/mistakeimport.js';
import { renderSat, renderSatResults, renderSatQuestion, renderSatImport } from './views/sat.js';
import { renderSettings } from './views/settings.js';
import { renderLibrary, renderBook, renderPiece, renderAuthor } from './views/read.js';
import { GAME_KEYS } from './games.js';
import { SyncManager, loadConfig, expiryInfo } from './sync.js';
import { installAudioUnlock } from './unlock.js';
import { dayKey } from './srs.js';

const store = new Store(globalThis.localStorage, { batch: true });
// 答题攒着没存的: 离开页面、切到别的应用时马上存 (要在同步之前, 同步看见有改的才会赶紧推)
window.addEventListener('pagehide', () => store.flush());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') store.flush();
  // 开着过了一夜再回来: 首页、卡片集页这些「今天」的数字换成今天的
  else if (current && current.day !== dayKey()) refreshPage(['home', 'set', 'folder', 'mistakes', 'qset', 'stats']);
});

// 数据变了 (别的标签页存了、别的设备同步来了、过了一夜): 首页、卡片集页这些重画, 停在原来的地方;
// 正在背、正在编辑的不打断。开着窗口 (正在改卡片、定计划) 时先不画, 关了再画, 免得打了一半的字没了
const REFRESHABLE = ['home', 'set', 'folder', 'search', 'games', 'mistakes', 'qset', 'sat', 'sat-results', 'stats', 'arcade', 'settings', 'read', 'read-book', 'pet'];
let refreshLater = null;
function refreshPage(pages = REFRESHABLE) {
  if (!pages.includes(current?.page)) return;
  if (dialogOpen()) {
    refreshLater = pages;
    return;
  }
  const y = window.scrollY;
  render();
  window.scrollTo(0, y);
}
// 窗口关了: 有等着的重画就画 (等窗口自己关完、它的回调跑完)
document.addEventListener(
  'close',
  () =>
    setTimeout(() => {
      if (!refreshLater || dialogOpen()) return;
      const pages = refreshLater;
      refreshLater = null;
      refreshPage(pages);
    }, 0),
  true,
);
let lastSaveError = 0;
store.onSaveError = () => {
  // 一直存不进去时别每次都弹
  if (Date.now() - lastSaveError < 10000) return;
  lastSaveError = Date.now();
  toast('存不进去了: 浏览器给的空间满了, 或者开着无痕模式。刚才的改动可能没存上, 先导出备份。');
};
const main = document.getElementById('main');

let current = null; // 当前页 { cleanup, canLeave }
let shownHash = null;
let outsideHash = null; // 进游戏之前在哪一页 (游戏里点 ✕ 回游戏板块还是回卡片集)

function parse(hash) {
  const decode = (s) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s; // 链接断在 % 中间: 原样用
    }
  };
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decode);
  if (parts.length === 0) return { page: 'home' };
  if (parts[0] === 'new') return { page: 'edit', id: null };
  if (parts[0] === 'import') return { page: 'edit', id: null, openImport: true };
  if (parts[0] === 'search') return { page: 'search', query: parts.slice(1).join('/') };
  if (parts[0] === 'games') return { page: 'games', game: parts[1] ?? null };
  if (parts[0] === 'arcade') return parts[1] === 'pinball' ? { page: 'pinball' } : parts[1] === 'draft' ? { page: 'draft' } : { page: 'arcade' };
  if (parts[0] === 'mistakes') {
    if (!parts[1]) return { page: 'mistakes' };
    if (parts[1] === 'set' && parts[2]) return { page: 'qset', id: parts[2] };
    if (parts[1] === 'new') return { page: 'mistake-edit', mistake: null, set: parts[2] ?? null };
    if (parts[1] === 'import') return { page: 'mistake-import', set: parts[2] ?? null };
    if (parts[1] === 'review') return { page: 'mistake-review', which: parts[2] ?? null, sub: parts[3] ?? null };
    if (parts[2] === 'edit') return { page: 'mistake-edit', mistake: parts[1] };
  }
  if (parts[0] === 'sat') {
    if (parts[1] === 'import') return { page: 'sat-import' };
    if (parts[1] === 'results') return { page: 'sat-results' };
    if (parts[1] === 'q' && parts[2]) return { page: 'sat-q', id: parts[2] };
    return { page: 'sat' };
  }
  if (parts[0] === 'folder' && parts[1]) return { page: 'folder', id: parts[1] };
  if (parts[0] === 'review') return parts[1]?.startsWith('practice:') ? { page: 'review', id: null, practice: parts[1].slice(9) } : { page: 'review', id: parts[1] ?? null };
  if (parts[0] === 'stats') return { page: 'stats', id: parts[1] ?? null };
  if (parts[0] === 'share') return { page: 'share', code: parts[1] ?? '' };
  if (parts[0] === 'quizlet') return { page: 'quizlet' };
  if (parts[0] === 'settings') return { page: 'settings' };
  if (parts[0] === 'radio') return { page: 'radio' };
  if (parts[0] === 'finance') return { page: 'home' }; // 以前的财经页 (v1.93 改成打开雅虎财经)
  if (parts[0] === 'chess') return { page: 'chess', sub: parts.slice(1) };
  if (parts[0] === 'health') return { page: 'health', sub: parts.slice(1) };
  if (parts[0] === 'pet') return { page: 'pet' };
  if (parts[0] === 'read' && parts[1] === 'author' && parts[2]) return { page: 'author', name: parts[2] }; // 作者页 (v1.71)
  if (parts[0] === 'read') return parts[2] ? { page: 'read-piece', id: parts[1], n: parts[2] } : parts[1] ? { page: 'read-book', id: parts[1] } : { page: 'read' };
  if (parts[0] === 'news') return { page: 'home' }; // 以前的邸报 (v1.92 改成打开 Yahoo 新闻)
  if (parts[0] === 'sync') return { page: 'sync', sub: parts[1] ?? null, data: parts[2] ?? null };
  // 合起来学的「卡片集页」就是文件夹页
  if (parts[0] === 'set' && parts[1]?.startsWith('folder:') && !parts[2]) return { page: 'folder', id: parts[1].slice(7) };
  if (parts[0] === 'set' && parts[1]) {
    const sub = parts[2] ?? '';
    if (sub === '') return { page: 'set', id: parts[1] };
    if (sub === 'edit') return { page: 'edit', id: parts[1] };
    if (sub === 'cards') return { page: 'cards', id: parts[1] };
    if (sub === 'learn') return { page: 'learn', id: parts[1] };
    if (sub === 'test') return { page: 'test', id: parts[1] };
    if (sub === 'match') return { page: 'match', id: parts[1] };
    if (sub === 'blast') return { page: 'blast', id: parts[1] };
    if (sub === 'blocks') return { page: 'blocks', id: parts[1] };
    if (sub === 'gems') return { page: 'gems', id: parts[1] };
    if (sub === 'wordle') return { page: 'set', id: parts[1] };
    if (sub === 'diagram') return { page: 'diagram', id: parts[1] };
  }
  return { page: 'missing' };
}

export function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

function render() {
  const hash = location.hash || '#/';
  // 编辑到一半要离开: 先问一下, 不走就把网址改回去
  if (current?.canLeave && shownHash !== null && hash !== shownHash && !current.canLeave()) {
    history.replaceState(null, '', shownHash);
    return;
  }
  // 换页时 (比如按了浏览器的返回) 关掉还开着的弹出窗口 (同一页重画不关: 重画都等窗口关了才来)
  if (hash !== shownHash) for (const d of document.querySelectorAll('dialog[open]')) d.close();
  current?.cleanup?.();
  current = null;
  shownHash = hash;

  const route = parse(hash);
  // 游戏: 整页深色, 顶上的搜索栏收起来 (照 Quizlet)
  const inGame = GAME_KEYS.includes(route.page) || route.page === 'pinball';
  document.body.classList.toggle('in-game', inGame);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', inGame ? '#0a092d' : '#b8372e');
  if (!inGame) outsideHash = hash;
  const ctx = { store, go, syncer, pet, from: outsideHash };
  let view;
  if (route.page === 'home') view = renderHome(ctx);
  else if (route.page === 'edit') view = renderEdit(ctx, route.id, { openImport: route.openImport });
  else if (route.page === 'set') view = renderSet(ctx, route.id);
  else if (route.page === 'cards') view = renderCards(ctx, route.id);
  else if (route.page === 'learn') view = renderLearn(ctx, route.id);
  else if (route.page === 'test') view = renderExam(ctx, route.id);
  else if (route.page === 'match') view = renderMatch(ctx, route.id);
  else if (route.page === 'blast') view = renderBlast(ctx, route.id);
  else if (route.page === 'blocks') view = renderBlocks(ctx, route.id);
  else if (route.page === 'gems') view = renderGems(ctx, route.id);
  else if (route.page === 'diagram') view = renderDiagramPractice(ctx, route.id);
  else if (route.page === 'search') view = renderSearch(ctx, route.query);
  else if (route.page === 'games') view = renderGames(ctx, route.game);
  else if (route.page === 'arcade') view = renderArcade(ctx);
  else if (route.page === 'pinball') view = renderPinball(ctx);
  else if (route.page === 'draft') view = renderDraft(ctx);
  else if (route.page === 'mistakes') view = renderMistakes(ctx);
  else if (route.page === 'qset') view = renderQset(ctx, route.id);
  else if (route.page === 'mistake-edit') view = renderMistakeEdit(ctx, route.mistake, { set: route.set });
  else if (route.page === 'mistake-review') view = renderMistakeReview(ctx, route.which, route.sub);
  else if (route.page === 'mistake-import') view = renderMistakeImport(ctx, { set: route.set });
  else if (route.page === 'sat') view = renderSat(ctx);
  else if (route.page === 'sat-import') view = renderSatImport(ctx);
  else if (route.page === 'sat-results') view = renderSatResults(ctx);
  else if (route.page === 'sat-q') view = renderSatQuestion(ctx, route.id);
  else if (route.page === 'folder') view = renderFolder(ctx, route.id);
  else if (route.page === 'review') view = renderReview(ctx, route.id, { practice: route.practice });
  else if (route.page === 'stats') view = renderStats(ctx, route.id);
  else if (route.page === 'settings') view = renderSettings(ctx);
  else if (route.page === 'pet') view = pet.renderPage();
  else if (route.page === 'read') view = renderLibrary(ctx);
  else if (route.page === 'read-book') view = renderBook(ctx, route.id);
  else if (route.page === 'author') view = renderAuthor(ctx, route.name);
  else if (route.page === 'read-piece') view = renderPiece(ctx, route.id, route.n);
  else if (route.page === 'radio') view = renderRadio(ctx);
  else if (route.page === 'chess') view = chessView(ctx, route.sub);
  else if (route.page === 'health') view = healthView(ctx, route.sub);
  else if (route.page === 'sync') view = renderSync(ctx, route.sub, route.data);
  else if (route.page === 'share') view = renderShareImport(ctx, route.code);
  else if (route.page === 'quizlet') view = renderQuizlet(ctx);
  else view = missing();

  view.page = route.page;
  view.day = dayKey();
  current = view;
  main.replaceChildren(view.el);
  pet.route(route.page);
  document.title = view.title ? `${view.title} · 温故` : '温故';
  window.scrollTo(0, 0);
  view.focus?.focus();
}

// 国际象棋的页面 (连规则库一百多 KB) 打开时才加载
function chessView(ctx, sub) {
  const box = h('section', { class: 'chess-page' }, h('p', { class: 'muted' }, '正在打开……'));
  const view = { title: '国际象棋', el: box };
  import('./views/chess.js')
    .then(({ renderChess }) => {
      if (current !== view) return;
      const v = renderChess(ctx, sub);
      box.replaceWith(v.el);
      view.el = v.el;
      view.cleanup = v.cleanup;
      if (v.title) document.title = `${v.title} · 温故`;
    })
    .catch(() => fill(box, h('p', {}, '打开失败，看看网连上没有，再刷新一下。')));
  return view;
}

// 公共卫生的页面 (连模型几十 KB) 打开时才加载
function healthView(ctx, sub) {
  const box = h('section', { class: 'health-page' }, h('p', { class: 'muted' }, '正在打开……'));
  const view = { title: '公共卫生', el: box };
  import('./views/health.js')
    .then(({ renderHealth }) => {
      if (current !== view) return;
      const v = renderHealth(ctx, sub);
      box.replaceWith(v.el);
      view.el = v.el;
      view.cleanup = v.cleanup;
      if (v.title) document.title = `${v.title} · 温故`;
    })
    .catch(() => fill(box, h('p', {}, '打开失败，看看网连上没有，再刷新一下。')));
  return view;
}

function missing() {
  return {
    title: '找不到',
    el: h(
      'section',
      { class: 'empty' },
      h('h1', {}, '找不到这一页'),
      h('p', {}, '可能这个卡片集已经删掉了。'),
      h('a', { class: 'btn primary', href: '#/' }, '回首页'),
    ),
  };
}

window.addEventListener('hashchange', render);

// 顶上的搜索框
document.getElementById('search-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const input = e.target.querySelector('input');
  const q = input.value.trim();
  input.value = '';
  input.blur();
  go(`#/search/${encodeURIComponent(q)}`);
});

// ---- 多设备同步 ----
const badge = document.getElementById('sync-badge');
const syncer = new SyncManager(store, {
  onStatus: ({ status, message }) => {
    if (!badge) return;
    badge.hidden = status === 'off';
    // 密钥还剩两周以内就过期: 顶上一直提醒 (出错时还是先说出错)
    const expiry = status !== 'off' && status !== 'error' ? expiryInfo(loadConfig()) : null;
    const warn = Boolean(expiry?.warn);
    badge.className = `sync-badge ${warn ? 'error' : status}`;
    const text = warn ? '密钥快过期' : ({ syncing: '同步中', ok: '已同步', error: '同步出错', idle: '同步' }[status] ?? '');
    badge.replaceChildren(h('span', { class: 'sync-icon', 'aria-hidden': 'true' }, icon(status === 'error' || warn ? 'alert' : status === 'syncing' ? 'refresh' : 'cloud', 18)), h('span', { class: 'sync-text' }, text));
    badge.title = status === 'error' ? `同步出错: ${message}` : status === 'syncing' && message ? `多设备同步: ${message}` : warn ? (expiry.expired ? '同步用的密钥可能已经过期了, 点这里换' : expiry.days === 0 ? '同步用的密钥今天过期, 点这里换' : `同步用的密钥还有 ${expiry.days} 天过期, 点这里换`) : `多设备同步: ${text}`;
  },
  // 别的设备的改动合并进来了: 首页、卡片集页这些直接重画; 正在背、正在编辑的不打断
  onApplied: () => {
    refreshPage();
    pet.changed();
  },
});
const pet = setupPet({ store }); // 右下角的小乌龟温温
store.onChange = () => {
  syncer.changed();
  pet.changed();
};
setupMenu({ store, go, syncer, pet }); // 左上角 ☰ 的菜单
setupSuggest({ store, go }); // 顶上搜索框边打字边出结果

// 同时开了好几个标签页: 别的标签页存了东西, 这边重新读, 免得这边一存把那边的盖掉。
// 首页和卡片集页直接重画; 正在背、正在编辑的不打断 (它们存的时候按 id 找, 用的是新读的)
window.addEventListener('storage', (e) => {
  if (e.key !== null && e.key !== KEY && e.key !== VER_KEY) return;
  if (checkOutdated()) return;
  if (e.key === VER_KEY) return;
  store.reload();
  refreshPage(['home', 'set', 'folder', 'games', 'mistakes', 'qset', 'stats']);
  pet.changed();
});
window.addEventListener('beforeunload', (e) => {
  if (current?.isDirty?.()) {
    e.preventDefault();
    e.returnValue = '';
  }
});

// 这个网页开着的时候温故更新了, 别的网页 (新版本) 已经存过 (v1.86.2, store.js DATA_VER):
// 这边的程序旧了, 存了会把新版本的东西冲掉, 所以不存、不同步 (store.save、syncer 自己会停)。
// 没在看、没改到一半、没在放广播的, 自己刷新一下就是新版本了; 不然提示一句 (一次刷新以后还是旧的就不再刷, 免得一直刷)
const RELOADED = 'wengu:reloaded-for';
let outdatedTold = false;
function checkOutdated() {
  if (!store.outdated) return false;
  let tried = false;
  try {
    tried = sessionStorage.getItem(RELOADED) === String(store.storedVer());
  } catch {
    tried = true;
  }
  const busy = current?.isDirty?.() || dialogOpen() || ['playing', 'loading'].includes(radioNow().state);
  if (!tried && !busy && document.visibilityState === 'hidden') {
    try {
      sessionStorage.setItem(RELOADED, String(store.storedVer()));
    } catch {
      // 记不下就不自己刷了
      return true;
    }
    location.reload();
    return true;
  }
  if (!outdatedTold && document.visibilityState === 'visible') {
    outdatedTold = true;
    toast('温故更新了，刷新一下网页再接着用（不刷新的话，这一页改的存不上）');
  }
  return true;
}
store.onOutdated = () => checkOutdated();
document.addEventListener('visibilitychange', () => checkOutdated());

// 请浏览器别在空间紧的时候自己清掉卡片 (不一定答应, 答不答应都不影响用)
navigator.storage?.persist?.().catch(() => {});

// 断网也能用 (sw.js 把网页的文件存下来)。只有 https 或者自己电脑上才能开
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// iPhone / iPad App 里: 弹窗时让 App 把状态栏那条也调暗
if (inApp()) watchModals();

// 手机键盘出来时, 弹窗挪到键盘上面
fitDialogsToKeyboard();

// 没有卡片用的图片、录音 (比如编辑时加了又没保存、别的设备删了卡片集), 过一会儿删掉;
// 已经没有了的卡片集在浏览器里另外记的东西 (背到哪了、学哪些……) 也删掉
setTimeout(() => {
  // 卡片读不出来、一个卡片集一道错题都没有的时候不清 (看着都「没用」, 一清就全没了)
  if (!store.loadError && (store.data.sets.length || store.data.mistakes.length)) cleanMedia(store);
  store.pruneLocal();
}, 5000);

// v1.9 的 AI 功能去掉了: 以前存过的 API 密钥也从浏览器里删掉
try {
  localStorage.removeItem('wengu:ai');
  localStorage.removeItem('wengu:ai-api');
  // v1.92 邸报、v1.93 财经页去掉了: 点过哪几条新闻、存着的金价汇率也删掉
  localStorage.removeItem('wengu:news-seen');
  localStorage.removeItem('wengu:finance');
} catch {
  // 删不掉就算了
}

installAudioUnlock(); // iPhone: 第一次点屏幕时把声音解锁
render();
syncer.start();
