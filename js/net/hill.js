// The hill, a versus rule: who stands in it, counting our own seconds, its ring and beam on the map, and its line in the HUD.
'use strict';
/* The hill (MAP.hill): a standing cylinder in the middle of the map. A player gains a point a second while they (in a team mode, their team) are the only side in it.
   In it means alive, not choosing a gun, not away, not dropped out, and with the feet inside the cylinder. Nobody counts during the countdown.
   Each page judges this for itself, from where it stands and where the others last said they were, adds the seconds to net.h and sends them (ht) with its state,
   as it does its kills; the others only read the totals, so no page has to be in charge and nothing has to be handed over when someone leaves.
   In a team only the lowest-numbered teammate in the hill counts, so a team gains one a second however many of it stand there.
   For the moment it takes two pages to hear of each other (a tenth of a second or so), both may count, or neither, as someone steps in. */
const hillPlay = () => online && pvp && hillRule() && !!MAP.hill;
const inHill = (x, y, z) => { const H = MAP.hill; return !!H && y >= H.y0 && y <= H.y1 && Math.hypot(x - H.x, z - H.z) <= H.r; };
// st: as this page sees it — free (nobody), ours (only us or our team), theirs (only one other side), fight (two sides or more). who: the side holding it ({ name, col, mine })
const hill = { st: 'free', who: null, me: false, sndAt: 0 };
const HILL_FREE = '#f2f5f0';
function hillStep(dt, away) {
  if (!hillPlay()) { hill.st = 'free'; hill.who = null; hill.me = false; return; }
  const tp = teamPlay(), myT = teamOf(mySlot()), sides = new Map(); let lower = false;
  hill.me = !away && net.dead <= 0 && !net.pick && !(net.cd > 0) && !net.ending && inHill(P.x, P.y, P.z);
  if (hill.me) sides.set(tp ? 'T' + myT : 'P' + R.you, { name: tp ? teamName(myT) : myName, col: myCol(), mine: true });
  for (const r of remotes.values()) {
    r.inHill = r.alive && !r.ghost && !r.away && inHill(r.tx, r.tpy, r.tz); // where it last said it was, not where it is drawn on its way there
    if (!r.inHill) continue;
    const mine = tp && r.team === myT, key = tp ? 'T' + r.team : 'P' + r.n;
    if (mine && r.n < R.you) lower = true; // a teammate with a lower number counts for the team
    if (!sides.has(key)) sides.set(key, { name: tp ? teamName(r.team) : r.name, col: r.col, mine });
  }
  const was = hill.st;
  hill.who = sides.size === 1 ? [...sides.values()][0] : null;
  hill.st = !sides.size ? 'free' : sides.size > 1 ? 'fight' : hill.who.mine ? 'ours' : 'theirs';
  if (hill.st === 'ours' && hill.me && !lower) net.h += dt;
  if (hill.st !== was && state === 'play' && time - hill.sndAt > 0.8) { // a short cue when it changes hands (not every flicker at the edge)
    hill.sndAt = time;
    if (hill.st === 'ours') tone('sine', 660, 990, 0.14, 0.06); else if (hill.st === 'fight') tone('square', 440, 330, 0.14, 0.05); else if (hill.st === 'theirs') tone('triangle', 560, 280, 0.18, 0.06);
  }
}
const hillCol = () => hill.st === 'fight' ? COL.alarm : hill.who ? hill.who.col : HILL_FREE;
function hillText() {
  if (hill.st === 'fight') return '陣地 争奪中';
  if (hill.st === 'ours') return hill.me ? '陣地 確保中' : '陣地 味方が確保中';
  if (hill.st === 'theirs') return `陣地 ${hill.who.name}が確保`;
  return '陣地 空き';
}
// the HUD line under the health bar
const hillRowEl = $('hillRow'), hillTextEl = $('hillText');
function hillHud() {
  const on = hillPlay(); if (hillRowEl.hidden === on) hillRowEl.hidden = !on; if (!on) return;
  const t = hillText(), col = hillCol();
  if (hillTextEl.textContent !== t) hillTextEl.textContent = t;
  if (hillRowEl._c !== col) { hillRowEl._c = col; hillRowEl.style.setProperty('--hc', col); }
  hillRowEl.classList.toggle('fight', hill.st === 'fight');
}
/* On the map: a ring on the floor, a faint disc inside it, and a beam of light standing out of it, seen from afar (no fog on them).
   White while free; the holder's colour; red, pulsing, while fought over. Also shown over the map behind the room screen when the room is set to the hill. */
const hillG = new THREE.Group(); hillG.visible = false; scene.add(hillG); let hillFor = null;
const hillBeamTex = canvasTex(4, 64, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
const hillMats = {
  ring: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  disc: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  beam: new THREE.MeshBasicMaterial({ map: hillBeamTex, color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, fog: false })
};
function hillDraw() { // each frame, before drawing
  const H = MAP && MAP.hill, on = !!H && (hillPlay() || (state === 'lobby' && hillRule()));
  hillG.visible = on; if (!on) return;
  if (hillFor !== MAP) { // built again for each map: its own size and floor
    hillFor = MAP; for (const m of hillG.children) m.geometry.dispose(); hillG.clear();
    const flat = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = y; hillG.add(m); };
    flat(new THREE.RingGeometry(H.r - 0.22, H.r, 72), hillMats.ring, H.fy + 0.05); flat(new THREE.CircleGeometry(H.r - 0.22, 72), hillMats.disc, H.fy + 0.04);
    const bh = H.bh || 7, beam = new THREE.Mesh(new THREE.CylinderGeometry(H.r, H.r, bh, 72, 1, true), hillMats.beam); beam.position.y = H.fy + bh / 2; hillG.add(beam);
    hillG.position.set(H.x, 0, H.z);
  }
  const play = hillPlay(), col = play ? hillCol() : HILL_FREE, pulse = play && hill.st === 'fight' ? 0.55 + 0.45 * Math.sin(performance.now() / 90) : 1;
  for (const k in hillMats) hillMats[k].color.set(col);
  hillMats.ring.opacity = 0.9 * pulse; hillMats.disc.opacity = 0.1 * pulse; hillMats.beam.opacity = 0.3 * pulse;
}
