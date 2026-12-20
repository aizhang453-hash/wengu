// 公共卫生: 小模型共用的「一小步一小步往前推」(四阶龙格-库塔法)。
// rules(t, y, dy, t0): 写出此时此刻每一类每天变多快 (写进 dy); t0 是这一小步开始的时候
//   (「从第几天开始」这种一下子变的规则用 t0 判断: 那一天正好在两小步中间, 不会有半步算错)
// names: 每一类的名字 (跟 y 的顺序一样)
// days 算几天, dt 每一小步几天, every 每几天记一次
// event(t, y): 可以不写。每记完一行以后调用 (改 y 里的数); 跟 R 的 deSolve 一样, 那一行记的是改之前的
// 交回 { time: [...], 名字: Float64Array, ... }
export function integrate(rules, y0, names, { days, dt = 0.01, every = 0.1, event = null }) {
  const n = y0.length;
  const y = Float64Array.from(y0);
  const k1 = new Float64Array(n);
  const k2 = new Float64Array(n);
  const k3 = new Float64Array(n);
  const k4 = new Float64Array(n);
  const tmp = new Float64Array(n);
  const sub = Math.round(every / dt);
  const rows = Math.round(days / every) + 1;
  const out = { time: new Float64Array(rows) };
  for (const name of names) out[name] = new Float64Array(rows);
  const record = (r, t) => {
    out.time[r] = t;
    for (let i = 0; i < n; i++) out[names[i]][r] = y[i];
  };
  let step = 0;
  record(0, 0);
  event?.(0, y);
  for (let r = 1; r < rows; r++) {
    for (let k = 0; k < sub; k++, step++) {
      const t = step * dt;
      rules(t, y, k1, t);
      for (let i = 0; i < n; i++) tmp[i] = y[i] + (dt / 2) * k1[i];
      rules(t + dt / 2, tmp, k2, t);
      for (let i = 0; i < n; i++) tmp[i] = y[i] + (dt / 2) * k2[i];
      rules(t + dt / 2, tmp, k3, t);
      for (let i = 0; i < n; i++) tmp[i] = y[i] + dt * k3[i];
      rules(t + dt, tmp, k4, t);
      for (let i = 0; i < n; i++) y[i] += (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    }
    const t = Math.round(r * every * 1e6) / 1e6;
    record(r, t);
    event?.(t, y);
  }
  return out;
}

// 每个整天那一行 (画图、每天新增用)
export function wholeDays(out, name) {
  const per = Math.round(1 / (out.time[1] - out.time[0]));
  const v = [];
  for (let r = 0; r < out.time.length; r += per) v.push(out[name][r]);
  return v;
}

// 每天新增: 累计的数今天减昨天 (从第 1 天起)
export function dailyNew(out, name) {
  const v = wholeDays(out, name);
  return v.slice(1).map((x, i) => x - v[i]);
}

export const whichMax = (a) => {
  let best = 0;
  for (let i = 1; i < a.length; i++) if (a[i] > a[best]) best = i;
  return best;
};

// 找最小值 (Nelder–Mead, 照 R 的 optim 写的: 反射 1、收缩 0.5、扩张 2, 第一个单纯形每个方向挪 0.1 × 最大的那个数)
// f(x) 交回一个数; 交回 { par, value, count }
export function nelderMead(f, start, { reltol = 1e-10, maxit = 2000 } = {}) {
  const n = start.length;
  const big = 1e35;
  const val = (x) => {
    const v = f(x);
    return Number.isFinite(v) ? v : big;
  };
  // P[j] 是第 j 个顶点 (n 个数 + 最后一个是函数值)
  const P = [];
  let count = 0;
  const f0 = val(start);
  count++;
  const convtol = reltol * (Math.abs(f0) + reltol);
  P.push([...start, f0]);
  let step = 0;
  for (const x of start) step = Math.max(step, 0.1 * Math.abs(x));
  if (step === 0) step = 0.1;
  let size = 0;
  for (let j = 1; j <= n; j++) {
    const v = [...start, 0];
    let tryStep = step;
    while (v[j - 1] === start[j - 1]) {
      v[j - 1] = start[j - 1] + tryStep;
      tryStep *= 10;
    }
    size += tryStep;
    P.push(v);
  }
  let oldSize = size;
  let L = 0;
  let calcVert = true;
  for (;;) {
    if (calcVert) {
      for (let j = 0; j <= n; j++) {
        if (j === L) continue;
        P[j][n] = val(P[j].slice(0, n));
        count++;
      }
      calcVert = false;
    }
    let VL = P[L][n];
    let VH = VL;
    let H = L;
    for (let j = 0; j <= n; j++) {
      if (j === L) continue;
      const v = P[j][n];
      if (v < VL) {
        L = j;
        VL = v;
      }
      if (v > VH) {
        H = j;
        VH = v;
      }
    }
    if (VH <= VL + convtol) break;
    // 除了最高点以外的中心
    const C = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      let t = -P[H][i];
      for (let j = 0; j <= n; j++) t += P[j][i];
      C[i] = t / n;
    }
    const R = C.map((c, i) => 2 * c - P[H][i]);
    const VR = val(R);
    count++;
    if (VR < VL) {
      const E = R.map((r, i) => 2 * r - C[i]);
      const VE = val(E);
      count++;
      P[H] = VE < VR ? [...E, VE] : [...R, VR];
    } else {
      if (VR < VH) {
        P[H] = [...R, VR];
      }
      const Q = P[H].slice(0, n).map((x, i) => 0.5 * x + 0.5 * C[i]);
      const VQ = val(Q);
      count++;
      if (VQ < P[H][n]) {
        P[H] = [...Q, VQ];
      } else if (VR >= VH) {
        // 缩小: 所有点往最低点靠一半
        calcVert = true;
        size = 0;
        for (let j = 0; j <= n; j++) {
          if (j === L) continue;
          for (let i = 0; i < n; i++) {
            P[j][i] = 0.5 * (P[j][i] - P[L][i]) + P[L][i];
            size += Math.abs(P[j][i] - P[L][i]);
          }
        }
        if (size < oldSize) oldSize = size;
        else break;
      }
    }
    if (count > maxit) break;
  }
  return { par: P[L].slice(0, n), value: P[L][n], count };
}
