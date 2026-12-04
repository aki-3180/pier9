// The standings table.
'use strict';
// Standings: most kills first, then fewest deaths. Equal kills share a rank. In a team mode the teams come first, each with its players under it.
// The hill rule (hl): most seconds held first (whole seconds, as shown), then most kills; equal seconds share a rank.
const hillSec = v => Math.floor(v + 1e-6);
function standings(hl = hillRule()) {
  const all = [{ n: myName, c: myCol(), k: net.k, d: net.d, h: net.h, me: 1, t: teamOf(mySlot()) }];
  for (const r of remotes.values()) all.push({ n: r.name, c: r.col, k: r.k, d: r.d, h: r.h || 0, me: 0, t: r.team });
  const v = r => hl ? hillSec(r.h) : r.k;
  all.sort((a, b) => v(b) - v(a) || (hl ? b.k - a.k : a.d - b.d) || b.me - a.me); for (const r of all) r.rk = 1 + all.filter(o => v(o) > v(r)).length;
  return all;
}
function boardRows(all, limit, tp, hl = hillRule()) { // limit: rows on the small board in play. When there are more players than rows, the last row is always our own
  if (!tp) { let rows = all; if (all.length > limit) { rows = all.slice(0, limit); if (!rows.some(r => r.me)) rows[limit - 1] = all.find(r => r.me); } return rows; }
  const T = new Map(); for (const r of all) { let t = T.get(r.t); if (!t) T.set(r.t, t = { team: r.t, k: 0, d: 0, h: 0, ps: [] }); t.k += r.k; t.d += r.d; t.h += r.h || 0; t.ps.push(r); }
  const v = t => hl ? hillSec(t.h) : t.k;
  const ts = [...T.values()].sort((a, b) => v(b) - v(a) || (hl ? b.k - a.k : a.d - b.d)); for (const t of ts) t.rk = 1 + ts.filter(o => v(o) > v(t)).length;
  const rows = []; for (const t of ts) { rows.push(t); for (const p of t.ps) if (limit > 8 || p.me) rows.push(p); } // the small board: each team's total and our own line
  return rows;
}
// The two number columns: kills and deaths; in co-op drones shot down and times down; in the hill rule seconds held and kills
function drawBoard(el, all, rows, co, hl) {
  const a = r => hl ? hillSec(r.h) : r.k, b = r => hl ? r.k : r.d;
  const sig = all.length + '|' + (co ? 1 : 0) + (hl ? 1 : 0) + '|' + rows.map(r => r.ps ? ['T', r.team, r.rk, a(r), b(r)].join(',') : [r.rk, r.n, r.c, a(r), b(r), r.me].join(',')).join('|'); if (el._sig === sig) return false; el._sig = sig;
  const cell = (tr, tag, cls, text) => { const c = document.createElement(tag); c.className = cls; c.textContent = text; tr.append(c); return c; };
  const small = el === vsBoardEl, head = document.createElement('tr'), cols = document.createElement('colgroup');
  for (const c of ['rk', 'nm', 'k', 'd']) { const x = document.createElement('col'); x.className = c; cols.append(x); } // fixed widths, so the small board does not jump as names change
  const goal = !co && R.lim > 0 ? `・${R.lim}${hl ? '秒' : 'キル'}先取` : ''; cell(head, 'th', '', small ? `${all.length}人${goal}` : `順位（${all.length}人）${goal}`).colSpan = 2;
  cell(head, 'th', '', co ? '撃墜' : hl ? '陣地' : '撃破'); cell(head, 'th', '', co ? '倒れた' : hl ? '撃破' : '被撃破');
  el.textContent = ''; el.append(cols, head);
  for (const r of rows) {
    const tr = document.createElement('tr'), dot = document.createElement('i');
    if (r.ps) { tr.className = 'tm'; cell(tr, 'td', 'rk', r.rk); const nm = cell(tr, 'td', 'nm', ''), bb = document.createElement('b'); bb.textContent = teamName(r.team); dot.style.background = COLORS[Math.max(0, r.team) % COLORS.length][1]; nm.append(dot, bb); cell(tr, 'td', 'k', a(r)); cell(tr, 'td', 'd', b(r)); }
    else { if (r.me) tr.className = 'me'; cell(tr, 'td', 'rk', rows.some(o => o.ps) ? '' : r.rk); const nm = cell(tr, 'td', 'nm', r.n); dot.style.background = r.c; nm.prepend(dot); cell(tr, 'td', 'k', a(r)); cell(tr, 'td', 'd', b(r)); }
    el.append(tr);
  }
  return true;
}
function vsBoard(el, limit) { const all = standings(), hl = hillRule(); return drawBoard(el, all, boardRows(all, limit, teamPlay(), hl), coop, hl); }
