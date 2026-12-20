// 公共卫生 › 传染病: JavaScript 版的模型要跟 R 版算的一样。
// R 版的结果在 tests/fixtures/health-r.json (tools/health-data.R 生成)。
// R 版用的方法更精细 (deSolve 的 lsoda), 我们每步 0.05 天; 疫苗「打够就停」那种转折处会差万分之几, 四舍五入后差一两个人。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runModel, summarize, byAge, daily, defaults, policyPeriods, spectralRadius, noPolicies } from '../js/health/model.js';
import { runStochastic, summarizeStochastic, binom, poisson, makeRng, lgamma, quantile } from '../js/health/luck.js';
import { bestLockStart, bestLockTrigger, bestVaccineOrder, vaccineChoices, similarDiseases, howSimilar, presetFor, PRESET_IDS } from '../js/health/best.js';
import { PLACES, PLACE_ORDER, DISEASES, AGE_GROUPS } from '../js/health/data.js';

const FX = JSON.parse(readFileSync(new URL('./fixtures/health-r.json', import.meta.url), 'utf8'));
const near = (js, r, what, rel = 0.0005, abs = 2) => assert.ok(Math.abs(js - r) <= Math.max(abs, rel * Math.abs(r)), `${what}: JavaScript ${js}, R ${r}`);
const settingsOf = (c) => ({ ...c.settings, place: c.custom_place ?? c.settings.place });

test('公共卫生: 资料齐全 (5 个地方、9 个年龄组、8 种病)', () => {
  assert.deepEqual(PLACE_ORDER, ['cn_survey', 'uk_survey', 'cn_model', 'hk_model', 'us_model']);
  for (const id of PLACE_ORDER) {
    const pl = PLACES[id];
    assert.equal(pl.pop.length, 9);
    assert.equal(pl.contacts.length, 9);
    assert.ok(pl.contacts.every((row) => row.length === 9 && row.every((x) => x >= 0)));
    assert.ok(Math.abs(pl.pop.reduce((a, b) => a + b, 0) - 1) < 1e-4);
  }
  assert.equal(AGE_GROUPS.length, 9);
  assert.equal(DISEASES.length, 8);
  // 特征值: 只看人数多少的接触 (每行一样), 最大特征值就是每人每天接触几个人
  assert.ok(Math.abs(spectralRadius(new Array(9).fill(PLACES.cn_survey.pop.map((x) => 10 * x))) - 10) < 1e-6);
});

for (const c of FX.cases) {
  test(`公共卫生: 跟 R 版一样 —— ${c.name}`, () => {
    const res = runModel(settingsOf(c));
    const s = summarize(res);
    const r = c.summary;
    for (const k of ['peak_sick', 'ever_sick', 'deaths', 'extra_deaths', 'vaccinated', 'hosp_peak', 'max_short', 'active_end']) near(s[k], r[k], k);
    for (const k of ['peak_day', 'hosp_day', 'short_days']) near(s[k], r[k], k, 0, 1);
    assert.equal(s.unfinished, r.unfinished, 'unfinished');
    if (r.lock_days == null) assert.equal(s.lock_days, null);
    else near(s.lock_days, r.lock_days, 'lock_days', 0, 0.2);
    // 每个年龄组
    byAge(res).forEach((a, g) => {
      near(a.ever_sick, c.by_age[g].ever_sick, `第 ${g + 1} 组被传染`, 0.001);
      near(a.deaths, c.by_age[g].deaths, `第 ${g + 1} 组去世`, 0.001);
    });
    // 曲线: 每天还在生病的人
    const per = Math.round(1 / (res.time[1] - res.time[0]));
    const step = c.series.day.length > 1 ? c.series.day[1] - c.series.day[0] : 1;
    c.series.I.forEach((v, i) => near(res.tot.I[i * step * per], v, `第 ${c.series.day[i]} 天生病的`, 0.003, 0.5));
    // 每天新增
    if (c.daily) {
      const d = daily(res);
      c.daily.forEach((row, i) => {
        assert.equal(d.day[i], row.day);
        near(d.cases[i], row.new_cases, `第 ${row.day} 天新增`, 0.003, 0.5);
      });
    }
    // 政策实行的时间段
    const periods = policyPeriods(res.settings.policies, res);
    const want = c.periods ?? [];
    assert.equal(periods.length, want.length);
    periods.forEach((pr, i) => {
      assert.equal(pr.policy, want[i].policy);
      near(pr.start, want[i].start, `${pr.policy} 开始`, 0, 0.11);
      near(pr.end, want[i].end, `${pr.policy} 结束`, 0, 0.3);
    });
  });
}

test('公共卫生: 人数不会凭空多出来少掉 (不模拟好几年时, 每一刻加起来都是总人口)', () => {
  const res = runModel({ ...defaults(), policies: { ...noPolicies(), vaccine: { ...noPolicies().vaccine, on: true } }, days: 300 });
  for (let r = 0; r < res.time.length; r += 37) {
    const sum = ['S', 'V', 'E', 'I_find', 'I_hide', 'Q', 'H', 'R', 'RV', 'D'].reduce((t, b) => t + res.tot[b][r], 0);
    assert.ok(Math.abs(sum - 10000) < 1e-6, `第 ${res.time[r]} 天一共 ${sum}`);
  }
});

test('公共卫生: 找最好的办法跟 R 版一样', () => {
  const settings = defaults();
  const bl = bestLockStart(settings, settings.policies, { duration: 30, effect: 0.5, lastStart: 120 });
  for (const goal of ['peak', 'ever', 'deaths']) assert.deepEqual(bl.best[goal], FX.best.lock_start.best[goal][0], goal);
  const bt = bestLockTrigger(settings, settings.policies, { effect: 0.5 });
  assert.deepEqual(bt.best, FX.best.lock_trigger.best[0]);
  assert.equal(bt.kept, FX.best.lock_trigger.kept);
  const vp = noPolicies();
  vp.vaccine.on = true;
  const bv = bestVaccineOrder(settings, vp);
  assert.equal(vaccineChoices().length, 29);
  assert.equal(bv.length, FX.best.vaccine.length);
  bv.forEach((row, k) => {
    assert.equal(row.name, FX.best.vaccine[k].name_zh);
    near(row.deaths, FX.best.vaccine[k].deaths, `${row.name} 去世`);
    near(row.ever_sick, FX.best.vaccine[k].ever_sick, `${row.name} 被传染`);
  });
});

test('公共卫生: 像哪些病跟 R 版一样; 选一种病设好以后, 算出来最像的就是那种病', () => {
  for (const sm of FX.similar) {
    const js = similarDiseases(sm.R0, sm.gen, sm.death ?? null);
    assert.deepEqual(js.map((d) => d.id), sm.ids);
    js.forEach((d, i) => assert.ok(Math.abs(d.distance - sm.distance[i]) < 1e-6));
  }
  assert.equal(howSimilar(0.2), 'very');
  assert.equal(howSimilar(0.5), 'some');
  assert.equal(howSimilar(1), 'not');
  const settings = defaults();
  for (const id of PRESET_IDS) {
    const p = presetFor(id, settings);
    const s = summarize(runModel({ ...settings, beta: p.beta, gamma: 1 / p.sick_days, latent_days: p.latent_days, severity: p.severity, beds: 1e9, days: 730 }));
    const top = similarDiseases(s.R0, p.latent_days + p.sick_days, (s.deaths / s.ever_sick) * 100)[0];
    assert.equal(top.id, id);
    assert.equal(howSimilar(top.distance), 'very', id);
  }
});

test('公共卫生 › 运气: 骰子掷出来的跟精确的概率对得上', () => {
  const lpmf = (n, p, k) => lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1) + k * Math.log(p) + (n - k) * Math.log(1 - p);
  for (const [n, p, seed] of [[1000, 0.3, 1], [30, 0.2, 2], [50000, 0.002, 3], [40, 0.8, 4]]) {
    const rand = makeRng(seed);
    const M = 200000;
    const cnt = new Map();
    for (let i = 0; i < M; i++) {
      const x = binom(n, p, rand);
      assert.ok(Number.isInteger(x) && x >= 0 && x <= n);
      cnt.set(x, (cnt.get(x) || 0) + 1);
    }
    let chi = 0;
    let df = -1;
    for (let k = 0; k <= n; k++) {
      const e = M * Math.exp(lpmf(n, p, k));
      if (e < 20) continue;
      chi += ((cnt.get(k) || 0) - e) ** 2 / e;
      df++;
    }
    assert.ok((chi - df) / Math.sqrt(2 * df) < 4, `binom(${n}, ${p}): 卡方 ${chi.toFixed(0)}, 自由度 ${df}`);
  }
  for (const lam of [0.2, 7, 60, 2000]) {
    const rand = makeRng(9);
    let s = 0;
    for (let i = 0; i < 100000; i++) s += poisson(lam, rand);
    assert.ok(Math.abs(s / 100000 - lam) < 5 * Math.sqrt(lam / 100000), `poisson(${lam})`);
  }
  // 同一个起点, 掷出来一样
  const a = makeRng(5);
  const b = makeRng(5);
  for (let i = 0; i < 10; i++) assert.equal(a(), b());
  assert.equal(quantile([1, 2, 3, 4], 0.5), 2.5);
});

test('公共卫生 › 运气: R0 = 2、一开始 1 个病人, 大约一半的世界疫情传开 (只看人数多少的接触)', () => {
  const pl = PLACES.cn_survey;
  const uniform = { pop: pl.pop, contacts: new Array(9).fill(pl.pop.map((x) => 10 * x)) };
  const sim = runStochastic({ ...defaults(), place: uniform, N: 2000, I0: 1, beta: 0.2, days: 250 }, { runs: 1500, seed: 21 });
  const off = summarizeStochastic(sim).filter((x) => x.took_off).length / 1500;
  assert.ok(Math.abs(off - 0.5) < 0.045, `传开 ${off}`); // 标准误约 0.013
});

test('公共卫生 › 运气: 人多时, 随机的中间值跟不考虑运气的差不多; 人数一直对得上', () => {
  const settings = { ...defaults(), N: 200000, I0: 50 };
  const sim = runStochastic(settings, { runs: 8, seed: 4 });
  const st = summarizeStochastic(sim);
  const det = summarize(runModel(settings));
  const med = (k) => quantile(st.map((x) => x[k]).sort((x, y) => x - y), 0.5);
  assert.ok(Math.abs(med('ever_sick') / det.ever_sick - 1) < 0.02);
  assert.ok(Math.abs(med('deaths') / det.deaths - 1) < 0.08);
  assert.ok(Math.abs(med('peak_day') - det.peak_day) <= 4);
  assert.ok(st.every((x) => x.took_off));
  // 每一天每个世界的累计病例只增不减
  for (let w = 0; w < 8; w++) for (let d = 1; d <= sim.days; d++) assert.ok(sim.cases[d * 8 + w] >= sim.cases[(d - 1) * 8 + w]);
  // 一样的设置、一样的起点 → 一模一样
  const again = runStochastic(settings, { runs: 8, seed: 4 });
  assert.deepEqual(Array.from(again.cases), Array.from(sim.cases));
});
