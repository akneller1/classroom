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

  /* The approved question banks (question-banks/), the same ones the site's Review Games use, cover
     the courses the generator bank doesn't. These scripts are loaded after SCRIPTS. */
  var APPROVED_SCRIPTS = ["../resource-eligibility.js", "../approved-game-items.js"];
  var APPROVED_COURSES = ["math6", "prealgebra7", "prealgebra", "algebra2", "precalculus", "calculus", "statistics", "discrete"];
  var GRADE_COURSES = ["math6", "prealgebra7", "prealgebra"]; // the site labels these levels Support / Standard / Advanced
  var LEVEL_KEY = { CP2: "cp2", CP1: "cp1", Honors: "honors" };

  function loadScripts(done) {
    var all = SCRIPTS.concat(APPROVED_SCRIPTS), i = 0;
    (function next() {
      if (i >= all.length) return done(null);
      var s = document.createElement("script");
      s.src = WG + all[i++]; s.async = false;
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


  /* ---------- approved question banks ---------- */
  var esc2 = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var manifestPromise = null, unitPromises = {};
  function readJSON(url) { return fetch("../../" + url, { cache: "default" }).then(function (r) { if (!r.ok) throw new Error("Couldn't load " + url); return r.json(); }); }
  /* Loads one unit's approved banks (the site's loader only serves pages one folder deep). */
  function loadUnit(courseId, unitId) {
    var id = courseId + "/" + unitId;
    if (window.MK_QUESTION_BANKS && window.MK_QUESTION_BANKS.available(courseId, unitId)) return Promise.resolve();
    if (!unitPromises[id]) {
      manifestPromise = manifestPromise || readJSON("question-banks/manifest.json");
      unitPromises[id] = manifestPromise.then(function (man) {
        var banks = man.banks.filter(function (b) { return b.courseId === courseId && b.unitId === unitId; });
        if (!banks.length) throw new Error("No question bank for this unit");
        return window.MK_BANK_LOADER.load({ version: 1, banks: banks }, readJSON);
      }).catch(function (e) { delete unitPromises[id]; throw e; });
    }
    return unitPromises[id];
  }

  /* Short answers are used only when a computer can judge them: numbers, fractions, percents, money,
     angles and short expressions such as π/2 or √3. Everything else stays multiple choice. */
  function simpleAnswer(a) { var s = String(a == null ? "" : a).trim(); return s.length > 0 && s.length <= 12 && /^[-−+0-9.,\/π√%$°()^xy= ]+$/i.test(s) && /[0-9π]/.test(s); }
  function norm(s) {
    s = String(s == null ? "" : s).toLowerCase().trim().replace(/[\u2212\u2013\u2014]/g, "-").replace(/\bpi\b/g, "π").replace(/sqrt/g, "√").replace(/\s+/g, "");
    if (/^-?\$?\d{1,3}(,\d{3})+(\.\d+)?%?$/.test(s)) s = s.replace(/,/g, "");
    return s.replace(/^\$/, "").replace(/[%°]$/, "").replace(/^(x|y)=/, "");
  }
  function toNumber(s) {
    if (/^-?\d+(\.\d+)?$/.test(s) || /^-?\.\d+$/.test(s)) return parseFloat(s);
    var f = s.match(/^(-?\d+)\/(-?\d+)$/); if (f && +f[2] !== 0) return +f[1] / +f[2];
    return null;
  }
  function sameAnswer(given, key) {
    var a = norm(given), b = norm(key);
    if (!a) return false;
    if (a === b) return true;
    var x = toNumber(a), y = toNumber(b);
    return x !== null && y !== null && Math.abs(x - y) < 1e-9;
  }
  /* Questions that ask for a written explanation don't fit a quick game answer. */
  var WRITTEN = /\b(explain|justify|describe|identify the (mistake|error)|find the (mistake|error)|what (mistake|error)|show your work|in words)\b/i;
  function shuffled(arr) { var a = arr.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  function approvedTopics() {
    var L = window.LIBRARY, AGI = window.MK_APPROVED_GAME_ITEMS, CAT = window.MK_COURSE_CATALOG;
    if (!L || !AGI || !window.MK_BANK_LOADER) return [];
    var out = [];
    L.courses.forEach(function (c) {
      if (APPROVED_COURSES.indexOf(c.id) < 0 || !c.units) return;
      var grade = GRADE_COURSES.indexOf(c.id) >= 0;
      c.units.forEach(function (u) {
        var decks = {}, skills = null;
        var topic = {
          id: c.id + "." + u.id, name: u.name, course: c.name, levels: ["CP2", "CP1", "Honors", "Mixed"],
          levelNames: grade ? { CP2: "Support", CP1: "Standard", Honors: "Advanced", Mixed: "Mixed (all levels)" } : null,
          skills: [], needsLoad: true,
          load: function () {
            return loadUnit(c.id, u.id).then(function () {
              topic.needsLoad = false;
              if (!skills) {
                var used = {};
                ["cp2", "cp1", "honors"].forEach(function (lv) { AGI.prepare({ game: "tic-tac-toe", courseId: c.id, unitId: u.id, level: lv }).items.forEach(function (q) { used[q.skillId] = true; }); });
                skills = (CAT ? CAT.getSkillRecords(c.id, u.id) : []).filter(function (sk) { return used[sk.id]; }).map(function (sk) { return { id: sk.id, name: sk.name }; });
                topic.skills = skills;
              }
            });
          },
          generate: function (level, opts) {
            if (topic.needsLoad) return null;
            opts = opts || {};
            var lv = level === "Mixed" ? ["CP2", "CP1", "CP1", "Honors"][Math.floor(Math.random() * 4)] : level;
            var key = lv + "|" + (opts.skills || []).join(",") + "|" + opts.answers;
            if (!decks[key] || !decks[key].length) {
              var all = topic.skills.length && opts.skills && opts.skills.length && opts.skills.length < topic.skills.length ? opts.skills : undefined;
              var items = AGI.prepare({ game: "tic-tac-toe", courseId: c.id, unitId: u.id, level: LEVEL_KEY[lv], skillIds: all }).items
                .filter(function (q) { return !WRITTEN.test(q.prompt) && (q.options.length >= 2 || simpleAnswer(q.answer)); });
              if (opts.answers === "choice") { var mc = items.filter(function (q) { return q.options.length >= 2; }); if (mc.length >= 4) items = mc; }
              decks[key] = shuffled(items);
            }
            var q = decks[key].pop();
            if (!q) return null;
            var typed = q.options.length < 2 || (opts.answers !== "choice" && simpleAnswer(q.answer) && Math.random() < 0.5);
            var order = typed ? [] : shuffled(q.options.map(function (_, i) { return i; }));
            var steps = (q.solutionSteps || []).slice(0, 4);
            return {
              html: '<div class="mb-bank-q"><p class="mb-word">' + esc2(q.prompt).replace(/\n/g, "<br>") + "</p></div>",
              level: lv, kind: typed ? "typed" : "choice-html",
              hint: typed ? "Type a number, fraction or short expression." : "",
              choicesHtml: typed ? null : order.map(function (i) { return esc2(q.options[i].text); }),
              answerHtml: esc2(q.answer),
              explain: steps.length ? '<ol class="mb-steps">' + steps.map(function (st) { return "<li>" + esc2(st) + "</li>"; }).join("") + "</ol>" : "",
              key: typed ? q.answer : order.findIndex(function (i) { return q.options[i].correct; }),
              check: function (ans) {
                if (typed) return sameAnswer(ans.value, q.answer);
                var i = order[+ans.index];
                return i !== undefined && !!q.options[i] && q.options[i].correct === true;
              }
            };
          }
        };
        out.push(topic);
      });
    });
    return out;
  }

  /* MB_loadBank(callback(err, topics)) */
  function allTopics() { return buildTopics().concat(approvedTopics()); }
  window.MB_loadBank = function (cb) {
    if (window.MKGAMES && window.MKMENU && window.MK_APPROVED_GAME_ITEMS) return cb(null, allTopics());
    loadScripts(function (err) { if (err) return cb(err, []); var t = []; try { t = allTopics(); } catch (e) { return cb(String(e), []); } cb(t.length ? null : "The question bank is empty.", t); });
  };
  window.MB_sameAnswer = sameAnswer;
  window.MB_BANK_SCRIPTS = SCRIPTS;
})();
