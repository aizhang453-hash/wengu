// 公共卫生的另外五页: 1978 年学校流感、谣言、蚊子传的病、僵尸、糖尿病 (#/health/school ……)。
// 样子跟传染病页一样: 左边结果和图, 右边能收起来的设置。模型在 js/health/ (照 R 版写的)。
import { h, fill } from '../dom.js';
import { lineChart, legend, num, C } from './healthchart.js';
import { wholeDays, dailyNew, whichMax } from '../health/ode.js';
import { SCHOOL, runSimple, runDetail, pick } from '../health/school.js';
import { runRumor, summarizeRumor } from '../health/rumor.js';
import { VECTOR_PRESETS, runVector, summarizeVector, vectorR0, anyControl } from '../health/vector.js';
import { runZombie, summarizeZombie, strikeDays } from '../health/zombie.js';
import { NCD, calibrateNcd, runNcd, summarizeNcd, ncdByAge, NCD_GROUPS } from '../health/ncd.js';

export function renderMore(key) {
  const page = PAGES[key];
  return page ? modelPage(page()) : null;
}

// 多了还是少了: 「少 12」「多 3」
const less = (now, before, f = num) => (before - now >= 0 ? `少 ${f(before - now)}` : `多 ${f(now - before)}`);
const pct = (v) => `${v}%`;
const days = (v) => `${v} 天`;
const two = (v) => v.toFixed(2);
const range = (n) => Array.from({ length: n }, (_, i) => i);

// ---------- 共用的页面 ----------
// cfg: { title, state: { u, tab, log, open }, chips(kit), side(kit), check(u), run(u), cards(res), warn(res), tabs(u), chart(tab, res, opt), note, log, noLog }
function modelPage(cfg) {
  const st = cfg.state;
  let timer = 0;
  let res = null;
  const slots = [];
  const chips = cfg.chips ? h('div', { class: 'health-chips' }) : null;
  const cards = h('div', { class: 'epi-cards' });
  const warn = h('p', { class: 'epi-warn', hidden: true });
  const tabs = h('div', { class: 'epi-tabs', role: 'tablist' });
  const logChip = cfg.log === false ? null : h('button', { class: 'chip', type: 'button', onclick: () => ((st.log = !st.log), drawChart()) }, '对数刻度');
  const holder = h('div', { class: 'epi-chart' });
  const side = h('aside', { class: 'epi-side' });
  const schedule = (wait = 60) => {
    clearTimeout(timer);
    timer = setTimeout(update, wait);
  };

  const kit = {
    schedule,
    redraw,
    redrawChips: () => redrawChips(),
    // 滑块: after 在拖的时候跟着做 (比如改上面写的 R0)
    slider(label, { min, max, step, get, set, show = String, after }) {
      const val = h('strong', {}, show(get()));
      const input = h('input', {
        type: 'range', min, max, step, value: get(), 'aria-label': label,
        oninput: () => {
          set(Number(input.value));
          val.textContent = show(get());
          after?.();
          schedule();
        },
      });
      return h('label', { class: 'hs' }, h('span', { class: 'hs-top' }, h('span', {}, label), val), input);
    },
    box(label, { get, set, min = 0, max = 1e9, step = 1 }) {
      const input = h('input', {
        class: 'input tiny wide', type: 'number', inputmode: 'numeric', min, max, step, value: get(), 'aria-label': label,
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
    },
    toggle(label, get, set) {
      const input = h('input', { class: 'switch', type: 'checkbox', checked: get(), 'aria-label': label, onchange: () => (set(input.checked), redraw(), schedule(0)) });
      return h('label', { class: 'hs-switch' }, h('span', {}, label), input);
    },
    choice(options, get, set) {
      return h(
        'div',
        { class: 'hs-choice' },
        options.map(([value, name]) => h('button', { class: `chip${get() === value ? ' on' : ''}`, type: 'button', onclick: () => (set(value), redraw(), schedule(0)) }, name)),
      );
    },
    chips(options, get, set) {
      return options.map(([value, name]) =>
        h('button', { class: `chip${get() === value ? ' on' : ''}`, type: 'button', 'aria-pressed': String(get() === value), onclick: () => (set(value), redraw(), schedule(0)) }, name),
      );
    },
    section(key, title, ...body) {
      const d = h('details', { class: 'epi-sec', open: st.open.has(key) }, h('summary', {}, title), h('div', { class: 'epi-sec-body' }, body));
      d.addEventListener('toggle', () => (d.open ? st.open.add(key) : st.open.delete(key)));
      return d;
    },
    // 跟着结果变的一句话 (比如「跟不辟谣比……」)
    slot(text) {
      const p = h('p', { class: 'epi-compare small', hidden: true });
      slots.push([p, text]);
      return p;
    },
  };

  function fillSlots() {
    for (const [p, text] of slots) {
      const t = res ? text(res) : '';
      p.hidden = !t;
      p.textContent = t || '';
    }
  }

  function redrawChips() {
    if (chips) fill(chips, cfg.chips(kit));
  }
  function redraw() {
    redrawChips();
    slots.length = 0;
    fill(side, cfg.side(kit));
    fillSlots();
  }

  function update() {
    const bad = cfg.check?.(st.u);
    if (bad) {
      fill(cards, h('p', { class: 'epi-warn bad' }, bad));
      return;
    }
    res = cfg.run(st.u);
    const card = ([label, big, detail]) => h('div', { class: 'epi-num' }, h('span', { class: 'muted small' }, label), h('strong', {}, big), h('span', { class: 'muted small' }, detail ?? ''));
    fill(cards, cfg.cards(res).map(card));
    const w = cfg.warn?.(res) ?? '';
    warn.hidden = !w;
    warn.textContent = w;
    fillSlots();
    drawTabs();
    drawChart();
  }

  function drawTabs() {
    const list = cfg.tabs(st.u);
    if (!list.some(([k]) => k === st.tab)) st.tab = list[0][0];
    fill(
      tabs,
      list.map(([key, name]) =>
        h('button', { class: `epi-tab${st.tab === key ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(st.tab === key), onclick: () => ((st.tab = key), drawTabs(), drawChart()) }, name),
      ),
    );
    if (logChip) logChip.hidden = (cfg.noLog ?? []).includes(st.tab);
  }

  function drawChart() {
    if (!res) return;
    logChip?.classList.toggle('on', st.log);
    fill(holder, cfg.chart(st.tab, res, { width: holder.clientWidth || 600, log: logChip ? st.log : false }));
  }

  const el = h(
    'section',
    { class: 'health-page epi' },
    h('a', { class: 'back', href: '#/health' }, '← 公共卫生'),
    h('h1', {}, cfg.title),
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
        h('p', { class: 'muted small epi-note' }, cfg.note),
      ),
      side,
    ),
  );

  let lastWidth = 0;
  const ro = typeof ResizeObserver === 'function'
    ? new ResizeObserver(() => {
        const w = holder.clientWidth;
        if (Math.abs(w - lastWidth) < 4) return;
        lastWidth = w;
        drawChart();
      })
    : null;
  ro?.observe(holder);
  cfg.attach?.(kit);
  redraw();
  update();
  return {
    title: cfg.title,
    el,
    cleanup: () => {
      clearTimeout(timer);
      ro?.disconnect();
      cfg.cleanup?.();
    },
  };
}

const NOTE = '学习用的模型，数字是假设的，不是真实预测。';
const BAND = { debunk: '#22c55e', control: '#22c55e', cure: '#14b8a6', strike: '#f59e0b', prevent: '#22c55e' };

// ---------- 1978 年学校流感 ----------
const school = {
  u: { model: 'detail', simple: { beta: 1, sick: 3 }, detail: { beta: 1, inf: 2, bed: 2, conv: 2 } },
  tab: 'bed', log: false, open: new Set(['fit']), found: null, busy: false, progress: 0,
};
// 第几天 → 日期 (1978 年 1 月 21 日是第 0 天)
const schoolDate = (d) => {
  const t = new Date(Date.UTC(1978, 0, 21 + Math.round(d)));
  return `${t.getUTCMonth() + 1} 月 ${t.getUTCDate()} 日`;
};
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const gapOf = (model, real) => mean(model.map((v, i) => Math.abs(v - real[i])));

function schoolPage() {
  const st = school;
  const u = st.u;
  let worker = null;
  let kitRef = null;
  const values = () => (u.model === 'simple' ? [u.simple.beta, u.simple.sick] : [u.detail.beta, u.detail.inf, u.detail.bed, u.detail.conv]);
  const isFound = () => st.found && st.found.model === u.model && st.found.values.every((v, i) => v === values()[i]);

  function runFit() {
    if (st.busy || typeof Worker !== 'function') return;
    st.busy = true;
    st.progress = 0;
    kitRef.redraw();
    const model = u.model;
    worker = new Worker(new URL('../health/worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      if (data.progress != null) {
        st.progress = data.progress;
        const bar = document.querySelector('.school-fit .epi-progress i');
        if (bar) bar.style.width = `${Math.round(data.progress * 100)}%`;
        return;
      }
      worker.terminate();
      worker = null;
      st.busy = false;
      const r = data.result;
      if (r) {
        if (model === 'simple') Object.assign(u.simple, { beta: r.beta, sick: r.sick_days });
        else Object.assign(u.detail, { beta: r.beta, inf: r.infectious_days, bed: r.bed_days, conv: r.conv_days });
        const saved = u.model;
        u.model = model;
        st.found = { model, values: values(), tries: r.tries };
        u.model = saved;
      }
      kitRef.redraw();
      kitRef.schedule(0);
    };
    worker.onerror = () => {
      worker?.terminate();
      worker = null;
      st.busy = false;
      kitRef.redraw();
    };
    worker.postMessage({ job: 'school', model });
  }

  return {
    title: '1978 年学校流感',
    state: st,
    log: false,
    note: '学习用的模型，不是真实预测。数据：《英国医学杂志》1978 年。',
    attach: (kit) => (kitRef = kit),
    cleanup: () => {
      worker?.terminate();
      worker = null;
      st.busy = false;
    },
    chips: (k) => k.chips([['simple', '简单模型'], ['detail', '细模型']], () => u.model, (v) => (u.model = v)),
    side(k) {
      const p = u.model === 'simple' ? u.simple : u.detail;
      const sl = (label, key, min, max, unit = '') => k.slider(label, { min, max, step: 0.01, get: () => p[key], set: (v) => (p[key] = v), show: (v) => `${two(v)}${unit}` });
      const sliders =
        u.model === 'simple'
          ? [sl('传染率', 'beta', 0.2, 4), sl('平均卧床几天', 'sick', 0.5, 8, ' 天')]
          : [sl('传染率', 'beta', 0.2, 6), sl('卧床以前能传染别人几天', 'inf', 0.1, 5, ' 天'), sl('卧床几天', 'bed', 0.5, 8, ' 天'), sl('恢复期几天', 'conv', 0.5, 8, ' 天')];
      return [
        k.section(
          'fit',
          u.model === 'simple' ? '简单模型' : '细模型',
          sliders,
          h(
            'div',
            { class: 'school-fit' },
            h('button', { class: 'btn small', type: 'button', disabled: st.busy, onclick: runFit }, st.busy ? '正在找……' : '让电脑找最合适的数字'),
            st.busy && u.model === 'detail' ? h('div', { class: 'epi-progress' }, h('i', { style: `width:${Math.round(st.progress * 100)}%` })) : null,
            k.slot(() => (isFound() ? `电脑试了 ${num(st.found.tries)} 组数字，最合适的就是现在这样。` : '')),
          ),
        ),
      ];
    },
    run() {
      if (u.model === 'simple') {
        const r = runSimple(u.simple.beta, u.simple.sick);
        return { r, bed: pick(r, 'bed', SCHOOL.day), conv: null, R0: u.simple.beta * u.simple.sick, ever: r.ever };
      }
      const p = u.detail;
      const r = runDetail(p.beta, p.inf, p.bed, p.conv);
      return { r, bed: pick(r, 'bed', SCHOOL.day), conv: pick(r, 'conv', SCHOOL.day), R0: p.beta * p.inf, ever: r.ever };
    },
    cards(x) {
      const peak = x.r.bed[whichMax(x.r.bed)];
      const realPeak = Math.max(...SCHOOL.in_bed);
      return [
        ['R0', x.R0.toFixed(1)],
        ['卧床平均每天差', `${gapOf(x.bed, SCHOOL.in_bed).toFixed(1)} 人`, x.conv ? `恢复期差 ${gapOf(x.conv, SCHOOL.convalescent).toFixed(1)} 人` : ''],
        ['卧床最多', `${num(peak)} 人`, `真实 ${realPeak} 人`],
        ['一共得病', `${num(x.ever)} 人`, `学校实际 ${SCHOOL.sick} 人`],
      ];
    },
    tabs: () => (u.model === 'simple' ? [['bed', '卧床']] : [['bed', '卧床'], ['conv', '恢复期']]),
    chart(tab, x, { width }) {
      const conv = tab === 'conv';
      const color = conv ? C.R : C.I;
      return [
        lineChart({
          x: Array.from(x.r.time),
          series: [{ name: '模型', values: Array.from(conv ? x.r.conv : x.r.bed), color }],
          points: [{ x: SCHOOL.day, y: conv ? SCHOOL.convalescent : SCHOOL.in_bed, color: C.D, name: '真实', from: conv ? x.conv : x.bed }],
          width,
          xTicks: width < 480 ? [1, 7, 13] : [1, 4, 7, 10, 13],
          xTick: schoolDate,
          xName: schoolDate,
          snap: 1,
        }),
        legend([{ name: '模型', color }, { name: '真实', color: C.D, kind: 'dot' }, { name: '差多少', color: C.gray }]),
      ];
    },
  };
}

// ---------- 谣言 ----------
const rumor = {
  u: { talks: 2, believe: 100, stop: 100, forget: { on: false, days: 7 }, debunk: { on: false, start: 3, reach: 10 }, days: 60, N: 10000, Y0: 1 },
  tab: 'daily', log: false, open: new Set(['rumor', 'debunk']),
};
function rumorPage() {
  const st = rumor;
  const u = st.u;
  const toS = () => ({ ...u, believe: u.believe / 100, stop: u.stop / 100, forget: { ...u.forget }, debunk: { ...u.debunk, reach: u.debunk.reach / 100 } });
  return {
    title: '谣言',
    state: st,
    note: NOTE,
    side: (k) => [
      k.section(
        'rumor',
        '谣言',
        k.slider('每个在传的人每天跟几个人说', { min: 0.2, max: 10, step: 0.1, get: () => u.talks, set: (v) => (u.talks = v) }),
        k.slider('听到的人里会信的', { min: 0, max: 100, step: 1, get: () => u.believe, set: (v) => (u.believe = v), show: pct }),
        k.slider('碰到听过的人就不传的机会', { min: 0, max: 100, step: 1, get: () => u.stop, set: (v) => (u.stop = v), show: pct }),
        k.toggle('会慢慢没兴趣', () => u.forget.on, (v) => (u.forget.on = v)),
        u.forget.on ? h('div', { class: 'hs-sub' }, k.slider('平均传几天就没兴趣', { min: 1, max: 30, step: 1, get: () => u.forget.days, set: (v) => (u.forget.days = v), show: days })) : null,
      ),
      k.section(
        'debunk',
        '辟谣',
        k.toggle('辟谣', () => u.debunk.on, (v) => (u.debunk.on = v)),
        u.debunk.on
          ? h(
              'div',
              { class: 'hs-sub' },
              k.slider('第几天开始', { min: 0, max: 60, step: 1, get: () => u.debunk.start, set: (v) => (u.debunk.start = v), show: (v) => `第 ${v} 天` }),
              k.slider('每天看到辟谣的人', { min: 1, max: 50, step: 1, get: () => u.debunk.reach, set: (v) => (u.debunk.reach = v), show: pct }),
            )
          : null,
        k.slot((x) => (x.base ? `跟不辟谣比：信了的${less(x.m.believed, x.base.believed)} 人。` : '')),
      ),
      k.section(
        'people',
        '人口',
        k.slider('模拟多少天', { min: 10, max: 365, step: 5, get: () => u.days, set: (v) => (u.days = v), show: days }),
        k.box('总人口', { get: () => u.N, set: (v) => (u.N = v), min: 10 }),
        k.box('一开始几个人在传', { get: () => u.Y0, set: (v) => (u.Y0 = v), min: 1 }),
      ),
    ],
    check: () => (u.Y0 < 1 || u.Y0 >= u.N ? '一开始在传的人至少要 1 个，而且要比总人口少。' : ''),
    run() {
      const s = toS();
      const r = runRumor(s);
      const base = s.debunk.on ? summarizeRumor(runRumor({ ...s, debunk: { ...s.debunk, on: false } }), s) : null;
      return { s, r, m: summarizeRumor(r, s), base };
    },
    cards: ({ s, m }) => [
      ['信了', num(m.believed), `${m.believed_pct}%`],
      ['到最后没听过', num(m.never), s.debunk.on ? `先看到辟谣 ${num(m.debunked)}` : `${m.never_pct}%`],
      ['传的人最多', num(m.peak_spread), `第 ${m.peak_day} 天`],
      ['没人传了', m.over_day == null ? '—' : `第 ${m.over_day} 天`],
    ],
    warn: ({ r, m }) => (m.unfinished ? `到最后一天还有 ${num(r.Y[r.Y.length - 1])} 人在传。` : ''),
    tabs: () => [['daily', '每天新信的'], ['classes', '各类人']],
    chart(tab, { s, r }, { width, log }) {
      const bands = s.debunk.on && s.debunk.start < s.days ? [{ start: s.debunk.start, end: s.days, color: BAND.debunk }] : [];
      const bandLegend = bands.length ? [{ name: '辟谣', color: BAND.debunk, kind: 'band' }] : [];
      if (tab === 'daily') {
        const v = dailyNew(r, 'believed');
        return [lineChart({ x: range(v.length).map((i) => i + 1), series: [{ name: '新信的', values: v, color: C.I }], bands, log, width }), legend([{ name: '每天新信的', color: C.I }, ...bandLegend])];
      }
      const lines = [
        { name: '没听过', values: wholeDays(r, 'X'), color: C.S },
        { name: '在传', values: wholeDays(r, 'Y'), color: C.I },
        { name: '听过、不传了', values: wholeDays(r, 'Z'), color: C.R },
        s.debunk.on ? { name: '先看到辟谣', values: wholeDays(r, 'K'), color: C.V } : null,
      ].filter(Boolean);
      return [lineChart({ x: range(lines[0].values.length), series: lines, bands, log, width }), legend([...lines.map((l) => ({ name: l.name, color: l.color })), ...bandLegend])];
    },
  };
}

// ---------- 蚊子传的病 ----------
const presetUI = (id) => {
  const p = VECTOR_PRESETS[id];
  return { ...p, b: Math.round(p.b * 100), c: Math.round(p.c * 100) };
};
const mosquito = {
  u: { ...presetUI('dengue'), N: 10000, I0: 10, control: { start: 30, water: { on: false, effect: 50 }, spray: { on: false, effect: 30 }, net: { on: false, effect: 50 } } },
  preset: 'dengue', tab: 'daily', log: false, open: new Set(['disease', 'control']),
};
function mosquitoPage() {
  const st = mosquito;
  const u = st.u;
  const toS = () => {
    const c = u.control;
    const eff = (x) => ({ on: x.on, effect: x.effect / 100 });
    return { ...u, b: u.b / 100, c: u.c / 100, control: { start: c.start, water: eff(c.water), spray: eff(c.spray), net: eff(c.net) } };
  };
  let r0El = null;
  const r0Text = () => `R0 = ${vectorR0(toS()).toFixed(1)}`;
  const custom = (k) => () => {
    if (r0El) r0El.textContent = r0Text();
    if (st.preset !== 'custom') {
      st.preset = 'custom';
      k.redrawChips();
    }
  };
  return {
    title: '蚊子传的病',
    state: st,
    note: NOTE,
    chips: (k) =>
      k.chips([['custom', '自己设'], ['dengue', '登革热'], ['malaria', '疟疾']], () => st.preset, (id) => {
        st.preset = id;
        if (id !== 'custom') Object.assign(u, presetUI(id));
      }),
    side(k) {
      const dz = (label, key, min, max, step, show = String) => k.slider(label, { min, max, step, get: () => u[key], set: (v) => (u[key] = v), show, after: custom(k) });
      r0El = h('span', { class: 'muted small' }, r0Text());
      const ctl = (key, label, sub, max) => [
        k.toggle(label, () => u.control[key].on, (v) => (u.control[key].on = v)),
        u.control[key].on ? h('div', { class: 'hs-sub' }, k.slider(sub, { min: 0, max, step: 1, get: () => u.control[key].effect, set: (v) => (u.control[key].effect = v), show: pct })) : null,
      ];
      return [
        k.section(
          'disease',
          '病',
          dz('每个人周围有几只蚊子', 'm', 0.1, 20, 0.1),
          dz('每只蚊子每天咬人几口', 'bites', 0.05, 2, 0.05),
          dz('被带病的蚊子咬一口，人传上的机会', 'b', 0, 100, 1, pct),
          dz('蚊子咬了病人，蚊子带上的机会', 'c', 0, 100, 1, pct),
          dz('蚊子平均活几天', 'life', 2, 60, 1, days),
          dz('在蚊子身体里长几天才能传人', 'eip', 2, 30, 1, days),
          dz('人的潜伏期', 'latent', 0, 30, 1, days),
          dz('人能传给蚊子几天', 'sick', 1, 200, 1, days),
          k.choice([[true, '好了不会再得'], [false, '好了还会再得']], () => u.immune, (v) => {
            u.immune = v;
            st.preset = 'custom';
          }),
          r0El,
        ),
        k.section(
          'control',
          '灭蚊',
          k.slider('第几天开始', { min: 0, max: 365, step: 1, get: () => u.control.start, set: (v) => (u.control.start = v), show: (v) => `第 ${v} 天` }),
          ctl('water', '清积水（蚊子少生）', '蚊子少生', 95),
          ctl('spray', '喷药（蚊子活得短）', '蚊子少活', 90),
          ctl('net', '蚊帐和驱蚊水（少被咬）', '少被咬', 95),
          k.slot((x) => (x.base ? `跟不灭蚊比：被传染${less(x.m.infections, x.base.infections)} 次。` : '')),
        ),
        k.section(
          'people',
          '人口',
          k.slider('模拟多少天', { min: 30, max: 1095, step: 5, get: () => u.days, set: (v) => (u.days = v), show: days }),
          k.box('总人口', { get: () => u.N, set: (v) => (u.N = v), min: 10 }),
          k.box('一开始几个病人', { get: () => u.I0, set: (v) => (u.I0 = v), min: 1 }),
        ),
      ];
    },
    check: () => (u.I0 < 1 || u.I0 >= u.N ? '一开始的病人至少要 1 个，而且要比总人口少。' : ''),
    run() {
      const s = toS();
      const r = runVector(s);
      let base = null;
      if (anyControl(s)) {
        const off = { ...s, control: { ...s.control, water: { ...s.control.water, on: false }, spray: { ...s.control.spray, on: false }, net: { ...s.control.net, on: false } } };
        base = summarizeVector(runVector(off), off);
      }
      return { s, r, m: summarizeVector(r, s), base };
    },
    cards: ({ s, m }) => [
      ['R0', m.R0.toFixed(1), m.R0_control != null ? `灭蚊以后 ${m.R0_control.toFixed(1)}` : ''],
      ['高峰', `第 ${m.peak_day} 天`, `同时生病 ${num(m.peak_sick)}`],
      [s.immune ? '被传染' : '被传染（次）', num(m.infections), s.immune ? `${m.infect_pct}%` : `平均每人 ${(m.infections / s.N).toFixed(1)} 次`],
      ['会传人的蚊子最多', num(m.iv_peak), `蚊子共 ${num(m.M_end)} 只`],
    ],
    warn: ({ m }) => (m.unfinished ? `到最后一天疫情还没走完，还有 ${num(m.sick_end)} 人在潜伏或生病。` : ''),
    tabs: () => [['daily', '每天新增'], ['people', '人'], ['mosq', '蚊子']],
    chart(tab, { s, r }, { width, log }) {
      const bands = anyControl(s) && s.control.start < s.days ? [{ start: s.control.start, end: s.days, color: BAND.control }] : [];
      const bandLegend = bands.length ? [{ name: '灭蚊', color: BAND.control, kind: 'band' }] : [];
      if (tab === 'daily') {
        const v = dailyNew(r, 'cases');
        return [lineChart({ x: range(v.length).map((i) => i + 1), series: [{ name: '新增病例', values: v, color: C.I }], bands, log, width }), legend([{ name: '每天新增病例', color: C.I }, ...bandLegend])];
      }
      const lines =
        tab === 'people'
          ? [
              { name: '没得过', values: wholeDays(r, 'Sh'), color: C.S },
              { name: '潜伏', values: wholeDays(r, 'Eh'), color: C.E },
              { name: '病人', values: wholeDays(r, 'Ih'), color: C.I },
              s.immune ? { name: '好了', values: wholeDays(r, 'Rh'), color: C.R } : null,
            ].filter(Boolean)
          : [
              { name: '没带病', values: wholeDays(r, 'Sv'), color: C.S },
              { name: '带了还不会传', values: wholeDays(r, 'Ev'), color: C.E },
              { name: '会传给人', values: wholeDays(r, 'Iv'), color: C.I },
            ];
      return [lineChart({ x: range(lines[0].values.length), series: lines, bands, log, width }), legend([...lines.map((l) => ({ name: l.name, color: l.color })), ...bandLegend])];
    },
  };
}

// ---------- 僵尸 ----------
const zombie = {
  u: { meet: 1, win: 40, latent: 1, rise: { on: false, days: 10 }, cure: { on: false, start: 10, rate: 5 }, strike: { on: false, start: 10, every: 5, kill: 50 }, days: 120, N: 10000, Z0: 1 },
  tab: 'lines', log: false, open: new Set(['zombie', 'fight']),
};
const OUTCOME = { humans: '人类赢了', zombies: '僵尸赢了', undecided: '还没分出胜负' };
function zombiePage() {
  const st = zombie;
  const u = st.u;
  const toS = () => ({ ...u, win: u.win / 100, rise: { ...u.rise }, cure: { ...u.cure, rate: u.cure.rate / 100 }, strike: { ...u.strike, kill: u.strike.kill / 100 } });
  return {
    title: '僵尸',
    state: st,
    note: NOTE,
    side: (k) => [
      k.section(
        'zombie',
        '僵尸',
        k.slider('每只僵尸每天碰到几个人', { min: 0.1, max: 5, step: 0.1, get: () => u.meet, set: (v) => (u.meet = v) }),
        k.slider('碰到的时候，人打赢的机会', { min: 0, max: 100, step: 1, get: () => u.win, set: (v) => (u.win = v), show: pct }),
        k.slider('被咬以后几天变成僵尸', { min: 0, max: 10, step: 0.5, get: () => u.latent, set: (v) => (u.latent = v), show: days }),
        k.toggle('被消灭的僵尸会复活', () => u.rise.on, (v) => (u.rise.on = v)),
        u.rise.on ? h('div', { class: 'hs-sub' }, k.slider('平均几天复活', { min: 1, max: 60, step: 1, get: () => u.rise.days, set: (v) => (u.rise.days = v), show: days })) : null,
      ),
      k.section(
        'fight',
        '对付僵尸',
        k.toggle('解药', () => u.cure.on, (v) => (u.cure.on = v)),
        u.cure.on
          ? h(
              'div',
              { class: 'hs-sub' },
              k.slider('第几天开始有', { min: 0, max: 180, step: 1, get: () => u.cure.start, set: (v) => (u.cure.start = v), show: (v) => `第 ${v} 天` }),
              k.slider('每天救回的僵尸', { min: 1, max: 50, step: 1, get: () => u.cure.rate, set: (v) => (u.cure.rate = v), show: pct }),
            )
          : null,
        k.toggle('集中消灭', () => u.strike.on, (v) => (u.strike.on = v)),
        u.strike.on
          ? h(
              'div',
              { class: 'hs-sub' },
              k.slider('第几天开始', { min: 0, max: 180, step: 1, get: () => u.strike.start, set: (v) => (u.strike.start = v), show: (v) => `第 ${v} 天` }),
              k.slider('每隔几天打一次', { min: 1, max: 30, step: 1, get: () => u.strike.every, set: (v) => (u.strike.every = v), show: days }),
              k.slider('每次消灭的僵尸', { min: 1, max: 100, step: 1, get: () => u.strike.kill, set: (v) => (u.strike.kill = v), show: pct }),
            )
          : null,
        k.slot((x) => (x.base ? `跟什么都不做比：最后剩下的人${x.m.S_end >= x.base.S_end ? `多 ${num(x.m.S_end - x.base.S_end)}` : `少 ${num(x.base.S_end - x.m.S_end)}`} 个。` : '')),
      ),
      k.section(
        'people',
        '人口',
        k.slider('模拟多少天', { min: 10, max: 365, step: 5, get: () => u.days, set: (v) => (u.days = v), show: days }),
        k.box('总人口', { get: () => u.N, set: (v) => (u.N = v), min: 10 }),
        k.box('一开始几只僵尸', { get: () => u.Z0, set: (v) => (u.Z0 = v), min: 1 }),
      ),
    ],
    check: () => (u.Z0 < 1 || u.Z0 >= u.N ? '一开始的僵尸至少要 1 只，而且要比总人口少。' : ''),
    run() {
      const s = toS();
      const r = runZombie(s);
      const base = s.cure.on || s.strike.on ? summarizeZombie(runZombie({ ...s, cure: { ...s.cure, on: false }, strike: { ...s.strike, on: false } }), s) : null;
      return { s, r, m: summarizeZombie(r, s), base };
    },
    cards: ({ m }) => [
      ['结局', OUTCOME[m.outcome]],
      ['最后还剩', `${num(m.S_end)} 人`, `${m.S_pct}%`],
      ['一共被咬', `${num(m.bitten)} 次`],
      ['僵尸最多', num(m.Z_peak), `第 ${m.Z_day} 天`],
    ],
    tabs: () => [['lines', '人和僵尸'], ['daily', '每天被咬']],
    chart(tab, { s, r }, { width, log }) {
      const bands = s.cure.on && s.cure.start < s.days ? [{ start: s.cure.start, end: s.days, color: BAND.cure }] : [];
      const vlines = strikeDays(s).map((x) => ({ x, color: BAND.strike }));
      const marks = [bands.length ? { name: '有解药', color: BAND.cure, kind: 'band' } : null, vlines.length ? { name: '集中消灭', color: BAND.strike, dash: true } : null].filter(Boolean);
      if (tab === 'daily') {
        const v = dailyNew(r, 'bitten');
        return [lineChart({ x: range(v.length).map((i) => i + 1), series: [{ name: '新被咬的', values: v, color: C.I }], bands, vlines, log, width }), legend([{ name: '每天新被咬的人', color: C.I }, ...marks])];
      }
      const lines = [
        { name: '人', values: wholeDays(r, 'S'), color: C.S },
        s.latent > 0 ? { name: '被咬了', values: wholeDays(r, 'I'), color: C.E } : null,
        { name: '僵尸', values: wholeDays(r, 'Z'), color: C.I },
        { name: '被消灭的僵尸', values: wholeDays(r, 'R'), color: C.D },
      ].filter(Boolean);
      return [lineChart({ x: range(lines[0].values.length), series: lines, bands, vlines, log, width }), legend([...lines.map((l) => ({ name: l.name, color: l.color })), ...marks])];
    },
  };
}

// ---------- 糖尿病 ----------
const diabetes = {
  u: { end: 2050, rr: 2, life: { on: false, cover: 20, effect: 51 }, prev: { on: false, effect: 10 }, start: 2027 },
  tab: 'years', log: false, open: new Set(['ncd', 'prevent']),
};
// 很大的数: 2.34 亿、1,279 万
const yi = (x) => {
  const a = Math.abs(x);
  if (a >= 1e8) return `${(x / 1e8).toFixed(2)} 亿`;
  if (a >= 1e4) return `${Math.round(x / 1e4).toLocaleString('zh-CN')} 万`;
  return Math.round(x).toLocaleString('zh-CN');
};
const yearTicks = (lo, hi) => {
  const span = hi - lo;
  const step = span <= 6 ? 1 : span <= 15 ? 2 : span <= 40 ? 5 : 10;
  const out = [];
  for (let y = Math.ceil(lo / step) * step; y <= hi; y += step) out.push(y);
  return out;
};
const calCache = new Map();
const ncdCal = (rr) => {
  if (!calCache.has(rr)) calCache.set(rr, calibrateNcd(rr));
  return calCache.get(rr);
};
function diabetesPage() {
  const st = diabetes;
  const u = st.u;
  const toS = () => ({
    end: u.end,
    rr_death: u.rr,
    lifestyle: { on: u.life.on, start: u.start, cover: u.life.cover / 100, effect: u.life.effect / 100 },
    prevent: { on: u.prev.on, start: u.start, effect: u.prev.effect / 100 },
  });
  const y0 = NCD.start;
  return {
    title: '糖尿病',
    state: st,
    log: false,
    note: '学习用的模型，不是真实预测。数据：联合国《世界人口展望 2024》、全国糖尿病调查（Li 等 2020）。',
    side: (k) => [
      k.section(
        'ncd',
        '糖尿病',
        k.slider('算到哪一年', { min: y0 + 1, max: 2100, step: 1, get: () => u.end, set: (v) => (u.end = v), show: (v) => `${v} 年` }),
        k.slider('糖尿病人去世的风险是别人的几倍', { min: 1, max: 4, step: 0.1, get: () => u.rr, set: (v) => (u.rr = v), show: (v) => `${v} 倍` }),
      ),
      k.section(
        'prevent',
        '预防',
        k.toggle('前期的人少吃、多动', () => u.life.on, (v) => (u.life.on = v)),
        u.life.on
          ? h(
              'div',
              { class: 'hs-sub' },
              k.slider('参加的人占前期的', { min: 0, max: 100, step: 1, get: () => u.life.cover, set: (v) => (u.life.cover = v), show: pct }),
              k.slider('变成糖尿病的机会少', { min: 0, max: 100, step: 1, get: () => u.life.effect, set: (v) => (u.life.effect = v), show: pct }),
            )
          : null,
        k.toggle('全民少吃糖、多运动', () => u.prev.on, (v) => (u.prev.on = v)),
        u.prev.on ? h('div', { class: 'hs-sub' }, k.slider('正常的人变成前期的机会少', { min: 0, max: 50, step: 1, get: () => u.prev.effect, set: (v) => (u.prev.effect = v), show: pct })) : null,
        u.life.on || u.prev.on ? k.slider('从哪一年开始', { min: y0 + 1, max: 2100, step: 1, get: () => u.start, set: (v) => (u.start = v), show: (v) => `${v} 年` }) : null,
        k.slot((x) => (x.base ? `跟不预防比：${u.end} 年糖尿病人${less(x.m.D_end, x.base.D[x.base.D.length - 1], yi)}。` : '')),
      ),
    ],
    run() {
      const s = toS();
      const cal = ncdCal(s.rr_death);
      const r = runNcd(s, { cal });
      const s0 = { ...s, lifestyle: { ...s.lifestyle, on: false }, prevent: { ...s.prevent, on: false } };
      const base = s.lifestyle.on || s.prevent.on ? runNcd(s0, { cal }) : null;
      return { s, r, m: summarizeNcd(r), base, fixed: runNcd(s0, { cal, fixedAges: true }) };
    },
    cards: ({ s, m }) => [
      [`${s.end} 年糖尿病人`, yi(m.D_end), `占成年人 ${m.D_pct}%`],
      [`${s.end} 年糖尿病前期`, yi(m.P_end), `占成年人 ${m.P_pct}%`],
      ['新得糖尿病', yi(m.new_D), `${y0}–${s.end} 年`],
      ['因为糖尿病多去世', yi(m.extra_deaths), `${y0}–${s.end} 年`],
    ],
    tabs: () => [['years', '每一年'], ['age', '各年龄']],
    chart(tab, { s, r, base, fixed }, { width }) {
      if (tab === 'age') return ageBars(r, s);
      const on = s.lifestyle.on || s.prevent.on;
      const bands = on && s.lifestyle.start < s.end ? [{ start: s.lifestyle.start, end: s.end, color: BAND.prevent }] : [];
      const lines = [
        base ? { name: '不预防', values: base.D, color: C.gray, dash: '5 4', width: 1.6 } : null,
        { name: '假如人口不变老', values: fixed.D, color: C.I, dash: '2 4', width: 1.6 },
        { name: '糖尿病前期', values: r.P, color: C.E },
        { name: '糖尿病', values: r.D, color: C.I },
      ].filter(Boolean);
      return [
        lineChart({ x: r.year, series: lines, bands, width, xTicks: yearTicks(y0, s.end), xName: (v) => `${v} 年`, snap: 1, fmt: yi }),
        legend([
          { name: '糖尿病', color: C.I },
          { name: '糖尿病前期', color: C.E },
          { name: '假如人口不变老', color: C.I, dash: true },
          base ? { name: '不预防', color: C.gray, dash: true } : null,
          bands.length ? { name: '预防', color: BAND.prevent, kind: 'band' } : null,
        ].filter(Boolean)),
      ];
    },
  };
}

// 各年龄组的糖尿病人: 第一年和最后一年两条
function ageBars(r, s) {
  const g = ncdByAge(r);
  const top = Math.max(...g.start, ...g.end, 1);
  const bar = (v, color) => h('span', { class: 'age-bar' }, h('span', { class: 'age-track' }, h('i', { style: `width:${(v / top) * 100}%;background:${color}` })), h('em', {}, yi(v)));
  return h(
    'div',
    { class: 'age-table ncd' },
    h('div', { class: 'age-row head muted small' }, h('span', {}, '年龄'), h('span', {}, `${NCD.start} 年`), h('span', {}, `${s.end} 年`)),
    NCD_GROUPS.map((name, i) => h('div', { class: 'age-row' }, h('span', {}, name), bar(g.start[i], C.gray), bar(g.end[i], C.I))),
  );
}

const PAGES = { school: schoolPage, rumor: rumorPage, mosquito: mosquitoPage, zombie: zombiePage, diabetes: diabetesPage };
