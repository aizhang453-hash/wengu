// 公共卫生 (#/health): 首页六个方块; 传染病 (#/health/epidemic); 另外五页在 healthmore.js。
// 模型在 js/health/ (照 R 版写的 JavaScript 版); 运气、找最好的办法在后台算 (js/health/worker.js)。
import { h, fill } from '../dom.js';
import { runModel, summarize, byAge, daily, perDay, policyPeriods, noPolicies, noLongTerm } from '../health/model.js';
import { presetFor, PRESET_IDS } from '../health/best.js';
import { quantile } from '../health/luck.js';
import { PLACES, PLACE_ORDER, AGE_GROUPS } from '../health/data.js';
import { lineChart, legend, num, C } from './healthchart.js';
import { renderMore } from './healthmore.js';

// ---------- 首页 ----------
const TILES = [
  { key: 'epidemic', name: '传染病' },
  { key: 'school', name: '1978 年学校流感' },
  { key: 'rumor', name: '谣言' },
  { key: 'mosquito', name: '蚊子传的病' },
  { key: 'zombie', name: '僵尸' },
  { key: 'diabetes', name: '糖尿病' },
];

// 方块上的小图 (线条画, 跟温故的图标一样)
const ART = {
  epidemic: '<circle cx="24" cy="24" r="9"/><path d="M24 15v-6M24 33v6M15 24H9M33 24h6M17.6 17.6l-4.2-4.2M30.4 30.4l4.2 4.2M17.6 30.4l-4.2 4.2M30.4 17.6l4.2-4.2"/><circle cx="24" cy="8" r="1.6"/><circle cx="24" cy="40" r="1.6"/><circle cx="8" cy="24" r="1.6"/><circle cx="40" cy="24" r="1.6"/><circle cx="21" cy="22" r="1.5"/><circle cx="27" cy="27" r="1.5"/>',
  school: '<path d="M6 34V18l18-8 18 8v16"/><path d="M6 34h36M14 34v-9h20v9"/><path d="M14 29h20"/>',
  rumor: '<path d="M8 12h24a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H18l-7 6v-6H8a4 4 0 0 1-4-4V16a4 4 0 0 1 4-4z"/><path d="M38 20h2a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4h-2v5l-6-5h-8"/>',
  mosquito: '<ellipse cx="24" cy="26" rx="3" ry="9"/><path d="M24 17v-5M22 11l-3-3M26 11l3-3"/><path d="M21 22c-6-6-12-6-15-3M27 22c6-6 12-6 15-3"/><path d="M21.5 28l-7 6M26.5 28l7 6M21 32l-4 8M27 32l4 8"/>',
  zombie: '<path d="M16 42V30l-4-6 3-12h18l3 12-4 6v12"/><circle cx="20" cy="20" r="2"/><circle cx="28" cy="20" r="2"/><path d="M20 27h8M22 27v2M26 27v2"/>',
  diabetes: '<path d="M24 6c6 9 12 16 12 23a12 12 0 0 1-24 0c0-7 6-14 12-23z"/><path d="M18 30a6 6 0 0 0 6 6"/>',
};

function art(key) {
  const box = h('span', { class: 'health-art', 'aria-hidden': 'true' });
  box.innerHTML = `<svg viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ART[key]}</svg>`;
  return box;
}

function renderHome() {
  return {
    title: '公共卫生',
    el: h(
      'section',
      { class: 'health-page' },
      h('a', { class: 'back', href: '#/' }, '← 主页'),
      h('h1', {}, '公共卫生'),
      h(
        'div',
        { class: 'health-tiles' },
        TILES.map((t) => h('a', { class: 'health-tile', href: `#/health/${t.key}` }, art(t.key), h('strong', {}, t.name))),
      ),
    ),
  };
}

export function renderHealth(ctx, sub = []) {
  if (sub[0] === 'epidemic') return renderEpidemic();
  return renderMore(sub[0]) ?? renderHome();
}

// ---------- 传染病: 设置 ----------
// 页面上的设置 (百分数都按页面上写的存, 算的时候再除以 100)。放在这里: 换页再回来还在
function defaultUI() {
  return {
    beta: 0.3, sick: 10, latent: 5,
    severity: 1, hosp_days: 10, nobed: 50,
    place: 'cn_survey', N: 10000, I0: 10, beds: 30, days: 160,
    mask: { on: false, start: 20, end: 120, effect: 10 },
    lock: { on: false, mode: 'dates', start: 30, end: 60, effect: 50, on_at: 20, off_at: 10 },
    iso: { on: false, start: 20, end: 730, find: 50, days: 2 },
    vax: { on: false, start: 30, daily: 1, max: 70, eff: 90, order: 'old_first', orderName: '' },
    long: { on: false, years: 10, imports: 12, demo: true, infant: 0, wane: false, wane_years: 2, season: 'none', amp: 20 },
    runs: 100,
  };
}

const state = { u: defaultUI(), preset: 'custom', tab: 'daily', log: false, open: new Set(['disease']), seed: 1, luck: null, best: {}, showBest: false };

const anyPolicy = (u) => u.mask.on || u.lock.on || u.iso.on || u.vax.on;

function toSettings(u) {
  const pol = noPolicies();
  pol.mask = { on: u.mask.on, start: u.mask.start, end: u.mask.end, effect: u.mask.effect / 100 };
  pol.lockdown = { on: u.lock.on, start: u.lock.start, end: u.lock.end, effect: u.lock.effect / 100, by_beds: u.lock.mode === 'beds', on_at: u.lock.on_at, off_at: u.lock.off_at };
  pol.isolation = { on: u.iso.on, start: u.iso.start, end: u.iso.end, find: u.iso.find / 100, days: u.iso.days };
  pol.vaccine = { on: u.vax.on, start: u.vax.start, daily: u.vax.daily / 100, max: u.vax.max / 100, efficacy: u.vax.eff / 100, order: u.vax.order };
  const L = u.long;
  const long = { ...noLongTerm(), on: L.on, demography: L.demo, wane: L.wane, wane_years: L.wane_years, season: L.season, season_amp: L.amp / 100, infant_vax: L.infant / 100, imports: L.imports };
  return {
    N: u.N, I0: u.I0, beta: u.beta, gamma: 1 / u.sick, latent_days: u.latent, place: u.place, severity: u.severity,
    hosp_days: u.hosp_days, beds: u.beds, p_death_nobed: u.nobed / 100, days: L.on ? L.years * 365 : u.days, policies: pol, long,
  };
}

const POLICY = {
  mask: { name: '戴口罩', color: '#3b82f6' },
  lockdown: { name: '停课 / 封城', color: '#f59e0b' },
  isolation: { name: '隔离病人', color: '#14b8a6' },
  vaccine: { name: '打疫苗', color: '#22c55e' },
};
const ORDERS = { old_first: '老人先', young_first: '年轻人先', even: '不分先后' };
const PRESET_NAMES = { covid: '新冠早期', flu: '季节性流感', flu1918: '1918 年大流感', measles: '麻疹' };

// ---------- 传染病: 页面 ----------
function renderEpidemic() {
  const u = state.u;
  const workers = {}; // 后台: luck 运气、best 找最好的办法 (各一个, 互不打断)
  let timer = 0;
  let last = null; // 最近一次算的 { s, key, res, sum, base, baseSum }
  const chips = h('div', { class: 'health-chips' });
  const cards = h('div', { class: 'epi-cards' });
  const warn = h('p', { class: 'epi-warn', hidden: true });
  const tabs = h('div', { class: 'epi-tabs', role: 'tablist' });
  const logChip = h('button', { class: 'chip', type: 'button', onclick: () => ((state.log = !state.log), drawChart()) }, '对数刻度');
  const holder = h('div', { class: 'epi-chart' });
  const side = h('aside', { class: 'epi-side' });

  const el = h(
    'section',
    { class: 'health-page epi' },
    h('a', { class: 'back', href: '#/health' }, '← 公共卫生'),
    h('h1', {}, '传染病'),
    chips,
    h(
      'div',
      { class: 'epi-grid' },
      h(
        'div',
        { class: 'epi-main' },
        cards,
        warn,
        h('div', { class: 'epi-card' }, h('div', { class: 'epi-chart-head' }, tabs, logChip), holder),
        h('p', { class: 'muted small epi-note' }, '学习用的模型，数字是假设的，不是真实预测。'),
      ),
      side,
    ),
  );

  // ----- 选病 -----
  function drawChips() {
    const pick = (id) => {
      if (id !== 'custom') Object.assign(u, (({ beta, sick_days, latent_days, severity }) => ({ beta, sick: sick_days, latent: latent_days, severity }))(presetFor(id, toSettings(u))));
      state.preset = id;
      drawChips();
      drawSide();
      schedule(0);
    };
    fill(
      chips,
      [['custom', '自己设'], ...PRESET_IDS.map((id) => [id, PRESET_NAMES[id]])].map(([id, name]) =>
        h('button', { class: `chip${state.preset === id ? ' on' : ''}`, type: 'button', 'aria-pressed': String(state.preset === id), onclick: () => pick(id) }, name),
      ),
    );
  }

  // ----- 设置 -----
  function slider(label, { min, max, step, get, set, show = (v) => String(v), disease = false }) {
    const val = h('strong', {}, show(get()));
    const input = h('input', {
      type: 'range', min, max, step, value: get(), 'aria-label': label,
      oninput: () => {
        set(Number(input.value));
        val.textContent = show(get());
        if (disease && state.preset !== 'custom') {
          state.preset = 'custom';
          drawChips();
        }
        afterDisease?.();
        schedule();
      },
    });
    return h('label', { class: 'hs' }, h('span', { class: 'hs-top' }, h('span', {}, label), val), input);
  }
  let afterDisease = null;

  function box(label, { get, set, min = 0, max = 1e9, step = 1, width = 'wide' }) {
    const input = h('input', {
      class: `input tiny ${width}`, type: 'number', inputmode: 'numeric', min, max, step, value: get(), 'aria-label': label,
      onchange: () => {
        let v = Number(input.value);
        if (!Number.isFinite(v)) v = get();
        v = Math.min(max, Math.max(min, Math.round(v / step) * step));
        input.value = v;
        set(v);
        schedule(0);
      },
    });
    return h('label', { class: 'hs-box' }, h('span', {}, label), input);
  }

  function span(label, obj, max) {
    const day = (key) =>
      h('input', {
        class: 'input tiny day', type: 'number', inputmode: 'numeric', min: 0, max, value: obj[key], 'aria-label': `${label}${key === 'start' ? '开始' : '结束'}`,
        onchange: (e) => {
          let v = Math.round(Number(e.target.value));
          if (!Number.isFinite(v)) v = obj[key];
          v = Math.min(max, Math.max(0, v));
          if (key === 'start') v = Math.min(v, obj.end);
          else v = Math.max(v, obj.start);
          e.target.value = v;
          obj[key] = v;
          schedule(0);
        },
      });
    return h('div', { class: 'hs-span' }, h('span', {}, label), h('span', { class: 'hs-days' }, '第', day('start'), '天到第', day('end'), '天'));
  }

  function toggle(label, get, set) {
    const input = h('input', { class: 'switch', type: 'checkbox', checked: get(), 'aria-label': label, onchange: () => (set(input.checked), drawSide(), schedule(0)) });
    return h('label', { class: 'hs-switch' }, h('span', {}, label), input);
  }

  function choice(options, get, set) {
    return h(
      'div',
      { class: 'hs-choice' },
      options.map(([value, name]) => h('button', { class: `chip${get() === value ? ' on' : ''}`, type: 'button', onclick: () => (set(value), drawSide(), schedule(0)) }, name)),
    );
  }

  function section(key, title, ...body) {
    const d = h('details', { class: 'epi-sec', open: state.open.has(key) }, h('summary', {}, title), h('div', { class: 'epi-sec-body' }, body));
    d.addEventListener('toggle', () => (d.open ? state.open.add(key) : state.open.delete(key)));
    return d;
  }

  const pct = (v) => `${v}%`;
  const days = (v) => `${v} 天`;
  const maxDay = () => (u.long.on ? u.long.years * 365 : 730);

  function drawSide() {
    const r0 = h('span', { class: 'muted small' }, `R0 = ${(u.beta * u.sick).toFixed(1)}`);
    afterDisease = () => (r0.textContent = `R0 = ${(u.beta * u.sick).toFixed(1)}`);
    const policies = [
      toggle('戴口罩', () => u.mask.on, (v) => (u.mask.on = v)),
      u.mask.on ? h('div', { class: 'hs-sub' }, span('时间', u.mask, maxDay()), slider('少传几成', { min: 0, max: 80, step: 1, get: () => u.mask.effect, set: (v) => (u.mask.effect = v), show: pct })) : null,
      toggle('停课 / 封城', () => u.lock.on, (v) => (u.lock.on = v)),
      u.lock.on
        ? h(
            'div',
            { class: 'hs-sub' },
            choice([['dates', '按日子'], ['beds', '看住院人数']], () => u.lock.mode, (v) => (u.lock.mode = v)),
            u.lock.mode === 'dates'
              ? span('时间', u.lock, maxDay())
              : h('div', { class: 'hs-pair' }, box('住院几人就封', { get: () => u.lock.on_at, set: (v) => (u.lock.on_at = v), min: 1 }), box('降到几人解封', { get: () => u.lock.off_at, set: (v) => (u.lock.off_at = v) })),
            slider('少传几成', { min: 0, max: 95, step: 1, get: () => u.lock.effect, set: (v) => (u.lock.effect = v), show: pct }),
          )
        : null,
      toggle('隔离病人', () => u.iso.on, (v) => (u.iso.on = v)),
      u.iso.on
        ? h(
            'div',
            { class: 'hs-sub' },
            span('时间', u.iso, maxDay()),
            slider('能找到几成病人', { min: 0, max: 100, step: 1, get: () => u.iso.find, set: (v) => (u.iso.find = v), show: pct }),
            slider('发病后几天找到', { min: 0.5, max: 10, step: 0.5, get: () => u.iso.days, set: (v) => (u.iso.days = v), show: days }),
          )
        : null,
      toggle('打疫苗', () => u.vax.on, (v) => (u.vax.on = v)),
      u.vax.on
        ? h(
            'div',
            { class: 'hs-sub' },
            slider('第几天开始', { min: 0, max: maxDay(), step: 1, get: () => u.vax.start, set: (v) => (u.vax.start = v), show: (v) => `第 ${v} 天` }),
            slider('每天打总人口的', { min: 0.1, max: 5, step: 0.1, get: () => u.vax.daily, set: (v) => (u.vax.daily = v), show: pct }),
            slider('最多打总人口的', { min: 0, max: 100, step: 1, get: () => u.vax.max, set: (v) => (u.vax.max = v), show: pct }),
            slider('有效率', { min: 0, max: 100, step: 1, get: () => u.vax.eff, set: (v) => (u.vax.eff = v), show: pct }),
            h(
              'label',
              { class: 'hs-box' },
              h('span', {}, '先给谁打'),
              h(
                'select',
                {
                  class: 'input',
                  value: typeof u.vax.order === 'string' ? u.vax.order : 'list',
                  onchange: (e) => {
                    if (e.target.value !== 'list') u.vax.order = e.target.value;
                    schedule(0);
                  },
                },
                Object.entries(ORDERS).map(([v, name]) => h('option', { value: v }, name)),
                typeof u.vax.order === 'string' ? null : h('option', { value: 'list' }, u.vax.orderName),
              ),
            ),
          )
        : null,
    ];
    const compare = h('p', { class: 'epi-compare small', hidden: true });
    const bestBox = h('div', { class: 'epi-best' });
    fill(
      side,
      section(
        'disease',
        '病',
        slider('传染率', { min: 0.05, max: 3, step: 0.01, get: () => u.beta, set: (v) => (u.beta = v), disease: true }),
        slider('平均病几天', { min: 1, max: 30, step: 1, get: () => u.sick, set: (v) => (u.sick = v), show: days, disease: true }),
        slider('潜伏期', { min: 0, max: 21, step: 1, get: () => u.latent, set: (v) => (u.latent = v), show: days, disease: true }),
        r0,
      ),
      section(
        'severe',
        '住院和去世',
        slider('比新冠早期严重几倍', { min: 0.1, max: 5, step: 0.1, get: () => u.severity, set: (v) => (u.severity = v), show: (v) => `${v} 倍`, disease: true }),
        slider('平均住院几天', { min: 1, max: 30, step: 1, get: () => u.hosp_days, set: (v) => (u.hosp_days = v), show: days }),
        slider('没床的重病人去世', { min: 0, max: 100, step: 1, get: () => u.nobed, set: (v) => (u.nobed = v), show: pct }),
      ),
      section(
        'people',
        '人口',
        h(
          'label',
          { class: 'hs-box' },
          h('span', {}, '哪里的人'),
          h('select', { class: 'input', value: u.place, onchange: (e) => ((u.place = e.target.value), schedule(0)) }, PLACE_ORDER.map((id) => h('option', { value: id }, PLACES[id].name))),
        ),
        u.long.on ? null : slider('模拟多少天', { min: 30, max: 730, step: 10, get: () => u.days, set: (v) => (u.days = v), show: days }),
        box('总人口', { get: () => u.N, set: (v) => (u.N = v), min: 100, max: 1e7 }),
        box('一开始几个病人', { get: () => u.I0, set: (v) => (u.I0 = v), min: 1, max: 1e7 }),
        box('床位', { get: () => u.beds, set: (v) => (u.beds = v), min: 0, max: 1e7 }),
      ),
      section(
        'policy',
        '防控政策',
        policies,
        compare,
        h('button', { class: 'btn small', type: 'button', onclick: () => ((state.showBest = !state.showBest), drawBest(bestBox)) }, '让电脑找最好的办法'),
        bestBox,
      ),
      section(
        'luck',
        '运气',
        slider('跑几次', { min: 20, max: 500, step: 10, get: () => u.runs, set: (v) => (u.runs = v) }),
        h('button', { class: 'btn small', type: 'button', onclick: () => ((state.seed += 1), (state.tab = 'luck'), drawTabs(), drawChart()) }, '换一批运气'),
      ),
      section(
        'long',
        '好几年',
        toggle('模拟好几年', () => u.long.on, (v) => (u.long.on = v)),
        u.long.on
          ? [
              slider('模拟几年', { min: 2, max: 20, step: 1, get: () => u.long.years, set: (v) => (u.long.years = v), show: (v) => `${v} 年` }),
              box('每年从外面传进来几次', { get: () => u.long.imports, set: (v) => (u.long.imports = v), min: 0, max: 100 }),
              toggle('出生和长大', () => u.long.demo, (v) => (u.long.demo = v)),
              u.long.demo ? slider('新生儿打疫苗', { min: 0, max: 100, step: 1, get: () => u.long.infant, set: (v) => (u.long.infant = v), show: pct }) : null,
              toggle('免疫力会消失', () => u.long.wane, (v) => (u.long.wane = v)),
              u.long.wane ? slider('平均几年后消失', { min: 0.5, max: 20, step: 0.5, get: () => u.long.wane_years, set: (v) => (u.long.wane_years = v), show: (v) => `${v} 年` }) : null,
              h('span', { class: 'hs-label' }, '季节'),
              choice([['none', '不变'], ['winter', '冬天传得快'], ['school', '上学时传得快']], () => u.long.season, (v) => (u.long.season = v)),
              u.long.season === 'none' ? null : slider('季节的影响', { min: 0, max: 50, step: 1, get: () => u.long.amp, set: (v) => (u.long.amp = v), show: pct }),
            ]
          : null,
      ),
    );
    side.compare = compare;
    if (state.showBest) drawBest(bestBox);
    if (last) drawCompare();
  }

  // ----- 跟不用政策比 -----
  function drawCompare() {
    const c = side.compare;
    if (!c) return;
    if (!last?.base) {
      c.hidden = true;
      return;
    }
    const less = (a, b) => (b - a >= 0 ? `少 ${num(b - a)}` : `多 ${num(a - b)}`);
    fill(c, `跟不用政策比：被传染${less(last.sum.ever_sick, last.baseSum.ever_sick)} 人，去世${less(last.sum.deaths, last.baseSum.deaths)} 人。`);
    c.hidden = false;
  }

  // ----- 让电脑找最好的办法 -----
  function drawBest(boxEl) {
    if (!state.showBest) return fill(boxEl);
    if (u.long.on) return fill(boxEl, h('p', { class: 'small muted' }, '模拟好几年时不能用。'));
    const key = last?.key;
    const s = last?.s;
    const dur = Math.max(1, u.lock.end - u.lock.start);
    const row = (job, title, extra, body) => {
      const res = state.best[job];
      const fresh = res && res.key === key;
      return h(
        'div',
        { class: 'best-row' },
        h('div', { class: 'best-head' }, h('strong', {}, title), h('button', { class: 'btn small', type: 'button', disabled: state.busy === job, onclick: () => runBest(job, extra) }, state.busy === job ? '正在试……' : '开始找')),
        state.busy === job ? h('div', { class: 'epi-progress' }, h('i', { style: `width:${Math.round((state.progress ?? 0) * 100)}%` })) : null,
        fresh ? body(res.result) : null,
      );
    };
    const use = (label, apply) => h('button', { class: 'btn small primary', type: 'button', onclick: () => (apply(), drawSide(), schedule(0)) }, label);
    fill(
      boxEl,
      row('lockStart', `封城 ${dur} 天，哪天开始最好`, { duration: dur, effect: u.lock.effect / 100, lastStart: Math.max(0, (s?.days ?? u.days) - dur) }, (r) =>
        h(
          'ul',
          { class: 'best-list' },
          [
            ['高峰最低', r.best.peak, `高峰 ${num(r.best.peak.peak_sick)} 人`],
            ['被传染最少', r.best.ever, `被传染 ${num(r.best.ever.ever_sick)} 人`],
            ['去世最少', r.best.deaths, `去世 ${num(r.best.deaths.deaths)} 人`],
          ].map(([goal, b, what]) =>
            h('li', {}, h('span', {}, `${goal}：第 ${b.start} 天开始，${what}`), use('用这个', () => Object.assign(u.lock, { on: true, mode: 'dates', start: b.start, end: b.start + dur }))),
          ),
          h('li', { class: 'muted' }, `不封城：高峰 ${num(r.none.peak_sick)} 人，被传染 ${num(r.none.ever_sick)} 人，去世 ${num(r.none.deaths)} 人`),
        ),
      ),
      u.beds > 0
        ? row('lockTrigger', '看住院人数开开关关', { effect: u.lock.effect / 100 }, (r) =>
            h(
              'ul',
              { class: 'best-list' },
              h(
                'li',
                {},
                h('span', {}, `住院 ${r.best.on_at} 人就封，降到 ${r.best.off_at} 人解封：一共封 ${num(r.best.lock_days)} 天（${r.best.times} 次），${r.kept ? '床位一天都不缺' : `缺床 ${num(r.best.short_days)} 天`}，去世 ${num(r.best.deaths)} 人`),
                use('用这个', () => Object.assign(u.lock, { on: true, mode: 'beds', on_at: r.best.on_at, off_at: r.best.off_at })),
              ),
              h('li', { class: 'muted' }, `不封城：缺床 ${num(r.none.short_days)} 天，去世 ${num(r.none.deaths)} 人`),
            ),
          )
        : null,
      row('vaccine', '疫苗先给谁打', {}, (r) => {
        const byD = [...r].sort((a, b) => a.deaths - b.deaths)[0];
        const byE = [...r].sort((a, b) => a.ever_sick - b.ever_sick)[0];
        const apply = (b) => () => Object.assign(u.vax, { on: true, order: b.order, orderName: b.name });
        return h(
          'ul',
          { class: 'best-list' },
          h('li', {}, h('span', {}, `去世最少：${byD.name}，去世 ${num(byD.deaths)} 人`), use('用这个', apply(byD))),
          h('li', {}, h('span', {}, `被传染最少：${byE.name}，被传染 ${num(byE.ever_sick)} 人`), use('用这个', apply(byE))),
        );
      }),
    );
  }

  function startWorker(slot, msg, onDone) {
    workers[slot]?.terminate();
    const w = new Worker(new URL('../health/worker.js', import.meta.url), { type: 'module' });
    workers[slot] = w;
    const stop = () => {
      w.terminate();
      if (workers[slot] === w) workers[slot] = null;
    };
    w.onmessage = ({ data }) => {
      if (data.progress != null) return onDone(null, data.progress);
      stop();
      onDone(data);
    };
    w.onerror = () => {
      stop();
      onDone({ error: '算不了' });
    };
    w.postMessage(msg);
  }

  function runBest(job, extra) {
    if (!last) return;
    const key = last.key;
    const s = { ...last.s };
    if (job === 'vaccine') s.policies = { ...s.policies, vaccine: { ...s.policies.vaccine, on: true } };
    state.busy = job;
    state.progress = 0;
    const boxEl = side.querySelector('.epi-best');
    drawBest(boxEl);
    startWorker('best', { job, settings: s, ...extra }, (data, progress) => {
      const b = side.querySelector('.epi-best');
      if (progress != null) {
        state.progress = progress;
        const bar = b?.querySelector('.epi-progress i');
        if (bar) bar.style.width = `${Math.round(progress * 100)}%`;
        return;
      }
      state.busy = null;
      if (data.result) state.best[job] = { key, result: data.result };
      if (b) drawBest(b);
    });
  }

  // ----- 算 -----
  function schedule(wait = 60) {
    clearTimeout(timer);
    timer = setTimeout(update, wait);
  }

  function update() {
    if (u.I0 > u.N) {
      fill(cards, h('p', { class: 'epi-warn bad' }, '一开始的病人不能比总人口多。'));
      return;
    }
    const s = toSettings(u);
    const key = JSON.stringify(s);
    const res = runModel(s);
    const sum = summarize(res);
    let base = null;
    let baseSum = null;
    if (anyPolicy(u)) {
      base = runModel({ ...s, policies: noPolicies() });
      baseSum = summarize(base);
    }
    last = { s, key, res, sum, base, baseSum };
    drawCards();
    drawCompare();
    drawChart();
    const b = side.querySelector('.epi-best');
    if (b && state.showBest && !state.busy) drawBest(b);
  }

  function drawCards() {
    const { sum, s } = last;
    const long = s.long.on;
    const card = (label, big, detail) => h('div', { class: 'epi-num' }, h('span', { class: 'muted small' }, label), h('strong', {}, big), h('span', { class: 'muted small' }, detail ?? ''));
    fill(
      cards,
      card(long ? '被传染（人次）' : '被传染', num(sum.ever_sick), long ? '' : `${sum.ever_pct}%`),
      card('去世', num(sum.deaths), sum.extra_deaths > 0 ? `没床多去世 ${num(sum.extra_deaths)}` : ''),
      card('高峰', `第 ${sum.peak_day} 天`, `同时生病 ${num(sum.peak_sick)}`),
      card('缺床', `${num(sum.short_days)} 天`, sum.max_short > 0 ? `最多缺 ${num(sum.max_short)} 张` : ''),
    );
    warn.hidden = !sum.unfinished;
    warn.textContent = sum.unfinished ? `到最后一天疫情还没走完，还有 ${num(sum.active_end)} 人在潜伏、生病或住院。` : '';
  }

  // ----- 图 -----
  const TABS = [
    ['daily', '每天新增'],
    ['hosp', '住院'],
    ['classes', '四类人'],
    ['age', '各年龄'],
    ['luck', '运气'],
  ];
  function drawTabs() {
    fill(
      tabs,
      TABS.map(([key, name]) =>
        h('button', { class: `epi-tab${state.tab === key ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(state.tab === key), onclick: () => ((state.tab = key), drawTabs(), drawChart()) }, name),
      ),
    );
    logChip.hidden = state.tab === 'age';
  }

  function drawChart() {
    if (!last) return;
    logChip.classList.toggle('on', state.log);
    const width = holder.clientWidth || 600;
    const { res, s, base } = last;
    const years = s.long.on;
    const bands = policyPeriods(s.policies, res).map((p) => ({ start: p.start, end: p.end, color: POLICY[p.policy].color }));
    const bandLegend = [...new Set(bands.map((b) => b.color))].map((color) => ({ name: Object.values(POLICY).find((p) => p.color === color).name, color, kind: 'band' }));
    const baseLine = base ? [{ name: '不用政策', color: C.gray, dash: '5 4', width: 1.6 }] : [];
    const tab = state.tab;
    if (tab === 'daily') {
      const d = daily(res);
      const series = [{ name: '每天新增病例', values: d.cases, color: C.I }];
      if (base) series.unshift({ ...baseLine[0], values: daily(base).cases });
      return fill(holder, lineChart({ x: d.day, series, bands, log: state.log, years, width }), legend([{ name: '每天新增病例', color: C.I }, ...baseLine, ...bandLegend]));
    }
    if (tab === 'hosp') {
      const x = perDay(res, 'H').map((_, i) => i);
      const series = [{ name: '住院', values: perDay(res, 'H'), color: C.H }];
      if (base) series.unshift({ ...baseLine[0], values: perDay(base, 'H') });
      return fill(
        holder,
        lineChart({ x, series, bands, hlines: [{ y: s.beds, color: C.beds, name: '床位' }], log: state.log, years, width }),
        legend([{ name: '住院', color: C.H }, { name: '床位', color: C.beds, dash: true }, ...baseLine, ...bandLegend]),
      );
    }
    if (tab === 'classes') {
      const get = (b) => perDay(res, b);
      const x = get('S').map((_, i) => i);
      const RR = get('R').map((v, i) => v + get('RV')[i]);
      const lines = [
        { name: '没得过', values: get('S'), color: C.S },
        s.policies.vaccine.on || s.long.infant_vax > 0 ? { name: '打了疫苗', values: get('V'), color: C.V } : null,
        { name: '潜伏', values: get('E'), color: C.E },
        { name: '生病', values: get('I'), color: C.I },
        s.policies.isolation.on ? { name: '隔离', values: get('Q'), color: C.Q } : null,
        { name: '好了', values: RR, color: C.R },
      ].filter(Boolean);
      return fill(holder, lineChart({ x, series: lines, bands, log: state.log, years, width }), legend([...lines.map((l) => ({ name: l.name, color: l.color })), ...bandLegend]));
    }
    if (tab === 'age') return fill(holder, ageTable());
    if (tab === 'luck') return drawLuck(width);
  }

  function ageTable() {
    const rows = byAge(last.res);
    const vax = last.s.policies.vaccine.on;
    const maxD = Math.max(1, ...rows.map((r) => r.deaths));
    const maxE = Math.max(1, ...rows.map((r) => r.ever_sick));
    const bar = (w, color, text) => h('span', { class: 'age-bar' }, h('span', { class: 'age-track' }, h('i', { style: `width:${Math.min(100, Math.max(0, w))}%;background:${color}` })), h('em', {}, text));
    return h(
      'div',
      { class: 'age-table' },
      h('div', { class: `age-row head muted small${vax ? ' vax' : ''}` }, h('span', {}, '年龄'), h('span', {}, last.s.long.on ? '被传染（人次）' : '被传染'), h('span', {}, '去世'), vax ? h('span', {}, '打了疫苗') : null),
      rows.map((r, g) =>
        h(
          'div',
          { class: `age-row${vax ? ' vax' : ''}` },
          h('span', {}, AGE_GROUPS[g]),
          bar(last.s.long.on ? (r.ever_sick / maxE) * 100 : r.ever_pct, C.I, last.s.long.on ? num(r.ever_sick) : `${Math.round(r.ever_pct)}%`),
          bar((r.deaths / maxD) * 100, C.D, num(r.deaths, r.deaths < 10 ? 1 : 0)),
          vax ? h('span', { class: 'age-num' }, num(r.vaccinated)) : null,
        ),
      ),
    );
  }

  // ----- 运气 -----
  function drawLuck(width) {
    const key = `${last.key}|${u.runs}|${state.seed}`;
    const L = state.luck;
    if (!L || L.key !== key) {
      if (state.luckBusy !== key) {
        state.luckBusy = key;
        const bar = h('i', { style: 'width:0%' });
        fill(holder, h('div', { class: 'epi-wait' }, h('p', { class: 'muted small' }, `正在跑 ${u.runs} 次……`), h('div', { class: 'epi-progress' }, bar)));
        startWorker('luck', { job: 'luck', settings: last.s, runs: u.runs, seed: state.seed }, (data, progress) => {
          if (progress != null) return (bar.style.width = `${Math.round(progress * 100)}%`);
          state.luckBusy = null;
          if (data.result) state.luck = { key, sim: data.result };
          if (state.tab === 'luck') drawChart();
        });
      }
      return;
    }
    const sim = L.sim;
    const { runs, days } = sim;
    const worlds = sim.worlds;
    const off = worlds.map((w, i) => (w.took_off ? i : -1)).filter((i) => i >= 0);
    const x = Array.from({ length: days }, (_, d) => d + 1);
    const perWorld = (w) => x.map((d) => sim.cases[d * runs + w] - sim.cases[(d - 1) * runs + w]);
    const shown = (off.length ? off : worlds.map((_, i) => i)).slice(0, 200);
    const series = shown.map((w) => ({ values: perWorld(w), color: C.I, width: 1, opacity: 0.18, quiet: true }));
    // 传开的那些世界每天的中间值
    if (off.length) {
      const mid = x.map((d) => quantile(off.map((w) => sim.cases[d * runs + w] - sim.cases[(d - 1) * runs + w]).sort((a, b) => a - b), 0.5));
      series.push({ name: '中间值', values: mid, color: '#9b1c1c', width: 2.4 });
    }
    series.push({ name: '不考虑运气', values: daily(last.res).cases, color: C.gray, dash: '5 4', width: 1.6 });
    const pick = (k) => off.map((i) => worlds[i][k]).sort((a, b) => a - b);
    const range = (k) => `${num(quantile(pick(k), 0.05))}–${num(quantile(pick(k), 0.95))}`;
    const stats = off.length
      ? `${runs} 次里传开 ${off.length} 次。传开的里面，九成高峰在第 ${range('peak_day')} 天，被传染 ${range('ever_sick')} 人，去世 ${range('deaths')} 人。`
      : `${runs} 次里一次都没传开。`;
    fill(
      holder,
      h('p', { class: 'epi-luck small' }, stats),
      lineChart({ x, series, log: state.log, years: last.s.long.on, width }),
      legend([{ name: '每一次', color: C.I }, off.length ? { name: '中间值', color: '#9b1c1c' } : null, { name: '不考虑运气', color: C.gray, dash: true }].filter(Boolean)),
    );
  }

  // 放图那一块变宽变窄时重画 (字的大小不变)
  let lastWidth = 0;
  const ro = typeof ResizeObserver === 'function'
    ? new ResizeObserver(() => {
        const w = holder.clientWidth;
        if (Math.abs(w - lastWidth) < 4) return;
        lastWidth = w;
        if (state.tab !== 'luck' || state.luck) drawChart();
      })
    : null;
  ro?.observe(holder);

  drawChips();
  drawTabs();
  drawSide();
  update();

  return {
    title: '传染病',
    el,
    cleanup: () => {
      clearTimeout(timer);
      Object.values(workers).forEach((w) => w?.terminate());
      state.busy = null;
      state.luckBusy = null;
      ro?.disconnect();
    },
  };
}

