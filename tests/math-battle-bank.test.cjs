// Math Battle takes its questions from the site's question bank (worksheet-generator/games/bank.js).
// 1. Its list of bank scripts must match worksheet-generator/course-game.html (same files, order, versions).
// 2. Every unit gives game questions at CP2, CP1 and Honors; the key is accepted and wrong answers are rejected.
// 3. What is sent to students never contains the answer key.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const EXCLUDED = /skill-setup|analytics|algebra2-bank-native|vocabulary|course-source/;

function loadBattleBank() {
  const env = require(path.join(root, 'worksheet-generator', 'menu', 'tests', 'load.cjs'))(['games/bank.js']);
  // Rendering is the browser's job; a plain stand-in keeps this test about the questions and answers.
  const ctx = vm.createContext(Object.assign(env, { window: env, document: {}, MK_MATH_DISPLAY: env.MK_MATH_DISPLAY || { html: (s) => String(s) } }));
  ctx.window = ctx;
  // The approved-bank scripts the game loads after the generator bank, and a fetch that reads the repo.
  for (const f of ['data.js', 'course-integrations.js', 'course-catalog.js', 'question-bank-adapter.js', 'resource-eligibility.js', 'approved-game-items.js', 'question-bank-loader.js']) {
    const want = { 'data.js': 'LIBRARY', 'course-integrations.js': 'MK_COURSE_INTEGRATIONS_LOADED', 'course-catalog.js': 'MK_COURSE_CATALOG', 'question-bank-adapter.js': 'MK_QUESTION_BANKS', 'resource-eligibility.js': 'MK_RESOURCE_ELIGIBILITY', 'approved-game-items.js': 'MK_APPROVED_GAME_ITEMS', 'question-bank-loader.js': 'MK_BANK_LOADER' }[f];
    if (!ctx[want]) { vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f }); if (f === 'course-integrations.js') ctx.MK_COURSE_INTEGRATIONS_LOADED = true; }
  }
  ctx.fetch = (url) => { const file = path.join(root, url.replace(/^(\.\.\/)+/, '')); return Promise.resolve({ ok: fs.existsSync(file), json: () => Promise.resolve(JSON.parse(fs.readFileSync(file, 'utf8'))) }); };
  vm.runInContext(fs.readFileSync(path.join(root, 'artifacts', 'math-battle', 'bank-topics.js'), 'utf8'), ctx);
  return ctx;
}

test('Math Battle loads the same bank scripts as the course games', () => {
  const page = fs.readFileSync(path.join(root, 'worksheet-generator', 'course-game.html'), 'utf8');
  const expected = [...page.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]).filter((s) => !EXCLUDED.test(s));
  const ctx = loadBattleBank();
  assert.deepEqual([...ctx.MB_BANK_SCRIPTS], expected, 'Update SCRIPTS in artifacts/math-battle/bank-topics.js to match course-game.html');
  for (const s of ctx.MB_BANK_SCRIPTS) assert.ok(fs.existsSync(path.join(root, 'worksheet-generator', s.split('?')[0])), 'missing ' + s);
});

test('every unit gives verified Math Battle questions at every level', () => {
  const ctx = loadBattleBank();
  let topics = null;
  ctx.MB_loadBank((err, t) => { assert.equal(err, null); topics = t; });
  assert.ok(topics.length >= 20, 'expected the Algebra 1 and Geometry units, got ' + topics.length);
  assert.ok(topics.some((t) => t.id === 'algebra1-systems-of-equations'));
  const SENT = ['html', 'kind', 'choicesHtml', 'hint'];
  let checked = 0;
  for (const t of topics.filter((x) => !x.needsLoad)) for (const level of ['CP2', 'CP1', 'Honors']) for (const answers of ['typed', 'choice']) for (let i = 0; i < 2; i++) {
    const p = t.generate(level, { answers });
    assert.ok(p, t.id + ' ' + level + ' ' + answers + ': no question');
    assert.ok(p.html && p.answerHtml, t.id + ': empty question or answer');
    if (p.kind === 'typed') {
      assert.equal(p.check({ value: String(p.key) }), true, t.id + ': typed key rejected: ' + p.key);
      assert.equal(p.check({ value: '' }), false, t.id + ': empty answer accepted');
      assert.equal(p.check({ value: 'zzz' }), false, t.id + ': nonsense accepted');
    } else {
      assert.equal(p.kind, 'choice-html');
      p.choicesHtml.forEach((_, k) => assert.equal(p.check({ index: k }), k === p.key, t.id + ': option ' + k));
      assert.equal(p.check({ index: 99 }), false);
    }
    // the student message is built from these fields only; none of them may reveal which choice is right
    const sent = JSON.stringify(SENT.map((f) => p[f]));
    assert.ok(!/"ok"\s*:|answerHtml|"key"/.test(sent), t.id + ': answer data in the student message');
    checked++;
  }
  assert.ok(checked > 200);
});

test('every other course comes from its approved question bank, unit by unit', async () => {
  const ctx = loadBattleBank();
  let topics = null;
  ctx.MB_loadBank((err, t) => { topics = t; });
  // Grades 1-5 and Financial Algebra are assembled into the site when it is published (see their own tests).
  const approved = topics.filter((t) => t.needsLoad && !/^(grade[1-5]|financial-algebra)\./.test(t.id));
  const courses = new Set(approved.map((t) => t.course));
  for (const name of ['6th Grade Math', '7th Grade Math', '8th Grade Math', 'Algebra 2', 'Precalculus', 'Calculus', 'Statistics', 'Discrete Math']) assert.ok(courses.has(name), 'missing course ' + name);
  let checked = 0;
  for (const t of approved) {
    await t.load();
    assert.equal(t.needsLoad, false);
    assert.ok(t.skills.length > 0, t.id + ': no skills');
    for (const level of ['CP2', 'CP1', 'Honors']) for (const answers of ['typed', 'choice']) for (let i = 0; i < 3; i++) {
      const p = t.generate(level, { answers });
      assert.ok(p, t.id + ' ' + level + ' ' + answers + ': no question');
      if (p.kind === 'typed') {
        assert.equal(p.check({ value: String(p.key) }), true, t.id + ': typed key rejected: ' + p.key);
        assert.equal(p.check({ value: '' }), false);
        assert.equal(p.check({ value: 'zzz' }), false, t.id + ': nonsense accepted');
      } else {
        p.choicesHtml.forEach((_, k) => assert.equal(p.check({ index: k }), k === p.key, t.id + ': option ' + k));
      }
      assert.ok(!/"correct"|answerHtml|"key"/.test(JSON.stringify([p.html, p.kind, p.choicesHtml, p.hint])), t.id + ': answer data in the student message');
      checked++;
    }
  }
  assert.ok(checked > 1000, 'checked ' + checked);
});

test('typed answers match the way students write them', () => {
  const same = loadBattleBank().MB_sameAnswer;
  for (const [given, key] of [['pi/2', 'π/2'], ['72.5', '72.5%'], ['1000', '1,000'], ['-3', '−3'], ['1/2', '0.5'], ['$12.50', '12.50'], ['45', '45°'], [' 7 ', '7'], ['x = 4', '4'], ['sqrt3', '√3'],
    ['3', '3 stickers'], ['3 stickers', '3 stickers'], ['3 sticker', '3 stickers'], ['1 1/4', '1 1/4'], ['1.25', '1 1/4'], ['5/4', '1 1/4'], ['12', '12 cm'], ['12cm', '12 cm']])
    assert.equal(same(given, key), true, given + ' should match ' + key);
  for (const [given, key] of [['3', '-3'], ['1/3', '0.33'], ['', '0'], ['12', '1,200'], ['11/4', '1 1/4'], ['3 apples', '3 stickers'], ['4', '3 stickers'], ['12 m', '12 cm']])
    assert.equal(same(given, key), false, given + ' should not match ' + key);
});

test('every unit of every course lists Math Battle, preselecting a unit the game has', () => {
  const ctx = loadBattleBank();
  let ids = null;
  ctx.MB_loadBank((err, t) => { ids = new Set(t.map((x) => x.id)); });
  let units = 0;
  for (const c of ctx.LIBRARY.courses) for (const u of c.units || []) {
    if (/^(grade[1-5]|financial-algebra)$/.test(c.id)) continue; // app.js adds these courses' listings (next test)
    units++;
    const battle = (u.artifacts || []).filter((a) => a.path.startsWith('artifacts/math-battle/'));
    assert.equal(battle.length, 1, c.id + '/' + u.id + ': expected one Math Battle listing');
    const m = battle[0].path.match(/^artifacts\/math-battle\/index\.html#unit=(.+)$/);
    assert.ok(m && ids.has(m[1]), c.id + '/' + u.id + ': listing points at an unknown unit ' + battle[0].path);
    assert.deepEqual([...battle[0].gameModes], ['Individual Review', 'Collaborative Challenges']);
  }
  assert.ok(units >= 90);
});

test('Financial Algebra uses its own game banks, the same questions its games use', async () => {
  const ctx = loadBattleBank();
  let topics = null;
  ctx.MB_loadBank((err, t) => { topics = t; });
  const fa = topics.filter((t) => /^financial-algebra\./.test(t.id));
  assert.ok(fa.length >= 10, 'expected Financial Algebra units, got ' + fa.length);
  let units = 0;
  for (const t of fa) {
    if (!fs.existsSync(path.join(root, 'financial', 'banks', t.id.split('.')[1] + '.json'))) continue; // units 11-15 are built when the site is published
    await t.load(); units++;
    assert.ok(t.skills.length > 0 && t.levels.includes('Mixed'), t.id);
    for (const lv of t.levels) for (let i = 0; i < 4; i++) {
      const p = t.generate(lv, {});
      assert.equal(p.kind, 'choice-html');
      p.choicesHtml.forEach((_, k) => assert.equal(p.check({ index: k }), k === p.key, t.id + ': option ' + k));
      assert.ok(!/\*\*/.test(p.html), t.id + ': markdown left in the question');
    }
  }
  assert.ok(units >= 10, 'checked ' + units + ' Financial Algebra units');
});

test('app.js lists Math Battle in every unit of Grades 1-5 and Financial Algebra, opening it directly', () => {
  const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const fn = src.match(/function addMathBattle\(\) \{[\s\S]*?\n  \}\n/);
  assert.ok(fn, 'addMathBattle missing from app.js');
  assert.ok(/\(function init\(\) \{\s*addMathBattle\(\);/.test(src), 'init must add the listings before the first render');
  const L = { courses: [{ id: 'grade3', units: [{ id: 'area', name: 'Area', artifacts: [] }] }, { id: 'financial-algebra', units: [{ id: 'income', name: 'Careers & Income' }] }, { id: 'algebra', units: [{ id: 'x', name: 'X', artifacts: [] }] }] };
  vm.runInNewContext(fn[0] + 'addMathBattle(); addMathBattle();', { L });
  assert.deepEqual(L.courses[0].units[0].artifacts.map((a) => a.path), ['artifacts/math-battle/index.html#unit=grade3.area']);
  assert.equal(L.courses[1].units[0].artifacts[0].path, 'artifacts/math-battle/index.html#unit=financial-algebra.income');
  assert.equal(L.courses[2].units[0].artifacts.length, 0, 'data.js courses list Math Battle in data.js');
  assert.deepEqual([...L.courses[0].units[0].artifacts[0].gameModes], ['Individual Review', 'Collaborative Challenges']);
  assert.ok(/math-battle\\\/index\\\.html#unit=\(grade\[1-5\]\|financial-algebra\)/.test(src), 'activityUrl must open these listings directly');
});
