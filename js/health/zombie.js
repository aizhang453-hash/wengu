// 公共卫生 › 僵尸: 照 2009 年 Munz 等的论文《When Zombies Attack!》的想法 (R 版的 zombie.R)。
//   S 人  I 被咬了 (还没变)  Z 僵尸  R 被消灭的僵尸 (会复活时过一阵子又站起来)
// 每只僵尸每天碰到 meet 个人: 人有 win 的机会打赢 (僵尸被消灭), 打输了被咬。
import { integrate, whichMax } from './ode.js';

export function zombieDefaults() {
  return {
    N: 10000, Z0: 1, meet: 1, win: 0.4, latent: 1,
    rise: { on: false, days: 10 },
    cure: { on: false, start: 10, rate: 0.05 },
    strike: { on: false, start: 10, every: 5, kill: 0.5 },
    days: 120,
  };
}

export function runZombie(s) {
  const rules = (t, y, dy, t0) => {
    const [S, I, Z, R] = y;
    const alive = S + I + Z;
    const meets = (s.meet * Z * S) / Math.max(alive, 1e-9);
    const bitten = (1 - s.win) * meets;
    const killed = s.win * meets;
    const turned = s.latent > 0 ? I / s.latent : bitten;
    const risen = s.rise.on ? R / s.rise.days : 0;
    const cured = s.cure.on && t0 >= s.cure.start - 1e-9 ? s.cure.rate * Z : 0;
    dy[0] = -bitten + cured;
    dy[1] = s.latent > 0 ? bitten - turned : 0;
    dy[2] = turned - killed + risen - cured;
    dy[3] = killed - risen;
    dy[4] = bitten;
    dy[5] = killed;
    dy[6] = cured;
  };
  // 集中消灭: 从第 start 天起每隔 every 天, 一下子消灭 kill 这么多的僵尸
  const st = s.strike;
  const event = st.on
    ? (t, y) => {
        if (t < st.start - 1e-9) return;
        const k = (t - st.start) / st.every;
        if (Math.abs(k - Math.round(k)) > 1e-6) return;
        const gone = st.kill * y[2];
        y[2] -= gone;
        y[3] += gone;
        y[5] += gone;
      }
    : null;
  return integrate(rules, [s.N - s.Z0, 0, s.Z0, 0, 0, 0, 0], ['S', 'I', 'Z', 'R', 'bitten', 'killed', 'cured'], { days: s.days, dt: 0.01, event });
}

export function summarizeZombie(r, s) {
  const last = r.time.length - 1;
  const S = r.S[last];
  const threat = r.Z[last] + r.I[last];
  const peak = whichMax(r.Z);
  return {
    S_end: S,
    S_pct: Math.round((S / s.N) * 1000) / 10,
    bitten: r.bitten[last],
    Z_peak: r.Z[peak],
    Z_day: Math.round(r.time[peak]),
    Z_end: r.Z[last],
    outcome: threat < 1 ? 'humans' : S < 1 ? 'zombies' : 'undecided',
  };
}

// 集中消灭的那几天 (画图用)
export function strikeDays(s) {
  const st = s.strike;
  if (!st.on) return [];
  const out = [];
  for (let t = st.start; t <= s.days + 1e-9; t += st.every) out.push(t);
  return out;
}

// 核对用: 不复活、什么都不做、人打赢的机会 w 超过一半时, 最后一共被咬的人
export const bittenFormula = (Z0, w) => (Z0 * (1 - w)) / (2 * w - 1);
