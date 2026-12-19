/* Math Battle: game logic for the teacher's screen (host) and student screens.
   The host is in charge: it makes every problem, keeps every answer, checks
   answers and keeps score. Students only ever see the question. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  /* The page opens on the teacher's setup. Students reach the join screen only through the shared
     student link: mrksclassroom.com/battle (adds ?join) or a link with ?room=CODE. */
  const IS_HOST = !(params.has("join") || params.has("room"));
  const LOCAL = MB_net.local;

  const TEAMS = [
    { name: "Team Volcano", color: "#ef4444", emoji: "🌋" },
    { name: "Team Glacier", color: "#3b82f6", emoji: "🧊" },
    { name: "Team Jungle", color: "#22c55e", emoji: "🌴" },
    { name: "Team Sunburst", color: "#f59e0b", emoji: "☀️" }
  ];
  const WRONG_WAIT = 4000, SKIP_WAIT = 3000, CLAIM_SECONDS = 12, FREEZE_MS = 6000, BOX_EVERY = 4;
  const BOSSES = [{ name: "Gloomzilla the Unsolved", emoji: "🐲" }, { name: "The Fraction Phantom", emoji: "👻" }, { name: "Captain Remainder", emoji: "🦑" },
    { name: "The Variable Vortex", emoji: "🌪️" }, { name: "Sir Divides-a-Lot", emoji: "👾" }, { name: "Professor Pi-Rex", emoji: "🦖" }];
  const BOUNTY = { 1: { level: "CP2", stars: "⭐" }, 3: { level: "CP1", stars: "⭐⭐" }, 5: { level: "Honors", stars: "⭐⭐⭐" } };
  /* Mystery boxes: what can come out of a box depends on the game. */
  const BOX_POOL = { race: ["double", "shield", "bonus", "freeze"], bounty: ["double", "shield", "bonus", "freeze"], boss: ["double", "shield", "mega", "mega"], territory: ["shield", "steal", "freeze", "freeze"] };
  const SCORE_ICON = { race: "⭐", territory: "⭐", boss: "💥", bounty: "💰" };
  const COLS = 10, ROWS = 6;

  function show(rootId, screenId) {
    document.querySelectorAll("#" + rootId + " > .screen").forEach((s) => (s.hidden = s.id !== screenId));
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtTime = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

  /* ---------------- small effects ---------------- */
  let soundOn = true, actx = null;
  function beep(freqs, dur) {
    if (!soundOn) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      freqs.forEach((f, i) => {
        const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * (dur || 0.09);
        o.type = "triangle"; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.18, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.09) * 1.8);
        o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + (dur || 0.09) * 2);
      });
    } catch (e) {}
  }
  function confetti(colors) {
    const cv = $("confetti"), ctx = cv.getContext("2d");
    cv.width = innerWidth; cv.height = innerHeight; cv.style.display = "block";
    const bits = Array.from({ length: 160 }, () => ({ x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * 0.6, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 4,
      r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.3, c: colors[Math.floor(Math.random() * colors.length)], w: 6 + Math.random() * 8 }));
    let frames = 0;
    (function tick() {
      ctx.clearRect(0, 0, cv.width, cv.height);
      bits.forEach((b) => { b.x += b.vx; b.y += b.vy; b.r += b.vr; ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.fillStyle = b.c; ctx.fillRect(-b.w / 2, -3, b.w, 6); ctx.restore(); });
      if (++frames < 260) requestAnimationFrame(tick); else { ctx.clearRect(0, 0, cv.width, cv.height); cv.style.display = "none"; }
    })();
  }

  /* Territory adjacency, shared rule. */
  function neighbors(i) {
    const r = Math.floor(i / COLS), c = i % COLS, out = [];
    if (r > 0) out.push(i - COLS); if (r < ROWS - 1) out.push(i + COLS);
    if (c > 0) out.push(i - 1); if (c < COLS - 1) out.push(i + 1);
    return out;
  }
  function drawGrid(el, cells, bases, opts) {
    opts = opts || {};
    el.style.gridTemplateColumns = "repeat(" + COLS + ", 1fr)";
    if (el.children.length !== cells.length) {
      el.innerHTML = "";
      cells.forEach((_, i) => { const d = document.createElement(opts.clickable ? "button" : "div"); d.className = "cell"; d.dataset.i = i; if (opts.clickable) d.type = "button"; el.appendChild(d); });
    }
    cells.forEach((owner, i) => {
      const d = el.children[i], prev = d.dataset.owner;
      d.style.background = owner >= 0 ? TEAMS[owner].color : "";
      d.classList.toggle("owned", owner >= 0);
      d.classList.toggle("base", bases.includes(i));
      d.textContent = bases.includes(i) ? TEAMS[bases.indexOf(i)].emoji : "";
      if (prev !== undefined && String(owner) !== prev && owner >= 0) { d.classList.remove("pop"); void d.offsetWidth; d.classList.add("pop"); }
      d.dataset.owner = owner;
      d.classList.toggle("valid", !!(opts.valid && opts.valid.has(i)));
      d.classList.toggle("steal-target", !!(opts.steal && opts.steal.has(i)));
      if (opts.clickable) d.disabled = !(opts.valid && opts.valid.has(i)) && !(opts.steal && opts.steal.has(i));
    });
  }

  /* =====================================================================
     HOST
     ===================================================================== */
  function runHost() {
    $("host").hidden = false;
    document.body.classList.add("is-host");
    show("host", "h-setup");

    const S = { phase: "setup", players: new Map(), byToken: new Map(), usedNames: new Set(), settings: null, topic: null,
      grid: null, bases: [], endsAt: 0, pausedLeft: 0, paused: false, events: [], net: null, code: "", stats: { tries: 0, correct: 0 } };
    let nextId = 1;

    /* ---- setup form ---- */
    const topicSel = $("topicSel"), levelSel = $("levelSel");
    let BANK = [];
    const findTopic = (id) => BANK.find((t) => t.id === id);
    MB_loadBank((err, topics) => {
      BANK = topics || [];
      topicSel.innerHTML = "";
      const ORDER = ["1st Grade Math", "2nd Grade Math", "3rd Grade Math", "4th Grade Math", "5th Grade Math", "6th Grade Math", "7th Grade Math", "8th Grade Math",
        "Algebra 1", "Geometry", "Algebra 2", "Financial Algebra", "Precalculus", "Calculus", "Statistics", "Discrete Math"];
      const courses = [];
      BANK.forEach((t) => { if (courses.indexOf(t.course) < 0) courses.push(t.course); });
      courses.sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99));
      courses.forEach((c) => {
        const g = document.createElement("optgroup"); g.label = c;
        BANK.filter((t) => t.course === c).forEach((t) => g.appendChild(new Option(t.name, t.id)));
        topicSel.appendChild(g);
      });
      const own = document.createElement("optgroup"); own.label = "Other"; own.appendChild(new Option("My own questions (paste them in)", "custom")); topicSel.appendChild(own);
      // Unit listings link here as index.html#unit=<id>; ?unit=<id> works too.
      const want = params.get("unit") || new URLSearchParams(location.hash.replace(/^#/, "")).get("unit");
      topicSel.value = want && findTopic(want) ? want : findTopic("algebra1-systems-of-equations") ? "algebra1-systems-of-equations" : (BANK[0] ? BANK[0].id : "custom");
      if (err) $("bankNote").textContent = "The question bank didn't load (" + err + "). Reload to try again, or paste your own questions.";
      fillLevels();
    });
    let loadingFor = "";
    function fillLevels() {
      const t = findTopic(topicSel.value), prev = levelSel.value;
      if (t && t.needsLoad) {
        if (loadingFor === t.id) return;
        loadingFor = t.id;
        $("skillsBox").hidden = true; $("setupMsg").textContent = "Loading " + t.name + " questions…";
        t.load().then(() => { loadingFor = ""; $("setupMsg").textContent = ""; if (topicSel.value === t.id) fillLevels(); },
          (e) => { loadingFor = ""; $("setupMsg").textContent = "Couldn't load that unit's questions (" + e.message + "). Pick it again to retry."; });
        return;
      }
      levelSel.innerHTML = "";
      if (!t) { levelSel.add(new Option("Mixed", "Mixed")); levelSel.disabled = true; }
      else {
        levelSel.disabled = t.levels.length < 2;
        t.levels.forEach((l) => levelSel.add(new Option(t.levelNames ? t.levelNames[l] : l === "Mixed" ? "Mixed (all levels)" : l, l)));
        levelSel.value = prev && t.levels.indexOf(prev) >= 0 ? prev : t.levels.indexOf("CP1") >= 0 ? "CP1" : t.levels[0];
      }
      $("customBox").hidden = topicSel.value !== "custom";
      $("answersRow").hidden = !t; $("bankNote").hidden = !t && BANK.length > 0;
      $("skillsBox").hidden = !t;
      $("skillList").innerHTML = t ? t.skills.map((sk) => '<label class="skill"><input type="checkbox" value="' + esc(sk.id) + '" checked> ' + esc(sk.name) + "</label>").join("") : "";
      countSkills();
    }
    function chosenSkills() { return [...$("skillList").querySelectorAll("input:checked")].map((i) => i.value); }
    function countSkills() { const t = findTopic(topicSel.value); if (!t) return; const n = chosenSkills().length; $("skillsCount").textContent = n === t.skills.length ? "all " + n : n + " of " + t.skills.length; }
    $("skillList").onchange = countSkills;
    $("skillsAll").onclick = () => { $("skillList").querySelectorAll("input").forEach((i) => (i.checked = true)); countSkills(); };
    $("skillsNone").onclick = () => { $("skillList").querySelectorAll("input").forEach((i) => (i.checked = false)); countSkills(); };
    topicSel.onchange = fillLevels;
    $("customText").oninput = () => { const n = MB_parseCustom($("customText").value).length; $("customCount").textContent = n ? n + " question" + (n === 1 ? "" : "s") + " ready" : ""; };
    function syncSetup() {
      const mode = document.querySelector("input[name=mode]:checked").value;
      const soloInput = document.querySelector("input[name=style][value=solo]");
      soloInput.disabled = mode === "territory";
      $("soloChoice").classList.toggle("disabled", mode === "territory");
      if (mode === "territory") document.querySelector("input[name=style][value=teams]").checked = true;
      $("styleRow").hidden = mode === "boss"; $("classNote").hidden = mode !== "boss";
      const style = document.querySelector("input[name=style]:checked").value;
      $("teamCountRow").hidden = style !== "teams" || mode === "boss";
      $("raceLenRow").hidden = mode !== "race";
    }
    document.querySelectorAll("input[name=mode], input[name=style]").forEach((el) => (el.onchange = syncSetup)); syncSetup();

    $("setupForm").onsubmit = (e) => {
      e.preventDefault();
      const mode = document.querySelector("input[name=mode]:checked").value;
      const settings = { mode, style: document.querySelector("input[name=style]:checked").value, teamCount: +$("teamCount").value,
        topicId: topicSel.value, level: levelSel.value, minutes: +$("minutes").value, raceLen: +$("raceLen").value,
        answers: $("answersSel").value, skills: chosenSkills(), boxes: $("boxesOn").checked };
      if (mode === "boss") settings.style = "solo"; // the whole class against the boss: no teams
      if (mode === "bounty" && settings.topicId === "custom") { $("setupMsg").textContent = "Bounty Board needs a unit from the question bank, because bounties pick CP2, CP1 or Honors problems."; return; }
      if (settings.topicId === "custom") {
        const qs = MB_parseCustom($("customText").value);
        if (qs.length < 3) { $("setupMsg").textContent = "Add at least 3 questions (one per line: question | answer)."; return; }
        S.topic = MB_customTopic(qs);
      } else {
        S.topic = findTopic(settings.topicId);
        if (!S.topic || S.topic.needsLoad) { $("setupMsg").textContent = "Wait for the questions to load, then try again."; return; }
        if (!settings.skills.length) { $("setupMsg").textContent = "Pick at least one skill."; return; }
        if (mode === "bounty" && ["CP2", "CP1", "Honors"].some((l) => S.topic.levels.indexOf(l) < 0)) { $("setupMsg").textContent = "Bounty Board needs easier, standard and harder questions, and this unit's game questions are mostly at one level. Try another game."; return; }
        if (!S.topic.generate(settings.level, settings)) { $("setupMsg").textContent = "The bank has no game questions for those skills at this level. Try another level or more skills."; return; }
      }
      $("setupMsg").textContent = "";
      S.settings = settings;
      if (!S.net) openRoom(); else enterLobby();
    };

    /* ---- room ---- */
    function newCode() { const L = "ABCDEFGHJKLMNPQRSTUVWXYZ"; let c = ""; for (let i = 0; i < 5; i++) c += L[Math.floor(Math.random() * L.length)]; return c; }
    function openRoom(tries) {
      tries = tries || 0;
      $("setupMsg").textContent = "Opening the game room…";
      S.code = params.get("code") && LOCAL ? params.get("code").toUpperCase() : newCode();
      S.net = MB_net.host(S.code, onConnection, () => { $("setupMsg").textContent = ""; enterLobby(); }, (err) => {
        if (err === "unavailable-id" && tries < 4) { S.net.close(); S.net = null; openRoom(tries + 1); return; }
        if (S.phase === "setup") { $("setupMsg").textContent = "Couldn't open the game room (" + err + "). Check the internet connection and try again."; S.net && S.net.close(); S.net = null; }
      });
    }
    const onSite = () => /(^|\.)mrksclassroom\.com$/.test(location.hostname);
    const joinUrl = () => onSite() ? "mrksclassroom.com/battle" : location.host + location.pathname.replace(/index\.html$/, "") + "?join";
    const studentLink = () => (onSite() ? "https://mrksclassroom.com/battle/" : location.origin + location.pathname) + "?room=" + S.code + (LOCAL ? "&local" : "");
    $("copyLinkBtn").onclick = () => {
      const link = studentLink(), done = () => { $("copyLinkBtn").textContent = "✅ Copied!"; setTimeout(() => ($("copyLinkBtn").textContent = "🔗 Copy student link"), 2000); };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(link).then(done, () => prompt("Copy this link for your students:", link));
      else prompt("Copy this link for your students:", link);
    };

    function enterLobby() {
      S.phase = "lobby";
      $("roomCode").textContent = S.code; $("roomCodeMini").textContent = S.code;
      $("joinUrl").textContent = joinUrl(); $("joinUrlMini").textContent = joinUrl();
      $("studentLinkText").textContent = studentLink().replace(/^https?:\/\//, "");
      if (S.settings.style === "teams") balanceTeams(false); else S.players.forEach((p) => (p.team = -1));
      S.players.forEach((p) => sendWelcome(p));
      broadcast({ t: "phase", phase: "lobby" });
      show("host", "h-lobby"); renderLobby();
    }

    function teamSizes() { const n = new Array(S.settings.teamCount).fill(0); S.players.forEach((p) => { if (p.team >= 0 && p.team < n.length) n[p.team]++; }); return n; }
    function smallestTeam() { const n = teamSizes(); return n.indexOf(Math.min(...n)); }
    function balanceTeams(shuffle) {
      const list = [...S.players.values()];
      if (shuffle) for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
      if (shuffle) list.forEach((p, i) => (p.team = i % S.settings.teamCount));
      else list.forEach((p) => { if (!(p.team >= 0 && p.team < S.settings.teamCount)) p.team = -1; });
      if (!shuffle) list.forEach((p) => { if (p.team === -1) p.team = smallestTeam(); });
    }

    function makeName() {
      const { adjectives, animals } = MB_NAMES;
      for (let i = 0; i < 500; i++) {
        const a = adjectives[Math.floor(Math.random() * adjectives.length)], an = animals[Math.floor(Math.random() * animals.length)];
        const name = a + " " + an[0];
        if (!S.usedNames.has(name)) { S.usedNames.add(name); return { name, emoji: an[1] }; }
      }
      const n = "Player " + nextId; S.usedNames.add(n); return { name: n, emoji: "⭐" };
    }

    /* ---- connections ---- */
    function onConnection(conn) {
      let player = null;
      conn.onData = (m) => {
        if (!m || typeof m !== "object") return;
        if (m.t === "hello") {
          const token = String(m.token || "").slice(0, 40);
          player = token && S.byToken.get(token);
          if (player) { if (player.conn && player.conn !== conn) player.conn.close(); player.conn = conn; player.connected = true; }
          else {
            const nm = makeName();
            player = { id: nextId++, token: token || Math.random().toString(36).slice(2), name: nm.name, emoji: nm.emoji, team: -1, conn, connected: true,
              score: 0, correct: 0, tries: 0, streak: 0, best: 0, steals: 0, rerolled: false, problem: null, waitUntil: 0, claim: null };
            if (S.settings && S.settings.style === "teams") player.team = smallestTeam();
            S.players.set(player.id, player); S.byToken.set(player.token, player);
            if (S.phase === "play") addEvent(player.emoji + " " + player.name + " joined the battle");
          }
          sendWelcome(player);
          if (S.phase === "play") { player.problem ? sendProblem(player, true) : nextProblem(player); if (player.claim) sendClaim(player); }
          if (S.phase === "end") player.conn.send(endMessage(player));
          renderAll(); return;
        }
        if (!player) return;
        handle(player, m);
      };
      conn.onClose = () => { if (player && player.conn === conn) { player.connected = false; renderAll(); } };
    }
    function send(p, m) { if (p.conn && p.connected) p.conn.send(m); }
    function broadcast(m) { S.players.forEach((p) => send(p, m)); }
    function publicTeams() { return S.settings.style === "teams" ? TEAMS.slice(0, S.settings.teamCount) : []; }
    function sendWelcome(p) {
      send(p, { t: "welcome", token: p.token, name: p.name, emoji: p.emoji, team: p.team, teams: publicTeams(), canReroll: !p.rerolled && S.phase === "lobby",
        mode: S.settings ? S.settings.mode : "race", phase: S.phase, paused: S.paused, score: p.score, streak: p.streak, steals: p.steals, powers: powers(p), levelNames: S.topic && S.topic.levelNames ? S.topic.levelNames : null });
    }

    function handle(p, m) {
      if (m.t === "reroll" && !p.rerolled && S.phase === "lobby") {
        S.usedNames.delete(p.name); const nm = makeName(); p.name = nm.name; p.emoji = nm.emoji; p.rerolled = true; sendWelcome(p); renderAll(); return;
      }
      if (S.phase !== "play") return;
      const now = Date.now();
      // An answer that can't be taken right now: send the question back so the student isn't stuck.
      const resend = () => { if (p.awaitingBounty) send(p, { t: "bounty-pick" }); else if (p.problem && !p.claim) sendProblem(p, true); };
      if (S.paused) { if (m.t === "answer" || m.t === "skip") resend(); return; }
      if (m.t === "answer") {
        if (!p.problem || m.pid !== p.problem.pid || now < p.waitUntil || now < (p.frozenUntil || 0) || p.claim) { resend(); return; }
        const ans = sanitizeAnswer(m.ans);
        const ok = MB_check(p.problem, ans);
        p.tries++; S.stats.tries++;
        if (ok) {
          p.correct++; p.streak++; p.best = Math.max(p.best, p.streak); S.stats.correct++;
          const mode = S.settings.mode;
          let points = mode === "bounty" ? p.problem.bounty || 1 : 1, boost = false, stealEarned = false, doubled = false;
          if (p.streak % 3 === 0) {
            if (mode === "territory") { p.steals++; stealEarned = true; addEvent(p.emoji + " " + p.name + " earned a ⚔️ steal!"); beep([520, 780]); }
            else { points += 1; boost = true; addEvent(p.emoji + " " + p.name + (mode === "boss" ? " landed a 🔥 critical hit!" : " hit a 🔥" + p.streak + " streak: BOOST!")); beep([660, 880, 1100]); }
          } else beep([700]);
          if (p.double > 0 && mode !== "territory") { points *= 2; p.double--; doubled = true; }
          p.score += points;
          if (mode === "bounty") S.bountyTally[p.problem.bounty || 1]++;
          if (mode === "boss") hitBoss(p, points);
          const box = S.settings.boxes && p.correct % BOX_EVERY === 0 ? openBox(p) : null;
          const claim = mode === "territory" ? prepareClaim(p) : null;
          send(p, { t: "result", correct: true, points, boost, stealEarned, doubled, box, mode, streak: p.streak, score: p.score, steals: p.steals, powers: powers(p) });
          p.problem = null;
          if (S.phase !== "play") { renderAll(); return; }
          if (claim) sendClaim(p); else nextProblem(p);
          checkRaceWin();
        } else {
          const shielded = !!p.shield;
          if (shielded) { p.shield = false; addEvent(p.emoji + " " + p.name + "'s 🛡️ shield saved their streak"); } else p.streak = 0;
          p.waitUntil = now + WRONG_WAIT;
          if (S.settings.mode === "boss") healBoss();
          send(p, { t: "result", correct: false, shielded, answer: p.problem.answerHtml || "", explain: p.problem.explain || "", wait: WRONG_WAIT, streak: p.streak, score: p.score, steals: p.steals, powers: powers(p) });
          p.problem = null; nextProblem(p);
        }
        renderAll();
      } else if (m.t === "skip") {
        if (!p.problem || now < p.waitUntil || p.claim) { resend(); return; }
        p.streak = 0; p.waitUntil = now + SKIP_WAIT;
        send(p, { t: "result", skipped: true, answer: p.problem.answerHtml || "", explain: p.problem.explain || "", wait: SKIP_WAIT, streak: 0, score: p.score, steals: p.steals, powers: powers(p) });
        p.problem = null; nextProblem(p); renderAll();
      } else if (m.t === "claim") {
        doClaim(p, +m.cell);
      } else if (m.t === "bounty") {
        if (!p.awaitingBounty || !BOUNTY[m.tier]) return;
        p.awaitingBounty = false;
        makeProblem(p, BOUNTY[m.tier].level, +m.tier);
      }
    }
    function sanitizeAnswer(a) {
      if (!a || typeof a !== "object") return {};
      const clip = (s) => (s === undefined || s === null ? "" : String(s).slice(0, 60));
      return { value: clip(a.value), index: Number.isInteger(a.index) && a.index >= 0 && a.index < 8 ? a.index : -1 };
    }

    let pidCounter = 1;
    function nextProblem(p) {
      if (S.settings.mode === "bounty") { p.problem = null; p.awaitingBounty = true; send(p, { t: "bounty-pick" }); return; }
      makeProblem(p, S.settings.level, 0);
    }
    function makeProblem(p, level, bounty) {
      let prob = null;
      for (let i = 0; i < 3 && !prob; i++) prob = S.topic.generate(level, S.settings);
      if (!prob) prob = S.topic.generate("Mixed", { answers: S.settings.answers });
      if (!prob) { send(p, { t: "problem", pid: -1, html: "<p>Hang on, the next question is on its way…</p>", kind: "none" }); setTimeout(() => makeProblem(p, level, bounty), 1500); return; }
      prob.pid = pidCounter++;
      if (bounty) prob.bounty = bounty;
      p.problem = prob;
      sendProblem(p);
    }
    function sendProblem(p, resend) {
      const q = p.problem;
      send(p, { t: "problem", pid: q.pid, html: q.html, kind: q.kind, choices: q.choices || null, choicesHtml: q.choicesHtml || null, hint: q.hint || "", bounty: q.bounty || 0,
        waitLeft: Math.max(0, p.waitUntil - Date.now()), resend: !!resend });
    }

    /* ---- boss battle ---- */
    function setupBoss() {
      const b = BOSSES[Math.floor(Math.random() * BOSSES.length)];
      // About 1.6 hits per player per minute of play: a class that keeps answering wins near the end.
      const max = Math.max(15, Math.round(S.players.size * S.settings.minutes * 1.6));
      S.boss = { name: b.name, emoji: b.emoji, max, hp: max, hits: [], angry: 0 };
    }
    function hitBoss(p, dmg) {
      const B = S.boss; if (!B || B.hp <= 0) return;
      B.hp = Math.max(0, B.hp - dmg);
      B.hits.push({ dmg, who: p.emoji, at: Date.now() });
      if (B.angry < 1 && B.hp <= B.max / 2) { B.angry = 1; addEvent("😡 " + B.name + " is getting angry. Halfway there!"); }
      if (B.angry < 2 && B.hp <= B.max / 4) { B.angry = 2; addEvent("😱 " + B.name + " is almost beaten!"); }
      if (B.hp <= 0) { B.defeated = true; addEvent("🏆 The class defeated " + B.name + "!"); setTimeout(endGame, 900); }
    }
    function healBoss() { const B = S.boss; if (!B || B.hp <= 0 || B.hp >= B.max) return; B.hp++; B.hits.push({ heal: 1, at: Date.now() }); }

    /* ---- mystery boxes ---- */
    function powers(p) { return { double: p.double || 0, shield: !!p.shield }; }
    function pickRival(p) {
      const now = Date.now();
      const rivals = [...S.players.values()].filter((q) => q !== p && q.connected && (S.settings.style !== "teams" || q.team !== p.team) && now >= (q.frozenUntil || 0));
      if (!rivals.length) return null;
      rivals.sort((a, b) => b.score - a.score);
      const top = rivals.slice(0, Math.max(1, Math.ceil(rivals.length / 2))); // a freeze goes to someone near the top
      return top[Math.floor(Math.random() * top.length)];
    }
    function openBox(p) {
      const mode = S.settings.mode, pool = BOX_POOL[mode];
      let kind = pool[Math.floor(Math.random() * pool.length)], box;
      if (kind === "freeze") {
        const target = pickRival(p);
        if (!target) kind = mode === "territory" ? "steal" : "bonus";
        else {
          target.frozenUntil = Date.now() + FREEZE_MS;
          send(target, { t: "frozen", ms: FREEZE_MS, by: p.emoji + " " + p.name });
          box = { icon: "🧊", name: "Freeze ray", desc: "You froze " + target.emoji + " " + target.name + " for 6 seconds!" };
          addEvent("🎁 " + p.emoji + " " + p.name + " froze " + target.emoji + " " + target.name + " 🧊");
        }
      }
      if (kind === "double") { p.double = 3; box = { icon: "✨", name: "Double points", desc: "Your next 3 right answers count double." }; }
      if (kind === "shield") { p.shield = true; box = { icon: "🛡️", name: "Streak shield", desc: "Your next wrong answer won't break your streak." }; }
      if (kind === "bonus") { const n = mode === "bounty" ? 3 : 2; p.score += n; box = { icon: "💰", name: "Bonus", desc: "+" + n + " points right now!" }; }
      if (kind === "mega") { p.score += 5; hitBoss(p, 5); box = { icon: "💥", name: "Mega hit", desc: "+5 damage to the boss!" }; }
      if (kind === "steal") { p.steals++; box = { icon: "⚔️", name: "Extra steal", desc: "You can take a square from another team." }; }
      if (kind !== "freeze") addEvent("🎁 " + p.emoji + " " + p.name + " opened a mystery box: " + box.icon + " " + box.name);
      beep([880, 1320, 1760], 0.07);
      return box;
    }

    /* ---- territory ---- */
    function setupGrid() {
      S.grid = new Array(COLS * ROWS).fill(-1);
      const corners = [0, COLS * ROWS - 1, COLS - 1, COLS * (ROWS - 1)];
      S.bases = corners.slice(0, S.settings.teamCount);
      S.bases.forEach((c, t) => (S.grid[c] = t));
    }
    function options(team, canSteal) {
      const free = new Set(), steal = new Set();
      S.grid.forEach((o, i) => {
        if (o !== team) return;
        neighbors(i).forEach((n) => { if (S.grid[n] === -1) free.add(n); else if (S.grid[n] !== team && !S.bases.includes(n)) steal.add(n); });
      });
      // Boxed in with nothing free: any right answer can take a neighbour's square.
      return { free, steal: canSteal || !free.size ? steal : new Set() };
    }
    function prepareClaim(p) {
      const o = options(p.team, p.steals > 0);
      if (!o.free.size && !o.steal.size) return null;
      p.claim = { until: Date.now() + CLAIM_SECONDS * 1000 };
      return p.claim;
    }
    function sendClaim(p) {
      const o = options(p.team, p.steals > 0);
      send(p, { t: "claim", cells: S.grid, bases: S.bases, team: p.team, free: [...o.free], steal: [...o.steal], steals: p.steals,
        secondsLeft: Math.max(1, Math.round((p.claim.until - Date.now()) / 1000)) });
    }
    function doClaim(p, cell) {
      if (!p.claim) return;
      const o = options(p.team, p.steals > 0);
      if (o.free.has(cell)) { S.grid[cell] = p.team; addEvent(p.emoji + " " + p.name + " claimed a square for " + TEAMS[p.team].name); }
      else if (o.steal.has(cell)) {
        const victim = S.grid[cell]; S.grid[cell] = p.team;
        if (p.steals > 0 && o.free.size) p.steals--;
        addEvent(p.emoji + " " + p.name + " ⚔️ stole a square from " + TEAMS[victim].name + "!"); beep([300, 500, 800], 0.07);
      } else { if (o.free.size || o.steal.size) { sendClaim(p); return; } }
      p.claim = null;
      send(p, { t: "claimed", steals: p.steals });
      broadcastGrid();
      nextProblem(p); renderAll();
    }
    function autoClaims() {
      const now = Date.now();
      S.players.forEach((p) => {
        if (!p.claim || now < p.claim.until) return;
        const o = options(p.team, false);
        const choices = [...o.free];
        if (choices.length) doClaim(p, choices[Math.floor(Math.random() * choices.length)]);
        else { p.claim = null; send(p, { t: "claimed", steals: p.steals }); nextProblem(p); }
      });
    }
    let gridTimer = 0;
    function broadcastGrid() {
      clearTimeout(gridTimer);
      gridTimer = setTimeout(() => S.players.forEach((p) => { if (p.claim) sendClaim(p); }), 60);
    }

    /* ---- race ---- */
    function progress() {
      if (S.settings.style === "solo") return [...S.players.values()].map((p) => ({ key: p.id, value: p.score }));
      const n = teamSizes(), tot = new Array(n.length).fill(0);
      S.players.forEach((p) => { if (p.team >= 0) tot[p.team] += p.score; });
      return tot.map((t, i) => ({ key: i, value: n[i] ? t / n[i] : 0 }));
    }
    function checkRaceWin() {
      if (S.settings.mode !== "race") return;
      if (progress().some((r) => r.value >= S.settings.raceLen)) endGame();
    }

    /* ---- game flow ---- */
    function startGame(again) {
      if (!S.players.size) return;
      S.phase = "play"; S.paused = false; S.events = []; S.stats = { tries: 0, correct: 0 };
      S.players.forEach((p) => { p.score = 0; p.correct = 0; p.tries = 0; p.streak = 0; p.best = 0; p.steals = 0; p.claim = null; p.waitUntil = 0; p.problem = null;
        p.double = 0; p.shield = false; p.frozenUntil = 0; p.awaitingBounty = false; });
      S.bountyTally = { 1: 0, 3: 0, 5: 0 }; S.boss = null;
      if (S.settings.mode === "territory") setupGrid();
      if (S.settings.mode === "boss") setupBoss();
      S.endsAt = Date.now() + S.settings.minutes * 60000;
      $("arena").className = "arena " + S.settings.mode + " " + S.settings.style;
      $("arena").innerHTML = "";
      show("host", "h-play");
      $("pauseBtn").textContent = "⏸ Pause";
      broadcast({ t: "phase", phase: "play", mode: S.settings.mode });
      S.players.forEach((p) => { sendWelcome(p); nextProblem(p); });
      addEvent(S.settings.mode === "boss" ? S.boss.emoji + " " + S.boss.name + " appears! Everyone attack!" : again ? "New round. Go!" : "The battle begins. Go!");
      beep([523, 659, 784, 1047], 0.12);
      renderAll();
    }
    function endGame() {
      if (S.phase !== "play") return;
      S.phase = "end";
      S.players.forEach((p) => { p.claim = null; send(p, endMessage(p)); });
      renderEnd(); show("host", "h-end");
      beep([784, 988, 1175, 1568], 0.14);
    }
    function ranking() {
      return [...S.players.values()].sort((a, b) => b.score - a.score || b.correct / Math.max(1, b.tries) - a.correct / Math.max(1, a.tries));
    }
    function teamResults() {
      const out = publicTeams().map((t, i) => ({ i, team: t, value: 0 }));
      if (S.settings.mode === "territory") S.grid.forEach((o) => { if (o >= 0) out[o].value++; });
      else progress().forEach((r) => (out[r.key].value = r.value));
      return out.sort((a, b) => b.value - a.value);
    }
    function endMessage(p) {
      const msg = { t: "end", mode: S.settings.mode, score: p.score, correct: p.correct, tries: p.tries, best: p.best };
      if (S.settings.mode === "boss") { msg.boss = { name: S.boss.name, emoji: S.boss.emoji, won: S.boss.hp <= 0, left: Math.round((S.boss.hp / S.boss.max) * 100) }; return msg; }
      if (S.settings.style === "teams") {
        const tr = teamResults();
        msg.teamPlace = tr.findIndex((r) => r.i === p.team) + 1; msg.teamName = TEAMS[p.team] ? TEAMS[p.team].name : "";
        msg.tie = tr.length > 1 && tr[0].value === tr[1].value;
      } else { const r = ranking(); msg.place = r.indexOf(p) + 1; msg.of = r.length; }
      return msg;
    }

    /* ---- controls ---- */
    $("startBtn").onclick = () => startGame(false);
    $("againBtn").onclick = () => startGame(true);
    $("newGameBtn").onclick = () => { S.phase = "setup"; broadcast({ t: "phase", phase: "lobby" }); show("host", "h-setup"); };
    $("shuffleBtn").onclick = () => { balanceTeams(true); S.players.forEach(sendWelcome); renderLobby(); };
    $("endBtn").onclick = () => { if (confirm("End the game now and show the results?")) endGame(); };
    $("soundBtn").onclick = () => { soundOn = !soundOn; $("soundBtn").textContent = soundOn ? "🔊" : "🔇"; };
    $("pauseBtn").onclick = () => {
      S.paused = !S.paused;
      if (S.paused) S.pausedLeft = S.endsAt - Date.now(); else S.endsAt = Date.now() + S.pausedLeft;
      if (!S.paused) S.players.forEach((p) => { if (p.claim) p.claim.until = Date.now() + CLAIM_SECONDS * 1000; });
      $("pauseBtn").textContent = S.paused ? "▶ Resume" : "⏸ Pause";
      broadcast({ t: "paused", paused: S.paused }); renderAll();
    };
    addEventListener("beforeunload", (e) => { if (S.phase === "play" || S.phase === "lobby") { e.preventDefault(); e.returnValue = ""; } });

    // Player menu (rename / move / remove)
    let menuFor = null;
    document.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-player]");
      const menu = $("playerMenu");
      if (chip) {
        menuFor = S.players.get(+chip.dataset.player); if (!menuFor) return;
        $("menuName").textContent = menuFor.emoji + " " + menuFor.name;
        menu.querySelector("[data-act=move]").hidden = S.settings.style !== "teams" || S.phase !== "lobby";
        const r = chip.getBoundingClientRect();
        menu.style.left = Math.min(innerWidth - 220, r.left) + "px"; menu.style.top = r.bottom + scrollY + 6 + "px"; menu.hidden = false; return;
      }
      const act = e.target.closest("[data-act]");
      if (act && menuFor) {
        const p = menuFor;
        if (act.dataset.act === "rename") { S.usedNames.delete(p.name); const nm = makeName(); p.name = nm.name; p.emoji = nm.emoji; sendWelcome(p); }
        if (act.dataset.act === "move") { p.team = (p.team + 1) % S.settings.teamCount; sendWelcome(p); }
        if (act.dataset.act === "kick") { send(p, { t: "kicked" }); S.players.delete(p.id); S.byToken.delete(p.token); S.usedNames.delete(p.name); if (p.conn) setTimeout(() => p.conn.close(), 300); }
        renderAll();
      }
      menu.hidden = true; menuFor = null;
    });

    /* ---- events ticker ---- */
    function addEvent(text) {
      S.events.unshift({ text, at: Date.now() }); S.events.length = Math.min(S.events.length, 6);
      $("ticker").innerHTML = S.events.map((e, i) => '<div class="tick' + (i === 0 ? " fresh" : "") + '">' + esc(e.text) + "</div>").join("");
    }

    /* ---- rendering ---- */
    let raf = 0;
    function renderAll() { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; if (S.phase === "lobby") renderLobby(); else if (S.phase === "play") renderPlay(); }); }
    function chip(p) {
      return '<button type="button" class="pchip' + (p.connected ? "" : " away") + '" data-player="' + p.id + '"><span class="e">' + p.emoji + "</span>" + esc(p.name) + "</button>";
    }
    function renderLobby() {
      $("playerCount").textContent = S.players.size;
      $("startBtn").disabled = !S.players.size;
      $("shuffleBtn").hidden = S.settings.style !== "teams";
      const box = $("lobbyTeams");
      if (S.settings.style === "teams") {
        box.className = "lobby-teams teams";
        box.innerHTML = publicTeams().map((t, i) => {
          const ps = [...S.players.values()].filter((p) => p.team === i);
          return '<div class="lteam" style="--team:' + t.color + '"><h3>' + t.emoji + " " + t.name + " <small>" + ps.length + "</small></h3>" + (ps.map(chip).join("") || '<p class="empty">Waiting for players…</p>') + "</div>";
        }).join("");
      } else {
        box.className = "lobby-teams solo";
        box.innerHTML = [...S.players.values()].map(chip).join("") || '<p class="empty">Waiting for players…</p>';
      }
    }
    function renderPlay() {
      const arena = $("arena");
      ({ race: renderRace, territory: renderTerritory, boss: renderBoss, bounty: renderBounty })[S.settings.mode](arena);
    }
    function renderRace(arena) {
      const finish = S.settings.raceLen;
      let lanes;
      if (S.settings.style === "teams") {
        const prog = progress();
        lanes = publicTeams().map((t, i) => ({ key: "t" + i, label: t.emoji + " " + t.name, value: prog[i].value, color: t.color, sub: teamSizes()[i] + " players · avg " + prog[i].value.toFixed(1) }));
      } else {
        lanes = [...S.players.values()].map((p) => ({ key: "p" + p.id, label: p.emoji + " " + p.name, value: p.score, color: "hsl(" + ((p.id * 67) % 360) + " 75% 55%)", sub: p.streak >= 3 ? "🔥" + p.streak : "" }));
      }
      arena.style.setProperty("--lanes", lanes.length);
      if (!arena.querySelector(".track")) arena.innerHTML = '<div class="track"><div class="finish-line"><span>FINISH · ' + finish + "</span></div><div class=\"lanes\"></div></div>";
      const wrap = arena.querySelector(".lanes");
      const existing = new Map([...wrap.children].map((el) => [el.dataset.key, el]));
      const leader = Math.max(...lanes.map((l) => l.value), 0);
      lanes.forEach((l) => {
        let el = existing.get(l.key);
        if (!el) { el = document.createElement("div"); el.className = "lane"; el.dataset.key = l.key; el.innerHTML = '<div class="lane-label"></div><div class="lane-run"><div class="trail"></div><div class="rocket">🚀</div></div>'; wrap.appendChild(el); }
        existing.delete(l.key);
        el.style.setProperty("--c", l.color);
        const pct = Math.min(100, (l.value / finish) * 100);
        el.querySelector(".lane-label").innerHTML = "<b>" + esc(l.label) + "</b><small>" + esc(l.sub) + "</small>";
        el.querySelector(".rocket").style.left = "calc(" + pct + "% - " + pct * 0.36 + "px)";
        el.querySelector(".trail").style.width = pct + "%";
        el.classList.toggle("leading", l.value === leader && leader > 0);
      });
      existing.forEach((el) => el.remove());
    }
    function renderBoss(arena) {
      const B = S.boss;
      if (!arena.querySelector(".boss")) arena.innerHTML = '<div class="boss"><div class="boss-name"></div><div class="boss-stage"><div class="boss-sprite"></div><div class="boss-pops"></div></div>' +
        '<div class="hp"><i></i><b></b></div><div class="hitters"><h3>Top hitters</h3><ol></ol></div></div>';
      const pct = (B.hp / B.max) * 100, sprite = arena.querySelector(".boss-sprite");
      arena.querySelector(".boss-name").textContent = B.name;
      sprite.textContent = B.emoji;
      sprite.classList.toggle("angry", B.angry >= 1); sprite.classList.toggle("defeated", B.hp <= 0);
      arena.querySelector(".hp i").style.width = pct + "%";
      arena.querySelector(".hp").classList.toggle("low", pct <= 25);
      arena.querySelector(".hp b").textContent = B.hp + " / " + B.max + " HP";
      const pops = arena.querySelector(".boss-pops");
      B.hits.splice(0).forEach((h) => {
        const el = document.createElement("span");
        el.className = "pop-num" + (h.heal ? " heal" : "");
        el.textContent = h.heal ? "+1 ❤️" : h.who + " −" + h.dmg;
        el.style.left = 15 + Math.random() * 70 + "%";
        pops.appendChild(el); setTimeout(() => el.remove(), 1400);
        if (!h.heal) { sprite.classList.remove("hit"); void sprite.offsetWidth; sprite.classList.add("hit"); }
      });
      arena.querySelector(".hitters ol").innerHTML = ranking().filter((p) => p.score > 0).slice(0, 5).map((p) => "<li>" + p.emoji + " " + esc(p.name) + " <b>" + p.score + "</b></li>").join("");
    }
    function renderBounty(arena) {
      let rows;
      if (S.settings.style === "teams") {
        const prog = progress(), sizes = teamSizes(), tot = new Array(sizes.length).fill(0);
        S.players.forEach((p) => { if (p.team >= 0) tot[p.team] += p.score; });
        rows = publicTeams().map((t, i) => ({ label: t.emoji + " " + t.name, value: prog[i].value, shown: prog[i].value.toFixed(1), sub: tot[i] + " points · " + sizes[i] + " players (average per player)", color: t.color }));
      } else rows = ranking().slice(0, 12).map((p) => ({ label: p.emoji + " " + p.name, value: p.score, shown: p.score, sub: p.streak >= 3 ? "🔥" + p.streak : "", color: "hsl(" + ((p.id * 67) % 360) + " 75% 55%)" }));
      rows.sort((a, b) => b.value - a.value);
      const top = Math.max(1, ...rows.map((r) => r.value)), T = S.bountyTally;
      arena.innerHTML = '<div class="bounty-board"><div class="tally"><span>⭐ ×' + T[1] + '</span><span>⭐⭐ ×' + T[3] + '</span><span>⭐⭐⭐ ×' + T[5] + "</span></div>" +
        rows.map((r, i) => '<div class="brow" style="--c:' + r.color + '"><span class="rank">' + (i + 1) + '</span><span class="bl"><b>' + esc(r.label) + "</b><small>" + esc(r.sub) + '</small></span><span class="bbar"><i style="width:' + (r.value / top) * 100 + '%"></i></span><b class="bv">💰 ' + r.shown + "</b></div>").join("") +
        (S.settings.style !== "teams" && S.players.size > 12 ? '<p class="fine">Top 12 of ' + S.players.size + " players</p>" : "") + "</div>";
    }
    function renderTerritory(arena) {
      if (!arena.querySelector(".grid")) arena.innerHTML = '<div class="terr"><div class="grid host-grid"></div><div class="scoreboard"></div></div>';
      drawGrid(arena.querySelector(".grid"), S.grid, S.bases, {});
      const counts = new Array(S.settings.teamCount).fill(0); S.grid.forEach((o) => { if (o >= 0) counts[o]++; });
      const sizes = teamSizes();
      arena.querySelector(".scoreboard").innerHTML = publicTeams().map((t, i) =>
        '<div class="sb" style="--team:' + t.color + '"><span class="sb-e">' + t.emoji + '</span><span class="sb-n">' + t.name + "<small>" + sizes[i] + ' players</small></span><b class="sb-v">' + counts[i] + "</b></div>").join("") +
        '<div class="sb free"><span class="sb-n">Unclaimed</span><b class="sb-v">' + counts.reduce((a, b) => a - b, S.grid.length) + "</b></div>";
    }
    function renderEnd() {
      const tr = S.settings.style === "teams" ? teamResults() : null;
      const pod = $("podium"), unit = S.settings.mode === "boss" ? " damage" : S.settings.mode === "bounty" ? " pts" : "";
      if (S.settings.mode === "boss") {
        const B = S.boss, won = B.hp <= 0, r = ranking();
        $("winner").innerHTML = won ? "🏆 The class defeated " + esc(B.name) + "!" : B.emoji + " " + esc(B.name) + " got away with " + B.hp + " HP left!";
        $("winner").style.color = won ? "#4ade80" : "#fca5a5";
        const order = [1, 0, 2].filter((i) => r[i] && r[i].score > 0);
        pod.innerHTML = order.map((i) => '<div class="pod" style="--team:' + ["#facc15", "#cbd5e1", "#d97706"][i] + ";--h:" + [100, 72, 52][i] + '%"><div class="pod-name">' + r[i].emoji + " " + esc(r[i].name) + '</div><div class="pod-bar"><b>💥 ' + r[i].score + "</b></div></div>").join("");
        if (won) confetti(["#4ade80", "#facc15", "#38bdf8", "#f472b6"]);
      } else if (tr) {
        const tie = tr.length > 1 && tr[0].value === tr[1].value;
        $("winner").innerHTML = tie ? "It's a tie!" : tr[0].team.emoji + " " + tr[0].team.name + " wins!";
        $("winner").style.color = tie ? "" : tr[0].team.color;
        pod.innerHTML = tr.map((r, k) => '<div class="pod" style="--team:' + r.team.color + ";--h:" + (k === 0 ? 100 : k === 1 ? 72 : k === 2 ? 52 : 40) + '%"><div class="pod-name">' + r.team.emoji + " " + r.team.name + '</div><div class="pod-bar"><b>' +
          (S.settings.mode === "territory" ? r.value + " squares" : "avg " + r.value.toFixed(1) + unit) + "</b></div></div>").join("");
        confetti(tie ? TEAMS.map((t) => t.color) : [tr[0].team.color, "#ffffff", "#fde047"]);
      } else {
        const r = ranking();
        $("winner").innerHTML = r[0] ? r[0].emoji + " " + esc(r[0].name) + " wins!" : "Game over"; $("winner").style.color = "";
        const order = [1, 0, 2].filter((i) => r[i]);
        pod.innerHTML = order.map((i) => '<div class="pod place' + (i + 1) + '" style="--team:' + ["#facc15", "#cbd5e1", "#d97706"][i] + ";--h:" + [100, 72, 52][i] + '%"><div class="pod-name">' + r[i].emoji + " " + esc(r[i].name) + '</div><div class="pod-bar"><b>' + ["🥇", "🥈", "🥉"][i] + " " + r[i].score + unit + "</b></div></div>").join("");
        confetti(["#facc15", "#38bdf8", "#f472b6", "#4ade80"]);
      }
      const acc = S.stats.tries ? Math.round((S.stats.correct / S.stats.tries) * 100) : 0;
      const best = Math.max(0, ...[...S.players.values()].map((p) => p.best));
      $("classStats").textContent = "Class total: " + S.stats.correct + " problems solved · " + acc + "% accuracy · longest streak 🔥" + best;
    }

    /* ---- clock ---- */
    setInterval(() => {
      if (S.phase !== "play") return;
      const left = S.paused ? S.pausedLeft : S.endsAt - Date.now();
      $("clock").textContent = S.paused ? "⏸ " + fmtTime(left) : fmtTime(left);
      $("clock").classList.toggle("low", left < 30000);
      if (!S.paused) { if (left <= 0) endGame(); else if (S.settings.mode === "territory") autoClaims(); }
    }, 250);

    window.__mbHost = S; // for automated tests
  }

  /* =====================================================================
     STUDENT
     ===================================================================== */
  function runStudent() {
    $("student").hidden = false;
    $("backLink").hidden = true;
    show("student", "s-join");
    const C = { conn: null, net: null, code: "", me: null, problem: null, waitUntil: 0, mode: "race", teams: [], claim: null, phase: "join", retry: 0 };

    const codeInput = $("codeInput");
    codeInput.oninput = () => (codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z]/g, ""));
    const preset = (params.get("room") || params.get("code") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5);
    if (preset) codeInput.value = preset;

    $("joinForm").onsubmit = (e) => { e.preventDefault(); connect(codeInput.value.trim()); };
    if (preset.length === 5) setTimeout(() => connect(preset), 0); // the teacher's link carries the code: join straight away

    function tokenKey(code) { return "mathbattle-" + code; }
    function connect(code, quiet) {
      if (code.length !== 5) { $("joinMsg").textContent = "The room code has 5 letters."; return; }
      C.code = code;
      if (!quiet) $("joinMsg").textContent = "Connecting…";
      if (C.net) C.net.close();
      C.net = MB_net.join(code, (conn) => {
        C.conn = conn; C.retry = 0;
        let token = ""; try { token = sessionStorage.getItem(tokenKey(code)) || ""; } catch (e) {}
        conn.onData = onMessage;
        conn.onClose = () => { if (C.phase !== "kicked") reconnect(); };
        conn.send({ t: "hello", token });
      }, (err) => {
        if (C.me) { reconnect(); return; }
        $("joinMsg").textContent = err === "no-game" ? "No game with that code. Check the code on the board." : err === "timeout" ? "Couldn't reach the game. Ask your teacher to check the code." : "Couldn't connect (" + err + "). Try again.";
      });
    }
    function reconnect() {
      if (C.retry > 20) return;
      C.retry++;
      showBanner("Reconnecting…");
      setTimeout(() => connect(C.code, true), Math.min(4000, 600 * C.retry));
    }
    function showBanner(t) { let b = $("netBanner"); if (!b) { b = document.createElement("div"); b.id = "netBanner"; b.className = "net-banner"; document.body.appendChild(b); } b.textContent = t; b.hidden = !t; }

    function onMessage(m) {
      if (!m || !m.t) return;
      showBanner("");
      switch (m.t) {
        case "welcome": {
          try { sessionStorage.setItem(tokenKey(C.code), m.token); } catch (e) {}
          C.me = m; C.mode = m.mode; C.teams = m.teams || [];
          $("pausedOverlay").hidden = !m.paused;
          paintMe();
          if (m.phase === "lobby" || m.phase === "setup") { C.phase = "lobby"; show("student", "s-wait"); }
          break;
        }
        case "phase":
          C.phase = m.phase; if (m.mode) C.mode = m.mode;
          if (m.phase === "lobby") show("student", "s-wait");
          break;
        case "problem": showProblem(m); break;
        case "result": showResult(m); break;
        case "claim": showClaim(m); break;
        case "bounty-pick": showBountyPick(); break;
        case "frozen": showFrozen(m); break;
        case "claimed": C.claim = null; clearInterval(claimTick); if (C.me) { C.me.steals = m.steals; paintStats(); } show("student", "s-play"); break;
        case "paused": $("pausedOverlay").hidden = !m.paused; if (!m.paused && C.claim) C.claim.until = Date.now() + CLAIM_SECONDS * 1000; break;
        case "end": showEnd(m); break;
        case "kicked": C.phase = "kicked"; try { sessionStorage.removeItem(tokenKey(C.code)); } catch (e) {} C.me = null; show("student", "s-join"); $("joinMsg").textContent = "Your teacher removed you from the game."; break;
      }
    }

    function team() { return C.me && C.me.team >= 0 ? C.teams[C.me.team] : null; }
    function paintMe() {
      const me = C.me, t = team();
      $("waitEmoji").textContent = me.emoji; $("waitName").textContent = me.name;
      $("meEmoji").textContent = me.emoji; $("meName").textContent = me.name;
      $("rerollBtn").hidden = !me.canReroll;
      const pill = $("waitTeam");
      pill.hidden = !t; if (t) { pill.textContent = t.emoji + " " + t.name; pill.style.background = t.color; }
      document.documentElement.style.setProperty("--team", t ? t.color : "#6366f1");
      $("meStealsWrap").hidden = C.mode !== "territory";
      $("meScoreIcon").textContent = SCORE_ICON[C.mode] || "⭐";
      const names = me.levelNames || { CP2: "CP2", CP1: "CP1", Honors: "Honors" }, words = { CP2: "Warm-up", CP1: "Standard", Honors: "Challenge" };
      document.querySelectorAll("#s-bounty small[data-level]").forEach((el) => { const l = el.dataset.level; el.textContent = names[l] === words[l] ? names[l] : words[l] + " (" + names[l] + ")"; });
      $("meScoreWrap").title = { boss: "Damage dealt", bounty: "Points" }[C.mode] || "Correct answers";
      paintStats();
    }
    function paintStats() {
      if (!C.me) return;
      $("meScore").textContent = C.me.score || 0; $("meStreak").textContent = C.me.streak || 0; $("meSteals").textContent = C.me.steals || 0;
      $("meStreakWrap").classList.toggle("hot", (C.me.streak || 0) >= 2);
      const pw = C.me.powers || {}, bits = [];
      if (pw.double) bits.push("✨×2 (" + pw.double + ")");
      if (pw.shield) bits.push("🛡️");
      $("mePowers").hidden = !bits.length; $("mePowers").textContent = bits.join(" ");
    }
    $("rerollBtn").onclick = () => { if (C.conn) C.conn.send({ t: "reroll" }); $("rerollBtn").hidden = true; };

    /* ---- problems ---- */
    function showProblem(m) {
      C.problem = m; C.phase = "play";
      $("problem").innerHTML = m.html;
      const f = $("answerForm");
      if (m.kind === "choice-html") {
        f.innerHTML = '<div class="choices">' + m.choicesHtml.map((c, i) => '<button type="button" class="btn choice" data-index="' + i + '"><span class="ltr">' + "ABCDEFGH"[i] + "</span><span>" + c + "</span></button>").join("") + "</div>";
      } else if (m.kind === "choice") {
        f.innerHTML = '<div class="choices">' + m.choices.map((c) => '<button type="button" class="btn choice" data-choice="' + esc(c) + '">' + esc(c) + "</button>").join("") + "</div>";
      } else if (m.kind === "none") {
        f.innerHTML = "";
      } else {
        f.innerHTML = '<input class="single" name="value" maxlength="60" aria-label="Your answer" placeholder="Your answer" spellcheck="false" autocapitalize="off">' + (m.hint ? '<p class="hint">' + esc(m.hint) + "</p>" : "") + '<button class="btn big submit" type="submit">Submit</button>';
      }
      if (m.bounty) $("problem").insertAdjacentHTML("afterbegin", '<div class="bounty-tag">' + { 1: "⭐ 1-point bounty", 3: "⭐⭐ 3-point bounty", 5: "⭐⭐⭐ 5-point bounty" }[m.bounty] + "</div>");
      if (!$("s-claim").hidden) return; // finish claiming first
      show("student", "s-play");
      const wait = m.waitLeft || 0;
      if (wait > 0) C.waitUntil = Math.max(C.waitUntil, Date.now() + wait);
      if (Date.now() >= C.waitUntil) focusFirst();
    }
    function focusFirst() { const i = $("answerForm").querySelector("input"); if (i) i.focus(); }
    function submit(ans) {
      if (!C.problem || Date.now() < C.waitUntil || !C.conn) return;
      C.conn.send({ t: "answer", pid: C.problem.pid, ans });
      C.problem = null;
    }
    $("answerForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const f = e.target;
      if (!C.problem) return;
      if (!f.value) return;
      const v = f.value.value.trim(); if (!v) return; submit({ value: v });
    });
    $("answerForm").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-index], button[data-choice]");
      if (!b) return;
      if (b.dataset.index !== undefined) submit({ index: +b.dataset.index }); else submit({ value: b.dataset.choice });
    });
    $("skipBtn").onclick = () => { if (C.problem && C.conn && Date.now() >= C.waitUntil) { C.conn.send({ t: "skip" }); C.problem = null; } };

    let fbTimer = 0;
    function showResult(m) {
      if (C.me) { C.me.score = m.score; C.me.streak = m.streak; C.me.steals = m.steals; if (m.powers) C.me.powers = m.powers; paintStats(); }
      const fb = $("feedback");
      clearTimeout(fbTimer);
      fb.className = "feedback " + (m.correct ? "good" : "bad");
      if (m.correct) {
        const head = m.mode === "boss" ? (m.boost ? "🔥 Critical hit! −" : "💥 Hit! −") + m.points + " HP"
          : m.mode === "bounty" ? "✅ +" + m.points + " 💰" + (m.boost ? " 🔥" : "")
          : m.boost ? "🚀 BOOST! +" + m.points : m.stealEarned ? "⚔️ Steal earned!" : "✅ Correct! +" + m.points;
        fb.innerHTML = '<div class="fb-big">' + head + "</div>" + (m.doubled ? '<div class="fb-sub">✨ Double points!</div>' : "") +
          (m.streak >= 2 ? '<div class="fb-sub">🔥 ' + m.streak + " in a row</div>" : "") +
          (m.box ? '<div class="fb-box"><div class="fb-box-icon">🎁</div><div><b>Mystery box: ' + m.box.icon + " " + esc(m.box.name) + "</b><br>" + esc(m.box.desc) + "</div></div>" : "");
        const ms = m.box ? 2200 : m.boost || m.stealEarned ? 1100 : 650;
        fb.hidden = false; fbTimer = setTimeout(() => { fb.hidden = true; focusFirst(); }, ms);
        C.waitUntil = Date.now() + ms;
      } else {
        fb.innerHTML = '<div class="fb-big">' + (m.skipped ? "⏭ Skipped" : "❌ Not quite") + "</div>" + (m.shielded ? '<div class="fb-sub">🛡️ Your shield saved your streak!</div>' : "") + '<div class="fb-ans">Answer: <b>' + (m.answer || "") + '</b></div><div class="fb-sub">' + (m.explain || "") + '</div><div class="fb-wait"><i></i></div>';
        fb.querySelector(".fb-wait i").style.animationDuration = m.wait + "ms";
        fb.hidden = false; C.waitUntil = Date.now() + m.wait;
        fbTimer = setTimeout(() => { fb.hidden = true; focusFirst(); }, m.wait);
      }
    }

    /* ---- bounty board ---- */
    function showBountyPick() {
      C.problem = null; C.phase = "play";
      show("student", "s-bounty");
      $("s-bounty").querySelectorAll("button").forEach((b) => (b.disabled = false));
    }
    $("s-bounty").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-tier]"); if (!b || !C.conn || Date.now() < C.waitUntil || Date.now() < C.frozenUntil) return;
      $("s-bounty").querySelectorAll("button").forEach((x) => (x.disabled = true));
      C.conn.send({ t: "bounty", tier: +b.dataset.tier });
    });

    /* ---- freeze ray ---- */
    C.frozenUntil = 0;
    let frozenTick = 0;
    function showFrozen(m) {
      C.frozenUntil = Date.now() + m.ms;
      C.waitUntil = Math.max(C.waitUntil, C.frozenUntil);
      $("frozenBy").textContent = "by " + m.by;
      $("frozenOverlay").hidden = false;
      clearInterval(frozenTick);
      const tick = () => {
        const left = C.frozenUntil - Date.now();
        if (left <= 0) { clearInterval(frozenTick); $("frozenOverlay").hidden = true; focusFirst(); return; }
        $("frozenLeft").textContent = Math.ceil(left / 1000) + "…";
      };
      tick(); frozenTick = setInterval(tick, 200);
    }

    /* ---- territory claim ---- */
    let claimTick = 0;
    function showClaim(m) {
      C.claim = { until: Date.now() + m.secondsLeft * 1000 };
      $("feedback").hidden = true;
      const free = new Set(m.free), steal = new Set(m.steal);
      $("claimTitle").textContent = free.size ? "Claim a square!" : "⚔️ Steal a square!";
      $("claimHelp").innerHTML = free.size ? "Tap a glowing square next to your team's land." + (steal.size ? " Squares with ⚔️ use one of your steals." : "")
        : "No empty squares next to your land. Take one from another team!";
      document.documentElement.style.setProperty("--team", C.teams[m.team] ? C.teams[m.team].color : "#6366f1");
      drawGrid($("claimGrid"), m.cells, m.bases, { clickable: true, valid: free, steal });
      show("student", "s-claim");
      clearInterval(claimTick);
      const tick = () => { const s = Math.max(0, Math.ceil((C.claim ? C.claim.until - Date.now() : 0) / 1000)); $("claimTimer").textContent = s ? "Pick within " + s + "s or we'll pick for you" : ""; };
      tick(); claimTick = setInterval(tick, 300);
    }
    $("claimGrid").addEventListener("click", (e) => {
      const b = e.target.closest("button.cell"); if (!b || b.disabled || !C.claim || !C.conn) return;
      b.classList.add("picked"); C.conn.send({ t: "claim", cell: +b.dataset.i });
    });

    function showEnd(m) {
      C.phase = "end"; C.problem = null; clearInterval(claimTick); $("feedback").hidden = true;
      let title, emoji;
      $("frozenOverlay").hidden = true; clearInterval(frozenTick);
      if (m.boss) {
        title = m.boss.won ? "Your class defeated " + m.boss.name + "!" : m.boss.name + " got away this time!";
        emoji = m.boss.won ? "🏆" : m.boss.emoji;
        $("endEmoji").textContent = emoji; $("endTitle").textContent = title;
        $("endLine").textContent = "You dealt " + m.score + " damage and solved " + m.correct + " of " + m.tries + " problems" + (m.best >= 2 ? " · best streak 🔥" + m.best : "") + ".";
        show("student", "s-end"); if (m.boss.won) confetti(["#4ade80", "#facc15", "#38bdf8", "#f472b6"]);
        return;
      }
      if (m.teamPlace) {
        title = m.tie && m.teamPlace <= 2 ? "It's a tie!" : m.teamPlace === 1 ? m.teamName + " wins!" : m.teamName + " finished #" + m.teamPlace;
        emoji = m.teamPlace === 1 ? "🏆" : "🎉";
      } else { title = m.place === 1 ? "You won!" : "You finished #" + m.place + " of " + m.of; emoji = m.place <= 3 ? ["🥇", "🥈", "🥉"][m.place - 1] : "🎉"; }
      $("endEmoji").textContent = emoji; $("endTitle").textContent = title;
      $("endLine").textContent = "You solved " + m.correct + " of " + m.tries + " problems" + (m.best >= 2 ? " · best streak 🔥" + m.best : "") + ".";
      show("student", "s-end");
      if (emoji === "🏆" || m.place === 1) confetti(["#facc15", "#38bdf8", "#f472b6", "#4ade80"]);
    }
    window.__mbStudent = C; // for automated tests
  }

  if (IS_HOST) runHost(); else runStudent();
})();
