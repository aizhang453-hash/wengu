// 公共卫生 › 谣言: 谣言、假消息是怎么传开的。照 R 版的 rumor.R 写的 (Maki–Thompson 谣言模型, 再加上没兴趣、辟谣)。
//   X 没听过  Y 在传  Z 听过、不传了  K 先看到辟谣
// 每个在传的人每天跟 talks 个人说: 对方没听过 → believe 的机会信了跟着传, 不信就不传;
// 对方已经听过 → stop 的机会觉得大家都知道了, 不传了。
import { integrate, whichMax } from './ode.js';

export function rumorDefaults() {
  return { N: 10000, Y0: 1, talks: 2, believe: 1, stop: 1, forget: { on: false, days: 7 }, debunk: { on: false, start: 10, reach: 0.05 }, days: 60 };
}

export function runRumor(s) {
  const rules = (t, y, dy, t0) => {
    const [X, Y, Z, K] = y;
    const N = X + Y + Z + K;
    const toldNew = (s.talks * Y * X) / N;
    const toldOld = (s.talks * Y * (N - X)) / N;
    const believers = s.believe * toldNew;
    const doubters = (1 - s.believe) * toldNew;
    const stopped = s.stop * toldOld;
    const bored = s.forget.on ? Y / s.forget.days : 0;
    const now = s.debunk.on && t0 >= s.debunk.start - 1e-9;
    const sawX = now ? s.debunk.reach * X : 0;
    const sawY = now ? s.debunk.reach * Y : 0;
    dy[0] = -toldNew - sawX;
    dy[1] = believers - stopped - bored - sawY;
    dy[2] = doubters + stopped + bored + sawY;
    dy[3] = sawX;
    dy[4] = believers;
    dy[5] = toldNew;
  };
  return integrate(rules, [s.N - s.Y0, s.Y0, 0, 0, s.Y0, s.Y0], ['X', 'Y', 'Z', 'K', 'believed', 'heard'], { days: s.days, dt: 0.01 });
}

export function summarizeRumor(r, s) {
  const last = r.time.length - 1;
  const peak = whichMax(r.Y);
  let over = null;
  for (let i = peak + 1; i <= last; i++) {
    if (r.Y[i] < 1) {
      over = Math.round(r.time[i]);
      break;
    }
  }
  const never = r.X[last] + r.K[last];
  return {
    believed: r.believed[last],
    believed_pct: Math.round((r.believed[last] / s.N) * 1000) / 10,
    never,
    never_pct: Math.round((never / s.N) * 1000) / 10,
    debunked: r.K[last],
    peak_day: Math.round(r.time[peak]),
    peak_spread: r.Y[peak],
    over_day: over,
    unfinished: r.Y[last] >= 1,
  };
}

// 经典的答案: 最后没听过的比例 x 满足 ln x + 2(1 − x) = 0 (x ≠ 1 的那个解), 大约 0.2032
export function classicNever() {
  let lo = 0.01;
  let hi = 0.9;
  const f = (x) => Math.log(x) + 2 * (1 - x);
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (f(lo) * f(mid) <= 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}
