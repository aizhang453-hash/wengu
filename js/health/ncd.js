// 公共卫生 › 糖尿病 (不传染的病): 照 R 版的 ncd.R 写的。
// 一岁一组 (0–100 岁以上), 每个年龄分 H 血糖正常、P 糖尿病前期、D 糖尿病; 一年一年往后算:
//   1. 18 岁以上: 正常 → 前期 (up), 前期 → 糖尿病 (prog), 前期 → 正常 (跟 prog 一样多, Tabák 等 2012)
//   2. 去世: 每个年龄的比例用联合国的数; 糖尿病人是别人的 rr 倍 (80 岁以后慢慢降到 100 岁 1 倍, 假设的)
//   3. 长大一岁, 新生的孩子进 0 岁
// up、prog 是用全国调查反过来算的 (calibrateNcd)。
import { NCD } from './ncd-data.js';

export { NCD };
const AGES = 101;

export function ncdDefaults() {
  return {
    end: 2050,
    rr_death: 2,
    lifestyle: { on: false, start: 2027, cover: 0.2, effect: 0.51 },
    prevent: { on: false, start: 2027, effect: 0.1 },
  };
}

// 每个年龄的糖尿病人去世风险是别人的几倍
export const rrByAge = (rr) => Array.from({ length: AGES }, (_, a) => 1 + (rr - 1) * Math.min(1, Math.max(0, (100 - a) / 20)));

// 每个年龄属于调查的哪一组 (18 岁以下 0, 18–29 是 1……70 以上 6)
const groupOf = (a) => NCD.survey_ages.filter((x) => x <= a).length;

// 解方程组 A x = b (高斯消元)
function solve(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

// 一条随年龄平滑变化的折线: 在每组的「中间年龄」有一个值, 中间连直线, 两头不变; 让每组按人数的平均正好等于调查的数
export function ncdCurve(target, weights = NCD.pop) {
  const knots = [23.5, 34.5, 44.5, 54.5, 64.5, 75];
  const K = knots.length;
  const basis = Array.from({ length: AGES }, (_, a) =>
    knots.map((_, j) => {
      if (a <= knots[0]) return j === 0 ? 1 : 0;
      if (a >= knots[K - 1]) return j === K - 1 ? 1 : 0;
      const i = knots.findIndex((x, k) => a >= x && a <= knots[k + 1]);
      const f = (a - knots[i]) / (knots[i + 1] - knots[i]);
      return j === i ? 1 - f : j === i + 1 ? f : 0;
    }),
  );
  const A = [];
  for (let k = 1; k <= K; k++) {
    const row = new Array(K).fill(0);
    let w = 0;
    for (let a = 0; a < AGES; a++) {
      if (groupOf(a) !== k) continue;
      w += weights[a];
      for (let j = 0; j < K; j++) row[j] += basis[a][j] * weights[a];
    }
    A.push(row.map((x) => x / w));
  }
  const value = solve(A, target);
  return basis.map((b, a) => (a < 18 ? 0 : b.reduce((s, x, j) => s + x * value[j], 0)));
}

export function calibrateNcd(rr = 2) {
  const pLine = ncdCurve(NCD.prediabetes);
  const dLine = ncdCurve(NCD.diabetes);
  const rrAge = rrByAge(rr);
  const mu = NCD.mx[0];
  const mu0 = mu.map((m, a) => m / (1 + (rrAge[a] - 1) * dLine[a]));
  const up = new Array(AGES).fill(0);
  const prog = new Array(AGES).fill(0);
  for (let a = 18; a < 100; a++) {
    const p = pLine[a];
    const d = dLine[a];
    const h = 1 - p - d;
    const R = Math.exp(-(rrAge[a] - 1) * mu0[a]);
    const dMid = dLine[a + 1] / (R + dLine[a + 1] * (1 - R));
    prog[a] = Math.max(0, (dMid - d) / p);
    const pMid = pLine[a + 1] * (1 - dMid + dMid * R);
    up[a] = Math.max(0, (pMid - p + 2 * prog[a] * p) / h);
  }
  return { up, prog, pLine, dLine, rr };
}

// 一年一年往后算。fixedAges: 每个年龄的人数一直保持起点那年 (「假如人口不变老」)
export function runNcd(s = ncdDefaults(), { cal = calibrateNcd(s.rr_death), fixedAges = false } = {}) {
  const rrAge = rrByAge(cal.rr);
  const years = [];
  for (let y = NCD.start; y <= s.end; y++) years.push(y);
  let H = NCD.pop.map((n, a) => n * (1 - cal.pLine[a] - cal.dLine[a]));
  let P = NCD.pop.map((n, a) => n * cal.pLine[a]);
  let D = NCD.pop.map((n, a) => n * cal.dLine[a]);
  const out = { year: years, H: [], P: [], D: [], adults: [], total: [], old: [], new_D: [0], deaths: [0], extra_deaths: [0], D_by_age: [] };
  const sum = (x, from = 0) => x.reduce((t, v, a) => (a >= from ? t + v : t), 0);
  const record = () => {
    out.H.push(sum(H));
    out.P.push(sum(P));
    out.D.push(sum(D));
    out.total.push(sum(H) + sum(P) + sum(D));
    out.adults.push(sum(H, 18) + sum(P, 18) + sum(D, 18));
    out.old.push(sum(D, 60));
    out.D_by_age.push(D.slice());
  };
  record();
  const grow = (x, newborn) => [newborn, ...x.slice(0, AGES - 2), x[AGES - 2] + x[AGES - 1]];
  for (let j = 1; j < years.length; j++) {
    const t = years[j - 1];
    let up = cal.up;
    let prog = cal.prog;
    const back = cal.prog;
    if (s.prevent.on && t >= s.prevent.start) up = up.map((x) => x * (1 - s.prevent.effect));
    if (s.lifestyle.on && t >= s.lifestyle.start) prog = prog.map((x) => x * (1 - s.lifestyle.cover * s.lifestyle.effect));
    // 1. 变
    const newP = up.map((u, a) => u * H[a]);
    const newD = prog.map((g, a) => g * P[a]);
    const toH = back.map((g, a) => g * P[a]);
    H = H.map((h, a) => h - newP[a] + toH[a]);
    P = P.map((p, a) => p + newP[a] - newD[a] - toH[a]);
    D = D.map((d, a) => d + newD[a]);
    // 2. 去世
    const mu = NCD.mx[t - NCD.start];
    const mu0 = mu.map((m, a) => m / (1 + (rrAge[a] - 1) * cal.dLine[a]));
    const keep0 = mu0.map((m) => Math.exp(-m));
    const keepD = mu0.map((m, a) => Math.exp(-rrAge[a] * m));
    let died = 0;
    let extra = 0;
    for (let a = 0; a < AGES; a++) {
      died += (H[a] + P[a]) * (1 - keep0[a]) + D[a] * (1 - keepD[a]);
      extra += D[a] * (keep0[a] - keepD[a]);
    }
    H = H.map((h, a) => h * keep0[a]);
    P = P.map((p, a) => p * keep0[a]);
    D = D.map((d, a) => d * keepD[a]);
    // 3. 长大一岁; 新生的孩子 (出生到 7 月 1 日平均过了半年)
    H = grow(H, NCD.births[j - 1] * Math.exp(-0.5 * mu[0]));
    P = grow(P, 0);
    D = grow(D, 0);
    const all18 = H[18] + P[18] + D[18];
    P[18] = all18 * cal.pLine[18];
    D[18] = all18 * cal.dLine[18];
    H[18] = all18 - P[18] - D[18];
    if (fixedAges) {
      for (let a = 0; a < AGES; a++) {
        const now = H[a] + P[a] + D[a];
        const k = now > 0 ? NCD.pop[a] / now : 0;
        H[a] *= k;
        P[a] *= k;
        D[a] *= k;
      }
    }
    out.new_D.push(sum(newD));
    out.deaths.push(died);
    out.extra_deaths.push(extra);
    record();
  }
  return out;
}

export function summarizeNcd(r) {
  const last = r.year.length - 1;
  const total = (a) => a.reduce((t, v) => t + v, 0);
  return {
    D_start: r.D[0],
    D_end: r.D[last],
    D_pct: Math.round((1000 * r.D[last]) / r.adults[last]) / 10,
    D_pct_start: Math.round((1000 * r.D[0]) / r.adults[0]) / 10,
    P_end: r.P[last],
    P_pct: Math.round((1000 * r.P[last]) / r.adults[last]) / 10,
    new_D: total(r.new_D),
    extra_deaths: total(r.extra_deaths),
    old_share: Math.round((100 * r.old[last]) / r.D[last]),
  };
}

// 各年龄组 (18–29、30–39……70–79、80 岁以上) 的糖尿病人: 第一年和最后一年
export const NCD_GROUPS = ['18–29', '30–39', '40–49', '50–59', '60–69', '70–79', '80+'];
export function ncdByAge(r) {
  const cuts = [18, 30, 40, 50, 60, 70, 80, 101];
  const group = (D) => NCD_GROUPS.map((_, g) => D.reduce((t, v, a) => (a >= cuts[g] && a < cuts[g + 1] ? t + v : t), 0));
  return { start: group(r.D_by_age[0]), end: group(r.D_by_age[r.D_by_age.length - 1]) };
}
