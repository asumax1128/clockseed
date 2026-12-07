#!/usr/bin/env node
/* みんなのときまきタウン：住人クエストと時計塔の段階の実測プローブ（Ver. 1.50・設計書 docs/design_quest_goal.md §1・§2-4 と比べる）
   使い方：node tools/quest_econ_probe.js [seed=1] [回数=400]
   - ゲームの表と関数は index.html を ?debug=1 で開いて __clockseed.quests.econ() から読む（ここに数値を書き写さない）。
     ・各町Lvの注文の平均経験値（itemAvailable で注文に出る品の orderExp の平均 × LV_EXP_MUL。施設は解放Lvで建てた町）
     ・住人ごとの家のLvと、各話が実際に開く町Lv（questItemsOf の品が itemAvailable で出せる最初のLv。博物館・釣りの解放も）
     ・採掘の表（MINE_TABLE・階の広さ・1日の上限）と、1年分の時刻で引いた釣りの抽選（fishRoll）
   - 模型（設計書 §「経験値の模型」と同じ形）：
     ・1日の注文数は12件（〔実〕の標準ペース）。Lv15〜17 は ×1.21、Lv18〜19 は ×1.31 の上乗せ（設計書の補正と同じ。補正なしも出す）
     ・住人の話：1日に1・2・3話。家が出た日から、話が開くLv・前の話の翌日・同時3件の条件で、開いた日に終える（品をそろえる時間は入れない）
     ・博物館の束：畑の恵み＝Lv3、加工の匠＝Lv6＋1日、特産品＝Lv9＋1日、変種＝sd01 と3話目の変種で8種（もらった翌日に収穫・寄贈）、
       川の幸＝Lv5 から1日 F 匹を釣る（フナ・コイ・アユ・ナマズ・ウナギがそろう日）、山の幸＝Lv6 から1日 M 回を掘る（石・銅・鉄・銀・金・宝石がそろう日）
       （ガチャで変種を引く分は入れていない＝クエストだけの遅い側）
   - Ver. 1.52：注文以外の経験値（固定値。Lv倍率なし）も入れる
     ・ドリル：1日15問（5問×3セット）全問正解で +15/日（EXP_DRILL×15）
     ・収穫：注文のペースに合わせて自然に出る分＝1日の注文数×注文1件あたりの収穫回数（econ の harv）×EXP_HARVEST
     ・建設：施設は解放Lvに届いた時点で建てて +10、進化は 1日後・3日後に1回ずつ +10（最大Lv3）
     ・日ごとの新しい解放（levelUnlocks からレシピを除く。「町」は区域と家を合わせて1つ）を、クエスト3話/日の到達日で数える
*/
'use strict';
const path = require('path');
const SEED = process.argv[2] || '1', RUNS = Number(process.argv[3]) || 400;
function mulberry32(a) { return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

async function readGame() {
  const { chromium } = require('playwright');
  const b = await chromium.launch(), ctx = await b.newContext();
  await ctx.addInitScript(w => localStorage.setItem('clockseed.seedwish', w), SEED);
  const pg = await ctx.newPage(), URL = 'file://' + path.join(__dirname, '..', 'index.html') + '?debug=1&intro=0';
  await pg.goto(URL); await pg.waitForTimeout(600);
  const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  s.tutorial.done = true; s.tutorial.step = 10; s.townExp = await pg.evaluate(() => window.__clockseed.expNeed(18));
  await ctx.addInitScript(v => { if (sessionStorage.getItem('m') !== '1') { sessionStorage.setItem('m', '1'); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(s));
  await pg.goto(URL); await pg.waitForTimeout(700);
  const E = await pg.evaluate(() => window.__clockseed.quests.econ(60000));
  await b.close(); return E;
}

const XP = [10, 15, 25];
function run(E, o, rng) {
  const { perDay = 1, quest = true, corr = true, fishPerDay = 6, digsPerDay = 6, ordersPerDay = 12, drillsPerDay = 15, extra = true, seasonal = false } = o;
  const wk0 = Math.floor(rng() * 28), SEAS = ['冬', '春', '夏', '秋'];   // seasonal：始めた日の季節（週替わり）をランダムにして、その週の抽選で釣る
  const lvOf = x => { let l = 1; for (const r of E.lvRate) if (x >= r.need) l = r.lv; return l; };
  const rate = l => { const r = E.lvRate[l - 1]; return ordersPerDay * r.avg * r.mul * (corr ? (l >= 18 ? 1.31 : l >= 15 ? 1.21 : 1) : 1) +
    (extra ? ordersPerDay * r.harv * E.expFix.harvest + drillsPerDay * E.expFix.drill : 0); };
  const buildQ = [];   // [日, 経験値]：建設・進化の完成
  const onLv = (l, at) => { if (!extra) return; for (const u of E.builds) if (u === l) { buildQ.push([at, E.expFix.build], [at + 1, E.expFix.build], [at + 3, E.expFix.build]); }
    const np = (E.plotsAt[l] || 0) - (E.plotsAt[l - 1] || 0); if (l >= 2 && np > 0 && E.expFix.plot) buildQ.push([at + 0.5, E.expFix.plot * np]); };   // 直し回：畑の完成 1区画 +2（増えた区画は半日で作る想定）
  const R = Object.entries(E.epOpen).map(([rid, v]) => ({ rid, h: v.house, open: v.eps, seed: v.seed, ep: 0, last: -9 }));
  let x = 0, t = 0, day = -1; const dt = 0.02, lvDay = { 1: 0 }, doneAt = {}, seeds = ['sd01'], seedDay = { sd01: 0 };
  // 釣り・採掘は、その日に届いた町Lvで1日ぶんずつ進める
  const fishW = Object.entries(E.fish), fishSum = fishW.reduce((a, [, n]) => a + n, 0);
  const rollFish = d => { const W = seasonal ? Object.entries(E.fishSeason[SEAS[Math.floor((d + wk0) / 7) % 4]]) : fishW, S = seasonal ? W.reduce((a, [, n]) => a + n, 0) : fishSum;
    let r = rng() * S; for (const [k, n] of W) { if ((r -= n) < 0) return k; } return W[0][0]; };
  const needFish = new Set(['funa', 'koi', 'ayu', 'namazu', 'unagi']), needMine = new Set(['stone', 'copper_ore', 'iron_ore', 'silver_ore', 'gold_ore', 'gem']);
  const band = f => f <= 5 ? 1 : f <= 10 ? 2 : f <= 15 ? 3 : 4;
  const mineRoll = f => { const tb = E.mine.table[band(f)]; let r = rng(); for (const [k, p] of tb) { if ((r -= p) < 0) return k; } return 'empty'; };
  let floor = 1, cells = null, digsLeft = 0; const newFloor = () => { const n = E.mine.size[floor - 1] ** 2, st = Math.floor(rng() * Math.ceil(n * 0.6)); cells = Array.from({ length: n }, (_, i) => i === st ? 'stairs' : mineRoll(floor)); for (let i = n - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; } };
  const fishGot = new Set(), mineGot = new Set(); let riverDay = null, mtnDay = null, mineDeep = 1;
  const B = {};
  while (t < 300) {
    const lv = lvOf(x);
    if (Math.floor(t) !== day) {
      day = Math.floor(t);
      if (quest) { let n = 0; const act = R.filter(r => r.ep < 3 && lv >= r.h && lv >= r.open[r.ep] && r.last < day);
        for (const r of act) { if (n >= perDay) break; x += XP[r.ep]; r.ep++; r.last = day; n++; if (r.ep === 3) { doneAt[r.rid] = day; if (/^sd/.test(r.seed) && !seeds.includes(r.seed)) { seeds.push(r.seed); seedDay[r.seed] = day + 1; } } } }
      if (lv >= E.unlock.fish && riverDay === null) { for (let i = 0; i < fishPerDay; i++) fishGot.add(rollFish(day)); if ([...needFish].every(k => fishGot.has(k))) riverDay = day; }
      if (lv >= E.unlock.mine && mtnDay === null) {
        digsLeft = Math.min(digsPerDay, E.mine.cap[floor - 1]);
        while (digsLeft > 0) { if (!cells) newFloor(); const c = cells.pop(); digsLeft--; if (c === 'stairs') { floor++; mineDeep = floor; cells = null; } else mineGot.add(c); if (!cells || !cells.length) { if (cells && !cells.length) { floor++; cells = null; } } }
        if ([...needMine].every(k => mineGot.has(k))) mtnDay = day;
      }
      const L = l => lvDay[l] === undefined ? Infinity : lvDay[l];
      B.field = L(3); B.craft = L(6) + 1; B.specialty = L(9) + 1; B.river = riverDay === null ? Infinity : riverDay + 0.5; B.mountain = mtnDay === null ? Infinity : mtnDay + 0.5;
      B.variants = seeds.length >= 8 ? Object.values(seedDay).sort((a, b) => a - b)[7] + 1 : Infinity;
    }
    x += rate(lv) * dt; t += dt;
    for (let i = buildQ.length - 1; i >= 0; i--) if (buildQ[i][0] <= t) { x += buildQ[i][1]; buildQ.splice(i, 1); }
    const l2 = lvOf(x); for (let l = lv + 1; l <= l2; l++) { lvDay[l] = t; onLv(l, t); } if (t > 120) break;
  }
  const bundlesAt = d => Object.values(B).filter(v => v <= d).length, doneBy = d => Object.values(doneAt).filter(v => v <= d).length;
  const stageDay = (lv, nb, nr) => { for (let d = 0; d < 300; d++) if ((lvDay[lv] || 999) <= d && bundlesAt(d) >= nb && doneBy(d) >= (nr === 'all' ? R.length : nr)) return d; return Infinity; };
  return { lvDay, doneAt, B, mineDeep, stages: [[6, 1, 1], [9, 2, 3], [12, 3, 7], [15, 5, 14], [18, 6, 'all']].map(a => stageDay(...a)), allDone: Math.max(...Object.values(doneAt), -1), n: R.length,
    doneAtLv: lv => doneBy(Math.floor(lvDay[lv] || 999)), bundlesAtLv: lv => bundlesAt(lvDay[lv] || 999) };
}
const med = a => { const s = a.slice().sort((p, q) => p - q); return s[Math.floor(s.length / 2)]; };
const pct = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const f1 = v => (v === Infinity ? '—' : v.toFixed(1));

const TARGET = { 2: 0.2, 3: 0.8, 4: 1.8, 5: 2.8, 6: 4.2, 7: 5.4, 8: 6.6, 9: 7.8, 10: 8.8, 11: 9.4, 12: 10.0, 13: 10.5, 14: 11.0, 15: 11.5, 16: 13.0, 17: 13.5, 18: 16.5 };
(async () => {
  const E = await readGame();
  if (process.argv.includes('--fit')) {     // 閾値の当てはめ：Lv2 から順に、クエスト3話/日の到達日が TARGET になる累計経験値を探す（10単位）
    for (let L = 2; L <= 18; L++) {
      let lo = E.lvRate[L - 2].need + 10, hi = 200000;
      while (hi - lo > 10) { const mid = Math.round((lo + hi) / 20) * 10; E.lvRate[L - 1].need = mid; for (let k = L; k < 24; k++) E.lvRate[k].need = 1e9;
        const r = run(E, { perDay: 3 }, mulberry32(1)); if ((r.lvDay[L] || 1e9) < TARGET[L]) lo = mid; else hi = mid; }
      E.lvRate[L - 1].need = hi;
    }
    console.log('当てはめ：' + E.lvRate.slice(0, 18).map(r => r.need).join(', ')); return;
  }
  console.log('seed ' + SEED + '：住人 ' + Object.keys(E.epOpen).length + '人');
  const late = Object.entries(E.epOpen).flatMap(([rid, v]) => v.eps.map((L, e) => [rid, e, L, v.house + e])).filter(([, , L, base]) => L !== base);
  console.log('話が開くLv：家のLv＋話数より遅れる話 ' + late.length + '件' + (late.length ? '（' + late.map(([r, e, L, b]) => r + '-' + (e + 1) + ' Lv' + L + '/' + b).join(' ') + '）' : ''));
  console.log('注文1件の平均経験値（×Lv倍率）：' + [2, 6, 9, 13, 15, 17, 18].map(l => 'Lv' + l + ' ' + (E.lvRate[l - 1].avg * E.lvRate[l - 1].mul).toFixed(1)).join('・'));
  console.log('注文1件あたりの収穫回数：' + [2, 4, 6, 9, 12, 15, 18].map(l => 'Lv' + l + ' ' + E.lvRate[l - 1].harv.toFixed(2)).join('・'));
  console.log('町Lvの閾値：' + E.lvRate.slice(1, 20).map(r => 'Lv' + r.lv + ' ' + r.need).join(' '));
  const fs = Object.entries(E.fish).sort((a, b) => b[1] - a[1]), ftot = fs.reduce((a, [, n]) => a + n, 0);
  console.log('釣りの抽選（1年分の時刻）：' + fs.map(([k, n]) => k + ' ' + (100 * n / ftot).toFixed(1) + '%').join('・'));
  console.log('採掘の表：' + Object.entries(E.mine.table).map(([b, tb]) => '帯' + b + ' ' + tb.map(([k, p]) => k + ' ' + (100 * p).toFixed(1) + '%').join('・')).join(' ／ ') + '　1日の上限（1〜20階）' + E.mine.cap.slice(0, 20).join(','));
  const LVS = [6, 9, 12, 15, 17, 18, 20];
  console.log('\n=== 目標との比較（補正あり・1日12注文・クエスト3話/日・ドリル15問/日） ===');
  { const r = run(E, { perDay: 3 }, mulberry32(1)); console.log(Object.keys(TARGET).map(l => 'Lv' + l + ' ' + f1(r.lvDay[l]) + '/' + TARGET[l] + (Math.abs((r.lvDay[l] || 99) - TARGET[l]) > 0.7 && l != 18 ? '✕' : '')).join('  '));
    const perDayN = {}; for (let l = 2; l <= 25; l++) { if (r.lvDay[l] === undefined) continue; const d = Math.floor(r.lvDay[l]) + 1; perDayN[d] = (perDayN[d] || 0) + E.unlocks[l - 1].n; }
    console.log('日ごとの新しい解放（レシピ除く・カレンダー日＝到達日の切り捨て+1）：' + Object.entries(perDayN).map(([d, n]) => d + '日目 ' + n + (n > 9 && d > 1 ? '✕' : '')).join('・'));
    console.log('Lv6 ' + (Math.floor(r.lvDay[6]) + 1) + '日目・Lv7 ' + (Math.floor(r.lvDay[7]) + 1) + '日目' + (Math.floor(r.lvDay[6]) === Math.floor(r.lvDay[7]) ? '（同じ日✕）' : ''));
    console.log('Lvごとの解放数：' + E.unlocks.slice(1).map(u => 'Lv' + u.lv + ' ' + u.n).join(' ')); }
  for (const corr of [true, false]) {
    console.log('\n=== 町Lvの到達日（' + (corr ? '設計書と同じ後半の補正あり' : '補正なし') + '・1日12注文・ドリル15問・収穫・建設込み） ===');
    const base = run(E, { quest: false, corr }, mulberry32(1));
    console.log('クエストなし   ' + LVS.map(l => 'Lv' + l + ' ' + f1(base.lvDay[l])).join('  '));
    for (const pd of [1, 2, 3]) { const r = run(E, { perDay: pd, corr }, mulberry32(1)); console.log('クエスト' + pd + '話/日 ' + LVS.map(l => 'Lv' + l + ' ' + f1(r.lvDay[l])).join('  ') + '  全員の3話目 ' + r.allDone + '日目'); }
  }
  { const r = run(E, { perDay: 3, extra: false }, mulberry32(1)); console.log('（参考）注文以外の経験値なし・クエスト3話/日 ' + LVS.map(l => 'Lv' + l + ' ' + f1(r.lvDay[l])).join('  ')); }
  console.log('\n=== 町Lvに届いた日に3話目まで終えた住人（補正あり） ===');
  for (const pd of [1, 2, 3]) { const r = run(E, { perDay: pd }, mulberry32(1)); console.log(pd + '話/日：' + [6, 9, 12, 15, 16, 17, 18].map(l => 'Lv' + l + '→' + r.doneAtLv(l)).join(' ') + '（全' + r.n + '人）'); }
  for (const pd of [3, 1]) {
    console.log('\n=== 博物館の束と塔の段階（' + RUNS + '回の中央値［90%点］・補正あり・クエスト' + pd + '話/日） ===');
    for (const [fishPerDay, digsPerDay, seasonal] of [[6, 6, false], [6, 6, true], [3, 3, false], [9, 9, false]]) {
      const rs = Array.from({ length: RUNS }, (_, i) => run(E, { perDay: pd, fishPerDay, digsPerDay, seasonal }, mulberry32(1000 + i)));
      if (seasonal) process.stdout.write('〔季節あり：週替わりの季節・7〜23時に釣る〕');
      const col = f => { const a = rs.map(f); return f1(med(a)) + '［' + f1(pct(a, 0.9)) + '］'; };
      const fromUnlock = (f, u) => r => f(r) - (u(r) || 0);
      console.log('釣り' + fishPerDay + '匹/日・採掘' + digsPerDay + '回/日：川の幸 ' + col(r => r.B.river) + '日（解放から ' + col(fromUnlock(r => r.B.river, r => r.lvDay[E.unlock.fish])) + '）・山の幸 ' + col(r => r.B.mountain) + '日（解放から ' + col(fromUnlock(r => r.B.mountain, r => r.lvDay[E.unlock.mine])) + '）・変種 ' + col(r => r.B.variants) + '日・特産品 ' + col(r => r.B.specialty) + '日');
      console.log('   段階4（Lv15・5束・14人）' + col(r => r.stages[3]) + '日・段階5（Lv18・6束・全員）' + col(r => r.stages[4]) + '日・Lv15 ' + col(r => r.lvDay[15]) + '日・Lv18 ' + col(r => r.lvDay[18]) + '日・全員の3話目 ' + col(r => r.allDone) + '日');
    }
  }
})();
