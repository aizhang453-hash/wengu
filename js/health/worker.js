// 公共卫生: 在后台算费时间的 (不卡网页)。
// 收到 { job: 'luck' | 'lockStart' | 'lockTrigger' | 'vaccine' | 'school', settings, ...参数 }
// 一边算一边说 { progress: 0–1 }, 算完 { result }, 出错 { error }
import { runStochastic, summarizeStochastic } from './luck.js';
import { bestLockStart, bestLockTrigger, bestVaccineOrder } from './best.js';
import { perDay, daily } from './model.js';
import { calibrate, calibrateDetail } from './school.js';

self.onmessage = ({ data }) => {
  let last = 0;
  const onProgress = (i, n) => {
    const p = i / n;
    if (p - last < 0.02 && p < 1) return;
    last = p;
    self.postMessage({ progress: p });
  };
  try {
    const { job, settings } = data;
    if (job === 'luck') {
      const sim = runStochastic(settings, { runs: data.runs, seed: data.seed, onProgress });
      const result = { ...sim, worlds: summarizeStochastic(sim) };
      self.postMessage({ result }, [sim.cases.buffer, sim.sick.buffer, sim.H.buffer]);
    } else if (job === 'lockStart') {
      self.postMessage({ result: bestLockStart(settings, settings.policies, { duration: data.duration, effect: data.effect, lastStart: data.lastStart, onProgress }) });
    } else if (job === 'lockTrigger') {
      const r = bestLockTrigger(settings, settings.policies, { effect: data.effect, onProgress });
      // 最好的那种做法: 每天住院的人和封没封 (画图用), 整个结果太大不传
      const res = r.bestResult;
      const per = Math.round(1 / (res.time[1] - res.time[0]));
      const locked = [];
      for (let k = 0; k < res.time.length; k += per) locked.push(res.lock[Math.min(k + 1, res.lock.length - 1)]);
      self.postMessage({ result: { table: r.table, best: r.best, kept: r.kept, none: r.none, H: perDay(res, 'H'), locked, days: daily(res).day.length } });
    } else if (job === 'vaccine') {
      self.postMessage({ result: bestVaccineOrder(settings, settings.policies, { onProgress }) });
    } else if (job === 'school') {
      // 1978 年学校流感: 让电脑找最合适的数
      self.postMessage({ result: data.model === 'simple' ? calibrate() : calibrateDetail(onProgress) });
    }
  } catch (e) {
    self.postMessage({ error: String(e?.message ?? e) });
  }
};
