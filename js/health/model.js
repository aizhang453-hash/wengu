// 公共卫生 › 传染病: 模型本身 (只算, 不画)。照 R 版的 model.R 一句一句写的 JavaScript 版。
//
// 把人分成这几类, 每一类再按年龄分 9 组 (0–9、10–19……80+):
//   S 还没得过   V 打过疫苗   E 潜伏 (被传染了, 还不会传染别人)
//   I_find 会被找到的病人   I_hide 找不到的病人   Q 被隔离的病人   H 住院
//   R 好了   RV 好了、也打过疫苗   D 去世
// 还有四个只加不减的「记账格子」: cases 发过病的、admits 住过院的、vaccinated 打过疫苗的、extra_deaths 因为没床多去世的
//
// 两种算法用同一套规则 (flows):
//   runModel      不考虑运气: 把时间切成很小的段一段一段往前推 (四阶龙格-库塔法, 每段 0.05 天)
//   runStochastic 考虑运气: 每 0.1 天掷一次骰子, 同一个设置跑很多个平行世界
//
// 时间以天算, 第 0 天当作 1 月 1 日。
import { COVID_EARLY, PLACES } from './data.js';

export const G = 9; // 年龄分几组
export const BLOCKS = ['S', 'V', 'E', 'I_find', 'I_hide', 'Q', 'H', 'R', 'RV', 'D', 'cases', 'admits', 'vaccinated', 'extra_deaths'];
const NB = BLOCKS.length;
const at = Object.fromEntries(BLOCKS.map((b, k) => [b, k * G])); // 每一类在一长串数字里从第几个开始

// ---------- 防控政策 ----------
// 四种政策, on 打开才用; 数字是打开时的默认值 (出处见 README)
export function noPolicies() {
  return {
    mask: { on: false, start: 20, end: 120, effect: 0.1 },
    lockdown: { on: false, start: 30, end: 60, effect: 0.5, by_beds: false, on_at: 20, off_at: 10 },
    isolation: { on: false, start: 20, end: 730, find: 0.5, days: 2 },
    vaccine: { on: false, start: 30, daily: 0.01, max: 0.7, efficacy: 0.9, order: 'old_first' },
  };
}

// ---------- 模拟好几年 ----------
export function noLongTerm() {
  return { on: false, demography: true, wane: false, wane_years: 2, season: 'none', season_amp: 0.2, infant_vax: 0, imports: 12 };
}

// 学校放假: 寒假大约 1 月 20 日到 2 月 20 日, 暑假 7 月 1 日到 8 月 31 日 (一年里的第几天)
const schoolHoliday = (day) => (day >= 19 && day < 51) || (day >= 181 && day < 243);

// 季节让传染率乘上几
export function seasonFactor(time, long) {
  if (!long?.on || long.season === 'none') return 1;
  const day = ((time % 365) + 365) % 365;
  if (long.season === 'winter') return 1 + long.season_amp * Math.cos((2 * Math.PI * (day - 15)) / 365);
  return schoolHoliday(day) ? 1 - long.season_amp : 1 + long.season_amp;
}

const inEffect = (pol, time) => pol.on && time >= pol.start && time < pol.end;
export const lockByBeds = (pols) => pols.lockdown.on && !!pols.lockdown.by_beds;

// 看住院人数开开关关: 封着的时候降到 off_at 就解封, 没封的时候到 on_at 就封
function switchLock(lock, H, ld) {
  if (lock === 0 && H >= ld.on_at) lock = 1;
  if (lock === 1 && H <= ld.off_at) lock = 0;
  return lock;
}

// ---------- 各年龄的住院、去世比例 ----------
// times: 比新冠早期严重几倍 (住院的人多几倍; 住院的人里去世的比例不变)
export function ageSeverity(times = 1) {
  return {
    p_hosp: COVID_EARLY.hosp.map((x) => Math.min(1, x * times)),
    p_death: COVID_EARLY.hosp.map((x, g) => Math.min(1, x > 0 ? COVID_EARLY.death[g] / x : 0)),
  };
}

// 接触矩阵最大的特征值 (幂法: 一直乘、一直缩放, 最后稳定下来的倍数)
export function spectralRadius(C) {
  let v = new Array(G).fill(1);
  let lambda = 0;
  for (let it = 0; it < 2000; it++) {
    const w = C.map((row) => row.reduce((s, c, j) => s + c * v[j], 0));
    const next = Math.max(...w);
    v = w.map((x) => x / next);
    if (Math.abs(next - lambda) < 1e-13 * next) return next;
    lambda = next;
  }
  return lambda;
}

// ---------- 准备参数 ----------
// s 是所有设置 (defaults() 那样); place 可以写地方的名字 (PLACES 里的), 也可以直接给 { pop, contacts }
export function defaults() {
  return {
    N: 10000, I0: 10, beta: 0.3, gamma: 0.1, latent_days: 5, place: 'cn_survey', severity: 1, hosp_days: 10,
    beds: 30, p_death_nobed: 0.5, days: 160, policies: noPolicies(), long: noLongTerm(), p_hosp: null, p_death: null,
  };
}

const placeOf = (place) => (typeof place === 'string' ? PLACES[place] : place);

export function setup(s) {
  const place = placeOf(s.place);
  const sev = ageSeverity(s.severity ?? 1);
  if (s.p_hosp != null) sev.p_hosp = new Array(G).fill(0).map((_, g) => (Array.isArray(s.p_hosp) ? s.p_hosp[g] : s.p_hosp));
  if (s.p_death != null) sev.p_death = new Array(G).fill(0).map((_, g) => (Array.isArray(s.p_death) ? s.p_death[g] : s.p_death));
  // R0 = 每次接触传上的机会 × 生病天数 × rho, 所以每次接触传上的机会定成 beta ÷ rho
  const rho = spectralRadius(place.contacts);
  const total = place.pop.reduce((a, b) => a + b, 0);
  const share = place.pop.map((x) => x / total);
  const Ng = share.map((x) => s.N * x);
  // 一开始的病人按人数比例分; 分不匀的零头给零头最大的那几组
  const want = share.map((x) => s.I0 * x);
  const seeds = want.map(Math.floor);
  const extra = Math.round(s.I0 - seeds.reduce((a, b) => a + b, 0));
  topBy(want.map((w, g) => w - seeds[g]), extra).forEach((g) => (seeds[g] += 1));

  const long = s.long ?? noLongTerm();
  let demo = null;
  if (long.on && long.demography) {
    const grow = 1 / 3650; // 每人每天长大进下一组的机会 (10 年)
    const ageOut = Ng.map((n, g) => (g === G - 1 ? 0 : grow * n));
    const ageIn = ageOut.map((_, g) => (g === 0 ? 0 : ageOut[g - 1]));
    const ext = ageIn.map((x, g) => (g === 0 ? 0 : x - ageOut[g]));
    demo = {
      grow,
      births: grow * Ng[0], // 每天出生: 正好补上 0–9 岁长出去的
      out_rate: ext.map((x, g) => Math.max(x, 0) / Ng[g]), // 多了: 去世或搬走
      move_in: ext.map((x) => Math.max(-x, 0)), // 少了: 搬来 (都没得过这个病)
    };
  }
  return {
    Ng,
    seeds,
    p: {
      beta: s.beta, gamma: s.gamma, latent_days: s.latent_days, rho, contacts: place.contacts,
      p_hosp: sev.p_hosp, p_death: sev.p_death, hosp_days: s.hosp_days, beds: s.beds, p_death_nobed: s.p_death_nobed,
      policies: s.policies ?? noPolicies(), long, demo,
      wane: long.on && long.wane ? 1 / (long.wane_years * 365) : 0,
      infant_vax: long.on ? long.infant_vax : 0,
      imports: long.on ? long.imports : 0,
    },
  };
}

// 最大的 k 个 (一样大的按前后次序), 交回编号
function topBy(values, k) {
  return values
    .map((v, g) => [v, g])
    .sort((a, b) => b[0] - a[0] || a[1] - b[1])
    .slice(0, Math.max(0, k))
    .map((x) => x[1]);
}

// 疫苗先后: 一串年龄组编号 (0 是 0–9 岁)
export function vaccineQueue(order) {
  if (Array.isArray(order)) return order.map((g) => g - 1); // 跟 R 版一样, 写的是 1–9
  if (order === 'old_first') return [8, 7, 6, 5, 4, 3, 2, 1, 0];
  return [0, 1, 2, 3, 4, 5, 6, 7, 8];
}

// ---------- 模型的规则: 此时此刻, 每天有多少人走每条路 ----------
// y 是一个世界的一长串数字 (BLOCKS 的顺序, 每类 9 个); 结果写进 f (先用 newFlows() 准备好)
export function newFlows() {
  const a = () => new Float64Array(G);
  return {
    I: a(), alive: a(), Ng: a(), x: a(), canGet: a(), room: a(), vaxSpeed: a(),
    infect_S: a(), infect_V: a(), vax_S: a(), vax_R: a(), onset: a(), iso: a(),
    leave_find: a(), leave_hide: a(), leave_Q: a(), leave_H: a(),
    death_share: a(), extra_share: a(), wane_R: a(), wane_V: a(), wane_RV: a(),
    find_share: 0, p_hosp: null,
  };
}

export function flows(time, y, p, lockNow, f) {
  const pol = p.policies;
  let beta = p.beta * seasonFactor(time, p.long);
  // 戴口罩、停课 / 封城: 在实行的时候给传染率打个折; 两个一起用就打两次折
  if (inEffect(pol.mask, time)) beta *= 1 - pol.mask.effect;
  if (lockByBeds(pol)) beta *= 1 - pol.lockdown.effect * lockNow;
  else if (inEffect(pol.lockdown, time)) beta *= 1 - pol.lockdown.effect;

  let aliveSum = 0;
  let NgSum = 0;
  let Hsum = 0;
  for (let g = 0; g < G; g++) {
    const I = y[at.I_find + g] + y[at.I_hide + g];
    const alive = y[at.S + g] + y[at.V + g] + y[at.E + g] + I + y[at.Q + g] + y[at.H + g] + y[at.R + g] + y[at.RV + g];
    f.I[g] = I;
    f.alive[g] = alive;
    f.Ng[g] = alive + y[at.D + g];
    f.x[g] = I / Math.max(alive, 1e-9); // 这组里病人占几成
    aliveSum += alive;
    NgSum += f.Ng[g];
    Hsum += y[at.H + g];
  }
  const vac = pol.vaccine;
  const vaxEff = vac.on || p.infant_vax > 0 ? vac.efficacy : 0;
  const k = beta / p.rho;
  const imp = p.imports > 0 ? p.imports / 365 / Math.max(aliveSum, 1e-9) : 0;

  // 打疫苗: 从第 start 天开始, 按先后顺序一组一组打; 快打够时在最后半天里慢慢停下 (left / 0.1)
  let canSum = 0;
  for (let g = 0; g < G; g++) {
    f.canGet[g] = y[at.S + g] + y[at.R + g];
    canSum += f.canGet[g];
    f.vaxSpeed[g] = 0;
  }
  if (vac.on && time >= vac.start) {
    const today = vac.daily * NgSum;
    for (let g = 0; g < G; g++) {
      const left = Math.max(0, vac.max * f.Ng[g] - y[at.vaccinated + g]);
      f.room[g] = Math.min(f.canGet[g], left / 0.1);
    }
    if (vac.order === 'even') {
      for (let g = 0; g < G; g++) f.vaxSpeed[g] = Math.min(f.room[g], (today * f.canGet[g]) / Math.max(canSum, 1e-9));
    } else {
      let remaining = today;
      for (const g of vaccineQueue(vac.order)) {
        f.vaxSpeed[g] = Math.min(remaining, f.room[g]);
        remaining -= f.vaxSpeed[g];
      }
    }
  }

  // 床位不够时, 没床的人更容易去世 (床位所有年龄共用)
  const inBed = Math.min(1, p.beds / Math.max(Hsum, 1e-9));
  const isoOn = inEffect(pol.isolation, time);
  const C = p.contacts;
  for (let i = 0; i < G; i++) {
    let sum = 0;
    const row = C[i];
    for (let j = 0; j < G; j++) sum += row[j] * f.x[j];
    const rate = k * sum + imp; // 这组一个人每天被传染的机会
    const S = y[at.S + i];
    const shareS = f.canGet[i] > 0 ? S / f.canGet[i] : 0;
    f.infect_S[i] = rate * S;
    f.infect_V[i] = rate * (1 - vaxEff) * y[at.V + i];
    f.vax_S[i] = f.vaxSpeed[i] * shareS;
    f.vax_R[i] = f.vaxSpeed[i] * (1 - shareS);
    f.onset[i] = p.latent_days > 0 ? y[at.E + i] / p.latent_days : 0;
    f.iso[i] = isoOn ? y[at.I_find + i] / pol.isolation.days : 0;
    f.leave_find[i] = p.gamma * y[at.I_find + i];
    f.leave_hide[i] = p.gamma * y[at.I_hide + i];
    f.leave_Q[i] = p.gamma * y[at.Q + i];
    f.leave_H[i] = y[at.H + i] / p.hosp_days;
    const pd = p.p_death[i];
    const pn = Math.max(p.p_death_nobed, pd);
    f.death_share[i] = inBed * pd + (1 - inBed) * pn;
    f.extra_share[i] = (1 - inBed) * (pn - pd);
    f.wane_R[i] = p.wane * y[at.R + i];
    f.wane_RV[i] = p.wane * y[at.RV + i];
    f.wane_V[i] = p.wane * y[at.V + i];
  }
  f.find_share = pol.isolation.on ? pol.isolation.find : 0;
  f.p_hosp = p.p_hosp;
  return f;
}

// 不考虑运气: 每一类每天变多快 (写进 dy)
function rules(time, y, p, lockNow, f, dy) {
  flows(time, y, p, lockNow, f);
  const d = p.demo;
  for (let g = 0; g < G; g++) {
    const infections = f.infect_S[g] + f.infect_V[g];
    const onset = p.latent_days > 0 ? f.onset[g] : infections;
    const leaveIQ = f.leave_find[g] + f.leave_hide[g] + f.leave_Q[g];
    const toH = f.p_hosp[g] * leaveIQ;
    const toD = f.death_share[g] * f.leave_H[g];
    dy[at.S + g] = -f.infect_S[g] - f.vax_S[g] + f.wane_R[g] + f.wane_RV[g] + f.wane_V[g];
    dy[at.V + g] = f.vax_S[g] - f.infect_V[g] - f.wane_V[g];
    dy[at.E + g] = p.latent_days > 0 ? infections - onset : 0;
    dy[at.I_find + g] = f.find_share * onset - f.leave_find[g] - f.iso[g];
    dy[at.I_hide + g] = (1 - f.find_share) * onset - f.leave_hide[g];
    dy[at.Q + g] = f.iso[g] - f.leave_Q[g];
    dy[at.H + g] = toH - f.leave_H[g];
    dy[at.R + g] = leaveIQ - toH + (f.leave_H[g] - toD) - f.vax_R[g] - f.wane_R[g];
    dy[at.RV + g] = f.vax_R[g] - f.wane_RV[g];
    dy[at.D + g] = toD;
    dy[at.cases + g] = onset;
    dy[at.admits + g] = toH;
    dy[at.vaccinated + g] = f.vax_S[g] + f.vax_R[g];
    dy[at.extra_deaths + g] = f.extra_share[g] * f.leave_H[g];
  }
  if (d) {
    // 出生、长大、去世或搬走、搬来
    for (const b of ['S', 'V', 'E', 'I_find', 'I_hide', 'Q', 'H', 'R', 'RV']) {
      const o = at[b];
      let prevOut = 0;
      for (let g = 0; g < G; g++) {
        const X = y[o + g];
        const out = g === G - 1 ? 0 : d.grow * X;
        dy[o + g] += prevOut - out - d.out_rate[g] * X;
        prevOut = out;
      }
    }
    const bornVax = d.births * p.infant_vax;
    dy[at.S] += d.births * (1 - p.infant_vax);
    dy[at.V] += bornVax;
    dy[at.vaccinated] += bornVax;
    for (let g = 0; g < G; g++) dy[at.S + g] += d.move_in[g];
  }
}

// ---------- 算法一: 不考虑运气 ----------
// 交回 { time, lock, tot: { S: [...], ... }, ageVax: [[9 个], ...] (每个整天), last: 最后一刻的一长串, long, N }
// days ≤ 730 时每 0.1 天记一次, 再长每天记一次 (跟 R 版一样)
export const DT = 0.05;

export function runModel(settings) {
  const s = { ...defaults(), ...settings };
  const { Ng, seeds, p } = setup(s);
  const y = new Float64Array(NB * G);
  for (let g = 0; g < G; g++) {
    y[at.S + g] = Ng[g] - seeds[g];
    y[at.I_hide + g] = seeds[g];
    y[at.cases + g] = seeds[g];
  }
  const dt = s.dt ?? DT; // 每一小步几天 (测试时可以改小, 看算得准不准)
  const every = s.days > 730 ? 1 : 0.1;
  const sub = Math.round(every / dt); // 记一次之间走几小步
  const rows = Math.round(s.days / every) + 1;
  const tot = Object.fromEntries(BLOCKS.map((b) => [b, new Float64Array(rows)]));
  const time = new Float64Array(rows);
  const byBeds = lockByBeds(p.policies);
  const lock = byBeds ? new Uint8Array(rows) : null;
  const ageVax = [];
  let lockNow = 0;
  const f = newFlows();
  const k1 = new Float64Array(y.length);
  const k2 = new Float64Array(y.length);
  const k3 = new Float64Array(y.length);
  const k4 = new Float64Array(y.length);
  const tmp = new Float64Array(y.length);
  const stepsPerDay = Math.round(1 / dt);

  const record = (r, t) => {
    time[r] = t;
    for (let b = 0; b < NB; b++) {
      let sum = 0;
      for (let g = 0; g < G; g++) sum += y[b * G + g];
      tot[BLOCKS[b]][r] = sum;
    }
    if (lock) lock[r] = lockNow; // 整天那一行记的是「改之前」的 (跟 R 版的 deSolve 一样)
  };

  record(0, 0);
  let step = 0;
  for (let r = 1; r < rows; r++) {
    for (let k = 0; k < sub; k++, step++) {
      const t = step * dt;
      if (step % stepsPerDay === 0) {
        // 每个整天: 看住院人数决定封不封; 记下各组打了多少疫苗 (画图用)
        if (byBeds) lockNow = switchLock(lockNow, sumBlock(y, 'H'), p.policies.lockdown);
        ageVax.push(Array.from(y.subarray(at.vaccinated, at.vaccinated + G)));
      }
      rules(t, y, p, lockNow, f, k1);
      for (let i = 0; i < y.length; i++) tmp[i] = y[i] + (dt / 2) * k1[i];
      rules(t + dt / 2, tmp, p, lockNow, f, k2);
      for (let i = 0; i < y.length; i++) tmp[i] = y[i] + (dt / 2) * k2[i];
      rules(t + dt / 2, tmp, p, lockNow, f, k3);
      for (let i = 0; i < y.length; i++) tmp[i] = y[i] + dt * k3[i];
      rules(t + dt, tmp, p, lockNow, f, k4);
      for (let i = 0; i < y.length; i++) y[i] += (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    }
    record(r, r * every);
  }
  ageVax.push(Array.from(y.subarray(at.vaccinated, at.vaccinated + G)));
  tot.I = tot.I_find.map((x, r) => x + tot.I_hide[r]);
  return { time, tot, lock, ageVax, last: Array.from(y), long: !!s.long?.on, N: s.N, settings: s };
}

const sumBlock = (y, b) => {
  let sum = 0;
  for (let g = 0; g < G; g++) sum += y[at[b] + g];
  return sum;
};

// 最后一刻某一类 9 组的人数
export const lastOf = (res, b) => res.last.slice(at[b], at[b] + G);

// ---------- 从结果里找出关键数字 ----------
const round = (x, digits = 0) => {
  const m = 10 ** digits;
  return Math.round(x * m) / m;
};
const whichMax = (a) => {
  let best = 0;
  for (let i = 1; i < a.length; i++) if (a[i] > a[best]) best = i;
  return best;
};

export function summarize(res) {
  const { tot, time } = res;
  const last = time.length - 1;
  const N = ['S', 'V', 'E', 'I', 'Q', 'H', 'R', 'RV', 'D'].reduce((s, b) => s + tot[b][0], 0);
  const sick = tot.I.map((x, r) => x + tot.Q[r]);
  const peak = whichMax(sick);
  const hosp = whichMax(tot.H);
  let ever = N - tot.S[last] - tot.V[last];
  if (res.long) ever = tot.cases[last] + tot.E[last]; // 好几年: 一共被传染了几次
  const deaths = tot.D[last];
  const activeEnd = tot.E[last] + tot.I[last] + tot.Q[last] + tot.H[last];
  const step = time[1] - time[0];
  const beds = res.settings.beds;
  let short = 0;
  for (const h of tot.H) if (h > beds) short++;
  let lockDays = null;
  if (res.lock) {
    let n = 0;
    for (let r = 1; r < res.lock.length; r++) if (res.lock[r] === 1) n++;
    lockDays = n * step;
  }
  const s = res.settings;
  return {
    R0: s.beta / s.gamma,
    peak_day: Math.round(time[peak]),
    peak_sick: Math.round(sick[peak]),
    ever_sick: Math.round(ever),
    ever_pct: round((ever / N) * 100, 1),
    deaths: Math.round(deaths),
    death_pct: round((deaths / N) * 100, 2),
    extra_deaths: Math.round(tot.extra_deaths[last]),
    vaccinated: Math.round(tot.vaccinated[last]),
    hosp_peak: Math.round(tot.H[hosp]),
    hosp_day: Math.round(time[hosp]),
    short_days: Math.round(short * step),
    max_short: Math.round(Math.max(0, tot.H[hosp] - beds)),
    lock_days: lockDays,
    active_end: Math.round(activeEnd),
    // 疫情还没走完: 还在往上涨, 或者最后一天还在潜伏、生病、住院的超过总人口的 0.5% (好几年时不提醒)
    unfinished: !res.long && (peak === last || hosp === last || activeEnd > 0.005 * N),
  };
}

// 每个年龄组到最后的结果
export function byAge(res) {
  const col = (b) => lastOf(res, b);
  const parts = ['S', 'V', 'E', 'I_find', 'I_hide', 'Q', 'H', 'R', 'RV', 'D'].map(col);
  const people = new Array(G).fill(0).map((_, g) => parts.reduce((s, x) => s + x[g], 0));
  const S = col('S');
  const V = col('V');
  const cases = col('cases');
  const E = col('E');
  return people.map((n, g) => {
    const ever = res.long ? cases[g] + E[g] : n - S[g] - V[g];
    return { people: n, ever_sick: ever, ever_pct: (ever / n) * 100, admits: col('admits')[g], deaths: col('D')[g], vaccinated: col('vaccinated')[g] };
  });
}

// 每天新增: 今天的累计数 − 昨天的
export function daily(res) {
  const { time, tot } = res;
  const per = Math.round(1 / (time[1] - time[0]));
  const out = { day: [], cases: [], admits: [], deaths: [] };
  for (let r = per; r < time.length; r += per) {
    out.day.push(Math.round(time[r]));
    out.cases.push(tot.cases[r] - tot.cases[r - per]);
    out.admits.push(tot.admits[r] - tot.admits[r - per]);
    out.deaths.push(tot.D[r] - tot.D[r - per]);
  }
  return out;
}

// 每天的数字 (只要整天那几行): 画图用
export function perDay(res, b) {
  const per = Math.round(1 / (res.time[1] - res.time[0]));
  const out = [];
  for (let r = 0; r < res.time.length; r += per) out.push(res.tot[b][r]);
  return out;
}

// 政策实行的时间段 (画图用): [{ policy, start, end }]
export function policyPeriods(policies, res) {
  const lastDay = res.time[res.time.length - 1];
  const rows = [];
  for (const name of ['mask', 'lockdown', 'isolation']) {
    const pol = policies[name];
    if (name === 'lockdown' && lockByBeds(policies) && res.lock) {
      rows.push(...lockPeriods(res));
      continue;
    }
    if (pol.on && pol.start < lastDay) rows.push({ policy: name, start: pol.start, end: Math.min(pol.end, lastDay) });
  }
  const vac = policies.vaccine;
  if (vac.on && vac.start < lastDay) {
    const N = res.N;
    let end = lastDay;
    for (let r = 0; r < res.time.length; r++) {
      if (res.tot.vaccinated[r] >= vac.max * N - 0.5) {
        end = res.time[r];
        break;
      }
    }
    rows.push({ policy: 'vaccine', start: vac.start, end });
  }
  return rows;
}

// 看住院人数开开关关时, 一段一段封着的时间 (每一行记的是它前面那一小段封没封)
export function lockPeriods(res) {
  const out = [];
  const { lock, time } = res;
  const step = time[1] - time[0];
  let start = -1;
  for (let r = 0; r <= lock.length; r++) {
    const on = r < lock.length && lock[r] === 1;
    if (on && start < 0) start = r;
    if (!on && start >= 0) {
      out.push({ policy: 'lockdown', start: time[start] - step, end: time[r - 1] });
      start = -1;
    }
  }
  return out;
}
