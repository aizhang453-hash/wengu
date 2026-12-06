// SAT 正在做的一组题 (v1.89.1, 用户要的「继续做题」: 没刷完就退出, 下次接着做; 用户接着说进度也要同步)。
// 存在存档的 satRun 里, 跟着同步; 没有是 null。页面在 views/sat.js, 存、拿在 store.js 的 satRun / setSatRun
// { rid 这一组的编号 (点「开始刷题」换一组就换一个), ids 这组题的次序, at 停在哪一道,
//   answers { 题 id: { given 选的 (第几个) 或填的, correct 对没对 } }, t 最后改的时间 }
// 不放别的东西 (不 import), store.js、merge.js 都用

// has: 题还在不在 (删了的去掉; 存档里不筛, 拿出来用时筛)
export function cleanRun(raw, has = () => true) {
  const ids = Array.isArray(raw?.ids) ? [...new Set(raw.ids.filter((x) => typeof x === 'string' && has(x)))] : [];
  const answers = {};
  for (const id of ids) {
    const a = raw.answers?.[id];
    if (a && (typeof a.given === 'number' || typeof a.given === 'string')) answers[id] = { given: a.given, correct: a.correct === true };
  }
  return {
    rid: typeof raw?.rid === 'string' ? raw.rid : '',
    ids,
    at: ids.includes(raw?.at) ? raw.at : (ids[0] ?? null),
    answers,
    t: Number.isFinite(raw?.t) ? raw.t : 0,
  };
}

// 存档里的: 没有题就是 null
export function cleanSatRun(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const run = cleanRun(raw);
  return run.ids.length ? run : null;
}

// 两台设备的合起来: 同一组 (rid 一样) 的, 两边做过的都留着 (同一道两边都做了, 听后改的那边), 停在哪道听后改的;
// 不是同一组: 后开始 / 后改的那组 (另一台设备点了「开始刷题」换了一组)
export function mergeSatRun(a, b) {
  if (!a) return b ?? null;
  if (!b) return a;
  const bNewer = b.t > a.t || (b.t === a.t && b.rid > a.rid);
  const [older, newer] = bNewer ? [a, b] : [b, a];
  if (older.rid !== newer.rid) return newer;
  return cleanSatRun({ ...newer, answers: { ...older.answers, ...newer.answers } });
}

// 还有几道没做
export const runLeft = (run) => run.ids.filter((id) => !run.answers[id]).length;

// 继续做题从哪一道开始: 停的那道没做就是它; 做了就往后找没做的, 后面都做了再从头找 (跳过的); 都做完了: null
export function resumeAt(run) {
  const n = run?.ids.length ?? 0;
  const from = Math.max(0, run?.ids.indexOf(run.at) ?? 0);
  for (let k = 0; k < n; k++) {
    const id = run.ids[(from + k) % n];
    if (!run.answers[id]) return id;
  }
  return null;
}
