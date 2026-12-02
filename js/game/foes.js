// Alone only: the drones being harder to match the upgrades, which drones each wave brings, and the newer drones' moves
// (the splitter's young, the mender, the bomber's bombs, the shield boss and its nodes). Co-op and versus keep the drones as they were.
'use strict';
/* Harder alone: a drone's health grows 4.5% a wave (online 2%), a boss has half as much again, and everything that hits the player
   does 2% more a wave, up to +60% at wave 30 (applied in damage()). */
const SOLO_HP = 0.045, SOLO_BOSS = 1.5;
const foeMul = () => online ? 1 : 1 + 0.02 * Math.min(wave, 30);
const SOLO_BOSSES = ['boss', 'wall', 'spread', 'charge', 'sniper']; // alone, from wave 20, one every fifth wave in this order
// the i-th drone of an ordinary wave n alone: a heavy every sixth from wave 4, a mender every eighth from wave 8,
// a bomber every seventh from wave 10, otherwise splitters (from wave 6), rams (from 2) and scouts at random
function soloType(n, i) {
  if (n >= 4 && i % 6 === 5) return 'heavy';
  if (n >= 8 && i % 8 === 3) return 'medic';
  if (n >= 10 && i % 7 === 2) return 'bomb';
  const r = Math.random();
  if (n >= 6 && r < Math.min(0.1 + n * 0.005, 0.2)) return 'split';
  return n >= 2 && Math.random() < Math.min(0.133 + n * 0.0083, 0.3) ? 'ram' : 'scout';
}
const FIRST = { 6: '分裂機に注意　倒すと子機3機に分かれる', 8: '修理機は仲間を直す　先に落とせ', 10: '爆撃機は真上から爆弾を落とす　赤い輪から出ろ' }; // said when each first comes

// the mender: every 1.5 s it mends every other drone within 14 m by 12% of its health (a boss by 1%)
function mend(e, dt) {
  if ((e.cd -= dt) > 0) return; e.cd = 1.5; let any = false;
  for (const o of enemies) {
    if (o === e || o.hp >= o.max || Math.hypot(o.x - e.x, o.y - e.y, o.z - e.z) > 14) continue;
    o.hp = Math.min(o.max, o.hp + o.max * (o.T.boss ? 0.01 : 0.12)); fx(o.x, o.y, o.z, 1.6 * o.T.scale, '#6dff8a', 0.3); any = true;
  }
  if (any) fx(e.x, e.y, e.z, 3, '#6dff8a', 0.35);
}

// the bomber's bombs: a red ring where the player stood, the bomb falling into it, and 1.4 s later a blast of 20 within 3 m
const bombs = [], bombR = 3;
const ringGeo = new THREE.RingGeometry(bombR - 0.25, bombR, 36), discGeo = new THREE.CircleGeometry(bombR - 0.25, 36), bombGeo = new THREE.SphereGeometry(0.3, 10, 8);
function dropBomb(e, t) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xff3b2e, transparent: true, opacity: 0.7, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const ring = mk(ringGeo, mat, t.x, t.y + 0.06, t.z), disc = mk(discGeo, mat.clone(), t.x, t.y + 0.05, t.z); ring.rotation.x = disc.rotation.x = -Math.PI / 2; disc.material.opacity = 0.12;
  const ball = mk(bombGeo, darkMat, e.x, e.y - 0.6, e.z);
  bombs.push({ ring, disc, ball, x: t.x, y: t.y, z: t.z, y0: e.y - 0.6, x0: e.x, z0: e.z, t: 1.4 }); tone('sine', 900, 300, 0.5, 0.05);
}
function bombStep(dt, up) {
  for (let i = bombs.length - 1; i >= 0; i--) {
    const b = bombs[i], k = 1 - Math.max(0, b.t -= dt) / 1.4;
    b.ball.position.set(b.x0 + (b.x - b.x0) * k, b.y0 + (b.y - b.y0) * k * k, b.z0 + (b.z - b.z0) * k);
    b.ring.material.opacity = 0.45 + 0.35 * Math.sin(time * 24);
    if (b.t > 0) continue;
    fx(b.x, b.y + 0.8, b.z, 7, COL.sodium, 0.35); fx(b.x, b.y + 0.5, b.z, 3.5, '#ffffff', 0.2); sfx.boom();
    bombGone(b); bombs.splice(i, 1);
    if (up && Math.hypot(P.x - b.x, P.z - b.z) < bombR + 0.3 && Math.abs(P.y - b.y) < 2.5) { damage(20, b.x, b.z); if (state === 'over') return; }
  }
}
function bombGone(b) { scene.remove(b.ring, b.disc, b.ball); b.ring.material.dispose(); b.disc.material.dispose(); }
function bombsClear() { bombs.forEach(bombGone); bombs.length = 0; }

/* The shield boss (防壁機): four nodes circle it, and while any is up its shots do nothing to it (a pale shell shows round it).
   Once all four are down it can be hurt, until it puts up four more 12 s later (8 s at half health). It fires bursts of five (seven at half). */
function wallAct(e, dt, t, d, ty) {
  const up = enemies.some(o => o.owner === e);
  if (up !== e.shielded) { e.shielded = up; if (!up) { e.rt = e.half ? 8 : 12; announce('盾が全部落ちた', `${e.rt}秒で張り直す　いま本体を撃て`); tone('square', 520, 1040, 0.25, 0.08); } }
  if (!up && (e.rt -= dt) <= 0) {
    for (let k = 0; k < 4; k++) { spawnEnemy('node', e); const n = enemies[enemies.length - 1]; n.owner = e; n.slot = k; }
    e.shielded = true; if (e.seen) announce(`${e.T.name} 盾を張り直した`, '盾を落とせ'); e.seen = true;
  }
  if (e.burst > 0 && (e.bt -= dt) <= 0) { shootBolt(e, 8, t); e.burst--; e.bt = 0.15; }
  if ((e.cd -= dt) <= 0 && e.y < ty + 2) { if (d < e.T.range + 12 && !blocked(e.x, e.y, e.z, t.x, t.ey - 0.3, t.z)) { e.burst = e.half ? 7 : 5; e.bt = 0; e.cd = e.half ? 2.6 : 3.4; } else e.cd = 0.4; }
}
function nodeStep(e) { // a node keeps its place in the ring round its boss
  const o = e.owner, a = time * 0.9 + e.slot * Math.PI / 2;
  if (o) { e.x = o.x + Math.cos(a) * 4.4; e.z = o.z + Math.sin(a) * 4.4; e.y = o.y + Math.sin(time * 2 + e.slot) * 0.6; }
  e.g.position.set(e.x, e.y, e.z); e.g.rotation.y = -a;
}
