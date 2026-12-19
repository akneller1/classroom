(function () {
  'use strict';
  var title = document.getElementById('activity-title');
  var message = document.getElementById('activity-message');
  var original = document.getElementById('original-link');
  var content = document.getElementById('activity-content');
  var params = new URLSearchParams(window.location.search);
  var path = params.get('path');
  // Presentation-only focus mode. This is NOT authentication or a security boundary.
  var studentFocus = params.get('student') === '1';
  if (studentFocus) document.body.classList.add('student-focus');
  // Keep previously shared viewer links working after the worksheet move.
  if (path === 'Mr_Ks_Algebra_Inequalities_Cheat_Sheet.pdf') {
    window.location.replace('activity.html?path=' + encodeURIComponent('artifacts/inequalities-cheat-sheet/worksheet.pdf'));
    return;
  }
  var match = null;
  function shareableActivity(activity) {
    if (window.MK_GAME_CAPABILITIES) return window.MK_GAME_CAPABILITIES.canShare(activity);
    if (!activity) return false;
    if (/^artifacts\/geometry-congruence-proofs\/index\.html$/.test(activity.path || '')) return true;
    if (/^artifacts\/math-battle\//.test(activity.path || '')) return false; // the teacher shares Math Battle's room link from the game itself
    if (/^worksheet-generator\/algebra2-game\.html\?/i.test(activity.path || '')) return /[?&]game=(flashcards|picture-reveal|detective|escape-room)(?:&|$)/i.test(activity.path);
    if (/^worksheet-generator\//i.test(activity.path || '')) return false;
    if (/jeopardy|showdown|connect-four|inequality-four|tic-tac-toe/i.test(activity.path || '')) return false;
    var name = ((activity.path || '') + ' ' + (activity.title || '')).toLowerCase();
    var types = Array.isArray(activity.type) ? activity.type : [activity.type || ''];
    return types.some(function (type) { return /^(game|interactive)$/i.test(type); }) ||
      /flashcard|cheat.sheet|study.guide|picture.reveal|connect.four|jeopardy|showdown|tic.tac.toe|escape.room|detective|mini.golf|zombie.fence/.test(name);
  }
  var library = window.LIBRARY;
  if (library && Array.isArray(library.courses)) {
    library.courses.forEach(function (course) {
      course.units.forEach(function (unit) {
        unit.artifacts.forEach(function (activity) {
          if (activity.path === path) match = activity;
        });
      });
    });
  }
  // Only embed a known local activity, never an arbitrary URL from a query string.
  if (!match || !/^(?:artifacts|worksheet-generator)\/[a-z0-9_\-/]+\.(?:html|pdf)(?:\?[a-z0-9_=&%+,.~-]*)?(?:#[a-z0-9_=&%+,.~-]*)?$/i.test(match.path) || match.path.indexOf('..') >= 0) {
    title.textContent = 'Activity not found';
    message.textContent = 'This activity could not be found. Choose Home to browse the available activities.';
    return;
  }
  if (studentFocus && !shareableActivity(match)) {
    title.textContent = 'Student link unavailable';
    message.textContent = 'This link is not a student game or study guide.';
    return;
  }
  if (studentFocus) {
    var direct = new URL(match.path, window.location.href);
    if (/\.html(?:[?#]|$)/i.test(match.path)) {
      direct.searchParams.set('student', '1');
      if (window.MK_GAME_CAPABILITIES) window.MK_GAME_CAPABILITIES.studentUrl(direct);
      if (params.has('skills')) direct.searchParams.set('skills', params.get('skills'));
    }
    if (typeof window.location.replace === 'function') window.location.replace(direct.href);
    else window.location.href = direct.href;
    return;
  }
  title.textContent = match.title;
  document.title = match.title + ' | Mr. K’s Classroom';
  original.href = match.path;
  original.textContent = /\.pdf$/i.test(match.path) ? 'Open / print PDF ↗' : 'Open full page ↗';
  original.setAttribute('aria-label', original.textContent + ' (opens in a new tab)');
  original.hidden = studentFocus;
  var linkTypes = Array.isArray(match.type) ? match.type : [match.type || ''];
  var proofsSetup = /^artifacts\/geometry-congruence-proofs\/index\.html$/.test(match.path);
  var allowStudentLink = proofsSetup || linkTypes.some(function (type) { return /^(game|study guide)$/i.test(type); }) || /flashcards|cheat.sheet|study.guide/i.test(match.path+' '+(match.title||''));
  if (!studentFocus && allowStudentLink && shareableActivity(match)) {
    var share = document.getElementById('share-student');
    share.hidden = false;
    if (proofsSetup) share.textContent = 'Set up student link';
    share.addEventListener('click', function () {
      /* The proofs activity has its own panel for choosing what students practice. */
      if (proofsSetup) {
        var f = content.querySelector('iframe');
        try { if (f && f.contentWindow && f.contentWindow.MK_PROOFS_SHARE) { f.contentWindow.MK_PROOFS_SHARE(); return; } } catch (e) {}
        var setup = new URL(match.path, window.location.href); setup.searchParams.set('share', '1'); window.location.href = setup.href; return;
      }
      if (window.TeacherGameShare && window.TeacherGameShare.supports(match.path)) { window.TeacherGameShare.open(match.path); return; }
      var url = new URL(match.path, window.location.href);
      if (/\.html(?:[?#]|$)/i.test(match.path)) url.searchParams.set('student', '1');
      if (window.MK_GAME_CAPABILITIES) window.MK_GAME_CAPABILITIES.studentUrl(url);
      var value = url.href;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(value).then(function () { share.textContent = 'Student link copied!'; }, function () { window.prompt('Copy student link:', value); });
      } else { window.prompt('Copy student link:', value); }
    });
  }
  var details = (window.RESOURCE_DETAILS || {})[match.path];
  var info = document.getElementById('resource-details');
  if (details) {
    var labels = [details.pages + (details.pages === 1 ? ' page' : ' pages')];
    if (details.embeddedKey) labels.push('Answer key included in this PDF');
    if (details.studentOnly) labels.push('Student worksheets only');
    if (details.referenceSheet) labels.push('Reference sheet');
    info.textContent = labels.join(' · ');
    if (details.answerKey && !studentFocus) {
      var key = document.createElement('a');
      key.href = details.answerKey;
      key.target = '_blank';
      key.rel = 'noopener';
      key.textContent = 'Open teacher answer key (' + details.keyPages + (details.keyPages === 1 ? ' page' : ' pages') + ') ↗';
      info.appendChild(key);
    }
  }
  var report = document.getElementById('report-problem');
  report.className = 'report-problem';
  report.href = 'mailto:akneller@gmail.com?subject=' + encodeURIComponent('Resource problem: ' + match.title) + '&body=' + encodeURIComponent('Activity: ' + match.title + '\nLink: ' + location.href);
  report.hidden = false;
  var frame = document.createElement('iframe');
  frame.className = 'activity-frame';
  frame.title = match.title;
  var frameURL = new URL(match.path, window.location.href);
  if (studentFocus && /\.html(?:[?#]|$)/i.test(match.path)) {
    frameURL.searchParams.set('student', '1');
    if (params.has('skills')) frameURL.searchParams.set('skills', params.get('skills'));
  }
  frame.src = frameURL.href;
  frame.allow = 'fullscreen; autoplay';
  frame.setAttribute('allowfullscreen', '');
  message.hidden = true;
  content.appendChild(frame);
})();
