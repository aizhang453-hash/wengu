// 公共卫生的图: 自己用 SVG 画折线图 (不用画图库)。
// lineChart({ x, series, bands, hlines, log, years }) → 一个 <div class="hc">: 图 + 手指 / 鼠标指着时显示那天的数
//   x:       横轴的数 (第几天), 跟每条线的 values 一样长
//   series:  [{ name, values, color, dash, width, opacity, quiet }]  (quiet: 指着时不报数, 像运气那一大把细线)
//   bands:   [{ start, end, color }]  政策实行的时间段, 画成淡淡的底色
//   hlines:  [{ y, color, dash, name }]  横线 (床位)
//   log:     竖轴用对数刻度 (1、10、100……, 不到 1 的压在 1)
//   years:   横轴按年标
//   points:  [{ x: [...], y: [...], color, name, from }]  一个个点 (真实数据); from: 同样长的一串数, 从点到它画一条灰竖线 (差多少)
//   vlines:  [{ x, color }]  竖的虚线 (集中消灭的那几天)
//   xTicks:  横轴标哪几个数 (不写就自己挑);  xTick(v): 横轴的字;  xName(v): 指着时上面写的
//   snap:    指着时只停在这个数的整数倍上 (比如 1: 只停在整天)
//   fmt(v):  指着时数字怎么写 (不写就用 num)
const NS = 'http://www.w3.org/2000/svg';

// 公共卫生各页共用的颜色 (跟 R 版的图一样)
const dark = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
export const C = {
  S: '#2a6fdb', V: '#17a2b8', E: '#f08c00', I: '#d62828', Q: '#e377c2', R: '#2b8a3e', H: '#7b3fa0', beds: '#d64545',
  get D() { return dark() ? '#b8b2a8' : '#444444'; },
  get gray() { return dark() ? '#8f887e' : '#9a9389'; },
};
const H = 280;
const PAD = { l: 52, r: 14, t: 12, b: 30 };

function svg(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) el.setAttribute(k, String(v));
  for (const k of kids.flat()) if (k) el.append(k);
  return el;
}

// 一个数写成好认的样子: 12,345、1.2 万、3.4 亿
export function num(x, digits = 0) {
  if (!Number.isFinite(x)) return '—';
  const a = Math.abs(x);
  if (a >= 1e8) return `${trim(x / 1e8)} 亿`;
  if (a >= 1e5) return `${trim(x / 1e4)} 万`;
  return x.toLocaleString('zh-CN', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}
const trim = (v) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString('zh-CN') : String(Math.round(v * 10) / 10));

// 竖轴的刻度: 1、2、5 × 10 的几次方里挑一个, 大约 4–6 格
export function niceTicks(max, count = 5) {
  if (!(max > 0)) return [0, 1];
  const raw = max / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw);
  const ticks = [];
  for (let v = 0; v <= max + step * 1e-9; v += step) ticks.push(Math.round(v / step) * step);
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

function xTicks(lo, hi, years) {
  if (years) {
    const span = (hi - lo) / 365;
    const every = span <= 6 ? 1 : span <= 12 ? 2 : 5;
    const out = [];
    for (let y = 0; y * 365 <= hi + 1e-9; y += every) out.push(y * 365);
    return out;
  }
  // 整十、整五十那样的数 (横轴从第 1 天开始时也标 50、100, 不标 51、101)
  const t = niceTicks(hi - lo, 6);
  const step = t[1] - t[0];
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(v);
  return out;
}

// width: 画多宽 (像素; 用放图那一块实际的宽, 字才不会被拉大缩小)
export function lineChart({ x, series, bands = [], hlines = [], points = [], vlines = [], log = false, years = false, width = 640, height = H, xTicks: tickList, xTick, xName, snap, fmt }) {
  const W = Math.max(280, Math.round(width));
  const box = document.createElement('div');
  box.className = 'hc';
  const lo = x[0];
  const hi = x[x.length - 1] || 1;
  let top = 0;
  for (const s of series) for (const v of s.values) if (v > top) top = v;
  for (const l of hlines) if (l.y > top && l.y < top * 3) top = l.y;
  for (const p of points) for (const v of p.y) if (v > top) top = v;
  // 竖轴
  let ticks;
  let ymax;
  let fy;
  const ih = height - PAD.t - PAD.b;
  if (log) {
    const k = Math.max(1, Math.ceil(Math.log10(Math.max(top, 10))));
    ticks = Array.from({ length: k + 1 }, (_, i) => 10 ** i);
    ymax = 10 ** k;
    fy = (v) => PAD.t + ih - (Math.log10(Math.max(v, 1)) / k) * ih;
  } else {
    ticks = niceTicks(top || 1);
    ymax = ticks[ticks.length - 1];
    fy = (v) => PAD.t + ih - (v / ymax) * ih;
  }
  const iw = W - PAD.l - PAD.r;
  const fx = (v) => PAD.l + ((v - lo) / (hi - lo || 1)) * iw;

  const g = svg('svg', { viewBox: `0 0 ${W} ${height}`, width: W, height, class: 'hc-svg', role: 'img' });
  // 政策: 淡淡的底色 + 图顶上每种政策一条细条 (几种政策时间重叠时也分得清)
  const rows = [...new Set(bands.map((b) => b.color))];
  for (const b of bands) {
    const a = fx(Math.max(lo, b.start));
    const z = fx(Math.min(hi, b.end));
    if (z <= a) continue;
    g.append(svg('rect', { x: a, y: PAD.t, width: z - a, height: ih, fill: b.color, opacity: 0.07 }));
    g.append(svg('rect', { x: a, y: PAD.t + rows.indexOf(b.color) * 7, width: z - a, height: 5, rx: 2, fill: b.color, opacity: 0.85 }));
  }
  // 横格线和竖轴的字
  for (const t of ticks) {
    const y = fy(t);
    g.append(svg('line', { x1: PAD.l, x2: W - PAD.r, y1: y, y2: y, class: 'hc-grid' }));
    const label = svg('text', { x: PAD.l - 8, y: y + 4, class: 'hc-tick', 'text-anchor': 'end' });
    label.textContent = num(t);
    g.append(label);
  }
  // 横轴的字
  for (const t of tickList ?? xTicks(lo, hi, years)) {
    const label = svg('text', { x: fx(t), y: height - 8, class: 'hc-tick', 'text-anchor': 'middle' });
    label.textContent = xTick ? xTick(t) : years ? `${Math.round(t / 365)} 年` : `${t}`;
    g.append(label);
  }
  // 横线 (床位)
  for (const l of hlines) {
    if (l.y > ymax || (log && l.y < 1)) continue;
    g.append(svg('line', { x1: PAD.l, x2: W - PAD.r, y1: fy(l.y), y2: fy(l.y), stroke: l.color, 'stroke-width': 1.5, 'stroke-dasharray': l.dash ?? '6 4', 'vector-effect': 'non-scaling-stroke' }));
  }
  // 竖的虚线
  for (const v of vlines) {
    if (v.x < lo || v.x > hi) continue;
    g.append(svg('line', { x1: fx(v.x), x2: fx(v.x), y1: PAD.t, y2: PAD.t + ih, stroke: v.color, 'stroke-width': 1.2, 'stroke-dasharray': '4 4', opacity: 0.7, 'vector-effect': 'non-scaling-stroke' }));
  }
  // 从点到线的灰竖线 (先画, 压在线和点下面)
  for (const p of points) {
    if (!p.from) continue;
    p.x.forEach((px, i) => g.append(svg('line', { x1: fx(px), x2: fx(px), y1: fy(p.y[i]), y2: fy(p.from[i]), class: 'hc-gap' })));
  }
  // 折线 (点太多时隔几个取一个, 每个像素最多两个点)
  const every = Math.max(1, Math.floor(x.length / (iw * 2)));
  for (const s of series) {
    let d = '';
    for (let i = 0; i < x.length; i += every) d += `${d ? 'L' : 'M'}${fx(x[i]).toFixed(1)} ${fy(s.values[i] ?? 0).toFixed(1)}`;
    const last = x.length - 1;
    if (last % every) d += `L${fx(x[last]).toFixed(1)} ${fy(s.values[last] ?? 0).toFixed(1)}`;
    g.append(svg('path', { d, fill: 'none', stroke: s.color, 'stroke-width': s.width ?? 2, 'stroke-dasharray': s.dash, opacity: s.opacity, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }));
  }
  for (const p of points) p.x.forEach((px, i) => g.append(svg('circle', { cx: fx(px), cy: fy(p.y[i]), r: 3.6, fill: p.color })));
  // 指着的那一天: 竖线 + 小方块
  const cursor = svg('line', { y1: PAD.t, y2: PAD.t + ih, class: 'hc-cursor', visibility: 'hidden' });
  g.append(cursor);
  box.append(g);
  const tip = document.createElement('div');
  tip.className = 'hc-tip';
  tip.hidden = true;
  box.append(tip);
  const named = series.filter((s) => !s.quiet && s.name);
  const show = (e) => {
    const r = g.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    if (px < PAD.l || px > W - PAD.r) return hide();
    const day0 = lo + ((px - PAD.l) / iw) * (hi - lo);
    const day = snap ? Math.round(day0 / snap) * snap : day0;
    let i = 0;
    let best = Infinity;
    for (let k = 0; k < x.length; k++) {
      const dd = Math.abs(x[k] - day);
      if (dd < best) {
        best = dd;
        i = k;
      }
    }
    const cx = fx(x[i]);
    cursor.setAttribute('x1', cx);
    cursor.setAttribute('x2', cx);
    cursor.setAttribute('visibility', 'visible');
    const when = xName ? xName(x[i]) : years ? `第 ${Math.floor(x[i] / 365) + 1} 年第 ${Math.round(x[i] % 365)} 天` : `第 ${Math.round(x[i] * 10) / 10} 天`;
    tip.replaceChildren();
    const head = document.createElement('strong');
    head.textContent = when;
    tip.append(head);
    for (const s of named) {
      const row = document.createElement('span');
      const dot = document.createElement('i');
      dot.style.background = s.color;
      row.append(dot, `${s.name} ${fmt ? fmt(s.values[i]) : num(s.values[i], s.values[i] < 10 ? 1 : 0)}`);
      tip.append(row);
    }
    for (const p of points) {
      const k = p.x.findIndex((px) => Math.abs(px - x[i]) < 1e-6);
      if (k < 0 || !p.name) continue;
      const row = document.createElement('span');
      const dot = document.createElement('i');
      dot.style.background = p.color;
      row.append(dot, `${p.name} ${fmt ? fmt(p.y[k]) : num(p.y[k])}`);
      tip.append(row);
    }
    tip.hidden = false;
    const left = (cx / W) * r.width;
    tip.style.left = `${Math.min(Math.max(left, 70), r.width - 70)}px`;
  };
  const hide = () => {
    cursor.setAttribute('visibility', 'hidden');
    tip.hidden = true;
  };
  g.addEventListener('pointermove', show);
  g.addEventListener('pointerdown', show);
  g.addEventListener('pointerleave', hide);
  return box;
}

// 图例: 一排小色块 + 名字 (窄的时候自己换行)
export function legend(items) {
  const row = document.createElement('div');
  row.className = 'hc-legend';
  for (const it of items) {
    const span = document.createElement('span');
    const mark = document.createElement('i');
    mark.className = it.kind ?? 'line';
    if (it.dash) mark.classList.add('dash');
    mark.style.setProperty('--c', it.color);
    span.append(mark, it.name);
    row.append(span);
  }
  return row;
}
