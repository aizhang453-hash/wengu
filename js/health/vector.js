// 公共卫生 › 蚊子传的病 (登革热、疟疾): 经典的 Ross–Macdonald 模型再加上潜伏期, 照 R 版的 vector.R 写的。
//   人: Sh 没得过、Eh 潜伏、Ih 病人、Rh 好了     蚊子: Sv 没带病、Ev 带了还不会传、Iv 会传给人
// 灭蚊 (从第 start 天开始): 清积水 蚊子少生、喷药 蚊子少活、蚊帐和驱蚊水 人少被咬
import { integrate, whichMax } from './ode.js';

export const VECTOR_PRESETS = {
  dengue: { m: 2, bites: 0.5, b: 0.5, c: 0.5, life: 10, eip: 10, latent: 6, sick: 5, immune: true, days: 365 },
  malaria: { m: 5, bites: 0.3, b: 0.5, c: 0.2, life: 10, eip: 12, latent: 14, sick: 100, immune: false, days: 730 },
};

export function vectorDefaults(disease = 'dengue') {
  return {
    N: 10000, I0: 10,
    control: { start: 30, water: { on: false, effect: 0.5 }, spray: { on: false, effect: 0.3 }, net: { on: false, effect: 0.5 } },
    ...VECTOR_PRESETS[disease],
  };
}

const anyControl = (s) => s.control.water.on || s.control.spray.on || s.control.net.on;
export { anyControl };

// 某一天, 灭蚊让三个数变成多少: 出生乘几、蚊子死的速度、咬人次数
export function vectorNow(time, s) {
  const mu = 1 / s.life;
  const c = s.control;
  const started = time >= c.start;
  return {
    birth: c.water.on && started ? 1 - c.water.effect : 1,
    mu: c.spray.on && started ? mu / (1 - c.spray.effect) : mu,
    bites: c.net.on && started ? s.bites * (1 - c.net.effect) : s.bites,
  };
}

// R0 (Macdonald): control 为真时, 算灭蚊办法全用上、蚊子数稳定下来以后的
export function vectorR0(s, control = false) {
  const now = vectorNow(control ? Infinity : -Infinity, s);
  const mu0 = 1 / s.life;
  const m = (s.m * now.birth * mu0) / now.mu;
  const sv = 1 / s.eip;
  const survive = sv / (sv + now.mu);
  return (m * now.bites ** 2 * s.b * s.c * survive) / ((1 / s.sick) * now.mu);
}

export function runVector(s) {
  const M0 = s.m * s.N;
  const gamma = 1 / s.sick;
  const sh = s.latent > 0 ? 1 / s.latent : 0;
  const sv = 1 / s.eip;
  const rules = (t, y, dy, t0) => {
    const [Sh, Eh, Ih, Rh, Sv, Ev, Iv] = y;
    const now = vectorNow(t0 + 1e-9, s);
    const Nh = Sh + Eh + Ih + Rh;
    const toHuman = (now.bites * s.b * Iv * Sh) / Nh;
    const toMosq = (now.bites * s.c * Ih * Sv) / Nh;
    const onset = s.latent > 0 ? sh * Eh : toHuman;
    const recover = gamma * Ih;
    dy[0] = -toHuman + (s.immune ? 0 : recover);
    dy[1] = s.latent > 0 ? toHuman - onset : 0;
    dy[2] = onset - recover;
    dy[3] = s.immune ? recover : 0;
    const born = (1 / s.life) * M0 * now.birth;
    dy[4] = born - toMosq - now.mu * Sv;
    dy[5] = toMosq - sv * Ev - now.mu * Ev;
    dy[6] = sv * Ev - now.mu * Iv;
    dy[7] = toHuman;
    dy[8] = onset;
  };
  const out = integrate(rules, [s.N - s.I0, 0, s.I0, 0, M0, 0, 0, s.I0, s.I0], ['Sh', 'Eh', 'Ih', 'Rh', 'Sv', 'Ev', 'Iv', 'infections', 'cases'], {
    days: s.days,
    dt: 0.01,
    every: s.days > 730 ? 1 : 0.1,
  });
  out.M = out.Sv.map((v, i) => v + out.Ev[i] + out.Iv[i]);
  return out;
}

export function summarizeVector(r, s) {
  const last = r.time.length - 1;
  const peak = whichMax(r.Ih);
  const sickEnd = r.Ih[last] + r.Eh[last];
  return {
    R0: vectorR0(s),
    R0_control: anyControl(s) ? vectorR0(s, true) : null,
    peak_day: Math.round(r.time[peak]),
    peak_sick: r.Ih[peak],
    infections: r.infections[last],
    infect_pct: Math.round((r.infections[last] / s.N) * 1000) / 10,
    sick_end: sickEnd,
    iv_peak: Math.max(...r.Iv),
    M_end: r.M[last],
    unfinished: s.immune && (peak === last || sickEnd > 0.005 * s.N),
  };
}
