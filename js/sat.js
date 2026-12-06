// SAT 题库 (v1.88, #/sat): 用户自己从 College Board 的题库 (SAT Suite Question Bank) 导出 PDF, 连同 satPrompt() 这段话发给自己的 AI,
// AI 照格式写成 JSON, 粘贴进来, 存进自己的题库 (只在自己的设备和私有的同步数据里)。
// 温故的网站和仓库里一道官方的题都不放, 也不去官方网站拿题 (College Board 的条款不许转载、抓取; 2026-12-05 跟用户说过,
// 自己导出给 AI 再存起来也只是个人学习用的灰色地带, 用户定了要做)。所以测试和提示词里的例子都是自己编的。
//
// 题就是题目集的题 (mistakes.js), 多一个 sat: { id 官方的 Question ID, test 'rw' 阅读写作 | 'math' 数学, domain 分类, skill 技能, diff 难度 }。
// 题的 id 是 'sat_' + Question ID: 同一道题导几次、在哪台设备上导都是同一个 id (导入时跳过, 同步时合成一道)。
// 答案照 PDF 上的 Correct Answer; 解析 (note) 是 AI 用自己的话写的中文, 不抄官方的 Rationale。
// 用户说题库不要遗忘曲线: 不排复习、不记对错。页面照官方的 Educator Question Bank (2026-12-05 打开看过): 选科目、勾分类 → 题目表 (按难度、技能筛) → 一道一道做 (views/sat.js)。

import { findJson, picker, clean } from './aitext.js';
import { toMistake, questionsIn, findSame, ImportError } from './mistakeimport.js';
import { mistakeProblem, cleanQid, SAT_QSET } from './mistakes.js';
import { newId } from './store.js';

export const SAT_FORMAT = 'wengu-sat';
export const SAT_PREFIX = 'sat_';
export const MAX_SAT_IMPORT = 300; // 一次最多认这么多道

export const TESTS = { rw: '阅读写作', math: '数学' };
export const DIFFS = { easy: '简单', medium: '中等', hard: '困难' };

// 官方的分类 (Domain) 和技能 (Skill), 照题库里的次序; zh 是我们的叫法
const DOMAINS = [
  { en: 'Information and Ideas', zh: '信息和观点', test: 'rw', re: /information and ideas/ },
  { en: 'Craft and Structure', zh: '技巧和结构', test: 'rw', re: /craft/ },
  { en: 'Expression of Ideas', zh: '观点表达', test: 'rw', re: /expression of ideas/ },
  { en: 'Standard English Conventions', zh: '标准英语规范', test: 'rw', re: /standard english|conventions/ },
  { en: 'Algebra', zh: '代数', test: 'math', re: /^algebra$/ },
  { en: 'Advanced Math', zh: '高级数学', test: 'math', re: /advanced math/ },
  { en: 'Problem-Solving and Data Analysis', zh: '解题和数据分析', test: 'math', re: /problem.?solving|data analysis/ },
  { en: 'Geometry and Trigonometry', zh: '几何和三角', test: 'math', re: /geometry|trigonometry/ },
];

// [英文名, 我们的叫法, 第几个分类, 认的说法]
const SKILLS = [
  ['Central Ideas and Details', '主旨和细节', 0, /central ideas?/],
  ['Inferences', '推理', 0, /^inferences?$/],
  ['Command of Evidence', '证据', 0, /command of evidence/],
  ['Words in Context', '词汇', 1, /words? in context/],
  ['Text Structure and Purpose', '结构和目的', 1, /text structure|structure and purpose/],
  ['Cross-Text Connections', '双篇对比', 1, /cross.?text/],
  ['Rhetorical Synthesis', '笔记整合', 2, /rhetorical synthesis/],
  ['Transitions', '过渡词', 2, /^transitions?$/],
  ['Boundaries', '标点断句', 3, /^boundar/],
  ['Form, Structure, and Sense', '词形和句子结构', 3, /form,? structure,? and sense/],
  ['Linear equations in one variable', '一元一次方程', 4, /\blinear equations? in one variable/],
  ['Linear functions', '一次函数', 4, /^linear functions?$/],
  ['Linear equations in two variables', '二元一次方程', 4, /\blinear equations? in two variables/],
  ['Systems of two linear equations in two variables', '二元一次方程组', 4, /systems? of (two )?linear/],
  ['Linear inequalities in one or two variables', '一次不等式', 4, /\blinear inequalit/],
  ['Nonlinear functions', '非线性函数', 5, /nonlinear functions?/],
  ['Nonlinear equations in one variable and systems of equations in two variables', '非线性方程和方程组', 5, /nonlinear equations?/],
  ['Equivalent expressions', '等价表达式', 5, /equivalent expressions?/],
  ['Ratios, rates, proportional relationships, and units', '比例、速率和单位', 6, /^ratios?\b|proportional relationships?/],
  ['Percentages', '百分数', 6, /^percent/],
  ['One-variable data: Distributions and measures of center and spread', '单变量数据', 6, /one.?variable data/],
  ['Two-variable data: Models and scatterplots', '双变量数据和散点图', 6, /two.?variable data|scatterplots?/],
  ['Probability and conditional probability', '概率', 6, /probability/],
  ['Inference from sample statistics and margin of error', '抽样和误差范围', 6, /sample statistics|margin of error/],
  ['Evaluating statistical claims: Observational studies and experiments', '评估统计结论', 6, /statistical claims|observational stud/],
  ['Area and volume', '面积和体积', 7, /area and volume/],
  ['Lines, angles, and triangles', '直线、角和三角形', 7, /lines,? angles/],
  ['Right triangles and trigonometry', '直角三角形和三角函数', 7, /right triangles?/],
  ['Circles', '圆', 7, /^circles?$/],
].map(([en, zh, d, re]) => ({ en, zh, domain: DOMAINS[d], re }));

const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[‐-―]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

// 认技能: 英文名 (大小写、空格随便)、我们的叫法都行; 知道科目的只在那科里找 (阅读的 Inferences 和数学的 Inference from sample… 分得开)
export function findSkill(text, test = '') {
  const s = norm(text);
  if (!s) return null;
  const pool = SKILLS.filter((k) => !test || k.domain.test === test);
  return pool.find((k) => norm(k.en) === s || k.zh === s) ?? pool.find((k) => k.re.test(s)) ?? null;
}

export function findDomain(text, test = '') {
  const s = norm(text);
  if (!s) return null;
  const pool = DOMAINS.filter((d) => !test || d.test === test);
  return pool.find((d) => norm(d.en) === s || d.zh === s) ?? pool.find((d) => d.re.test(s)) ?? null;
}

function testOf(text) {
  const s = norm(text);
  if (/math|数学/.test(s)) return 'math';
  if (/reading|writing|english|阅读|写作|^rw$|^r&w$/.test(s)) return 'rw';
  return '';
}

function diffOf(text) {
  const s = norm(text);
  if (/^(easy|e|简单|易)$/.test(s)) return 'easy';
  if (/^(medium|m|中等|中)$/.test(s)) return 'medium';
  if (/^(hard|h|困难|难)$/.test(s)) return 'hard';
  return '';
}

// 显示的名字: 认得的用我们的叫法, 不认得的照原样
export const skillName = (sat) => findSkill(sat?.skill, sat?.test)?.zh || sat?.skill || '其他';
export const domainName = (sat) => findDomain(sat?.domain, sat?.test)?.zh || findSkill(sat?.skill, sat?.test)?.domain.zh || sat?.domain || '';

// AI 写的一道题里的 SAT 的东西 (编号、科目、分类、技能、难度)
function satMeta(raw) {
  const pick = picker(raw);
  const id = cleanQid(pick('id', 'questionId', 'qid', 'Question ID', '编号', '题号'));
  const domainText = clean(pick('domain', '分类', '领域'));
  const skillText = clean(pick('skill', '技能', '题型'));
  let test = testOf(clean(pick('test', 'section', 'subject', '科目')));
  const skill = findSkill(skillText, test);
  const domain = findDomain(domainText, test) ?? skill?.domain ?? null;
  test ||= domain?.test ?? '';
  return { id, test, domain: domain?.en ?? domainText, skill: skill?.en ?? skillText, diff: diffOf(clean(pick('difficulty', 'diff', 'level', '难度'))) };
}

// 给 AI 看的格式 (照着写): 一道阅读写作的选择题、一道数学的填空题; 字都是占位的, 不是真的题
const EXAMPLE = {
  wengu: SAT_FORMAT,
  questions: [
    { id: 'Question ID', test: 'Reading and Writing', domain: 'Standard English Conventions', skill: 'Boundaries', difficulty: 'Medium', type: 'choice', passage: '题目前面的文章', question: '最后问的那一句', options: ['选项 A 的字', '选项 B 的字', '选项 C 的字', '选项 D 的字'], answer: 'B', note: '中文解析' },
    { id: 'Question ID', test: 'Math', domain: 'Algebra', skill: 'Linear functions', difficulty: 'Hard', type: 'input', passage: '', question: '题目', options: [], answer: '3/4, .75', note: '中文解析' },
  ],
};
const EXAMPLE_TEXT = new Set(EXAMPLE.questions.flatMap((q) => [q.question, q.passage]).filter(Boolean));

// 复制给 AI 的话 (跟 PDF 一起发)
export function satPrompt() {
  return `附件是我从 SAT 官方题库 (College Board 的 Question Bank) 导出的 PDF, 一页一道题。请把每一道题照下面的格式写成 JSON, 我要导入自己的题库, 只自己做题用。

要求:
- 每一道都要写, 不要漏。文章、题目、选项照 PDF 一字不差地抄, 英文就写英文, 不要翻译, 不要省略
- id: 题目上面的 Question ID
- test、domain、skill、difficulty: 照 PDF 上写的 (Test、Domain、Skill、Difficulty)
- type: 有 A B C D 选项的写 "choice"; 自己填答案的写 "input"
- passage: 题目前面的文章、材料; 表格写成文字, 一行一行写; 没有就写 ""
- question: 最后问的那一句 (数学题写整道题)
- options: 选项的字, 前面不要带 A. B.; 填空题写 []
- answer: PDF 上的 Correct Answer。选择题写字母; 填空题写答案, 几种写法都对的用逗号隔开
- note: 用中文写解析, 三四句: 为什么对、别的选项错在哪、这类题怎么做。要用你自己的话写, 不要照抄, 也不要翻译 PDF 里的 Rationale
- 下划线的字用 __ 包起来 (__像这样__), 加粗的用 ** 包起来; 填空的空写成 ______
- 数学不要用 LaTeX, 写成普通的字: 3/4、x^2、√(x+1)、π、≤、≥、°
- 题目里有图 (函数图像、几何图、统计图) 的, 在 question 最后写「(见图)」

只回一个 \`\`\`json 代码块, 或者做成一个 .json 文件。题多一次写不完的, 先写前面的, 我说「继续」你再接着写后面的, 每次都是一个完整的代码块。格式:

\`\`\`json
${JSON.stringify(EXAMPLE, null, 2)}
\`\`\`
`;
}

// text: AI 回的整段 (或者文件里的字); existing: 题库里已经有的题 (SAT 题)。
// 返回 [{ mistake, problem 还差什么 ('' 是写完整了), dup: '' | 'have' 题库里已经有了 | 'again' 这次粘贴的前面已经有一样的 }]
// 一道都认不出来时抛 ImportError, message 写着怎么办
export function parseSatImport(text, existing = [], makeId = newId) {
  if (!String(text ?? '').trim()) throw new ImportError('请粘贴内容');
  const values = findJson(text);
  if (!values.length) throw new ImportError(/[{[]/.test(text) ? '格式无法识别，请让 AI「只回复一个 JSON 代码块」后重试。' : '没有找到题目，请复制 AI 的完整回复。');
  if (values.some((v) => v && typeof v === 'object' && !Array.isArray(v) && (v.app === 'wengu' || Array.isArray(v.sets)))) throw new ImportError('这是温故的备份文件，请在「设置 › 备份」中恢复。');
  const raws = values.flatMap(questionsIn).slice(0, MAX_SAT_IMPORT);
  const have = new Set(existing.map((m) => m.id));
  const seen = new Set();
  const out = [];
  let example = false;
  for (const raw of raws) {
    const m = toMistake(raw, '');
    if (!m) continue;
    if (EXAMPLE_TEXT.has(m.question) || EXAMPLE_TEXT.has(m.passage)) {
      example = true;
      continue;
    }
    m.sat = satMeta(raw);
    // 科目、分类、技能都认不出来的: 填空题算数学, 别的算阅读写作 (选题页上能找到)
    m.sat.test ||= m.type === 'input' ? 'math' : 'rw';
    m.id = m.sat.id ? SAT_PREFIX + m.sat.id : makeId();
    m.set = SAT_QSET;
    // 题库里的题都还没做过
    m.mine = -1;
    m.mineText = '';
    let dup = '';
    if (have.has(m.id) || (!m.sat.id && findSame(m, existing))) dup = 'have';
    else if (seen.has(m.id) || (!m.sat.id && findSame(m, out.map((x) => x.mistake)))) dup = 'again';
    seen.add(m.id);
    out.push({ mistake: m, problem: mistakeProblem(m), dup });
  }
  if (!out.length) throw new ImportError(example ? '粘贴的是提示词，请粘贴 AI 的回复。' : '没有找到题目。');
  return out;
}

// ---- 选题 (照官方题库: 先选科目、勾分类, 找出来以后再按难度、技能筛) ----

// 题的技能: 认得的用官方的英文名, 不认得的照 AI 写的 (选题页放在「其他」里)
export const skillKey = (sat) => findSkill(sat?.skill, sat?.test)?.en ?? (sat?.skill || '其他');
// 分类: 认得的用官方的英文名; 没写分类的看技能是哪类的
export const domainKey = (sat) => findDomain(sat?.domain, sat?.test)?.en ?? findSkill(sat?.skill, sat?.test)?.domain.en ?? (sat?.domain || '其他');

// 这一科的分类 (第 2 步的勾选框), 照官方的次序; 题库里有认不出的分类的也列上: [{ key, zh }]
export function domainsOf(test, list = []) {
  const official = DOMAINS.filter((d) => d.test === test).map((d) => ({ key: d.en, zh: d.zh }));
  const known = new Set(official.map((d) => d.key));
  const other = [...new Set(list.filter((m) => m.sat?.test === test).map((m) => domainKey(m.sat)))].filter((k) => !known.has(k)).sort();
  return [...official, ...other.map((k) => ({ key: k, zh: k }))];
}

// 选上的分类里的技能 (「技能」筛选), 按分类分开, 照官方的次序; 题库里有官方没有的技能的, 放在它的分类最后:
// [{ key, zh, skills: [{ key 英文名, zh }] }]
export function catalog(test, list = [], domains = null) {
  const mine = list.filter((m) => m.sat?.test === test);
  return domainsOf(test, list)
    .filter((d) => !domains || domains.includes(d.key))
    .map((d) => {
      const skills = SKILLS.filter((k) => k.domain.en === d.key).map((k) => ({ key: k.en, zh: k.zh }));
      const known = new Set(skills.map((k) => k.key));
      const other = [...new Set(mine.filter((m) => domainKey(m.sat) === d.key).map((m) => skillKey(m.sat)))].filter((k) => !known.has(k)).sort();
      return { ...d, skills: [...skills, ...other.map((k) => ({ key: k, zh: k }))] };
    });
}

// 题目表里的题 (照官方题库): sel { test 科目, domains 勾的分类, diffs 勾的难度 (没勾 = 不筛), skills 勾的技能 (没勾 = 不筛) }
export function satPick(list, { test = '', domains = [], diffs = [], skills = [] } = {}) {
  return list.filter((m) => m.sat?.test === test && domains.includes(domainKey(m.sat)) && (!diffs.length || diffs.includes(m.sat.diff)) && (!skills.length || skills.includes(skillKey(m.sat))));
}

// 题目表按一列排: key 'diff' | 'domain' | 'skill', dir 1 从小到大 / -1 倒过来; 一样的照原来的次序
const DIFF_ORDER = { easy: 1, medium: 2, hard: 3 };
const orderOf = (arr, key) => {
  const i = arr.findIndex((x) => x.en === key);
  return i < 0 ? arr.length : i;
};
export function satSort(list, sort = null) {
  if (!sort?.key) return list;
  const val = {
    diff: (m) => DIFF_ORDER[m.sat.diff] ?? 4,
    domain: (m) => orderOf(DOMAINS, domainKey(m.sat)),
    skill: (m) => orderOf(SKILLS, skillKey(m.sat)),
  }[sort.key];
  if (!val) return list;
  return list
    .map((m, i) => [m, i])
    .sort(([a, i], [b, j]) => (val(a) - val(b)) * (sort.dir < 0 ? -1 : 1) || i - j)
    .map(([m]) => m);
}

