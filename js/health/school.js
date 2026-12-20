// 公共卫生 › 1978 年学校流感: 拿真实数据「校准」(让电脑找最合适的几个数)。照 R 版的 calibrate.R 写的。
// 校准不是训练 AI: 模型的规则不变, 只是找出算出来的曲线和真实数据最接近的那几个数 (误差平方和最小)。
import { integrate, nelderMead } from './ode.js';
import { SCHOOL } from './school-data.js';

export { SCHOOL };
const N = SCHOOL.N;
const DT = 0.01;

// 简单模型: 卧床的学生就是会传染别人的病人 (SIR, 没有潜伏期); 第 0 天 1 个病人
export function runSimple(beta, sickDays, days = 14) {
  const rules = (t, y, dy) => {
    const inf = (beta * y[0] * y[1]) / N;
    const rec = y[1] / sickDays;
    dy[0] = -inf;
    dy[1] = inf - rec;
    dy[2] = rec;
  };
  const out = integrate(rules, [N - 1, 1, 0], ['S', 'I', 'R'], { days, dt: DT });
  out.bed = out.I;
  out.ever = N - out.S[out.S.length - 1];
  return out;
}

// 细模型: 还没得过 → 会传染别人 (还没卧床) → 卧床 (被隔开) → 恢复期 → 好了; 每个阶段拆成 gates 道门 (待的天数比较整齐)
export const GATES = 5;
export function runDetail(beta, infDays, bedDays, convDays, days = 14, gates = GATES) {
  const k = gates;
  const n = 2 + 3 * k;
  const rules = (t, y, dy) => {
    let I = 0;
    for (let i = 0; i < k; i++) I += y[1 + i];
    const inf = (beta * y[0] * I) / N;
    dy[0] = -inf;
    const stage = (o, rate, from) => {
      let inflow = from;
      for (let i = 0; i < k; i++) {
        const out = y[o + i] * rate;
        dy[o + i] = inflow - out;
        inflow = out;
      }
      return inflow; // 过完最后一道门的
    };
    const toBed = stage(1, k / infDays, inf);
    const toConv = stage(1 + k, k / bedDays, toBed);
    stage(1 + 2 * k, k / convDays, toConv);
    dy[n - 1] = inf;
  };
  const y0 = new Array(n).fill(0);
  y0[0] = N - 1;
  y0[1] = 1;
  y0[n - 1] = 1;
  const names = Array.from({ length: n }, (_, i) => `x${i}`);
  const raw = integrate(rules, y0, names, { days, dt: DT });
  const rows = raw.time.length;
  const sum = (from) => {
    const v = new Float64Array(rows);
    for (let r = 0; r < rows; r++) for (let i = 0; i < k; i++) v[r] += raw[`x${from + i}`][r];
    return v;
  };
  return { time: raw.time, S: raw.x0, I: sum(1), bed: sum(1 + k), conv: sum(1 + 2 * k), ever: raw[`x${n - 1}`][rows - 1], everLine: raw[`x${n - 1}`] };
}

// 某几天的数 (第 d 天那一行)
export const pick = (out, name, days) => days.map((d) => out[name][Math.round(d * 10)]);

const sq = (a, b) => a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0);

// 误差平方和
export function fitError(beta, sickDays) {
  const r = runSimple(beta, sickDays, Math.max(...SCHOOL.day));
  return sq(pick(r, 'bed', SCHOOL.day), SCHOOL.in_bed);
}
export function fitErrorDetail(beta, infDays, bedDays, convDays) {
  const r = runDetail(beta, infDays, bedDays, convDays, Math.max(...SCHOOL.day));
  return sq(pick(r, 'bed', SCHOOL.day), SCHOOL.in_bed) + sq(pick(r, 'conv', SCHOOL.day), SCHOOL.convalescent);
}

// 让电脑找: 在取了 log 的数上找 (怎么挪都不会挪到负数)
export function calibrate(start = [1, 3]) {
  const o = nelderMead((x) => fitError(Math.exp(x[0]), Math.exp(x[1])), start.map(Math.log), { maxit: 2000 });
  return { beta: Math.exp(o.par[0]), sick_days: Math.exp(o.par[1]), error: o.value, tries: o.count };
}

// 细模型数多, 有时会停在旁边的小山谷里, 所以从 4 个很不一样的起点各找一次, 留下最好的
export const DETAIL_STARTS = [
  [2, 1, 2.5, 2],
  [1, 3, 1, 4],
  [4, 0.3, 5, 1],
  [1.5, 2, 4, 3],
];
export function calibrateDetail(onProgress) {
  let best = null;
  let tries = 0;
  DETAIL_STARTS.forEach((start, i) => {
    const o = nelderMead((x) => fitErrorDetail(...x.map(Math.exp)), start.map(Math.log), { maxit: 4000 });
    tries += o.count;
    if (!best || o.value < best.value) best = o;
    onProgress?.(i + 1, DETAIL_STARTS.length);
  });
  const [beta, infectious_days, bed_days, conv_days] = best.par.map(Math.exp);
  return { beta, infectious_days, bed_days, conv_days, error: best.value, tries };
}
