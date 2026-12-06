// SAT 题库 (v1.88, sat.js): AI 照题库 PDF 写的 JSON 认成题 (编号、科目、分类、技能、难度), 同一个 Question ID 不再加;
// 存档、同步、合并不丢 sat; 题目集页不列 SAT 的; 新题头一回做对算掌握; 一轮挑哪些题; 按技能数。
// 这里的题都是自己编的 (不放官方的题)。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newMistake, cleanMistake, cleanQid, mergeMistake, firstReview, SAT_QSET } from '../js/mistakes.js';
import { parseSatImport, satPrompt, findSkill, findDomain, skillName, catalog, domainsOf, satPick, satSort, skillKey, domainKey, SAT_PREFIX } from '../js/sat.js';
import { cleanRun, cleanSatRun, mergeSatRun, runLeft, resumeAt } from '../js/satrun.js';
import { Store, cleanData, DATA_VER } from '../js/store.js';
import { mergeData } from '../js/merge.js';
import { reviewScope } from '../js/views/mistakereview.js';

function memoryStorage() {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
}

const NOW = 1_800_000_000_000;

// AI 照格式回的 (前后有话, ```json 包着)
const reply = (questions) => `好的，下面是 JSON：\n\n\`\`\`json\n${JSON.stringify({ wengu: 'wengu-sat', questions }, null, 2)}\n\`\`\`\n\n有问题再告诉我。`;
const rwQ = (id, extra = {}) => ({
  id,
  test: 'Reading and Writing',
  domain: 'Standard English Conventions',
  skill: 'Boundaries',
  difficulty: 'Easy',
  type: 'choice',
  passage: `The small library in our town ______ opens at nine every morning. (${id})`,
  question: 'Which choice completes the text so that it conforms to the conventions of Standard English?',
  options: ['usually', 'usually,', 'usually;', 'usually:'],
  answer: 'A',
  note: '主语后面直接接动词，中间不加标点。',
  ...extra,
});
const mathQ = (id, extra = {}) => ({ id, test: 'Math', domain: 'Algebra', skill: 'Linear functions', difficulty: 'Hard', type: 'input', passage: '', question: `If 4x = 3, what is x? (${id})`, options: [], answer: '3/4, .75', note: '两边除以 4。', ...extra });

test('Question ID: 小写, 只留字母数字, 前面的「Question ID:」去掉; 不像的不要', () => {
  assert.equal(cleanQid('9f8e7d6c'), '9f8e7d6c');
  assert.equal(cleanQid('Question ID: 9F8E7D6C'), '9f8e7d6c');
  assert.equal(cleanQid(' id：0a1b-2c3d '), '0a1b2c3d');
  assert.equal(cleanQid('Question ID'), '', '提示词里的占位字');
  assert.equal(cleanQid('ab'), '');
  assert.equal(cleanQid(undefined), '');
});

test('认技能、分类: 英文名大小写随便, 中文叫法也认; 阅读的 Inferences 和数学的 Inference from sample… 分得开', () => {
  assert.equal(findSkill('boundaries')?.en, 'Boundaries');
  assert.equal(findSkill('Form, Structure, and Sense')?.zh, '词形和句子结构');
  assert.equal(findSkill('词汇')?.en, 'Words in Context');
  assert.equal(findSkill('Inferences')?.en, 'Inferences');
  assert.equal(findSkill('Inference from sample statistics and margin of error', 'math')?.en, 'Inference from sample statistics and margin of error');
  assert.equal(findSkill('Inference from sample statistics and margin of error')?.en, 'Inference from sample statistics and margin of error', '不知道科目也认得出');
  assert.equal(findSkill('Linear equations in one variable')?.en, 'Linear equations in one variable');
  assert.equal(findSkill('Nonlinear equations in one variable and systems of equations in two variables')?.en, 'Nonlinear equations in one variable and systems of equations in two variables', 'nonlinear 不算 linear');
  assert.equal(findSkill('Command of Evidence: Quantitative')?.en, 'Command of Evidence');
  assert.equal(findSkill('Some new skill'), null);
  assert.equal(findDomain('Problem-Solving and Data Analysis')?.zh, '解题和数据分析');
  assert.equal(findDomain('algebra')?.test, 'math');
  assert.equal(skillName({ skill: 'Some new skill' }), 'Some new skill', '不认得的照原样');
  assert.equal(skillName({ skill: 'Transitions', test: 'rw' }), '过渡词');
});

test('导入: AI 照题库 PDF 写的认成题 —— id 是 sat_ + Question ID, 科目、分类、技能、难度、答案、解析都在', () => {
  const items = parseSatImport(reply([rwQ('0A1B2C3D'), mathQ('9f8e7d6c')]));
  assert.equal(items.length, 2);
  const [rw, math] = items.map((x) => x.mistake);
  assert.equal(rw.id, `${SAT_PREFIX}0a1b2c3d`);
  assert.equal(rw.set, SAT_QSET);
  assert.deepEqual(rw.sat, { id: '0a1b2c3d', test: 'rw', domain: 'Standard English Conventions', skill: 'Boundaries', diff: 'easy' });
  assert.equal(rw.type, 'choice');
  assert.equal(rw.correct, 0);
  assert.equal(rw.mine, -1, '题库的题都还没做过');
  assert.match(rw.passage, /small library/);
  assert.equal(rw.note, '主语后面直接接动词，中间不加标点。');
  assert.equal(rw.kind, '语法·标点', '题型也按技能填上 (挪到题目集也分得对)');
  assert.deepEqual(math.sat, { id: '9f8e7d6c', test: 'math', domain: 'Algebra', skill: 'Linear functions', diff: 'hard' });
  assert.equal(math.type, 'input');
  assert.equal(math.answer, '3/4, .75');
  assert.ok(items.every((x) => x.problem === '' && x.dup === ''));
});

test('导入: AI 写得不太规矩也认 —— 字段名换说法、科目没写按技能猜、难度写中文、选项带 A.', () => {
  const raw = { questionId: 'Question ID: 1234ABCD', skill: 'Words in Context', 难度: '中等', passage: 'Text about a river.', question: 'Which choice completes the text with the most logical and precise word or phrase?', options: ['A. quick', 'B. slow', 'C. wide', 'D. deep'], correctAnswer: 'C', explanation: '看上下文。' };
  const [x] = parseSatImport(JSON.stringify([raw]));
  assert.equal(x.mistake.id, 'sat_1234abcd');
  assert.equal(x.mistake.sat.test, 'rw', '技能是阅读写作的');
  assert.equal(x.mistake.sat.domain, 'Craft and Structure');
  assert.equal(x.mistake.sat.diff, 'medium');
  assert.deepEqual(x.mistake.options, ['quick', 'slow', 'wide', 'deep']);
  assert.equal(x.mistake.correct, 2);
});

test('导入: 同一个 Question ID 不再加 —— 题库里已经有的、这次粘贴里重复的; 没有编号的按题目比', () => {
  const store = new Store(memoryStorage());
  const first = parseSatImport(reply([rwQ('aaaa1111'), rwQ('bbbb2222')]));
  assert.equal(store.addSatQuestions(first.map((x) => x.mistake), NOW), 2);
  // 再导一次 (AI 抄得不一样也一样认: 看编号): 两道都有了, 第三道新的; 这次粘贴里又写了一遍的也跳过
  const again = parseSatImport(reply([rwQ('AAAA1111', { passage: '抄得不太一样的文章' }), rwQ('bbbb2222'), rwQ('cccc3333'), rwQ('cccc3333')]), store.satQuestions());
  assert.deepEqual(
    again.map((x) => x.dup),
    ['have', 'have', '', 'again'],
  );
  assert.equal(store.addSatQuestions(again.filter((x) => !x.dup).map((x) => x.mistake), NOW), 1);
  assert.equal(store.satQuestions().length, 3);
  // addSatQuestions 自己也不重复加
  assert.equal(store.addSatQuestions(first.map((x) => x.mistake), NOW), 0);
  // 没有编号的: 按题目一样不一样
  const noId = parseSatImport(reply([rwQ('', { passage: 'A passage with no id.' })]));
  assert.match(noId[0].mistake.id, /^(?!sat_)/, '没编号的随便起 id');
  store.addSatQuestions([noId[0].mistake], NOW);
  assert.equal(parseSatImport(reply([rwQ('', { passage: 'A passage with no id.' })]), store.satQuestions())[0].dup, 'have');
});

test('导入: 少了答案的写着还差什么; 粘贴的是提示词、备份、不是 JSON 的说怎么办', () => {
  const [x] = parseSatImport(reply([rwQ('dddd4444', { answer: '' })]));
  assert.equal(x.problem, '请标出正确答案');
  assert.throws(() => parseSatImport(satPrompt()), /提示词/);
  assert.throws(() => parseSatImport('{"app":"wengu","sets":[]}'), /备份/);
  assert.throws(() => parseSatImport('随便说的话'), /没有找到题目/);
  assert.throws(() => parseSatImport(''), /请粘贴/);
});

test('提示词: 要 Question ID、科目、难度; 解析用自己的话写, 不照抄不翻译官方的 Rationale; 写不完分几次', () => {
  const p = satPrompt();
  for (const s of ['Question ID', 'difficulty', 'Correct Answer', '不要照抄', 'Rationale', '继续', '(见图)']) assert.ok(p.includes(s), s);
});

test('存档: sat 存得住、读得回; SAT 题都放进 SAT 题目集; 不是 SAT 的题不存 sat 这个字段', () => {
  const m = cleanMistake({ ...newMistake('sat_0a1b2c3d'), set: '别的', question: 'q', options: ['a', 'b'], correct: 0, sat: { id: '0A1B2C3D', test: 'rw', skill: 'Boundaries', diff: 'easy', extra: 1 } });
  assert.equal(m.set, SAT_QSET);
  assert.deepEqual(m.sat, { id: '0a1b2c3d', test: 'rw', domain: '', skill: 'Boundaries', diff: 'easy' });
  assert.equal(cleanMistake({ ...newMistake('x'), sat: 'oops' }).sat, null);
  const storage = memoryStorage();
  const store = new Store(storage);
  store.putMistake({ ...newMistake('plain'), question: '普通的题', options: ['a', 'b'], correct: 0 }, NOW);
  store.addSatQuestions([m], NOW);
  store.flush();
  const saved = JSON.parse(storage.getItem('wengu:v1'));
  assert.equal(saved.mistakes.find((x) => x.id === 'plain').sat, undefined);
  assert.equal(saved.mistakes.find((x) => x.id === 'sat_0a1b2c3d').sat.skill, 'Boundaries');
  const back = new Store(storage);
  assert.deepEqual(back.getMistake('sat_0a1b2c3d').sat, m.sat);
  assert.ok(DATA_VER >= 3, '题多了 sat, 存档版本要加一');
  assert.ok(DATA_VER >= 4, '多了 satRun (v1.89.1), 存档版本要加一');
});

test('题目集页不列 SAT 的: allQsets 没有 SAT 题目集, qsetMistakes 没有 SAT 题; 重做错题也不带 SAT 的', () => {
  const store = new Store(memoryStorage());
  store.putMistake({ ...newMistake('plain'), question: '普通的题', options: ['a', 'b'], correct: 0, review: { ...firstReview(NOW), due: 1 } }, NOW);
  store.addSatQuestions(parseSatImport(reply([rwQ('aaaa1111'), mathQ('bbbb2222')])).map((x) => x.mistake), NOW);
  assert.ok(store.getQset(SAT_QSET), 'SAT 题目集是有的');
  assert.equal(store.getQset(SAT_QSET).title, 'SAT');
  assert.ok(!store.allQsets().some((q) => q.id === SAT_QSET));
  assert.deepEqual(
    store.qsetMistakes().map((m) => m.id),
    ['plain'],
  );
  assert.equal(store.satQuestions().length, 2);
  assert.ok(reviewScope(store, null).list.every((m) => !m.sat));
  assert.ok(reviewScope(store, 'all').list.every((m) => !m.sat));
  assert.equal(reviewScope(store, 'sat_aaaa1111').list.length, 0, 'SAT 的题在 SAT 页做 (#/sat/q/<题>)');
});

test('题目集没了 (别的设备删了、旧版本同步来的) 的 SAT 题: 放回 SAT 题目集, 不按题型分到别处', () => {
  const sat = { ...newMistake('sat_aaaa1111', NOW), question: 'q', options: ['a', 'b'], correct: 0, sat: { id: 'aaaa1111', test: 'rw', skill: 'Boundaries' } };
  const data = cleanData({ version: 1, sets: [], qsets: [], mistakes: [sat] });
  assert.equal(data.mistakes[0].set, SAT_QSET);
  assert.deepEqual(
    data.qsets.map((q) => [q.id, q.title]),
    [[SAT_QSET, 'SAT']],
  );
});

test('同步: 还没更新的旧版本存过 (丢了 sat) 也不丢; 同一个 Question ID 两台设备各导一次, 合成一道', () => {
  const sat = { id: 'aaaa1111', test: 'rw', domain: '', skill: 'Boundaries', diff: 'easy' };
  const a = { ...newMistake('sat_aaaa1111', NOW), question: 'q', options: ['a', 'b'], correct: 0, sat, updatedAt: NOW };
  const stripped = { ...a, sat: null, set: 'auto_x', question: 'q 改过', updatedAt: NOW + 5, review: { ...firstReview(NOW, true), at: NOW + 5, right: 1, streak: 1, due: NOW + 9e8 } };
  const merged = cleanMistake(mergeMistake(a, stripped));
  assert.deepEqual(merged.sat, sat);
  assert.equal(merged.set, SAT_QSET);
  assert.equal(merged.question, 'q 改过', '题目听后改的');
  assert.equal(merged.review, null, '旧版本排的复习不要');
  // 两台设备各导了同一道 (id 一样): 合成一道
  const local = { version: 1, sets: [], qsets: [], mistakes: [a] };
  const remote = { version: 1, sets: [], qsets: [], mistakes: [{ ...a, createdAt: NOW + 100, updatedAt: NOW + 100 }] };
  assert.equal(cleanData(mergeData(cleanData(local), cleanData(remote))).mistakes.length, 1);
});

test('做题不排复习: SAT 题没有遗忘曲线, 做了只记今天学过 (连续天数), 题本身不改', () => {
  const store = new Store(memoryStorage());
  store.addSatQuestions(parseSatImport(reply([rwQ('aaaa1111')])).map((x) => x.mistake), NOW);
  const m = store.getMistake('sat_aaaa1111');
  assert.equal(m.review, null);
  assert.equal(cleanMistake({ ...m, review: firstReview(NOW) }).review, null, '同步来的复习记录也不要');
  assert.equal(store.recordMistake('sat_aaaa1111', true, NOW), null);
  assert.equal(store.getMistake('sat_aaaa1111').review, null);
  const before = store.getMistake('sat_aaaa1111').updatedAt;
  store.recordSatAnswer(NOW + 1000);
  assert.ok(Object.values(store.data.activity).some((v) => v > 0), '今天算学过');
  assert.equal(store.getMistake('sat_aaaa1111').updatedAt, before);
});

test('选题: 照官方的分类和技能列 (阅读写作 4 类、数学 4 类); 认不出的分类、技能也列上', () => {
  assert.deepEqual(
    domainsOf('rw').map((d) => d.zh),
    ['信息和观点', '技巧和结构', '观点表达', '标准英语规范'],
  );
  assert.equal(domainsOf('math').length, 4);
  assert.equal(catalog('rw').flatMap((g) => g.skills).length + catalog('math').flatMap((g) => g.skills).length, 29);
  const conv = catalog('rw', [], ['Standard English Conventions']);
  assert.deepEqual(
    conv.map((g) => [g.zh, g.skills.map((k) => k.zh)]),
    [['标准英语规范', ['标点断句', '词形和句子结构']]],
    '只列勾了的分类里的技能',
  );
  // 认不出的技能: 放在它的分类里; 认不出的分类: 自己一类
  const odd = parseSatImport(reply([rwQ('aaaa0003', { skill: 'Made-up skill' })]))[0].mistake;
  assert.equal(skillKey(odd.sat), 'Made-up skill');
  assert.equal(domainKey(odd.sat), 'Standard English Conventions');
  assert.deepEqual(catalog('rw', [odd], ['Standard English Conventions'])[0].skills.at(-1), { key: 'Made-up skill', zh: 'Made-up skill' });
  const odder = parseSatImport(reply([rwQ('aaaa0004', { skill: 'Made-up skill', domain: 'Made-up domain' })]))[0].mistake;
  assert.deepEqual(domainsOf('rw', [odder]).at(-1), { key: 'Made-up domain', zh: 'Made-up domain' });
  assert.equal(domainsOf('math', [odder]).length, 4, '阅读的不放进数学');
  // 没写分类的看技能; 技能大小写不一样也是同一个
  assert.equal(domainKey({ test: 'math', skill: 'Linear functions' }), 'Algebra');
  assert.equal(skillKey({ test: 'rw', skill: 'boundaries' }), 'Boundaries');
});

test('题目表: 科目和勾的分类里的; 难度、技能没勾就不筛; 能按难度、分类、技能排', () => {
  const list = [
    rwQ('aaaa0001'),
    rwQ('aaaa0002', { skill: 'Words in Context', domain: 'Craft and Structure', difficulty: 'Hard' }),
    rwQ('aaaa0003', { difficulty: '' }),
    rwQ('aaaa0004', { skill: 'Form, Structure, and Sense', difficulty: 'Medium' }),
    mathQ('bbbb0001'),
    mathQ('bbbb0002', { difficulty: 'Medium' }),
  ].map((q) => parseSatImport(reply([q]))[0].mistake);
  const ids = (sel, sort) => satSort(satPick(list, sel), sort).map((m) => m.id.slice(SAT_PREFIX.length));
  const rw = { test: 'rw', domains: ['Standard English Conventions', 'Craft and Structure'] };
  assert.deepEqual(ids(rw), ['aaaa0001', 'aaaa0002', 'aaaa0003', 'aaaa0004']);
  assert.deepEqual(ids({ ...rw, domains: ['Craft and Structure'] }), ['aaaa0002']);
  assert.deepEqual(ids({ test: 'rw', domains: [] }), [], '一个分类都没勾就没有');
  assert.deepEqual(ids({ test: 'math', domains: ['Algebra'] }), ['bbbb0001', 'bbbb0002']);
  assert.deepEqual(ids({ ...rw, diffs: ['easy'] }), ['aaaa0001'], '筛难度时没写难度的不要');
  assert.deepEqual(ids({ ...rw, diffs: ['easy', 'hard'] }), ['aaaa0001', 'aaaa0002']);
  assert.deepEqual(ids({ ...rw, skills: ['Boundaries'] }), ['aaaa0001', 'aaaa0003']);
  assert.deepEqual(ids({ ...rw, skills: ['Boundaries'], diffs: ['easy'] }), ['aaaa0001']);
  assert.deepEqual(ids({}), [], '没选科目就没有');
  // 排序: 一样的照原来的次序; 没写难度的排最后
  assert.deepEqual(ids(rw, { key: 'diff', dir: 1 }), ['aaaa0001', 'aaaa0004', 'aaaa0002', 'aaaa0003']);
  assert.deepEqual(ids(rw, { key: 'diff', dir: -1 }), ['aaaa0003', 'aaaa0002', 'aaaa0004', 'aaaa0001']);
  assert.deepEqual(ids(rw, { key: 'domain', dir: 1 }), ['aaaa0002', 'aaaa0001', 'aaaa0003', 'aaaa0004'], '官方的次序: 技巧和结构在标准英语规范前面');
  assert.deepEqual(ids(rw, { key: 'skill', dir: 1 }), ['aaaa0002', 'aaaa0001', 'aaaa0003', 'aaaa0004']);
  assert.deepEqual(ids(rw, { key: 'oops', dir: 1 }), ['aaaa0001', 'aaaa0002', 'aaaa0003', 'aaaa0004']);
});

test('继续做题 (v1.89.1): 一组题记着做到哪、选过什么; 删了的题去掉; 从停的那道接着做, 做过的跳过, 后面做完了回头找跳过的', () => {
  const ids = ['q1', 'q2', 'q3', 'q4'];
  const run = cleanRun({ ids: [...ids, 'q2', 7, 'gone'], at: 'q2', answers: { q1: { given: 0, correct: true }, q2: { given: '3/4', correct: false }, q3: { given: null }, gone: { given: 1, correct: true } } }, (id) => id !== 'gone');
  assert.deepEqual(run.ids, ids); // 重复的、不是字的、删了的去掉
  assert.deepEqual(run.answers, { q1: { given: 0, correct: true }, q2: { given: '3/4', correct: false } });
  assert.equal(runLeft(run), 2);
  assert.equal(resumeAt(run), 'q3'); // 停在 q2, 做过了: 往后找
  assert.equal(resumeAt({ ...run, at: 'q4' }), 'q4');
  assert.equal(resumeAt({ ...run, at: 'q4', answers: { ...run.answers, q4: { given: 1, correct: true } } }), 'q3'); // 后面做完了, 回头找跳过的
  const done = { ...run, answers: Object.fromEntries(ids.map((id) => [id, { given: 0, correct: true }])) };
  assert.equal(runLeft(done), 0);
  assert.equal(resumeAt(done), null); // 都做完了: 不出「继续做题」
  // 停的那道不在了: 从第一道算
  assert.equal(cleanRun({ ids, at: 'gone', answers: {} }).at, 'q1');
  // 坏了的、没有的
  assert.deepEqual(cleanRun(null), { rid: '', ids: [], at: null, answers: {}, t: 0 });
  assert.equal(cleanSatRun({ ids: [] }), null);
  assert.equal(cleanSatRun('坏了'), null);
  assert.equal(resumeAt(cleanRun('坏了')), null);
});

test('继续做题跟着同步: 同一组两台设备各做了几道, 合起来都在; 另一台换了一组, 听后换的; 旧版本没有 satRun 的不冲掉', () => {
  const ids = ['sat_aaaa1111', 'sat_bbbb2222', 'sat_cccc3333'];
  const ipad = { rid: 'r1', ids, at: 'sat_aaaa1111', answers: { sat_aaaa1111: { given: 0, correct: true } }, t: NOW };
  const phone = { rid: 'r1', ids, at: 'sat_bbbb2222', answers: { sat_bbbb2222: { given: 2, correct: false } }, t: NOW + 10 };
  const m = mergeSatRun(ipad, phone);
  assert.deepEqual(Object.keys(m.answers).sort(), ['sat_aaaa1111', 'sat_bbbb2222']);
  assert.equal(m.at, 'sat_bbbb2222', '停在哪道听后改的');
  assert.deepEqual(mergeSatRun(phone, ipad), m, '两边换过来合也一样');
  // 另一台点了「开始刷题」换了一组: 听后换的
  const other = { rid: 'r2', ids: ['sat_cccc3333'], at: 'sat_cccc3333', answers: {}, t: NOW + 20 };
  assert.equal(mergeSatRun(m, other).rid, 'r2');
  assert.equal(mergeSatRun(other, m).rid, 'r2');
  assert.equal(mergeSatRun(null, ipad), ipad);
  assert.equal(mergeSatRun(ipad, null), ipad);
  // 整份存档合: 旧版本 (v1.89 以前) 同步来的没有 satRun, 照留着
  const local = cleanData({ version: 1, sets: [], satRun: ipad });
  assert.deepEqual(cleanData(mergeData(local, cleanData({ version: 1, sets: [] }))).satRun, ipad);
  assert.deepEqual(cleanData(mergeData(cleanData({ version: 1, sets: [] }), local)).satRun, ipad);
  assert.equal(cleanData(mergeData(local, cleanData({ version: 1, sets: [], satRun: phone }))).satRun.at, 'sat_bbbb2222');
});

test('继续做题存在存档里: 开始一组起新编号, 关了再开还在; 删了的题拿出来时去掉, 题都删了就没有', () => {
  const storage = memoryStorage();
  const store = new Store(storage);
  store.addSatQuestions(parseSatImport(reply([rwQ('aaaa1111'), rwQ('bbbb2222'), rwQ('cccc3333')])).map((x) => x.mistake), NOW);
  assert.equal(store.satRun(), null);
  const ids = ['sat_aaaa1111', 'sat_bbbb2222', 'sat_cccc3333'];
  const first = store.setSatRun({ ids, at: ids[0], answers: {} }, { fresh: true, now: NOW });
  assert.ok(first.rid);
  const run = store.satRun();
  run.answers[ids[0]] = { given: 0, correct: true };
  run.at = ids[1];
  store.setSatRun(run, { now: NOW + 5 });
  store.flush();
  const back = new Store(storage);
  assert.equal(back.satRun().rid, first.rid, '同一组, 编号不变');
  assert.equal(back.satRun().at, ids[1]);
  assert.equal(runLeft(back.satRun()), 2);
  assert.ok(back.satRun().t >= NOW + 5);
  assert.equal(JSON.parse(storage.getItem('wengu:v1')).satRun.ids.length, 3);
  // 再开始一组: 新编号
  assert.notEqual(back.setSatRun({ ids: [ids[2]], at: ids[2], answers: {} }, { fresh: true, now: NOW + 9 }).rid, first.rid);
  // 删了的题去掉
  back.setSatRun({ ids, at: ids[1], answers: {} }, { fresh: true, now: NOW + 10 });
  back.deleteMistakes([ids[1]]);
  assert.deepEqual(back.satRun().ids, [ids[0], ids[2]]);
  assert.equal(back.satRun().at, ids[0]);
  back.deleteMistakes([ids[0], ids[2]]);
  assert.equal(back.satRun(), null);
});
