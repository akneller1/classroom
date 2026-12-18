/* Math Battle problem topics.
   Each topic is { id, name, course, levels, generate(level) }.
   generate(level) returns a problem:
     { html, kind, answer, choices?, allowSpecial?, explain }
   kind:    "pair"   - answer {x, y} or "none" / "infinite"
            "number" - answer is a number (fractions and decimals both accepted)
            "choice" - answer is the exact text of one of `choices`
            "text"   - answer is a string, compared loosely
   To add a topic, push another object onto MB_TOPICS. Levels use the site's
   CP2 / CP1 / Honors labels. */
(function () {
  "use strict";
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const NZ = (a, b) => { let v; do v = R(a, b); while (v === 0); return v; };
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
  const MINUS = "\u2212";
  const num = (n) => (n < 0 ? MINUS + Math.abs(n) : String(n));
  const v = (s) => "<i>" + s + "</i>";

  /* Linear expression from [coef, variable] pairs plus an optional constant,
     e.g. lin([[3,"x"],[-1,"y"]]) -> "3x − y". */
  function lin(terms, constant) {
    let out = "";
    const all = terms.filter((t) => t[0] !== 0).map((t) => ({ c: t[0], s: v(t[1]) }));
    if (constant) all.push({ c: constant, s: "" });
    all.forEach((t, i) => {
      const abs = Math.abs(t.c);
      const body = t.s ? (abs === 1 ? t.s : abs + t.s) : String(abs);
      if (i === 0) out += (t.c < 0 ? MINUS : "") + body;
      else out += (t.c < 0 ? " " + MINUS + " " : " + ") + body;
    });
    return out || "0";
  }
  const slopeInt = (m, b) => v("y") + " = " + lin([[m, "x"]], b);
  const standard = (a, b, c) => lin([[a, "x"], [b, "y"]]) + " = " + num(c);
  const system = (e1, e2) => '<div class="mb-sys"><span class="mb-brace">{</span><div><div>' + e1 + "</div><div>" + e2 + "</div></div></div>";
  const pairText = (x, y) => "(" + num(x) + ", " + num(y) + ")";
  const solvePrompt = (sys) => '<p class="mb-ask">Solve the system.</p>' + sys;

  /* ---------- Systems of equations ---------- */

  // Two lines in slope-intercept form with an integer intersection.
  function twoSlopeInt(range) {
    const x = R(-range, range), y = R(-range, range);
    let m1 = NZ(-4, 4), m2; do m2 = NZ(-4, 4); while (m2 === m1);
    return { html: solvePrompt(system(slopeInt(m1, y - m1 * x), slopeInt(m2, y - m2 * x))), kind: "pair", answer: { x, y },
      explain: "Set the right sides equal: " + lin([[m1, "x"]], y - m1 * x) + " = " + lin([[m2, "x"]], y - m2 * x) + "." };
  }

  // y = mx + b with a standard-form partner (substitution).
  function substitution(bigCoefs) {
    const x = R(-6, 6), y = R(-6, 6), m = NZ(-3, 3);
    let a, b; do { a = NZ(bigCoefs ? -5 : 1, bigCoefs ? 5 : 3); b = bigCoefs ? NZ(-4, 4) : pick([1, 1, 2, -1]); } while (a + b * m === 0);
    return { html: solvePrompt(system(slopeInt(m, y - m * x), standard(a, b, a * x + b * y))), kind: "pair", answer: { x, y },
      explain: "Substitute " + lin([[m, "x"]], y - m * x) + " for " + v("y") + " in the second equation." };
  }

  // x = ... solved for x, standard partner.
  function substitutionX() {
    const x = R(-6, 6), y = R(-6, 6), k = NZ(-3, 3);
    let a, b; do { a = NZ(-4, 4); b = NZ(-4, 4); } while (a * k + b === 0);
    return { html: solvePrompt(system(v("x") + " = " + lin([[k, "y"]], x - k * y), standard(a, b, a * x + b * y))), kind: "pair", answer: { x, y },
      explain: "Substitute " + lin([[k, "y"]], x - k * y) + " for " + v("x") + "." };
  }

  // One variable already has opposite coefficients.
  function eliminationOpposite(easy) {
    const x = R(-6, 6), y = R(-6, 6);
    const b = easy ? 1 : R(1, 5);
    let a1, a2; do { a1 = NZ(-5, 5); a2 = NZ(-5, 5); } while (a1 + a2 === 0);
    const flip = Math.random() < 0.5;
    const e1 = flip ? standard(b, a1, b * x + a1 * y) : standard(a1, b, a1 * x + b * y);
    const e2 = flip ? standard(-b, a2, -b * x + a2 * y) : standard(a2, -b, a2 * x - b * y);
    return { html: solvePrompt(system(e1, e2)), kind: "pair", answer: flip ? { x, y } : { x, y },
      explain: "Add the equations so " + v(flip ? "x" : "y") + " cancels." };
  }

  // Multiply one equation (k = 1 multiplier pattern) or both.
  function eliminationMultiply(both) {
    const x = R(-6, 6), y = R(-6, 6);
    let a1, b1, a2, b2;
    for (;;) {
      if (both) { a1 = NZ(-6, 6); b1 = NZ(-6, 6); a2 = NZ(-6, 6); b2 = NZ(-6, 6);
        if (Math.abs(a1) === 1 || Math.abs(b1) === 1 || Math.abs(a2) === 1 || Math.abs(b2) === 1) continue;
        if (Math.abs(a1) === Math.abs(a2) || Math.abs(b1) === Math.abs(b2)) continue;
        if (a1 % a2 === 0 || a2 % a1 === 0 || b1 % b2 === 0 || b2 % b1 === 0) continue;
      } else { a1 = NZ(-5, 5); b1 = NZ(-4, 4); const k = pick([2, 3, -2, -3]); a2 = NZ(-5, 5); b2 = b1 * k;
        if (Math.abs(b2) > 12 || Math.abs(a2) === Math.abs(a1 * k)) continue; }
      if (a1 * b2 - a2 * b1 !== 0 && gcd(gcd(a1, b1), a1 * x + b1 * y) === 1) break;
    }
    return { html: solvePrompt(system(standard(a1, b1, a1 * x + b1 * y), standard(a2, b2, a2 * x + b2 * y))), kind: "pair", answer: { x, y },
      explain: both ? "Multiply both equations so one variable has opposite coefficients, then add." : "Multiply the first equation so the " + v("y") + " terms cancel." };
  }

  // No solution or infinitely many, in standard form.
  function special() {
    const a = NZ(-5, 5), b = NZ(-5, 5), c = R(-9, 9), k = pick([2, 3, -2, -1, 4]);
    if (gcd(a, b) !== 1) return special();
    const inf = Math.random() < 0.5;
    const c2 = inf ? c * k : c * k + pick([1, 2, -1, 3, -3]);
    return { html: solvePrompt(system(standard(a, b, c), standard(a * k, b * k, c2))), kind: "pair", answer: inf ? "infinite" : "none",
      explain: inf ? "The second equation is " + num(k) + " times the first: same line." : "Same left side times " + num(k) + ", different constant: parallel lines." };
  }

  // Is a point a solution? (Yes / No)
  function isSolution() {
    const x = R(-5, 5), y = R(-5, 5), m = NZ(-3, 3), a = NZ(-4, 4), b = NZ(-4, 4);
    const yes = Math.random() < 0.5;
    const px = yes ? x : x + pick([1, -1, 2]), py = yes ? y : y;
    return { html: '<p class="mb-ask">Is ' + pairText(px, py) + " a solution of the system?</p>" + system(slopeInt(m, y - m * x), standard(a, b, a * x + b * y)),
      kind: "choice", choices: ["Yes", "No"], answer: yes ? "Yes" : "No",
      explain: "Plug " + pairText(px, py) + " into both equations; it must make both true." };
  }

  // How many solutions? from slope-intercept form.
  function howMany() {
    const m = NZ(-4, 4), b = R(-6, 6), kind = pick(["one", "none", "inf"]);
    let e2;
    if (kind === "one") { let m2; do m2 = NZ(-4, 4); while (m2 === m); e2 = slopeInt(m2, R(-6, 6)); }
    else if (kind === "none") { let b2; do b2 = R(-6, 6); while (b2 === b); e2 = slopeInt(m, b2); }
    else { const k = pick([2, 3, -2]); e2 = lin([[k, "y"]]) + " = " + lin([[k * m, "x"]], k * b); }
    const ans = { one: "Exactly one", none: "No solution", inf: "Infinitely many" }[kind];
    return { html: '<p class="mb-ask">How many solutions does the system have?</p>' + system(slopeInt(m, b), e2),
      kind: "choice", choices: ["Exactly one", "No solution", "Infinitely many"], answer: ans,
      explain: { one: "Different slopes: the lines cross once.", none: "Same slope, different intercepts: parallel.", inf: "It is the same line written two ways." }[kind] };
  }

  // Find k so the system has no solution.
  function findK() {
    const a = NZ(-4, 4), b = NZ(2, 5), k = pick([2, 3]), c = R(1, 9);
    return { html: '<p class="mb-ask">For what value of ' + v("k") + " does the system have <b>no solution</b>?</p>" + system(standard(a, b, c), v("kx") + " + " + (b * k) + v("y") + " = " + num(c * k + 1)),
      kind: "number", answer: a * k, explain: "No solution needs the same slope: " + v("k") + " / " + (b * k) + " = " + num(a) + " / " + b + "." };
  }

  /* Word problems: each asks for one quantity, answered as a number. */
  function wordTwoNumbers() {
    const big = R(12, 60), small = R(2, big - 1);
    return { html: '<p class="mb-word">The sum of two numbers is ' + (big + small) + ". Their difference is " + (big - small) + ". What is the <b>larger</b> number?</p>",
      kind: "number", answer: big, explain: v("x") + " + " + v("y") + " = " + (big + small) + " and " + v("x") + " " + MINUS + " " + v("y") + " = " + (big - small) + "; add them." };
  }
  function wordTickets() {
    const adults = R(20, 90), students = R(20, 90), pa = R(8, 14), ps = R(3, pa - 2);
    const askAdults = Math.random() < 0.5;
    return { html: '<p class="mb-word">The school play sold ' + (adults + students) + " tickets. Adult tickets cost $" + pa + " and student tickets cost $" + ps + ". Ticket sales were $" + (adults * pa + students * ps) + ". How many <b>" + (askAdults ? "adult" : "student") + "</b> tickets were sold?</p>",
      kind: "number", answer: askAdults ? adults : students, explain: v("a") + " + " + v("s") + " = " + (adults + students) + " and " + pa + v("a") + " + " + ps + v("s") + " = " + (adults * pa + students * ps) + "." };
  }
  function wordCoins() {
    const d = R(4, 30), q = R(4, 30);
    return { html: '<p class="mb-word">A jar has ' + (d + q) + " coins, all dimes and quarters, worth $" + ((d * 10 + q * 25) / 100).toFixed(2) + ". How many <b>quarters</b> are in the jar?</p>",
      kind: "number", answer: q, explain: v("d") + " + " + v("q") + " = " + (d + q) + " and 0.10" + v("d") + " + 0.25" + v("q") + " = " + ((d * 10 + q * 25) / 100).toFixed(2) + "." };
  }
  function wordMixture() {
    for (;;) {
      const a = pick([10, 20, 30]), b = pick([40, 50, 60, 70]), x = R(2, 20), y = R(2, 20);
      const mix = (a * x + b * y) / (x + y);
      if (!Number.isInteger(mix) || mix === a || mix === b) continue;
      return { html: '<p class="mb-word">A chemist mixes a ' + a + "% acid solution with a " + b + "% acid solution to make " + (x + y) + " liters of a " + mix + "% solution. How many liters of the <b>" + a + "%</b> solution are used?</p>",
        kind: "number", answer: x, explain: v("x") + " + " + v("y") + " = " + (x + y) + " and " + (a / 100) + v("x") + " + " + (b / 100) + v("y") + " = " + (mix * (x + y)) / 100 + "." };
    }
  }
  function wordCurrent() {
    const boat = R(8, 20), cur = R(1, boat - 3), t = R(2, 5), d = (boat + cur) * t;
    const tUp = d / (boat - cur);
    if (!Number.isInteger(tUp)) return wordCurrent();
    return { html: '<p class="mb-word">A boat travels ' + d + " miles downstream in " + t + " hours and the same distance back upstream in " + tUp + " hours. What is the boat's speed in still water, in miles per hour?</p>",
      kind: "number", answer: boat, explain: v("b") + " + " + v("c") + " = " + (d / t) + " and " + v("b") + " " + MINUS + " " + v("c") + " = " + (d / tUp) + "." };
  }

  const SYSTEMS = {
    CP2: [() => twoSlopeInt(5), () => substitution(false), () => eliminationOpposite(true), isSolution, wordTwoNumbers],
    CP1: [() => substitution(true), substitutionX, () => eliminationOpposite(false), () => eliminationMultiply(false), howMany, wordTickets, wordCoins],
    Honors: [() => eliminationMultiply(true), () => eliminationMultiply(false), special, special, findK, wordMixture, wordCurrent, wordTickets]
  };

  /* ---------- Two-step equations (a second topic, to show the pattern) ---------- */
  function twoStep(level) {
    const x = level === "CP2" ? R(-10, 10) : R(-15, 15);
    const a = level === "CP2" ? NZ(2, 6) : NZ(-9, 9), b = R(-20, 20);
    if (level === "Honors") {
      let c; do c = NZ(-9, 9); while (c === a); const d = a * x + b - c * x;
      return { html: '<p class="mb-ask">Solve for ' + v("x") + ".</p>" + '<div class="mb-eq">' + lin([[a, "x"]], b) + " = " + lin([[c, "x"]], d) + "</div>", kind: "number", answer: x,
        explain: "Collect the " + v("x") + " terms on one side." };
    }
    return { html: '<p class="mb-ask">Solve for ' + v("x") + ".</p>" + '<div class="mb-eq">' + lin([[a, "x"]], b) + " = " + num(a * x + b) + "</div>", kind: "number", answer: x,
      explain: "Undo the " + (b < 0 ? "subtraction" : "addition") + ", then divide by " + num(a) + "." };
  }

  function fromLevel(table, level) {
    if (level === "Mixed") level = pick(["CP2", "CP1", "CP1", "Honors"]);
    const p = pick(table[level])();
    p.level = level;
    if (p.kind === "pair" && level !== "CP2") p.allowSpecial = true;
    return p;
  }

  window.MB_TOPICS = [
    { id: "algebra1-systems", name: "Systems of Equations", course: "Algebra 1", levels: ["CP2", "CP1", "Honors", "Mixed"],
      generate: (level) => fromLevel(SYSTEMS, level) },
    { id: "algebra1-two-step", name: "Two-Step & Multi-Step Equations", course: "Algebra 1", levels: ["CP2", "CP1", "Honors", "Mixed"],
      generate: (level) => { const l = level === "Mixed" ? pick(["CP2", "CP1", "Honors"]) : level; const p = twoStep(l); p.level = l; return p; } }
  ];

  /* ---------- Teacher's own questions ----------
     One question per line:  question | answer
     Multiple choice:        question | right answer | wrong | wrong ...  */
  window.MB_parseCustom = function (text) {
    const out = [];
    text.split(/\r?\n/).forEach((line) => {
      const parts = line.split("|").map((s) => s.trim());
      if (parts.length < 2 || !parts[0] || !parts[1]) return;
      const q = { prompt: parts[0], answer: parts[1] };
      if (parts.length > 2) q.choices = parts.slice(1).filter(Boolean);
      out.push(q);
    });
    return out;
  };
  window.MB_customTopic = function (questions) {
    let deck = [];
    const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    return { id: "custom", name: "My questions", levels: ["Mixed"], generate: () => {
      if (!deck.length) deck = shuffle(questions);
      const q = deck.pop();
      const html = '<p class="mb-word">' + esc(q.prompt) + "</p>";
      if (q.choices) return { html, kind: "choice", choices: shuffle(q.choices), answer: q.answer, explain: "The answer is " + esc(q.answer) + "." };
      const n = parseNumber(q.answer);
      if (n !== null) return { html, kind: "number", answer: n, explain: "The answer is " + esc(q.answer) + "." };
      return { html, kind: "text", answer: q.answer, explain: "The answer is " + esc(q.answer) + "." };
    } };
  };

  /* ---------- Answer checking (runs on the teacher's screen only) ---------- */
  function parseNumber(s) {
    if (s === null || s === undefined) return null;
    s = String(s).replace(/[\u2212\u2013]/g, "-").replace(/[\s$,]/g, "").replace(/%$/, "");
    if (/^-?\d+(\.\d+)?$/.test(s) || /^-?\.\d+$/.test(s)) return parseFloat(s);
    const f = s.match(/^(-?\d+)\/(-?\d+)$/);
    if (f && +f[2] !== 0) return +f[1] / +f[2];
    const mixed = s.match(/^(-?)(\d+)_(\d+)\/(\d+)$/);
    if (mixed && +mixed[4] !== 0) return (mixed[1] ? -1 : 1) * (+mixed[2] + +mixed[3] / +mixed[4]);
    return null;
  }
  const close = (a, b) => a !== null && Math.abs(a - b) < 1e-6;
  const loose = (s) => String(s).toLowerCase().replace(/[\u2212\u2013]/g, "-").replace(/\s+/g, "").replace(/^\$/, "");

  window.MB_check = function (problem, ans) {
    if (!ans) return false;
    switch (problem.kind) {
      case "pair":
        if (typeof problem.answer === "string") return ans.special === problem.answer;
        return !ans.special && close(parseNumber(ans.x), problem.answer.x) && close(parseNumber(ans.y), problem.answer.y);
      case "number": return close(parseNumber(ans.value), problem.answer);
      case "choice": return ans.value === problem.answer;
      default: {
        const a = parseNumber(ans.value), b = parseNumber(problem.answer);
        if (a !== null && b !== null) return close(a, b);
        return loose(ans.value) === loose(problem.answer);
      }
    }
  };
  window.MB_answerText = function (problem) {
    if (problem.kind === "pair") return typeof problem.answer === "string" ? (problem.answer === "none" ? "No solution" : "Infinitely many solutions") : pairText(problem.answer.x, problem.answer.y);
    if (problem.kind === "number") return num(Math.round(problem.answer * 1e6) / 1e6);
    return String(problem.answer);
  };
})();
