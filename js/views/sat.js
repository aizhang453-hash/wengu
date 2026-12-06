// SAT 题库 (v1.88, 见 sat.js)。照官方的 Educator Question Bank 做 (2026-12-05 打开看过), 颜色字体是温故的, 不放官方的标志:
//   #/sat           选题: 第 1 步选科目, 第 2 步勾分类, 「找题」
//   #/sat/results   题目表: 搜索条件和「重新选」; 按难度、技能筛; 勾选题、管理选择 (全选整组、清除已选)、显示已选 / 全部;
//                   编号、难度、分类、技能四列 (后三列能排序); 每页 10 / 30 / 50 道; 「开始刷题」做勾了的 (没勾就是表里全部)
//   #/sat/q/<题>    一道题 (官方是点编号弹出来的那个): 考试、科目、分类、技能、难度一行; 左边题目, 右边答案 (点了出对错);
//                   「显示正确答案和解析」; 上一道、下一道 (表里的次序)
//   #/sat/import    导入: 复制提示词, 跟题库导出的 PDF 一起发给 AI; 粘贴 AI 的回复; 同一个 Question ID 的不再加
// 用户说不要遗忘曲线: 不排复习、不记对错 (做的这一组里选过什么记着, 只为了「继续做题」, 见 satrun.js)
// v1.89.1 (用户要的): 没刷完就退出, 下次 SAT 页上面点「继续做题（还剩 N 道）」接着做; 关了网页、App 也还在, 跟着同步

import { h, fill, toast, menuButton, icon, openDialog, dialogOpen } from '../dom.js';
import { rich, cardImage } from '../cardview.js';
import { putMedia, shrinkImage } from '../media.js';
import { LETTERS, MAX_IMAGES, checkMistake } from '../mistakes.js';
import { ImportError } from '../mistakeimport.js';
import { TESTS, DIFFS, satPrompt, parseSatImport, satPick, satSort, catalog, domainsOf, skillName, domainName } from '../sat.js';
import { runLeft, resumeAt } from '../satrun.js';
import { promptControls } from './aiprompt.js';
import { sound } from './match.js';

const PICK_KEY = 'wengu:sat-pick'; // 这台设备上选的, 见 loadSatPick
const SIZES = [10, 30, 50];
const SORTS = ['diff', 'domain', 'skill'];

// { test 科目, domains 勾的分类, diffs 勾的难度, skills 勾的技能, selected 勾选的题, show 'all' | 'selected', size 每页几道, page 第几页, sort { key, dir } }
export function loadSatPick() {
  let p = {};
  try {
    p = JSON.parse(localStorage.getItem(PICK_KEY) ?? '{}') ?? {};
  } catch {
    // 坏了就当没选过
  }
  const strs = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  return {
    test: Object.hasOwn(TESTS, p.test) ? p.test : '',
    domains: strs(p.domains),
    diffs: strs(p.diffs).filter((d) => Object.hasOwn(DIFFS, d)),
    skills: strs(p.skills),
    selected: strs(p.selected),
    show: p.show === 'selected' ? 'selected' : 'all',
    size: SIZES.includes(p.size) ? p.size : SIZES[0],
    page: Number.isInteger(p.page) && p.page > 0 ? p.page : 1,
    sort: SORTS.includes(p.sort?.key) ? { key: p.sort.key, dir: p.sort.dir < 0 ? -1 : 1 } : null,
  };
}

function saveSatPick(p) {
  try {
    localStorage.setItem(PICK_KEY, JSON.stringify(p));
  } catch {
    // 记不住就算了
  }
}

let showAnswers = false; // 「显示正确答案和解析」勾着没有 (换题也留着, 跟官方一样)

const qHref = (id) => `#/sat/q/${encodeURIComponent(id)}`;

// 难度: 三格, 简单一格、中等两格、困难三格 (官方题库也这样)
const diffBars = (diff) => h('span', { class: `sat-bars ${diff}`, 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
const diffCell = (diff) => (diff ? h('span', { class: 'sat-diff-cell', role: 'img', 'aria-label': DIFFS[diff], title: DIFFS[diff] }, diffBars(diff)) : '—');

// 题目表里的题 (筛过、排过), 勾了的, 现在显示的
function tableOf(store, pick) {
  const results = satSort(satPick(store.satQuestions(), pick), pick.sort);
  const sel = new Set(pick.selected);
  const chosen = results.filter((m) => sel.has(m.id));
  return { results, chosen, shown: pick.show === 'selected' ? chosen : results };
}

function checkRow(label, checked, onChange, extra = null) {
  const box = h('input', { type: 'checkbox', checked, onchange: () => onChange?.(box.checked) });
  return { box, el: h('label', { class: 'sat-check' }, box, extra, h('span', {}, label)) };
}

// 页面上面: SAT、导入题目、更多 (删除全部题目)
function satTop({ store, go }) {
  const has = store.satQuestions().length > 0;
  const run = store.satRun(); // 正在做的那组题 (上一道、下一道照这个走), 没有是 null
  const resume = run && resumeAt(run);
  const more = menuButton(
    [
      {
        label: '删除全部题目',
        icon: 'trash',
        danger: true,
        onclick: () => {
          const ids = store.satQuestions().map((m) => m.id);
          if (!ids.length || !confirm(`删除全部 ${ids.length} 道题？删除后无法恢复。`)) return;
          store.deleteMistakes(ids);
          toast('已删除');
          go('#/sat');
        },
      },
    ],
    { label: '更多' },
  );
  return [h('a', { class: 'back', href: '#/' }, '← 首页'), h('div', { class: 'page-head' }, h('h1', {}, 'SAT'), h('div', { class: 'row' }, resume ? h('a', { class: 'btn primary sat-resume', href: qHref(resume) }, `继续做题（还剩 ${runLeft(run)} 道）`) : null, h('a', { class: `btn${has ? '' : ' primary'}`, href: '#/sat/import' }, icon('import', 18), '导入题目'), has ? more : null))];
}

const stepTitle = (n, text) => h('h2', { class: 'sat-step' }, h('span', {}, `第 ${n} 步：`), text);

// ---- 选题 ----
export function renderSat(ctx) {
  const { store, go } = ctx;
  const all = store.satQuestions();
  const page = (...body) => ({ title: 'SAT', el: h('section', { class: 'sat-page' }, satTop(ctx), body) });
  if (!all.length) return page(h('div', { class: 'empty-note mk-empty' }, h('p', {}, '还没有题目。'), h('div', { class: 'row center' }, h('a', { class: 'btn primary', href: '#/sat/import' }, '导入题目'))));

  const pick = loadSatPick();
  let test = pick.test;
  let domains = new Set(pick.domains);
  const testSel = h(
    'select',
    {
      class: 'input sat-select',
      'aria-label': '科目',
      onchange: () => {
        test = testSel.value;
        domains = new Set();
        draw();
      },
    },
    h('option', { value: '' }, '请选择科目'),
    Object.entries(TESTS).map(([k, v]) => h('option', { value: k }, v)),
  );
  testSel.value = test;
  const step2 = h('div');
  const findBtn = h('button', { class: 'btn primary', type: 'button', onclick: find }, '找题');

  function draw() {
    findBtn.disabled = !test || !domains.size;
    if (!test) return fill(step2);
    fill(
      step2,
      stepTitle(2, '按分类找题'),
      h(
        'div',
        { class: 'sat-checks' },
        domainsOf(test, all).map(
          (d) =>
            checkRow(d.zh, domains.has(d.key), (on) => {
              if (on) domains.add(d.key);
              else domains.delete(d.key);
              findBtn.disabled = !domains.size;
            }).el,
        ),
      ),
    );
  }

  function find() {
    const same = test === pick.test;
    const skillsOk = new Set(catalog(test, all, [...domains]).flatMap((g) => g.skills.map((k) => k.key)));
    saveSatPick({ ...pick, test, domains: [...domains], diffs: same ? pick.diffs : [], skills: same ? pick.skills.filter((k) => skillsOk.has(k)) : [], selected: [], show: 'all', page: 1 });
    go('#/sat/results');
  }

  const cancel = h(
    'button',
    {
      class: 'btn quiet',
      type: 'button',
      onclick: () => {
        test = '';
        testSel.value = '';
        domains = new Set();
        draw();
      },
    },
    '取消',
  );
  draw();
  return page(stepTitle(1, '选科目'), testSel, step2, h('div', { class: 'row sat-find' }, cancel, findBtn));
}

// 1 2 3 … 108 这样的页码
function pageList(cur, n) {
  const want = new Set([1, n, cur - 1, cur, cur + 1].filter((p) => p >= 1 && p <= n));
  if (cur <= 3) for (const p of [2, 3]) if (p <= n) want.add(p);
  if (cur >= n - 2) for (const p of [n - 1, n - 2]) if (p >= 1) want.add(p);
  const sorted = [...want].sort((a, b) => a - b);
  const out = [];
  sorted.forEach((p, i) => {
    if (i && p - sorted[i - 1] > 1) out.push('…');
    out.push(p);
  });
  return out;
}

// ---- 题目表 ----
export function renderSatResults(ctx) {
  const { store, go } = ctx;
  let pick = loadSatPick();
  if (!store.satQuestions().length || !pick.test || !pick.domains.length) return renderSat(ctx);
  const all = store.satQuestions();
  const body = h('div', { class: 'sat-results' });

  const set = (patch) => {
    pick = { ...pick, ...patch };
    saveSatPick(pick);
    draw();
  };
  const toggleSel = (ids, on) => set({ selected: on ? [...new Set([...pick.selected, ...ids])] : pick.selected.filter((id) => !ids.includes(id)) });

  // 筛选的小窗口: 勾好点「确定」, 「清除」是都不勾
  function filterDialog(title, groups, chosen, key) {
    const rows = [];
    const content = groups.map((g) =>
      h(
        'div',
        { class: 'sat-filter-group' },
        g.title ? h('h3', {}, g.title) : null,
        g.items.map((it) => {
          const r = checkRow(it.label, chosen.includes(it.key), null, it.extra ?? null);
          rows.push([it.key, r.box]);
          return r.el;
        }),
      ),
    );
    const dlg = openDialog({
      title,
      body: h('div', { class: 'sat-checks' }, content),
      footer: [
        h('button', { class: 'btn quiet', type: 'button', onclick: () => rows.forEach(([, b]) => (b.checked = false)) }, '清除'),
        h(
          'button',
          {
            class: 'btn primary',
            type: 'button',
            onclick: () => {
              dlg.close();
              set({ [key]: rows.filter(([, b]) => b.checked).map(([k]) => k), page: 1 });
            },
          },
          '确定',
        ),
      ],
    });
  }
  const diffDialog = () =>
    filterDialog(
      '选难度',
      [{ items: Object.entries(DIFFS).map(([d, name]) => ({ key: d, label: name, extra: diffBars(d) })) }],
      pick.diffs,
      'diffs',
    );
  const skillDialog = () =>
    filterDialog(
      '选技能',
      catalog(pick.test, all, pick.domains).map((g) => ({ title: g.zh, items: g.skills.map((k) => ({ key: k.key, label: k.zh })) })),
      pick.skills,
      'skills',
    );

  // 开始刷题: 换成新的一组 (上一组没做完的不要了)
  function start(list) {
    if (!list.length) return;
    store.setSatRun({ ids: list.map((m) => m.id), at: list[0].id, answers: {} }, { fresh: true });
    go(qHref(list[0].id));
  }
  // 点编号: 表里的题从这道开始做; 这一组里已经做过的照留着 (题一样、次序一样就还算同一组)
  function openFrom(ids, id) {
    const old = store.satRun();
    const same = old?.ids.join('\n') === ids.join('\n');
    const answers = old ? Object.fromEntries(ids.filter((x) => old.answers[x]).map((x) => [x, old.answers[x]])) : {};
    store.setSatRun({ rid: same ? old.rid : '', ids, at: id, answers }, { fresh: !same });
  }

  function draw() {
    const { results, chosen, shown } = tableOf(store, pick);
    const sel = new Set(pick.selected);
    const pages = Math.max(1, Math.ceil(shown.length / pick.size));
    const pageNo = Math.min(pick.page, pages);
    const rows = shown.slice((pageNo - 1) * pick.size, pageNo * pick.size);
    const pageIds = rows.map((m) => m.id);

    const chips = [h('span', { class: 'sat-chip' }, h('b', {}, '科目：'), TESTS[pick.test]), ...domainsOf(pick.test, all).filter((d) => pick.domains.includes(d.key)).map((d) => h('span', { class: 'sat-chip' }, h('b', {}, '分类：'), d.zh))];
    const pill = (label, n, onclick) => h('button', { class: `sat-pill${n ? ' on' : ''}`, type: 'button', onclick }, n ? `${label}（${n}）` : label);
    const toStart = chosen.length ? chosen : results;
    const startBtn = h('button', { class: 'btn primary', type: 'button', disabled: !toStart.length, onclick: () => start(toStart) }, `开始刷题（${toStart.length} 道）`);

    const seg = (label, on, onclick) => h('button', { class: on ? 'on' : '', type: 'button', 'aria-pressed': String(on), onclick }, label);
    const manage = menuButton(
      [
        { label: '全选整组', onclick: () => toggleSel(results.map((m) => m.id), true) },
        { label: '清除已选', disabled: !chosen.length, onclick: () => set({ selected: [], show: 'all', page: 1 }) },
      ],
      { label: '管理选择', text: '管理选择', cls: 'btn small', iconName: null },
    );

    const headBox = h('input', { type: 'checkbox', 'aria-label': '选这一页', checked: pageIds.length > 0 && pageIds.every((id) => sel.has(id)), disabled: !pageIds.length, onchange: () => toggleSel(pageIds, headBox.checked) });
    headBox.indeterminate = !headBox.checked && pageIds.some((id) => sel.has(id));
    const sortTh = (key, label) => {
      const dir = pick.sort?.key === key ? pick.sort.dir : 0;
      return h(
        'th',
        { 'aria-sort': dir ? (dir > 0 ? 'ascending' : 'descending') : null },
        h('button', { class: 'sat-sort', type: 'button', onclick: () => set({ sort: dir < 0 ? null : { key, dir: dir ? -1 : 1 }, page: 1 }) }, label, h('span', { class: 'sat-sort-icon', 'aria-hidden': 'true' }, dir > 0 ? '↑' : dir < 0 ? '↓' : '↕')),
      );
    };
    const table = h(
      'table',
      { class: 'sat-table' },
      h('thead', {}, h('tr', {}, h('th', { class: 'sat-col-check' }, headBox), h('th', {}, '编号'), sortTh('diff', '难度'), sortTh('domain', '分类'), sortTh('skill', '技能'))),
      h(
        'tbody',
        {},
        rows.length
          ? rows.map((m) => {
              const box = h('input', { type: 'checkbox', checked: sel.has(m.id), 'aria-label': `选 ${m.sat.id}`, onchange: () => toggleSel([m.id], box.checked) });
              return h(
                'tr',
                { class: sel.has(m.id) ? 'on' : null },
                h('td', { class: 'sat-col-check' }, box),
                h('td', {}, h('a', { class: 'sat-id', href: qHref(m.id), onclick: () => openFrom(shown.map((x) => x.id), m.id) }, m.sat.id || '（没有编号）')),
                h('td', {}, diffCell(m.sat.diff)),
                h('td', {}, domainName(m.sat) || '—'),
                h('td', {}, skillName(m.sat)),
              );
            })
          : h('tr', {}, h('td', { colspan: 5, class: 'muted sat-none' }, pick.show === 'selected' ? '还没有勾选题目' : '没有符合条件的题')),
      ),
    );

    const pageBtn = (label, p, disabled, aria = null, on = false) => h('button', { class: on ? 'on' : '', type: 'button', disabled, 'aria-label': aria, 'aria-current': on ? 'page' : null, onclick: () => set({ page: p }) }, label);
    const pager = h(
      'div',
      { class: 'sat-pager' },
      h(
        'div',
        { class: 'sat-sizes' },
        '每页：',
        SIZES.map((n, i) => [i ? h('span', { class: 'sat-sep' }, '|') : null, n === pick.size ? h('b', {}, String(n)) : h('button', { class: 'sat-size', type: 'button', onclick: () => set({ size: n, page: 1 }) }, String(n))]),
      ),
      pages > 1
        ? h(
            'nav',
            { class: 'sat-pages', 'aria-label': '翻页' },
            pageBtn('‹', pageNo - 1, pageNo === 1, '上一页'),
            pageList(pageNo, pages).map((p) => (p === '…' ? h('span', { class: 'sat-gap' }, '…') : pageBtn(String(p), p, false, null, p === pageNo))),
            pageBtn('›', pageNo + 1, pageNo === pages, '下一页'),
          )
        : null,
    );

    fill(
      body,
      h('div', { class: 'sat-criteria' }, h('div', { class: 'sat-criteria-head' }, h('h2', {}, '搜索条件'), h('a', { href: '#/sat' }, '重新选')), h('div', { class: 'sat-chips' }, chips)),
      h('div', { class: 'sat-filters' }, h('span', { class: 'sat-label' }, '筛选：'), pill('难度', pick.diffs.length, diffDialog), pill('技能', pick.skills.length, skillDialog), h('span', { class: 'spacer' }), startBtn),
      h(
        'div',
        { class: 'sat-count-row' },
        h('span', {}, h('b', {}, String(results.length)), ' 道题'),
        h('span', { class: 'spacer' }),
        h('span', { class: 'sat-label' }, '显示'),
        h(
          'div',
          { class: 'sat-seg', role: 'group', 'aria-label': '显示' },
          seg(`已选 ${chosen.length}`, pick.show === 'selected', () => set({ show: 'selected', page: 1 })),
          seg('全部', pick.show === 'all', () => set({ show: 'all', page: 1 })),
        ),
        manage,
      ),
      h('div', { class: 'sat-table-wrap' }, table),
      pager,
    );
  }

  draw();
  return { title: 'SAT', el: h('section', { class: 'sat-page' }, satTop(ctx), body) };
}

// ---- 一道题 ----
export function renderSatQuestion({ store, go }, id) {
  const m = store.getMistake(id);
  if (!m?.sat) return { title: 'SAT', el: h('section', { class: 'sat-page' }, h('div', { class: 'summary' }, h('h1', {}, '题目不存在'), h('div', { class: 'row center' }, h('a', { class: 'btn primary', href: '#/sat' }, '返回 SAT')))) };
  // 不在这一组里的 (从搜索点「做这道」): 只做这一道, 不存, 免得把没做完的那组冲掉
  let run = store.satRun();
  const alone = !run?.ids.includes(id);
  if (alone) run = { rid: '', ids: [id], at: id, answers: {} };
  const keep = () => alone || store.setSatRun(run);
  if (run.at !== id) {
    run.at = id;
    keep();
  }
  const i = run.ids.indexOf(id);
  const pick = loadSatPick();
  const back = pick.test && pick.domains.length ? '#/sat/results' : '#/sat';
  const step = (j) => j >= 0 && j < run.ids.length && location.replace(qHref(run.ids[j])); // 换题不多记一页历史: 返回键回题目表
  const root = h('section', { class: 'sat-page sat-q' });

  // 题目的图片: 点一下放大看
  const images = (ids) =>
    ids.length
      ? h(
          'div',
          { class: 'mk-images' },
          ids.map((mid) => h('button', { class: 'mk-image-btn', type: 'button', title: '查看大图', onclick: () => openDialog({ title: '图片', body: cardImage(mid, 'mk-img-big') }) }, cardImage(mid, 'mk-img'))),
        )
      : null;

  function answer(given) {
    if (run.answers[id] || showAnswers) return;
    const correct = checkMistake(m, given);
    run.answers[id] = { given, correct };
    keep();
    store.recordSatAnswer();
    sound(correct ? 'right' : 'wrong');
    draw(true);
  }

  function remove() {
    if (!confirm('删除这道题？删除后无法恢复。')) return;
    store.deleteMistakes([id]);
    const next = run.ids[i + 1] ?? run.ids[i - 1];
    delete run.answers[id];
    run.ids = run.ids.filter((x) => x !== id);
    run.at = next ?? null;
    keep();
    toast('已删除');
    if (next) location.replace(qHref(next));
    else go(back);
  }

  function draw(justAnswered = false) {
    const done = run.answers[id];
    const reveal = Boolean(done) || showAnswers;

    let answerArea;
    if (m.type === 'choice') {
      answerArea = h(
        'div',
        { class: 'sat-options' },
        m.options.map((opt, j) =>
          h(
            'button',
            { class: `option${reveal && j === m.correct ? ' right' : ''}${done && j === done.given && !done.correct ? ' wrong' : ''}`, type: 'button', disabled: reveal, onclick: () => answer(j) },
            h('span', { class: 'key' }, LETTERS[j]),
            h('span', { class: 'option-text' }, rich(opt)),
          ),
        ),
      );
    } else {
      const input = h('input', { class: `input${done && !done.correct ? ' wrong' : ''}`, type: 'text', placeholder: '输入答案（可填分数或小数）', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': '答案', disabled: reveal });
      if (done) input.value = done.given;
      const submit = () => input.value.trim() && answer(input.value);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          submit();
        }
      });
      answerArea = h('div', { class: 'written' }, h('div', { class: 'row' }, input, reveal ? null : h('button', { class: 'btn primary', type: 'button', onclick: submit }, '提交')));
      if (!reveal) setTimeout(() => input.isConnected && input.focus({ preventScroll: true }), 0);
    }

    const rationale = reveal
      ? h(
          'div',
          { class: 'sat-rationale' },
          done ? h('div', { class: `sat-verdict ${done.correct ? 'good' : 'bad'}` }, done.correct ? '回答正确' : '回答错误') : null,
          h('h3', {}, '解析'),
          h('p', {}, h('b', {}, '正确答案：'), m.type === 'choice' ? (LETTERS[m.correct] ?? '') : rich(m.answer)),
          m.note ? h('div', { class: 'sat-note' }, rich(m.note)) : null,
        )
      : null;

    const tools = menuButton(
      [
        { label: '编辑这道题', icon: 'edit', href: `#/mistakes/${encodeURIComponent(id)}/edit` },
        { label: '删除这道题', icon: 'trash', danger: true, onclick: remove },
      ],
      { label: '更多', cls: 'icon-btn' },
    );
    const meta = [
      ['考试', 'SAT'],
      ['科目', TESTS[m.sat.test] ?? '—'],
      ['分类', domainName(m.sat) || '—'],
      ['技能', skillName(m.sat)],
      ['难度', diffCell(m.sat.diff)],
    ];
    const showBox = h('input', {
      type: 'checkbox',
      checked: showAnswers,
      onchange: () => {
        showAnswers = showBox.checked;
        draw();
      },
    });

    root.replaceChildren(
      h(
        'div',
        { class: 'sat-sheet' },
        h('div', { class: 'sat-q-head' }, h('h1', {}, `Question ID: ${m.sat.id || '—'}`), h('div', { class: 'row' }, run.ids.length > 1 ? h('span', { class: 'muted' }, `${i + 1} / ${run.ids.length}`) : null, tools, h('a', { class: 'icon-btn', href: back, 'aria-label': '关闭', title: '关闭' }, icon('x', 20)))),
        h(
          'dl',
          { class: 'sat-meta' },
          meta.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))),
        ),
        h(
          'div',
          { class: 'sat-q-body' },
          h(
            'div',
            { class: 'sat-q-left' },
            h('h3', {}, TESTS[m.sat.test] ?? 'SAT'),
            m.sat.diff ? h('h3', {}, `难度：${DIFFS[m.sat.diff]}`) : null,
            m.passage ? h('div', { class: 'sat-passage' }, rich(m.passage)) : null,
            images(m.images),
            m.question ? h('div', { class: 'sat-question' }, rich(m.question)) : null,
          ),
          h('div', { class: 'sat-q-right' }, h('h3', {}, '答案'), answerArea, rationale),
        ),
        h(
          'div',
          { class: 'sat-q-foot' },
          h('button', { class: 'btn', type: 'button', disabled: i <= 0, onclick: () => step(i - 1) }, '上一道'),
          h('label', { class: 'sat-check sat-show' }, showBox, h('span', {}, '显示正确答案和解析')),
          h('button', { class: `btn${done ? ' primary' : ''}`, type: 'button', disabled: i >= run.ids.length - 1, onclick: () => step(i + 1) }, '下一道'),
        ),
      ),
    );
    if (justAnswered) root.querySelector('.sat-rationale')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  // 键盘: A–D 或 1–4 选, ← 上一道, → 或回车 下一道
  function onKey(e) {
    if (!root.isConnected || dialogOpen() || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input[type="text"], textarea, select')) return;
    const letter = e.key.length === 1 ? LETTERS.indexOf(e.key.toUpperCase()) : -1;
    const j = /^[1-6]$/.test(e.key) ? Number(e.key) - 1 : letter;
    if (m.type === 'choice' && j >= 0 && j < m.options.length && !run.answers[id] && !showAnswers) {
      e.preventDefault();
      answer(j);
    } else if (e.key === 'ArrowRight' || (e.key === 'Enter' && !e.target.closest?.('button, a, label'))) {
      e.preventDefault();
      step(i + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      step(i - 1);
    }
  }

  draw();
  document.addEventListener('keydown', onKey);
  return { title: 'SAT', el: root, cleanup: () => document.removeEventListener('keydown', onKey) };
}

// ---- 导入 ----
const ACCEPT = '.json,.txt,.md,application/json,text/plain';
const MAX_FILE = 5_000_000;

export function renderSatImport({ store, go }) {
  const ask = promptControls(satPrompt(), { copied: '已复制，请跟 PDF 一起发给 AI' });
  let items = []; // 认出来的: [{ mistake, problem, dup }]
  let added = false;
  const fresh = () => items.filter((x) => !x.dup && !x.problem);

  const pasteEl = h('textarea', { class: 'input mi-paste', rows: 6, placeholder: '粘贴 AI 的完整回复', 'aria-label': 'AI 的回复', oninput: () => read(pasteEl.value) });
  const fileInput = h('input', { type: 'file', accept: ACCEPT, hidden: true, onchange: () => fileInput.files[0] && loadFile(fileInput.files[0]) });
  async function loadFile(file) {
    fileInput.value = '';
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return toast('PDF 请发给 AI，再把 AI 的回复粘贴到这里');
    if (file.size > MAX_FILE) return toast('文件过大，无法识别');
    try {
      pasteEl.value = await file.text();
    } catch {
      return toast('无法读取该文件');
    }
    read(pasteEl.value);
  }

  const resultEl = h('div', { class: 'mi-result', 'aria-live': 'polite' });
  const addBtn = h('button', { class: 'btn primary', type: 'button', onclick: add });

  function read(text) {
    items = [];
    if (!text.trim()) return fill(resultEl);
    try {
      items = parseSatImport(text, store.satQuestions());
    } catch (e) {
      if (!(e instanceof ImportError)) console.warn(e);
      return fill(resultEl, h('p', { class: 'qe-problem' }, e instanceof ImportError ? e.message : '无法识别'));
    }
    drawResult();
  }

  function drawResult() {
    const good = fresh();
    const have = items.filter((x) => x.dup).length;
    const broken = items.filter((x) => !x.dup && x.problem);
    addBtn.textContent = `加入（${good.length} 道）`;
    addBtn.disabled = !good.length;
    fill(
      resultEl,
      h('h2', {}, good.length ? `新题 ${good.length} 道` : '没有新题'),
      have ? h('p', { class: 'muted small' }, `另有 ${have} 道已经有了，不再加入。`) : null,
      broken.map((x) => h('p', { class: 'qe-problem' }, `${x.mistake.sat.id || '有一道'}没有加入：${x.problem}`)),
      good.length ? h('ul', { class: 'mk-list' }, good.map(previewEl)) : null,
      good.length ? h('div', { class: 'row' }, addBtn) : null,
    );
  }

  // 一道新题: 难度、技能、编号, 题目开头; 有图的题能先放上截图
  function previewEl(x) {
    const m = x.mistake;
    const imgInput = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: () => (addImages(x, imgInput.files), (imgInput.value = '')) });
    const needsImage = /见图/.test(`${m.passage}\n${m.question}`);
    const li = h(
      'li',
      { class: 'mk-item mi-item' },
      h(
        'div',
        { class: 'mk-item-head' },
        m.sat.diff ? h('span', { class: `qi-tag sat-diff ${m.sat.diff}` }, DIFFS[m.sat.diff]) : null,
        h('span', { class: 'qi-tag mk-kind', title: m.sat.skill }, skillName(m.sat)),
        h('span', { class: 'qi-tag' }, m.type === 'input' ? '填空题' : '选择题'),
        m.sat.id ? h('span', { class: 'muted small sat-qid' }, m.sat.id) : null,
      ),
      h('div', { class: 'mk-question sat-snippet' }, rich(m.passage || m.question)),
      needsImage || m.images.length
        ? h(
            'div',
            { class: 'mk-images-edit' },
            m.images.map((id) => cardImage(id, 'mk-thumb')),
            m.images.length < MAX_IMAGES ? h('button', { class: 'tool-btn', type: 'button', onclick: () => imgInput.click() }, m.images.length ? '继续添加' : '添加图片') : null,
            imgInput,
          )
        : null,
    );
    x.el = li;
    return li;
  }

  async function addImages(x, files) {
    const m = x.mistake;
    for (const file of [...(files ?? [])].filter((f) => f.type.startsWith('image/'))) {
      if (m.images.length >= MAX_IMAGES) {
        toast(`每道题最多 ${MAX_IMAGES} 张图片`);
        break;
      }
      try {
        m.images.push(await putMedia(await shrinkImage(file, 1600)));
      } catch {
        toast('图片保存失败，存储空间可能已满');
        break;
      }
    }
    x.el.replaceWith(previewEl(x));
  }

  function add() {
    const list = fresh().map((x) => x.mistake);
    if (!list.length) return;
    let n;
    try {
      n = store.addSatQuestions(list);
    } catch {
      toast('存储空间已满，无法保存');
      return;
    }
    added = true;
    toast(`已加入 ${n} 道`);
    go('#/sat');
  }

  const isText = (target) => target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement;
  return {
    title: '导入 SAT 题目',
    el: h(
      'section',
      {
        class: 'mistake-import sat-import',
        // 没点输入框就粘贴的字: 放进框里
        onpaste: (e) => {
          const text = e.clipboardData?.getData('text') ?? '';
          if (text && !isText(e.target)) {
            e.preventDefault();
            pasteEl.value = text;
            read(text);
          }
        },
        ondragover: (e) => {
          if ([...(e.dataTransfer?.types ?? [])].some((t) => t === 'Files' || t === 'text/plain')) e.preventDefault();
        },
        ondrop: (e) => {
          const file = e.dataTransfer?.files?.[0];
          if (file) {
            e.preventDefault();
            return loadFile(file);
          }
          const text = e.dataTransfer?.getData('text') ?? '';
          if (!text) return;
          e.preventDefault();
          pasteEl.value = text;
          read(text);
        },
      },
      h('a', { class: 'back', href: '#/sat' }, '← SAT'),
      h('h1', {}, '导入题目'),
      h(
        'ol',
        { class: 'mi-steps' },
        h('li', {}, h('strong', {}, '复制提示词，跟题库导出的 PDF 一起发给 AI'), h('div', { class: 'row' }, ask.button), ask.details),
        h(
          'li',
          {},
          h('strong', {}, '粘贴 AI 的回复'),
          pasteEl,
          h('div', { class: 'file-pick-row' }, h('button', { class: 'btn', type: 'button', onclick: () => fileInput.click() }, '选择文件'), h('span', { class: 'muted small' }, '.json、.txt'), fileInput),
        ),
        h('li', {}, h('strong', {}, '加入题库'), resultEl),
      ),
    ),
    isDirty: () => !added && fresh().length > 0,
    canLeave: () => added || !fresh().length || confirm(`${fresh().length} 道新题还没有加入，确定离开吗？`),
  };
}
