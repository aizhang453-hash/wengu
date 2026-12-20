// 公共卫生的另外五页 (1978 年学校流感、谣言、蚊子传的病、僵尸、糖尿病): JavaScript 版要跟 R 版算的一样。
// R 版的结果在 tests/fixtures/health-more-r.json (tools/health-more.R 生成)。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { wholeDays, nelderMead } from '../js/health/ode.js';
import { SCHOOL, runSimple, runDetail, pick, fitError, fitErrorDetail, calibrate, calibrateDetail } from '../js/health/school.js';
import { runRumor, summarizeRumor, classicNever } from '../js/health/rumor.js';
import { runZombie, summarizeZombie, bittenFormula, strikeDays } from '../js/health/zombie.js';
import { runVector, summarizeVector, vectorR0 } from '../js/health/vector.js';
import { NCD, calibrateNcd, runNcd, summarizeNcd, ncdByAge } from '../js/health/ncd.js';

const FX = JSON.parse(readFileSync(new URL('./fixtures/health-more-r.json', import.meta.url), 'utf8'));
const near = (js, r, what, rel = 0.0005, abs = 1) => assert.ok(Math.abs(js - r) <= Math.max(abs, rel * Math.abs(r)), `${what}: JavaScript ${js}, R ${r}`);
// 高峰那天: 曲线顶上平平的时候 (比如人都变成僵尸了), 差一点点就会挑到另一天, 那天的数跟最高的一样就算对
const peakDay = (jsDay, rDay, values, top, what) => {
  if (jsDay === rDay) return;
  near(values[rDay], top, `${what} (第 ${rDay} 天应该也是最高)`, 1e-4, 0.01);
};

// ---------- 1978 年学校流感 ----------
test('公共卫生 › 学校流感: 资料 (763 个男生、14 天、512 人病倒)', () => {
  assert.equal(SCHOOL.N, 763);
  assert.equal(SCHOOL.sick, 512);
  assert.deepEqual(SCHOOL.day, Array.from({ length: 14 }, (_, i) => i + 1));
  assert.equal(SCHOOL.in_bed.length, 14);
  assert.equal(Math.max(...SCHOOL.in_bed), 298);
  assert.equal(SCHOOL.convalescent.length, 14);
});

test('公共卫生 › 学校流感: 误差跟 R 版一样, 让电脑找也找到一样的数', () => {
  const S = FX.school.simple;
  near(fitError(1, 3), S.error_at_1_3, '简单模型 误差 (1, 3)', 1e-6);
  const f = calibrate();
  near(f.beta, S.fit.beta, '传染率', 1e-4, 0);
  near(f.sick_days, S.fit.sick_days, '卧床几天', 1e-4, 0);
  near(f.error, S.fit.error, '误差平方和', 1e-5, 0);
  const r = runSimple(S.fit.beta, S.fit.sick_days);
  pick(r, 'bed', SCHOOL.day).forEach((v, i) => near(v, S.in_bed[i], `第 ${i + 1} 天卧床`, 1e-5, 1e-3));
  near(r.ever, S.ever, '一共得病', 1e-5, 0.01);

  const D = FX.school.detail;
  near(fitErrorDetail(1, 2, 2, 2), D.error_at_default, '细模型 误差 (1, 2, 2, 2)', 1e-6);
  const g = calibrateDetail();
  near(g.error, D.fit.error, '细模型 误差平方和', 1e-5, 0);
  near(g.beta, D.fit.beta, '细模型 传染率', 0.002, 0);
  near(g.infectious_days, D.fit.infectious_days, '卧床以前几天', 0.002, 0);
  near(g.bed_days, D.fit.bed_days, '卧床几天', 0.002, 0);
  near(g.conv_days, D.fit.conv_days, '恢复期几天', 0.002, 0);
  const rd = runDetail(D.fit.beta, D.fit.infectious_days, D.fit.bed_days, D.fit.conv_days);
  pick(rd, 'bed', SCHOOL.day).forEach((v, i) => near(v, D.bed[i], `细模型 第 ${i + 1} 天卧床`, 1e-5, 1e-3));
  pick(rd, 'conv', SCHOOL.day).forEach((v, i) => near(v, D.conv[i], `细模型 第 ${i + 1} 天恢复期`, 1e-5, 1e-3));
  near(rd.ever, D.ever, '细模型 一共得病', 1e-5, 0.01);
  assert.equal(Math.round(rd.ever), 465);
});

test('公共卫生 › 学校流感: 找数的办法 (Nelder–Mead) 找得到已知的最低点', () => {
  const o = nelderMead(([x, y]) => (x - 3) ** 2 + 10 * (y + 1) ** 2 + 5, [0, 0]);
  near(o.par[0], 3, 'x', 0, 1e-4);
  near(o.par[1], -1, 'y', 0, 1e-4);
  near(o.value, 5, '最低', 0, 1e-8);
  // Rosenbrock 香蕉形的山谷, 最低点在 (1, 1)
  const b = nelderMead(([x, y]) => 100 * (y - x * x) ** 2 + (1 - x) ** 2, [-1.2, 1], { maxit: 5000 });
  near(b.par[0], 1, '香蕉 x', 0, 1e-3);
  near(b.par[1], 1, '香蕉 y', 0, 2e-3);
});

// ---------- 谣言 ----------
test('公共卫生 › 谣言: 经典答案 —— 最后约 20.3% 的人没听过', () => {
  const x = classicNever();
  assert.ok(Math.abs(Math.log(x) + 2 * (1 - x)) < 1e-12);
  near(x, FX.rumor.classic, '经典比例', 0, 1e-4);
  const c = FX.rumor.cases[0];
  const m = summarizeRumor(runRumor(c.settings), c.settings);
  near(m.never / c.settings.N, x, '模型算的', 0.005, 0);
});

for (const c of FX.rumor.cases) {
  test(`公共卫生 › 谣言: 跟 R 版一样 —— ${c.name}`, () => {
    const s = c.settings;
    const r = runRumor(s);
    const m = summarizeRumor(r, s);
    for (const k of ['believed', 'never', 'debunked', 'peak_spread']) near(m[k], c.summary[k], k);
    for (const k of ['peak_day', 'over_day', 'unfinished']) assert.equal(m[k], c.summary[k], k);
    for (const k of ['X', 'Y', 'Z', 'K']) wholeDays(r, k).forEach((v, d) => near(v, c.series[k][d], `第 ${d} 天 ${k}`, 0.001));
    // 人数加起来一直是总人口
    for (let i = 0; i < r.time.length; i++) near(r.X[i] + r.Y[i] + r.Z[i] + r.K[i], s.N, '人数', 1e-9, 1e-6);
  });
}

// ---------- 僵尸 ----------
for (const c of FX.zombie.cases) {
  test(`公共卫生 › 僵尸: 跟 R 版一样 —— ${c.name}`, () => {
    const s = c.settings;
    const r = runZombie(s);
    const m = summarizeZombie(r, s);
    for (const k of ['S_end', 'bitten', 'Z_peak', 'Z_end']) near(m[k], c.summary[k], k);
    assert.equal(m.outcome, c.summary.outcome);
    peakDay(m.Z_day, c.summary.Z_day, wholeDays(r, 'Z'), m.Z_peak, '僵尸最多那天');
    for (const k of ['S', 'Z']) wholeDays(r, k).forEach((v, d) => near(v, c.series[k][d], `第 ${d} 天 ${k}`, 0.001));
    for (let i = 0; i < r.time.length; i++) near(r.S[i] + r.I[i] + r.Z[i] + r.R[i], s.N, '人数', 1e-9, 1e-6);
  });
}

test('公共卫生 › 僵尸: 人打赢的机会过半、不复活时, 一共被咬的跟公式一样', () => {
  for (const w of [0.55, 0.6, 0.75, 0.9]) {
    for (const Z0 of [1, 5]) {
      const s = { N: 1e6, Z0, meet: 1, win: w, latent: 1, rise: { on: false, days: 10 }, cure: { on: false, start: 0, rate: 0 }, strike: { on: false, start: 0, every: 1, kill: 0 }, days: 600 };
      near(summarizeZombie(runZombie(s), s).bitten, bittenFormula(Z0, w), `w = ${w}, Z0 = ${Z0}`, 1e-4, 1e-4);
    }
  }
  near(bittenFormula(1, 0.6), FX.zombie.formula_06, 'R 版的公式', 0, 1e-9);
  assert.deepEqual(strikeDays({ days: 30, strike: { on: true, start: 10, every: 7 } }), [10, 17, 24]);
});

// ---------- 蚊子传的病 ----------
for (const c of FX.vector.cases) {
  test(`公共卫生 › 蚊子传的病: 跟 R 版一样 —— ${c.name}`, () => {
    const s = c.settings;
    const r = runVector(s);
    const m = summarizeVector(r, s);
    // 标准答案只存到小数点后 8 位
    near(m.R0, c.summary.R0, 'R0', 1e-9, 1e-8);
    if (c.summary.R0_control == null) assert.equal(m.R0_control, null);
    else near(m.R0_control, c.summary.R0_control, '灭蚊以后的 R0', 1e-9, 1e-8);
    for (const k of ['peak_sick', 'infections', 'sick_end', 'iv_peak']) near(m[k], c.summary[k], k);
    assert.equal(m.unfinished, c.summary.unfinished);
    peakDay(m.peak_day, c.summary.peak_day, wholeDays(r, 'Ih'), m.peak_sick, '高峰那天');
    const step = c.series.day[1] - c.series.day[0];
    for (const k of ['Ih', 'Iv', 'M']) {
      const v = wholeDays(r, k);
      c.series.day.forEach((d, i) => near(v[d], c.series[k][i], `第 ${d} 天 ${k}`, 0.001));
    }
    assert.ok(step >= 1);
    for (let i = 0; i < r.time.length; i++) near(r.Sh[i] + r.Eh[i] + r.Ih[i] + r.Rh[i], s.N, '人数', 1e-9, 1e-6);
  });
}

test('公共卫生 › 蚊子传的病: R0 刚过 1 的地方, 灭蚊让它降到 1 以下疫情就起不来', () => {
  const s = { ...FX.vector.cases[0].settings };
  // 默认登革热 R0 约 3.1; 喷药让蚊子少活九成, R0 降到 1 以下
  const ctl = { start: 0, water: { on: false, effect: 0 }, spray: { on: true, effect: 0.9 }, net: { on: false, effect: 0 } };
  const t = { ...s, control: ctl };
  assert.ok(vectorR0(t, true) < 1);
  const m = summarizeVector(runVector(t), t);
  assert.ok(m.infections < s.I0 * 2, `被传染 ${m.infections}`);
});

// ---------- 糖尿病 ----------
test('公共卫生 › 糖尿病: 资料 (101 个年龄、2025–2100 年)', () => {
  assert.equal(NCD.start, 2025);
  assert.equal(NCD.pop.length, 101);
  assert.equal(NCD.mx.length, 76);
  assert.ok(NCD.mx.every((col) => col.length === 101 && col.every((x) => x > 0 && x < 1)));
  assert.equal(NCD.births.length, 76);
  near(NCD.pop.reduce((a, b) => a + b, 0), NCD.un_total[0], '人口加起来', 1e-6, 0);
});

test('公共卫生 › 糖尿病: 从调查倒推出来的变病速度跟 R 版一样; 起点那年各组正好等于调查', () => {
  const cal = calibrateNcd(2);
  const R = FX.ncd.calibrate;
  // 标准答案只存到小数点后 8 位
  cal.up.forEach((v, a) => near(v, R.up[a], `${a} 岁 正常→前期`, 1e-6, 1e-8));
  cal.prog.forEach((v, a) => near(v, R.prog[a], `${a} 岁 前期→糖尿病`, 1e-6, 1e-8));
  cal.pLine.forEach((v, a) => near(v, R.p_line[a], `${a} 岁 前期比例`, 1e-6, 1e-8));
  cal.dLine.forEach((v, a) => near(v, R.d_line[a], `${a} 岁 糖尿病比例`, 1e-6, 1e-8));
  // 调查的每一组: 按人数平均正好是调查的数
  const cuts = [...NCD.survey_ages, 101];
  NCD.survey_ages.forEach((lo, k) => {
    let w = 0;
    let d = 0;
    for (let a = lo; a < cuts[k + 1]; a++) {
      w += NCD.pop[a];
      d += NCD.pop[a] * cal.dLine[a];
    }
    near(d / w, NCD.diabetes[k], `第 ${k + 1} 组`, 1e-9, 0);
  });
});

for (const c of FX.ncd.cases) {
  test(`公共卫生 › 糖尿病: 跟 R 版一样 —— ${c.name}`, () => {
    const r = runNcd(c.settings, { fixedAges: c.fixed_ages });
    const m = summarizeNcd(r);
    for (const k of ['D_start', 'D_end', 'P_end', 'new_D', 'extra_deaths']) near(m[k], c.summary[k], k, 1e-6, 0);
    for (const k of ['D_pct', 'P_pct', 'old_share']) assert.equal(m[k], c.summary[k], k);
    for (const k of ['D', 'P', 'total', 'adults']) r[k].forEach((v, i) => near(v, c.series[k][i], `${r.year[i]} 年 ${k}`, 1e-6, 0));
    const g = ncdByAge(r);
    g.start.forEach((v, i) => near(v, c.by_age.start[i], `第 ${i + 1} 组 起点`, 1e-6, 0));
    g.end.forEach((v, i) => near(v, c.by_age.end[i], `第 ${i + 1} 组 最后`, 1e-6, 0));
  });
}

test('公共卫生 › 糖尿病: 默认 2025 年 1.84 亿、2050 年 2.34 亿; 人口跟联合国的预测差得很少', () => {
  const r = runNcd();
  assert.equal(Math.round(r.D[0] / 1e6), 184);
  assert.equal(Math.round(r.D[r.D.length - 1] / 1e6), 234);
  const all = runNcd({ ...FX.ncd.cases[0].settings, end: 2100 });
  for (const y of [2030, 2050, 2100]) {
    const i = y - NCD.start;
    near(all.total[i], NCD.un_total[i], `${y} 年总人口`, 0.03, 0);
  }
});
