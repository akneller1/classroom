/* Math Battle ⇄ the site's question bank.
   Questions come from the same bank as the site's other games (worksheet-generator/games/bank.js):
   the verified Menu Assessment skills for every Algebra 1 and Geometry unit, at CP2 / CP1 / Honors.
   Wrong multiple-choice options are ones the verifier rejected, and typed answers are checked by the
   same verifier (GB.checkTyped), never compared as text.
   Only the teacher's screen loads the bank. It renders each question to HTML and sends just that HTML
   to the students; answers stay on the teacher's screen. */
(function () {
  "use strict";
  var WG = "../../worksheet-generator/";
  /* Same scripts, same order and versions as worksheet-generator/course-game.html, minus the parts that
     only that page uses (skill picker, analytics, vocabulary decks, Algebra 2 native bank, course source).
     tests/math-battle-bank.test.cjs fails if this list drifts from course-game.html. */
  var SCRIPTS = ["vendor/katex/katex.min.js", "core/rng.js", "core/frac.js", "core/tex.js", "core/graph.js?v=full-audit-v2", "core/framework.js",
    "core/render.js?v=audit-fixes-20261116", "menu/mathcheck.js?v=menu-gaps-2", "menu/figures.js?v=menu-gaps-2", "menu/verify.js?v=reddit-verifier-20261117",
    "menu/engine.js?v=reddit-fixes-20261117", "../data.js?v=pc-plots-20261118", "../course-catalog.js?v=pc-gaps-20261118", "menu/skills/kit.js?v=coverage-20261111d",
    "menu/skills/algebra1-expressions-equations.js?v=reddit-fixes-20261117", "menu/skills/algebra1-inequalities.js?v=unit-curriculum-20261027",
    "menu/skills/algebra1-relations-functions.js?v=geo-lesson-20261124", "menu/skills/algebra1-exponential-functions.js?v=geo-lesson-20261124",
    "menu/skills/algebra1-factoring-zero-product.js?v=algebra-skill-audit-20261026", "menu/skills/algebra1-statistics-data-modeling.js?v=algebra-skill-audit-20261026",
    "menu/skills/algebra1-linear-equations-slope.js?v=coverage-20261111d", "menu/skills/algebra1-systems-of-equations.js?v=coverage-20261111d",
    "menu/skills/algebra1-exponents-scientific-notation.js?v=coverage-20261111d", "menu/skills/algebra1-polynomials.js?v=algebra-skill-audit-20261026",
    "menu/skills/algebra1-quadratics.js?v=coverage-20261111d", "menu/geometry-diagrams.js?v=geo-dg-4", "menu/geometry-figures.js?v=geo-pl-5",
    "menu/geometry-measure-figures.js?v=geo-ms-4", "menu/geometry-grid-figures.js?v=geo-gr-3", "menu/geometry-triangle-figures.js?v=coverage-20261111d",
    "menu/geometry-similar-figures.js?v=geo-sh-3", "menu/geometry-landmark-figures.js?v=geo-lm-2", "menu/geometry-congruence-figures.js?v=coverage-20261111d",
    "menu/skills/geometry-basics-reasoning.js?v=coverage-20261111d", "menu/skills/geometry-angles-parallel-lines.js?v=coverage-20261111d",
    "menu/skills/geometry-triangle-relationships.js?v=coverage-20261111d", "menu/skills/geometry-triangles-congruence.js?v=coverage-20261111d",
    "menu/skills/geometry-quadrilaterals-polygons.js?v=coverage-20261111d", "menu/skills/geometry-similarity.js?v=coverage-20261111d",
    "menu/skills/geometry-right-triangles-trigonometry.js?v=reddit-fixes-20261117", "menu/skills/geometry-transformations.js?v=coverage-20261111d",
    "menu/skills/geometry-circles.js?v=wording-20261116", "menu/skills/geometry-area-surface-area-volume.js?v=coverage-20261111d",
    "menu/mcas-context-bank.js?v=wording-20261116", "games/bank.js?v=graph-cards-20261124", "../question-bank-adapter.js?v=banks-fast2-20261115",
    "../question-bank-loader.js?v=banks-fast2-20261115", "core/plot.js?v=content-20261115", "core/math-display.js?v=g8-audit-20261119"];

  var LEVEL_KEY = { CP2: "cp2", CP1: "cp1", Honors: "honors" };

  function loadScripts(done) {
    var i = 0;
    (function next() {
      if (i >= SCRIPTS.length) return done(null);
      var s = document.createElement("script");
      s.src = WG + SCRIPTS[i++]; s.async = false;
      s.onload = next; s.onerror = function () { done("Couldn't load " + s.src); };
      document.head.appendChild(s);
    })();
  }

  function buildTopics() {
    var NS = window.MKMENU, GB = window.MKGAMES, WS = window.MKWS;
    if (!NS || !GB || !NS.skillSets) return [];
    var M = window.MK_MATH_DISPLAY ? window.MK_MATH_DISPLAY.html : (typeof NS.mathSafe === "function" ? NS.mathSafe : WS.render.math);
    var fig = function (f) { return f && NS.figHtml ? '<div class="mb-fig">' + NS.figHtml(f) + "</div>" : ""; };
    var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };

    /* The same question layout as games.js qHtml(). */
    function qHtml(it) {
      var q = it.q, h = '<div class="mb-bank-q mk-prose">' + M(q.prompt || "");
      if (q.work && q.work.length) h += '<ol class="mb-work">' + q.work.map(function (w, i) { return "<li><span>Line " + (i + 1) + ":</span> " + M("⟨" + w + "⟩") + "</li>"; }).join("") + "</ol>";
      if (q.fig) h += fig(q.fig);
      if (q.ask) h += '<div class="mb-bank-ask">' + (q.label ? "(" + esc(q.label) + ") " : "") + M(q.ask) + "</div>";
      return h + "</div>";
    }
    function stepsHtml(it) {
      var steps = (it.steps || []).slice(0, 4);
      return steps.length ? "<ol class=\"mb-steps mk-prose\">" + steps.map(function (st) { return "<li>" + M(st.t || "") + (st.m ? " " + M("⟨" + st.m + "⟩") : "") + "</li>"; }).join("") + "</ol>" : "";
    }

    var topics = [];
    Object.keys(NS.skillSets).forEach(function (setId) {
      var set = NS.skillSets[setId];
      if (!set || !set.skills || set.authoredBank) return;
      var skills = set.skills.filter(function (s) { return GB.hasGameItems(setId, s.id); });
      if (!skills.length) return;
      var used = { keys: new Set(), sigs: new Set() }, deadSkills = {};
      topics.push({
        id: setId, name: set.unitName || setId, course: set.courseName || "", levels: ["CP2", "CP1", "Honors", "Mixed"],
        skills: skills.map(function (s) { return { id: s.id, name: s.name }; }),
        /* opts: { skills: [ids] (default all), answers: "typed" | "choice" } */
        generate: function (level, opts) {
          opts = opts || {};
          var pool = (opts.skills && opts.skills.length ? opts.skills : skills.map(function (s) { return s.id; })).filter(function (id) { return !deadSkills[id + level]; });
          if (!pool.length) pool = skills.map(function (s) { return s.id; });
          if (used.keys.size > 600) used = { keys: new Set(), sigs: new Set() };
          for (var attempt = 0; attempt < 40; attempt++) {
            var lv = level === "Mixed" ? ["CP2", "CP1", "CP1", "Honors"][Math.floor(Math.random() * 4)] : level;
            var tiers = GB.LEVELS[LEVEL_KEY[lv]].tiers;
            var c = tiers[Math.floor(Math.random() * tiers.length)];
            var skill = pool[Math.floor(Math.random() * pool.length)];
            var items;
            try { items = GB.makeItems(setId, skill, c, { intOnly: c <= 5, level: "game" }, "battle|" + Date.now() + "|" + Math.random(), used); } catch (e) { items = []; }
            if (!items.length) { if (attempt > 30) deadSkills[skill + level] = true; continue; }
            var typedOnes = items.filter(function (x) { return x.typed; });
            var it = (opts.answers !== "choice" && typedOnes.length ? typedOnes : items)[Math.floor(Math.random() * (opts.answers !== "choice" && typedOnes.length ? typedOnes.length : items.length))];
            var useTyped = opts.answers !== "choice" && !!it.typed;
            if (!useTyped && it.options.length < 2) continue;
            return {
              html: qHtml(it), level: lv, skillName: it.skillName,
              kind: useTyped ? "typed" : "choice-html",
              hint: useTyped ? GB.HINTS[it.typed] || "" : "",
              choicesHtml: useTyped ? null : it.options.map(function (o) { return o.graph ? fig(o.graph) : '<span class="mk-prose">' + M(o.a) + "</span>"; }),
              answerHtml: '<span class="mk-prose">' + M(it.answer) + "</span>" + (it.answerFigures || []).map(fig).join(""),
              explain: stepsHtml(it),
              // stays on the teacher's screen (used by automated tests); never sent to students
              key: useTyped ? GB.keyTyped(it) : it.options.findIndex(function (o) { return o.ok; }),
              check: function (ans) {
                if (useTyped) { try { return GB.checkTyped(it, String(ans.value || "")).ok === true; } catch (e) { return false; } }
                var o = it.options[+ans.index];
                return !!o && o.ok === true;
              }
            };
          }
          return null;
        }
      });
    });
    return topics;
  }

  /* MB_loadBank(callback(err, topics)) */
  window.MB_loadBank = function (cb) {
    if (window.MKGAMES && window.MKMENU) return cb(null, buildTopics());
    loadScripts(function (err) { if (err) return cb(err, []); var t = []; try { t = buildTopics(); } catch (e) { return cb(String(e), []); } cb(t.length ? null : "The question bank is empty.", t); });
  };
  window.MB_BANK_SCRIPTS = SCRIPTS;
})();
