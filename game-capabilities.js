/* One source of truth for catalog player labels and student sharing. */
(function(G){
 'use strict';
 function capabilities(a){
  a=a||{};var path=String(a.path||''), title=String(a.title||''), u;
  try{u=new URL(path,G.location.href)}catch(e){return {solo:false,team:false}}
  // Site audit (2026-11-20): read the page name, not the query string; a cache tag such as v=showdown-fix-20261031 made
  // 552 flashcards, board games, detectives, escape rooms and picture reveals look like team-only Showdown games.
  var game=u.searchParams.get('game')||'', name=(game+' '+u.pathname+' '+title).toLowerCase();
  var board=/connect[- ]?(?:four|4)|four-in-a-row|inequality-four|tic[- ]tac[- ]toe/.test(name);
  var teams=/showdown|jeopardy|math-race|rocket-race|math-soccer|number-race|number-soccer|team[- ]race|soccer|relay/.test(name);
  // Team-only engines must take precedence over the generic Game type.
  if(teams)return {solo:false,team:true};
  if(board)return {solo:true,team:true};
  var types=Array.isArray(a.type)?a.type:[a.type||''];
  return {solo:types.some(function(t){return /^(game|study guide)$/i.test(t)})||/flashcard|cheat.sheet|study.guide/.test(name),team:false};
 }
 var PROOFS=/^artifacts\/geometry-congruence-proofs\/index\.html$/; // practice activity with its own student-link setup
 var OWN_ROOM_LINK=/^artifacts\/math-battle\//; // live game: the teacher shares its room link from the game itself
 function canShare(a){if(!a||!a.path||OWN_ROOM_LINK.test(a.path))return false;if(PROOFS.test(a.path))return true;var types=Array.isArray(a.type)?a.type:[a.type||''];if(!types.some(function(t){return /^(game|study guide)$/i.test(t)})&&!/flashcard|cheat.sheet|study.guide/i.test(a.path+' '+a.title))return false;return capabilities(a).solo;}
 function studentUrl(url){var c=capabilities({path:url.href,type:'Game'});if(c.solo&&c.team)url.searchParams.set('mode','solo');return url;}
 G.MK_GAME_CAPABILITIES={get:capabilities,canShare:canShare,studentUrl:studentUrl};
})(window);
