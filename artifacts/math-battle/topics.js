/* Math Battle: the teacher's own questions, and answer helpers.
   Unit questions come from the site's question bank (bank-topics.js). This file only handles
   questions a teacher pastes in, one per line:
     question | answer
     question | right answer | wrong | wrong ...   (multiple choice)
   A problem from either source looks like:
     { html, kind, choices? | choicesHtml?, hint?, check?(ans), answer?, answerHtml?, explain }
   Bank problems carry their own check(); pasted questions are checked here. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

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
    return { id: "custom", name: "My questions", levels: ["Mixed"], generate: () => {
      if (!deck.length) deck = shuffle(questions);
      const q = deck.pop();
      const base = { html: '<p class="mb-word">' + esc(q.prompt) + "</p>", answerHtml: esc(q.answer), explain: "" };
      if (q.choices) return Object.assign(base, { kind: "choice", choices: shuffle(q.choices), answer: q.answer });
      return Object.assign(base, { kind: "text", answer: q.answer });
    } };
  };

  function parseNumber(s) {
    if (s === null || s === undefined) return null;
    s = String(s).replace(/[\u2212\u2013]/g, "-").replace(/[\s$,]/g, "").replace(/%$/, "");
    if (/^-?\d+(\.\d+)?$/.test(s) || /^-?\.\d+$/.test(s)) return parseFloat(s);
    const f = s.match(/^(-?\d+)\/(-?\d+)$/);
    if (f && +f[2] !== 0) return +f[1] / +f[2];
    return null;
  }
  const loose = (s) => String(s).toLowerCase().replace(/[\u2212\u2013]/g, "-").replace(/\s+/g, "").replace(/^\$/, "").replace(/%$/, "");

  /* Runs on the teacher's screen only. */
  window.MB_check = function (problem, ans) {
    if (!ans) return false;
    if (typeof problem.check === "function") return problem.check(ans);
    if (problem.kind === "choice") return ans.value === problem.answer;
    const a = parseNumber(ans.value), b = parseNumber(problem.answer);
    if (a !== null && b !== null) return Math.abs(a - b) < 1e-9;
    return loose(ans.value) !== "" && loose(ans.value) === loose(problem.answer);
  };
})();
