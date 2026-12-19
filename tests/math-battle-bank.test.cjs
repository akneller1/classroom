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
  for (const f of ['data.js', 'course-catalog.js', 'question-bank-adapter.js', 'resource-eligibility.js', 'approved-game-items.js', 'question-bank-loader.js']) {
    const want = { 'data.js': 'LIBRARY', 'course-catalog.js': 'MK_COURSE_CATALOG', 'question-bank-adapter.js': 'MK_QUESTION_BANKS', 'resource-eligibility.js': 'MK_RESOURCE_ELIGIBILITY', 'approved-game-items.js': 'MK_APPROVED_GAME_ITEMS', 'question-bank-loader.js': 'MK_BANK_LOADER' }[f];
    if (!ctx[want]) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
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
  const approved = topics.filter((t) => t.needsLoad);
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
  for (const [given, key] of [['pi/2', 'π/2'], ['72.5', '72.5%'], ['1000', '1,000'], ['-3', '−3'], ['1/2', '0.5'], ['$12.50', '12.50'], ['45', '45°'], [' 7 ', '7'], ['x = 4', '4'], ['sqrt3', '√3']])
    assert.equal(same(given, key), true, given + ' should match ' + key);
  for (const [given, key] of [['3', '-3'], ['1/3', '0.33'], ['', '0'], ['12', '1,200']])
    assert.equal(same(given, key), false, given + ' should not match ' + key);
});

test('every unit of every course lists Math Battle, preselecting a unit the game has', () => {
  const ctx = loadBattleBank();
  let ids = null;
  ctx.MB_loadBank((err, t) => { ids = new Set(t.map((x) => x.id)); });
  let units = 0;
  for (const c of ctx.LIBRARY.courses) for (const u of c.units || []) {
    units++;
    const battle = (u.artifacts || []).filter((a) => a.path.startsWith('artifacts/math-battle/'));
    assert.equal(battle.length, 1, c.id + '/' + u.id + ': expected one Math Battle listing');
    const m = battle[0].path.match(/^artifacts\/math-battle\/index\.html#unit=(.+)$/);
    assert.ok(m && ids.has(m[1]), c.id + '/' + u.id + ': listing points at an unknown unit ' + battle[0].path);
    assert.deepEqual([...battle[0].gameModes], ['Individual Review', 'Collaborative Challenges']);
  }
  assert.ok(units >= 90);
});
