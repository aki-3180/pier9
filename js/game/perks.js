// Solo only: an upgrade picked after each wave, and the chain of kills taken without being hit, which multiplies the score.
'use strict';
/* Each upgrade has levels up to max; fx(l) says what level l gives in all. Three that are not yet at their top are offered at random after
   every wave cleared, and the next wave waits until one is taken. Online (co-op and versus) none of this applies: pl() is always 0 there. */
const PERKS = [
  { id: 'mag', name: '拡張弾倉', max: 3, fx: l => `全武器の弾倉 +${12 * l}%` },
  { id: 'rl', name: '速装填', max: 3, fx: l => `装填の時間 -${8 * l}%` },
  { id: 'rof', name: '速射', max: 3, fx: l => `連射の速さ +${5 * l}%` },
  { id: 'dmg', name: '強装弾', max: 3, fx: l => `威力 +${6 * l}%` },
  { id: 'big', name: '徹甲弾', max: 2, fx: l => `重装機とボスへの威力 +${12 * l}%` },
  { id: 'spd', name: '軽装', max: 2, fx: l => `移動の速さ +${7 * l}%` },
  { id: 'hp', name: '頑丈', max: 3, fx: l => `最大体力 +${10 * l}（取ると +10 回復）` },
  { id: 'leech', name: '回収', max: 3, fx: l => `撃墜するたびに体力 +${1.5 * l}` },
  { id: 'med', name: '救急箱', max: 2, fx: l => `回復箱が +${25 + 8 * l} 回復、少し落ちやすくなる` },
  { id: 'armor', name: '装甲板', max: 2, fx: l => `各波で最初の${l}発を防ぐ（連鎖も切れない）` },
  { id: 'focus', name: '集中', max: 1, fx: () => '撃たれても連鎖が半分残る' }
];
const MEND = { id: 'mend', name: '応急手当', max: 0, fx: () => '体力を全快する' }; // fills the offer once fewer than three upgrades are left
const perk = { lv: {}, open: false, offer: [], armor: 0 };
const pl = id => online ? 0 : perk.lv[id] || 0;
const hpMax = () => 100 + 10 * pl('hp');
const magOf = w => Math.round(w.mag * (1 + 0.12 * pl('mag')));
const rlOf = () => W.rl * (1 - 0.08 * pl('rl'));
const cdOf = () => W.cd / (1 + 0.05 * pl('rof'));
const dmgOf = e => 1 + 0.06 * pl('dmg') + (e.type === 'heavy' || e.T.boss ? 0.12 * pl('big') : 0);
const mvOf = () => 1 + 0.07 * pl('spd');
const heal = n => { P.hp = Math.min(hpMax(), P.hp + n); };

const perkEl = $('perk'), perkList = $('perkList');
function perkOffer(n, gain) { // after wave n is cleared (alone): offer three, unless every upgrade is already at its top. gain: the bonus, said on the panel
  const left = PERKS.filter(p => pl(p.id) < p.max);
  if (online || !left.length) return false;
  const pool = left.slice(); perk.offer = [];
  while (perk.offer.length < 3 && pool.length) perk.offer.push(pool.splice(Math.random() * pool.length | 0, 1)[0]);
  while (perk.offer.length < 3) perk.offer.push(MEND);
  perkList.innerHTML = '';
  perk.offer.forEach((p, k) => {
    const b = document.createElement('button'), l = pl(p.id), h = document.createElement('b'), t = document.createElement('span'), s = document.createElement('small');
    b.type = 'button'; b.className = 'ghost';
    h.textContent = p.name; s.textContent = (touchMode ? '' : `${k + 1}　`) + (p.max ? (l ? `Lv${l} → ${l + 1}` : '新規') : '');
    t.textContent = p.fx(l + 1); b.append(s, h, t);
    b.addEventListener('click', () => perkTake(k)); perkList.append(b);
  });
  $('perkTitle').textContent = `第${n}波 制圧`; $('perkGain').textContent = gain;
  $('perkNote').textContent = touchMode ? '強化を1つ選ぶ。選ぶまで次の波は来ない' : '強化を1つ選ぶ（1〜3 キーかクリック）。選ぶまで次の波は来ない';
  perk.open = true; perkEl.hidden = false; return true;
}
function perkTake(k) {
  const p = perk.offer[k]; if (!perk.open || !p || state !== 'play') return;
  perk.open = false; perkEl.hidden = true;
  if (p === MEND) P.hp = hpMax();
  else {
    perk.lv[p.id] = pl(p.id) + 1;
    if (p.id === 'hp') heal(10);
    if (p.id === 'armor') perk.armor = pl('armor');
    if (p.id === 'mag') WEAPONS.forEach((w, i) => { if (i !== wi) mags[i] = Math.min(mags[i] + magOf(w) - Math.round(w.mag * (1 + 0.12 * (pl('mag') - 1))), magOf(w)); }); // the others grow by the new rounds; the one in hand fills on its next reload
  }
  sfx.pick(); announce(p.name, p.fx(pl(p.id)));
}

/* The chain: every drone shot down without being hit in between adds one. A kill is worth its score times 1 + 0.1 per link already made,
   up to 3x at 20. A hit ends it (half stays with 集中; 装甲板 stops the hit before it gets that far). */
let chain = 0, chainBest = 0;
const chainMul = () => 1 + 0.1 * Math.min(chain, 20);
const chainEl = $('chain');
function chainPaint(broke) {
  chainEl.hidden = online || chain < 2 && !broke;
  if (!chainEl.hidden) chainEl.textContent = broke ? `連鎖 ${broke} 途切れた` : `連鎖 ${chain}　×${chainMul().toFixed(1)}`;
  chainEl.classList.toggle('broke', !!broke); chainEl.classList.toggle('max', !broke && chain >= 20);
  if (broke) { chainEl.classList.remove('pop'); void chainEl.offsetWidth; chainEl.classList.add('pop'); }
}
function chainKill(e) { // a drone down alone: what it scores, then the chain grows
  const pts = Math.round(e.T.score * chainMul());
  chain++; chainBest = Math.max(chainBest, chain);
  if (chain % 5 === 0 && chain <= 20) tone('square', 660 + chain * 22, 990 + chain * 22, 0.1, 0.06);
  chainPaint(); heal(1.5 * pl('leech'));
  return pts;
}
function chainHit() { // we were hit (alone)
  if (chain < 2) { chain = 0; chainPaint(); return; }
  const was = chain; chain = pl('focus') ? chain >> 1 : 0;
  if (chain >= 2) chainPaint(); else chainPaint(was);
}
function perkReset() { perk.lv = {}; perk.open = false; perk.armor = 0; perkEl.hidden = true; chain = chainBest = 0; chainPaint(); }
