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
  for (const t of topics) for (const level of ['CP2', 'CP1', 'Honors']) for (const answers of ['typed', 'choice']) for (let i = 0; i < 2; i++) {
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
