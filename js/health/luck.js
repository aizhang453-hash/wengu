// 公共卫生 › 传染病: 考虑运气 (随机模拟)。照 R 版的 run_stochastic 写的。
//
// 每 0.1 天往前走一小步。每一小步里, 每一类人里有几个人「走掉」、走去哪里, 都掷骰子决定:
// 「这么多人, 每人有这个机会, 看最后有几个人中了」(二项分布)。
// 同一个设置跑 runs 次 (runs 个平行世界)。seed 一样, 掷出来的就一样; 换 seed 就是换一批运气。
import { G, setup, flows, newFlows, lockByBeds, defaults } from './model.js';

// ---------- 骰子 ----------
// 带起点的随机数 (sfc32): 同一个 seed 每次掷出来都一样
export function makeRng(seed) {
  let a = 0x9e3779b9 ^ seed;
  let b = 0x243f6a88 + seed * 7;
  let c = 0xb7e15162 ^ (seed * 13);
  let d = 1 ^ seed;
  const next32 = () => {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return t >>> 0;
  };
  for (let i = 0; i < 20; i++) next32();
  // 0 到 1 之间 (不含 0、1), 用两次 32 位凑 53 位
  return () => ((next32() >>> 5) * 67108864 + (next32() >>> 6) + 0.5) / 9007199254740992;
}

// log(k!) 跟斯特林公式差多少 (二项分布、泊松分布用)
const FC = [0.08106146679532726, 0.04134069595540929, 0.02767792568499834, 0.02079067210376509, 0.01664469118982119, 0.01387612882307075, 0.01189670994589177, 0.01041126526197209, 0.009255462182712733, 0.008330563433362871];
function fc(k) {
  if (k < 10) return FC[k];
  const r = 1 / (k + 1);
  const r2 = r * r;
  return (1 / 12 - (1 / 360 - 1 / 1260 * r2) * r2) * r;
}
// log Γ(x) (x > 0)
export function lgamma(x) {
  if (x < 7) {
    let s = 0;
    while (x < 7) {
      s -= Math.log(x);
      x += 1;
    }
    return s + lgamma(x);
  }
  const z = 1 / (x * x);
  return (x - 0.5) * Math.log(x) - x + 0.9189385332046728 + (1 / x) * (1 / 12 - z * (1 / 360 - z * (1 / 1260 - z / 1680)));
}

// 二项分布: n 个人, 每人机会 p, 中了几个
export function binom(n, p, rand) {
  if (n <= 0 || !(p > 0)) return 0;
  if (p >= 1) return n;
  if (p > 0.5) return n - binom(n, 1 - p, rand);
  if (n * p < 10) {
    // 小的: 从 0 往上数 (一次一次加概率)
    const q = 1 - p;
    const s = p / q;
    const a = (n + 1) * s;
    let r = Math.pow(q, n);
    let u = rand();
    let x = 0;
    while (u > r) {
      u -= r;
      x++;
      if (x > n) return n;
      r *= a / x - s;
      if (r <= 0) return x;
    }
    return x;
  }
  return btrd(n, p, rand);
}

// 大的: Hörmann 1993 的 BTRD 算法 (变换后拒绝)
function btrd(n, p, rand) {
  const q = 1 - p;
  const npq = n * p * q;
  const spq = Math.sqrt(npq);
  const b = 1.15 + 2.53 * spq;
  const a = -0.0873 + 0.0248 * b + 0.01 * p;
  const c = n * p + 0.5;
  const alpha = (2.83 + 5.1 / b) * spq;
  const vr = 0.92 - 4.2 / b;
  const urvr = 0.86 * vr;
  const m = Math.floor((n + 1) * p);
  const r = p / q;
  const nr = (n + 1) * r;
  for (;;) {
    let v = rand();
    let u;
    if (v <= urvr) {
      u = v / vr - 0.43;
      return Math.floor(((2 * a) / (0.5 - Math.abs(u)) + b) * u + c);
    }
    if (v >= vr) {
      u = rand() - 0.5;
    } else {
      u = v / vr - 0.93;
      u = Math.sign(u) * 0.5 - u;
      v = rand() * vr;
    }
    const us = 0.5 - Math.abs(u);
    const k = Math.floor(((2 * a) / us + b) * u + c);
    if (k < 0 || k > n) continue;
    v = (v * alpha) / (a / (us * us) + b);
    const km = Math.abs(k - m);
    if (km <= 15) {
      // 离中间近: 一项一项乘出来比
      let f = 1;
      if (m < k) for (let i = m + 1; i <= k; i++) f *= nr / i - r;
      else if (m > k) for (let i = k + 1; i <= m; i++) v *= nr / i - r;
      if (v <= f) return k;
      continue;
    }
    v = Math.log(v);
    const rho = (km / npq) * (((km / 3 + 0.625) * km + 1 / 6) / npq + 0.5);
    const t = (-km * km) / (2 * npq);
    if (v < t - rho) return k;
    if (v > t + rho) continue;
    const nm = n - m + 1;
    const h = (m + 0.5) * Math.log((m + 1) / (r * nm)) + fc(m) + fc(n - m);
    const nk = n - k + 1;
    if (v <= h + (n + 1) * Math.log(nm / nk) + (k + 0.5) * Math.log((nk * r) / (k + 1)) - fc(k) - fc(n - k)) return k;
  }
}

// 泊松分布: 平均来 lam 个, 这次来了几个
export function poisson(lam, rand) {
  if (!(lam > 0)) return 0;
  if (lam < 30) {
    const L = Math.exp(-lam);
    let k = 0;
    let prod = rand();
    while (prod > L) {
      k++;
      prod *= rand();
    }
    return k;
  }
  // Hörmann 1993 的 PTRS
  const slam = Math.sqrt(lam);
  const loglam = Math.log(lam);
  const b = 0.931 + 2.53 * slam;
  const a = -0.059 + 0.02483 * b;
  const invalpha = 1.1239 + 1.1328 / (b - 3.4);
  const vr = 0.9277 - 3.6224 / (b - 2);
  for (;;) {
    const U = rand() - 0.5;
    const V = rand();
    const us = 0.5 - Math.abs(U);
    const k = Math.floor(((2 * a) / us + b) * U + lam + 0.43);
    if (us >= 0.07 && V <= vr) return k;
    if (k < 0 || (us < 0.013 && V > us)) continue;
    if (Math.log(V) + Math.log(invalpha) - Math.log(a / (us * us) + b) <= -lam + k * loglam - lgamma(k + 1)) return k;
  }
}

// ---------- 跑很多个平行世界 ----------
// 交回 { days, runs, N, I0, long, cases, sick, H: 每天 × 每个世界 (Float32Array, 第 d 天第 w 个世界在 d * runs + w),
//        last: 最后一天每个世界 { S, V, E, D, cases, extra_deaths, ever }, byAge: 最后一天每个年龄组 (所有世界平均) }
// onProgress(做完几天, 一共几天): 可以不写
export function runStochastic(settings, { runs = 100, seed = 1, onProgress } = {}) {
  const s = { ...defaults(), ...settings, N: Math.round(settings.N ?? 10000), I0: Math.round(settings.I0 ?? 10) };
  const rand = makeRng(seed);
  const dt = 0.1;
  const { Ng: NgReal, seeds, p } = setup(s);
  // 每组的人数要是整数: 分不匀的零头给零头最大的那几组
  const Ng = NgReal.map(Math.floor);
  const leftOver = s.N - Ng.reduce((a, b) => a + b, 0);
  NgReal.map((x, g) => [x - Ng[g], g])
    .sort((a, b) => b[0] - a[0] || a[1] - b[1])
    .slice(0, Math.max(0, leftOver))
    .forEach(([, g]) => (Ng[g] += 1));

  const days = s.days;
  const cases = new Float32Array((days + 1) * runs);
  const sick = new Float32Array((days + 1) * runs);
  const Hs = new Float32Array((days + 1) * runs);
  const last = [];
  const byAge = Array.from({ length: G }, () => ({ people: 0, ever_sick: 0, deaths: 0, admits: 0, vaccinated: 0 }));
  const byBeds = lockByBeds(p.policies);
  const f = newFlows();
  const stepsPerDay = 10;
  const keys = ['S', 'V', 'E', 'I_find', 'I_hide', 'Q', 'H', 'R', 'RV', 'D', 'cases', 'admits', 'vaccinated', 'extra_deaths'];
  const at = Object.fromEntries(keys.map((b, k) => [b, k * G]));
  const y = new Float64Array(keys.length * G);
  const leave = (n, flow) => (n > 0 ? binom(n, 1 - Math.exp(-(flow / Math.max(n, 1)) * dt), rand) : 0);
  const part = (n, share) => (n > 0 && Number.isFinite(share) ? binom(n, Math.min(Math.max(share, 0), 1), rand) : 0);

  for (let w = 0; w < runs; w++) {
    y.fill(0);
    for (let g = 0; g < G; g++) {
      y[at.S + g] = Ng[g] - seeds[g];
      y[at.I_hide + g] = seeds[g];
      y[at.cases + g] = seeds[g];
    }
    let lockNow = 0;
    const save = (d) => {
      let c = 0;
      let k = 0;
      let h = 0;
      for (let g = 0; g < G; g++) {
        c += y[at.cases + g];
        k += y[at.I_find + g] + y[at.I_hide + g] + y[at.Q + g];
        h += y[at.H + g];
      }
      cases[d * runs + w] = c;
      sick[d * runs + w] = k;
      Hs[d * runs + w] = h;
    };
    for (let step = 0; step < days * stepsPerDay; step++) {
      const time = step * dt;
      if (step % stepsPerDay === 0) {
        save(step / stepsPerDay);
        if (byBeds) {
          let h = 0;
          for (let g = 0; g < G; g++) h += y[at.H + g];
          if (lockNow === 0 && h >= p.policies.lockdown.on_at) lockNow = 1;
          if (lockNow === 1 && h <= p.policies.lockdown.off_at) lockNow = 0;
        }
      }
      flows(time, y, p, lockNow, f);
      for (let g = 0; g < G; g++) {
        const S = y[at.S + g];
        const V = y[at.V + g];
        const outS = leave(S, f.infect_S[g] + f.vax_S[g]);
        const infS = part(outS, f.infect_S[g] / (f.infect_S[g] + f.vax_S[g]));
        const vaxS = outS - infS;
        const outV = leave(V, f.infect_V[g] + f.wane_V[g]);
        const infV = part(outV, f.infect_V[g] / (f.infect_V[g] + f.wane_V[g]));
        const waneV = outV - infV;
        const infections = infS + infV;
        const onset = p.latent_days > 0 ? leave(y[at.E + g], f.onset[g]) : infections;
        const toFind = part(onset, f.find_share);
        const outFind = leave(y[at.I_find + g], f.leave_find[g] + f.iso[g]);
        const iso = part(outFind, f.iso[g] / (f.leave_find[g] + f.iso[g]));
        const leftFind = outFind - iso;
        const leftHide = leave(y[at.I_hide + g], f.leave_hide[g]);
        const leftQ = leave(y[at.Q + g], f.leave_Q[g]);
        const leftIQ = leftFind + leftHide + leftQ;
        const toH = part(leftIQ, f.p_hosp[g]);
        const outH = leave(y[at.H + g], f.leave_H[g]);
        const toD = part(outH, f.death_share[g]);
        const outR = leave(y[at.R + g], f.vax_R[g] + f.wane_R[g]);
        const vaxR = part(outR, f.vax_R[g] / (f.vax_R[g] + f.wane_R[g]));
        const waneR = outR - vaxR;
        const waneRV = leave(y[at.RV + g], f.wane_RV[g]);

        y[at.S + g] = S - outS + waneV + waneR + waneRV;
        y[at.V + g] = V + vaxS - infV - waneV;
        if (p.latent_days > 0) y[at.E + g] += infections - onset;
        y[at.I_find + g] += toFind - outFind;
        y[at.I_hide + g] += onset - toFind - leftHide;
        y[at.Q + g] += iso - leftQ;
        y[at.H + g] += toH - outH;
        y[at.R + g] += leftIQ - toH + (outH - toD) - vaxR - waneR;
        y[at.RV + g] += vaxR - waneRV;
        y[at.D + g] += toD;
        y[at.cases + g] += onset;
        y[at.admits + g] += toH;
        y[at.vaccinated + g] += vaxS + vaxR;
        y[at.extra_deaths + g] += outH * f.extra_share[g];
      }
      // 出生、长大、去世或搬走、搬来: 变得很慢, 一天只掷一次骰子
      if (p.demo && (step + 1) % stepsPerDay === 0) {
        const d = p.demo;
        const growP = 1 - Math.exp(-d.grow);
        for (const b of ['S', 'V', 'E', 'I_find', 'I_hide', 'Q', 'H', 'R', 'RV']) {
          const o = at[b];
          let fromBelow = 0;
          for (let g = 0; g < G; g++) {
            const X = y[o + g];
            const up = g === G - 1 ? 0 : binom(X, growP, rand);
            const gone = binom(X - up, 1 - Math.exp(-d.out_rate[g]), rand);
            y[o + g] = X - up - gone + fromBelow;
            fromBelow = up;
          }
        }
        const born = poisson(d.births, rand);
        const bornV = binom(born, p.infant_vax, rand);
        y[at.S] += born - bornV;
        y[at.V] += bornV;
        y[at.vaccinated] += bornV;
        for (let g = 0; g < G; g++) y[at.S + g] += poisson(d.move_in[g], rand);
      }
    }
    save(days);
    const sum = (b) => {
      let t = 0;
      for (let g = 0; g < G; g++) t += y[at[b] + g];
      return t;
    };
    const ever = s.long?.on ? sum('cases') + sum('E') : s.N - sum('S') - sum('V');
    last.push({ ever, deaths: sum('D'), extra_deaths: sum('extra_deaths'), vaccinated: sum('vaccinated') });
    for (let g = 0; g < G; g++) {
      const people = ['S', 'V', 'E', 'I_find', 'I_hide', 'Q', 'H', 'R', 'RV', 'D'].reduce((t, b) => t + y[at[b] + g], 0);
      const a = byAge[g];
      a.people += people / runs;
      a.ever_sick += (s.long?.on ? y[at.cases + g] + y[at.E + g] : people - y[at.S + g] - y[at.V + g]) / runs;
      a.deaths += y[at.D + g] / runs;
      a.admits += y[at.admits + g] / runs;
      a.vaccinated += y[at.vaccinated + g] / runs;
    }
    onProgress?.(w + 1, runs);
  }
  return { days, runs, N: s.N, I0: s.I0, long: !!s.long?.on, beds: s.beds, cases, sick, H: Hs, last, byAge };
}

// 每个世界的关键数字。took_off: 传开了 (除了一开始的病人, 又有至少总人口 1%、至少 20 人被传染)
export function summarizeStochastic(sim) {
  const { runs, days } = sim;
  return sim.last.map((l, w) => {
    let peak = 0;
    let peakDay = 0;
    let hPeak = 0;
    let short = 0;
    for (let d = 0; d <= days; d++) {
      const k = sim.sick[d * runs + w];
      if (k > peak) {
        peak = k;
        peakDay = d;
      }
      const h = sim.H[d * runs + w];
      if (h > hPeak) hPeak = h;
      if (h > sim.beds) short++;
    }
    return {
      took_off: l.ever - sim.I0 >= Math.max(0.01 * sim.N, 20),
      ever_sick: l.ever,
      deaths: l.deaths,
      peak_day: peakDay,
      peak_sick: peak,
      hosp_peak: hPeak,
      short_days: short,
    };
  });
}

// 第 w 个世界每天新增病例
export function worldDaily(sim, w) {
  const out = [];
  for (let d = 1; d <= sim.days; d++) out.push(sim.cases[d * sim.runs + w] - sim.cases[(d - 1) * sim.runs + w]);
  return out;
}

// 一串数的第 q 分位 (0.5 是中间值)
export function quantile(sorted, q) {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}
