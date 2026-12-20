// 公共卫生 › 传染病: 找最好的防控办法、像哪些真实的病。照 R 版的 best.R、diseases.R 写的。
import { runModel, summarize, lockPeriods, noPolicies, G } from './model.js';
import { AGE_GROUPS, DISEASES } from './data.js';

export const BEST_DAYS = 730;
const clone = (x) => JSON.parse(JSON.stringify(x));

// 每次都要把疫情算完: 先算一年 (设的天数更长就用那个), 没走完就改算两年
export function runFull(settings, policies, days = null) {
  const once = (d) => {
    const result = runModel({ ...settings, days: d, policies });
    return { result, summary: summarize(result) };
  };
  if (days != null) return once(days);
  let out = once(Math.max(365, settings.days));
  if (out.summary.unfinished && Math.max(365, settings.days) < BEST_DAYS) out = once(BEST_DAYS);
  return out;
}

// ---------- 1. 封城什么时候开始最好 ----------
// 封城天数 duration、效果 effect 不变, 只换开始的日子: 先大约试 40 个日子, 再在每个目标最好的日子附近一天一天试
export function bestLockStart(settings, policies, { duration, effect, lastStart, onProgress } = {}) {
  const tryStart = (day) => {
    const pol = clone(policies);
    pol.lockdown = { on: true, start: day, end: day + duration, effect, by_beds: false, on_at: 20, off_at: 10 };
    const s = runFull(settings, pol).summary;
    return { start: day, peak_sick: s.peak_sick, ever_sick: s.ever_sick, deaths: s.deaths };
  };
  lastStart = Math.max(0, Math.round(lastStart));
  const step = Math.max(1, Math.ceil(lastStart / 40));
  const coarse = [];
  for (let d = 0; d <= lastStart; d += step) coarse.push(d);
  if (coarse[coarse.length - 1] !== lastStart) coarse.push(lastStart);
  const total = coarse.length + 1 + 3 * 2 * (step - 1);
  let done = 0;
  const tick = () => onProgress?.(Math.min(++done, total), total);

  const nonePol = clone(policies);
  nonePol.lockdown.on = false;
  const none = runFull(settings, nonePol).summary;
  tick();
  let table = coarse.map((d) => {
    const row = tryStart(d);
    tick();
    return row;
  });
  if (step > 1) {
    for (const goal of ['peak_sick', 'ever_sick', 'deaths']) {
      const center = minRow(table, goal).start;
      const tried = new Set(table.map((r) => r.start));
      for (let d = Math.max(0, center - step + 1); d <= Math.min(lastStart, center + step - 1); d++) {
        if (tried.has(d)) continue;
        table.push(tryStart(d));
        tick();
      }
    }
    table = table.sort((a, b) => a.start - b.start);
  }
  onProgress?.(total, total);
  return {
    table,
    none: { peak_sick: none.peak_sick, ever_sick: none.ever_sick, deaths: none.deaths },
    best: { peak: minRow(table, 'peak_sick'), ever: minRow(table, 'ever_sick'), deaths: minRow(table, 'deaths') },
  };
}

// 最小的那一行 (一样小的取前面的)
function minRow(table, key) {
  let best = table[0];
  for (const r of table) if (r[key] < best[key]) best = r;
  return best;
}

// ---------- 2. 看住院人数开开关关 ----------
// 到几个人就封: 床位的 10%、20%、30%、50%、70%、100%; 降到几个人就解封: 那个数的 25%、50%、75%。都算满两年。
// 有床位一天都不缺的做法时, 挑封的天数最少的 (一样的话挑去世少的); 都会缺时, 挑缺的天数最少的
export function bestLockTrigger(settings, policies, { effect, onProgress } = {}) {
  const grid = [];
  const seen = new Set();
  for (const off of [0.25, 0.5, 0.75]) {
    for (const on of [0.1, 0.2, 0.3, 0.5, 0.7, 1]) {
      const onAt = Math.max(1, Math.round(settings.beds * on));
      const offAt = Math.min(onAt - 1, Math.round(onAt * off));
      const key = `${onAt}/${offAt}`;
      if (seen.has(key)) continue;
      seen.add(key);
      grid.push({ on_at: onAt, off_at: offAt });
    }
  }
  const total = grid.length + 2;
  const nonePol = clone(policies);
  nonePol.lockdown.on = false;
  const none = runFull(settings, nonePol, BEST_DAYS).summary;
  onProgress?.(1, total);
  const triggerPol = (onAt, offAt) => {
    const pol = clone(policies);
    pol.lockdown = { on: true, start: 0, end: 1e9, effect, by_beds: true, on_at: onAt, off_at: offAt };
    return pol;
  };
  const table = grid.map(({ on_at, off_at }, k) => {
    const run = runFull(settings, triggerPol(on_at, off_at), BEST_DAYS);
    const s = run.summary;
    onProgress?.(k + 2, total);
    return { on_at, off_at, lock_days: s.lock_days, times: lockPeriods(run.result).length, short_days: s.short_days, deaths: s.deaths, ever_sick: s.ever_sick };
  });
  const ok = table.filter((r) => r.short_days === 0);
  const pick = ok.length
    ? [...ok].sort((a, b) => a.lock_days - b.lock_days || a.deaths - b.deaths)[0]
    : [...table].sort((a, b) => a.short_days - b.short_days || a.lock_days - b.lock_days)[0];
  const policiesBest = triggerPol(pick.on_at, pick.off_at);
  const bestResult = runFull(settings, policiesBest, BEST_DAYS).result;
  onProgress?.(total, total);
  return { table, best: pick, bestResult, kept: ok.length > 0, none, policies: policiesBest };
}

// ---------- 3. 疫苗先给谁打 ----------
// 老人先、年轻人先、不分先后, 还有「先给某一段年龄 (1 到 4 个相连的组), 剩下的从老到少」(不碰 80 岁以上那组)
export function ageRangeName(groups) {
  const lo = (Math.min(...groups) - 1) * 10;
  const hi = Math.max(...groups) * 10 - 1;
  return `${lo}–${hi} 岁`;
}

export function vaccineChoices() {
  const list = [
    { name: '老人先', order: 'old_first' },
    { name: '年轻人先', order: 'young_first' },
    { name: '不分先后', order: 'even' },
  ];
  for (let len = 1; len <= 4; len++) {
    for (let first = 1; first <= G - len; first++) {
      const groups = Array.from({ length: len }, (_, i) => first + i);
      const rest = [];
      for (let g = G; g >= 1; g--) if (!groups.includes(g)) rest.push(g);
      list.push({ name: `先给 ${ageRangeName(groups)}，再从老到少`, order: [...groups].reverse().concat(rest) });
    }
  }
  return list;
}

export function bestVaccineOrder(settings, policies, { onProgress } = {}) {
  const choices = vaccineChoices();
  return choices.map((c, k) => {
    const pol = clone(policies);
    pol.vaccine.on = true;
    pol.vaccine.order = c.order;
    const s = runFull(settings, pol).summary;
    onProgress?.(k + 1, choices.length);
    return { name: c.name, order: c.order, deaths: s.deaths, ever_sick: s.ever_sick };
  });
}

// ---------- 像哪些真实的病 ----------
// 三个数都先取对数再比 (差一倍算一样远); 去世比例分散得多, 只算一半的分量。deathPct 写 null 就不比这一项
export function similarDiseases(R0, gen, deathPct) {
  return DISEASES.map((d) => {
    const a = Math.log(R0 / d.R0);
    const b = Math.log(gen / d.gen);
    const c = deathPct == null ? 0 : 0.5 * Math.log(Math.max(deathPct, 0.001) / d.death);
    return { ...d, distance: Math.sqrt(a * a + b * b + c * c) };
  }).sort((x, y) => x.distance - y.distance);
}

// 很像 (< 0.35)、有点像 (< 0.8)、不太像
export const howSimilar = (distance) => (distance < 0.35 ? 'very' : distance < 0.8 ? 'some' : 'not');

// ---------- 照一种真实的病设 ----------
// R0 和「一代传一代几天」照那种病; 一代传一代 = 潜伏 + 生病, 两样各算一半 (取整天);
// 严重程度: 「比新冠早期严重几倍」按那种病的去世比例算 (床位够用时), 只能在 0.1 到 5 倍之间。
// 去世比例比新冠早期高太多的病 (非典、埃博拉、天花) 这个模型做不出来, 不放进去; 2009 年甲流太轻, 也做不出来
export const PRESET_IDS = ['covid', 'flu', 'flu1918', 'measles'];

export function presetFor(id, settings) {
  const d = DISEASES.find((x) => x.id === id);
  const sick = Math.max(1, Math.round(d.gen / 2));
  const latent = Math.max(0, Math.round(d.gen - sick));
  const beta = Math.round((d.R0 / sick) * 100) / 100;
  // 床位够用、严重程度 1 倍时, 被传染的人里去世几成
  const base = runModel({ ...settings, beta, gamma: 1 / sick, latent_days: latent, severity: 1, beds: 1e12, days: 730, policies: noPolicies() });
  const s = summarize(base);
  const ifr = s.ever_sick > 0 ? (base.tot.D[base.time.length - 1] / s.ever_sick) * 100 : d.death;
  const severity = Math.min(5, Math.max(0.1, Math.round((d.death / ifr) * 10) / 10));
  return { beta, sick_days: sick, latent_days: latent, severity };
}

export { AGE_GROUPS };
