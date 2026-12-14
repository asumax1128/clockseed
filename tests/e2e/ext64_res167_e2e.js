// Ver. 1.67「時計塔を大きく／ガチャの月と柵の解像度」の通しテスト（Ver. 1.67 実装指示）
//  ① 時計塔：表示の枠は 60×154（絵は下端そろえ）。足もと・歩く障害物は今までの枠（30×77）のまま。
//     文字盤の中心は絵の無地の文字盤（#f5ecd9 の塊の重心）に合い、針は文字盤の中心から出る。段階を変えても振り子・歯車の窓と鐘の位置は動かない
//  ② ガチャ演出のキャンバス：内部解像度が論理（200×176）の2倍（400×352）。月が描かれる（論理の座標のまま）
//  ③ 柵：杭・横板・縦板の絵は2倍の格子（8×20・32×14・8×20）。表示の枠は今までどおり（4×10・16×7・4×10）
//  ④ 版 Ver. 1.67・セーブ v26・GAME_ID はちょうど1回・JS エラー 0
//  ⑤ 住人のおねがいは上位互換品でもOK：作物のお届けは変種で、加工品のお届けは特上版で達成できる。通常品があるときは通常品から消費（足りない分だけ上位品）。
//     必要品の表示に「（変種でも可）」「（特上でも可）」。サブクエのお届けでも同じ
//     （補足）「見せて」型も合計で達成（消費なし）・進み具合の分子は合計・なぞなぞは変種／特上版だけでも正解・混ざった所持は通常品から
//  ⑥ 畑を続けて作れる：確定したあとも次の未建設の畑の配置が続く（帯に「続けて次の畑の場所を選べます（あと○区画・所持○G）」）。
//     「やめる」で通常に戻る。ゴールドが尽きる／上限に達すると自動で終わり、理由を伝える。チュートリアル中は1つで終わる
//     （補足）上限＝いまの町Lvの区画数（activePlots）。「あと○区画」は未建設かつ工事中でない区画の数
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  async function boot(save, w = 1180, h = 820) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    if (save) await ctx.addInitScript(v => { if (!sessionStorage.getItem('__boot')) { sessionStorage.setItem('__boot', '1'); localStorage.clear(); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(save));
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(URL);
    await pg.waitForFunction(() => { try { return !!(window.__clockseed && window.__clockseed.goal); } catch (e) { return false; } }, null, { timeout: 20000 });
    await pg.waitForTimeout(600);
    return pg;
  }
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => f.split('.').reduce((o, p) => o[p], window.__clockseed)(...a), [f, a]);

  // ---------- ④ 版・セーブ・ビーコン ----------
  const html = fs.readFileSync('/home/user/clockseed/index.html', 'utf8');
  let FRESH;
  {
    const pg = await boot(null);
    ok((await pg.textContent('.tver')).trim() === 'Ver. 1.67', '④ タイトルの版が Ver. 1.67', await pg.textContent('.tver'));
    FRESH = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
    ok(FRESH.saveVersion === 26, '④ セーブは v26 のまま', FRESH.saveVersion);
    ok(html.split("var GAME_ID='clockseed';").length - 1 === 1, '④ 集計ビーコン（GAME_ID）がちょうど1回');
    await pg.context().close();
  }

  // ---------- ① 時計塔 ----------
  {
    const pg = await boot(null);
    const R = await H(pg, 'res167');
    ok(R.towerFrame[0] === 60 && R.towerFrame[1] === 154, '① 時計塔の表示の枠は 60×154', JSON.stringify(R.towerFrame));
    ok(Math.abs(R.towerHp - 120) < .01, '① 絵（120×240）は枠の幅に合わせて 60×120、下端そろえ', R.towerHp);
    ok(R.towerFoot.w === 30 && R.towerFoot.h === 77, '① 足もとの枠は今までどおり 30×77', JSON.stringify(R.towerFoot));
    const sol = R.towerSolid[0], fx = await pg.evaluate(() => window.__clockseed.fixedInfo().tower);
    ok(R.towerSolid.length === 1 && sol.w === 30 + 6 && sol.h === 77 + 3 && Math.abs(sol.x - (fx.x - 15 - 3)) < .01 && Math.abs(sol.y - (fx.y - 77)) < .01, '① 歩く障害物の範囲は今までの枠のまま（30×77＋余白）', JSON.stringify(sol), JSON.stringify(fx));
    // 文字盤の中心：絵の無地の文字盤（#f5ecd9）の塊の重心を測り直して、枠の座標に直したものと一致
    const face = await pg.evaluate(() => { const W = window.__clockseed.world160, s = W.spr('tower'), T = W.tower(), hi = s.hi, d = hi.getContext('2d').getImageData(0, 0, hi.width, hi.height).data;
      let n = 0, sx = 0, sy = 0; const seen = new Uint8Array(hi.width * hi.height), isD = i => d[i * 4] === 0xf5 && d[i * 4 + 1] === 0xec && d[i * 4 + 2] === 0xd9 && d[i * 4 + 3] > 0;
      // 文字盤のあたり（絵の y 100〜150）の連結した塊でいちばん大きいもの
      let best = null;
      for (let y = 100; y < 150; y++) for (let x = 0; x < hi.width; x++) { const i = y * hi.width + x; if (seen[i] || !isD(i)) continue;
        const st = [i], pts = []; seen[i] = 1; while (st.length) { const j = st.pop(); pts.push(j); const jx = j % hi.width, jy = (j - jx) / hi.width;
          for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const qx = jx + ax, qy = jy + ay; if (qx < 0 || qy < 0 || qx >= hi.width || qy >= hi.height) continue; const q = qy * hi.width + qx; if (!seen[q] && isD(q)) { seen[q] = 1; st.push(q); } } }
        if (!best || pts.length > best.length) best = pts; }
      for (const j of best) { sx += j % hi.width + .5; sy += Math.floor(j / hi.width) + .5; n++; }
      const kx = s.width / hi.width, ky = s.hp / hi.height, top = s.height - s.hp;
      return { n, cx: sx / n * kx - kx * .5, cy: top + (sy / n) * ky - ky * .5, R: Math.sqrt(n / Math.PI) * kx, T }; });
    ok(face.n > 500 && Math.abs(face.cx - face.T.cx) < .3 && Math.abs(face.cy - face.T.cy) < .3, '① 文字盤の中心は測り直した無地の文字盤の重心と一致（新しい枠の座標）', JSON.stringify({ n: face.n, cx: +face.cx.toFixed(2), cy: +face.cy.toFixed(2), T: [face.T.cx, face.T.cy] }));
    ok(Math.abs(face.T.R - face.R) < .8, '① 文字盤の上の絵の半径は、無地の文字盤の大きさに合う', face.T.R, +face.R.toFixed(2));
    // 段階ごとの上の絵（4倍）：針・振り子・歯車・鐘の位置
    const st = await pg.evaluate(async () => {
      const C = window.__clockseed, W = C.world160, s = W.spr('tower'), T = W.tower(), S4 = 4, w = s.width * S4, h = s.height * S4;
      const load = u => new Promise(r => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); r(g.getImageData(0, 0, im.width, im.height).data); }; im.src = u; });
      const pics = []; for (let k = 0; k <= 5; k++) pics.push(await load(C.quests.towerPicURL(k, S4)));
      const diffBox = (a, c, f) => { const bb = [1e9, 1e9, -1, -1]; let n = 0, sx = 0, sy = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4;
        if (Math.abs(a[o] - c[o]) + Math.abs(a[o + 1] - c[o + 1]) + Math.abs(a[o + 2] - c[o + 2]) < 24) continue; const bx = (x + .5) / S4, by = (y + .5) / S4; if (f && !f(bx, by)) continue;
        n++; sx += bx; sy += by; bb[0] = Math.min(bb[0], bx); bb[1] = Math.min(bb[1], by); bb[2] = Math.max(bb[2], bx); bb[3] = Math.max(bb[3], by); }
        return { n, bb: bb.map(v => +v.toFixed(2)), cx: n ? +(sx / n).toFixed(2) : 0, cy: n ? +(sy / n).toFixed(2) : 0 }; };
      const near = (bx, by) => Math.hypot(bx - T.cx, by - T.cy) <= T.R + .5;
      const hands = diffBox(pics[3], pics[4], near);   // 段階3→4 で増えるのは針（10:10）
      const atC = (() => { const o = (Math.floor(T.cy * S4) * w + Math.floor(T.cx * S4)) * 4, a = pics[4], c = pics[3]; return Math.abs(a[o] - c[o]) + Math.abs(a[o + 1] - c[o + 1]) + Math.abs(a[o + 2] - c[o + 2]); })();
      const pend = [2, 3, 4, 5].map(k => diffBox(pics[0], pics[k], (bx, by) => bx >= T.pend.x - 2 && bx <= T.pend.x + T.pend.w + 2 && by >= T.pend.y - 2 && by <= T.pend.y + T.pend.h + 2));
      const gear = [3, 4, 5].map(k => diffBox(pics[0], pics[k], (bx, by) => T.winX.some(wx => Math.abs(bx - wx) <= 6) && Math.abs(by - T.gearY) <= 6));
      const bell = diffBox(pics[4], pics[5], (bx, by) => by < T.cy - T.R - 2);
      return { T, hands, atC, pend, gear, bell, kx: s.width / s.hi.width, top: s.height - s.hp };
    });
    ok(st.hands.n > 0 && st.atC > 24, '① 段階4：針が描かれ、文字盤の中心の点が針の根もと', st.hands.n, st.atC);
    ok(st.hands.bb[0] >= st.T.cx - st.T.R - .5 && st.hands.bb[2] <= st.T.cx + st.T.R + .5 && st.hands.bb[1] >= st.T.cy - st.T.R - .5 && st.hands.bb[3] <= st.T.cy + st.T.R + .5, '① 針は文字盤の中におさまる', JSON.stringify(st.hands.bb));
    ok(st.hands.cx < st.T.cx + .5 && st.hands.cy < st.T.cy + .5, '① 段階4の 10:10：針は中心から左上と右上へ（重心が中心の上側）', st.hands.cx, st.hands.cy, st.T.cx, st.T.cy);
    ok(st.pend.every(p => p.n > 0) && st.pend.slice(0, 3).every(p => JSON.stringify(p.bb) === JSON.stringify(st.pend[0].bb)), '① 振り子の窓：段階2〜4で位置が同じ（段階5は振り子が揺れる）', JSON.stringify(st.pend.map(p => p.bb)));
    ok(st.pend.every(p => p.bb[0] >= st.T.pend.x - 1.6 && p.bb[2] <= st.T.pend.x + st.T.pend.w + 1.6), '① 振り子の窓は文字盤の真下（窓の枠の中）', JSON.stringify(st.pend[0].bb), JSON.stringify(st.T.pend));
    ok(st.gear.every(g => g.n > 0 && JSON.stringify(g.bb) === JSON.stringify(st.gear[0].bb)), '① 歯車の窓：段階3〜5で位置が同じ', JSON.stringify(st.gear.map(g => g.bb)));
    const bx0 = 54 * st.kx, bx1 = 66 * st.kx, by0 = st.top + 66 * st.kx - .5, by1 = st.top + 77 * st.kx + .5;
    ok(st.bell.n > 0 && st.bell.bb[0] >= bx0 && st.bell.bb[2] <= bx1 && st.bell.bb[1] >= by0 && st.bell.bb[3] <= by1, '① 段階5の金の鐘は鐘楼の開口部（絵の x 54〜65・y 66〜76）の中', JSON.stringify(st.bell.bb), [bx0, by0, bx1, by1].map(v => +v.toFixed(2)).join(','));
    // 町の画面：塔の絵は 60 の幅で描かれる（塔の右どなりの砂時計の吹き出しは塔に重ならない）
    await pg.screenshot({ path: '/home/user/clockseed/screenshots/ext64_tower_town.png' });
    await pg.context().close();
  }

  // ---------- ② ガチャのキャンバス ----------
  {
    const s = JSON.parse(JSON.stringify(FRESH)); s.tutorial.done = true; s.tutorial.step = 10; s.gold = 99999; s.townExp = 870; s.drill.shards = 5000; s.gacha.firstUsed = true; s.gacha.total = 5; s.seenAt = Date.now();
    const pg = await boot(s);
    if (await pg.locator('#titleScreen').isVisible()) { await pg.evaluate(() => document.getElementById('titleContinue').click()); await pg.waitForTimeout(500); }
    await pg.evaluate(() => document.getElementById('gachaHud').click()); await pg.waitForTimeout(200);
    await pg.evaluate(() => { [...document.querySelectorAll('#gachaBody .gbtns button')].find(x => x.textContent.includes('1回引く')).click(); });
    await pg.waitForTimeout(2600);
    const g = await H(pg, 'gachaFx');
    ok(g.active && g.res.lw === 200 && g.res.lh === 176, '② 論理の座標は 200×176 のまま', JSON.stringify(g.res));
    ok(g.res.w === 400 && g.res.h === 352 && g.res.gr === 2, '② キャンバスの内部解像度は論理の2倍（400×352）', JSON.stringify(g.res));
    ok(g.moon && g.moon.x === 176 && g.moon.y === 22 && g.moon.r === 9 && g.moon.nightF > 0, '② 月が描かれる（論理の位置・半径はそのまま）', JSON.stringify(g.moon));
    const px = await pg.evaluate(() => { const c = document.getElementById('gachaCv'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, W = c.width;
      const at = (x, y) => { const o = (y * W + x) * 4; return d[o] + d[o + 1] + d[o + 2]; };
      // 月の左の縁（論理 x 167〜176・y 13〜31）の明るい画素：内部解像度の格子で、縁の段の数を数える
      let lit = 0, rows = new Set(); for (let y = 26; y < 62; y++) for (let x = 334; x < 352; x++) if (at(x, y) > 600) { lit++; rows.add(y); }
      const edge = []; for (let y = 26; y < 62; y++) { let x0 = -1; for (let x = 330; x < 352; x++) if (at(x, y) > 600) { x0 = x; break; } edge.push(x0); }
      return { lit, rows: rows.size, edge }; });
    ok(px.lit > 100 && px.rows >= 30, '② 月の明るい部分が内部解像度の行ごとに描かれる（拡大しても丸い）', px.lit, px.rows);
    const oddX = px.edge.filter(x => x > 0 && x % 2 === 1).length;
    ok(oddX > 0, '② 月の縁は論理の1ドットより細かい段で丸くなる（内部の奇数の列にも縁がある）', JSON.stringify(px.edge));
    const cv = await pg.locator('#gachaCv').boundingBox(); const k = cv.width / 200;
    await pg.screenshot({ path: '/home/user/clockseed/screenshots/ext64_gacha_moon.png', clip: { x: cv.x + 150 * k, y: cv.y, width: 50 * k, height: 44 * k } });
    await pg.context().close();
  }

  // ---------- ③ 柵 ----------
  {
    const s = JSON.parse(JSON.stringify(FRESH)); s.tutorial.done = true; s.tutorial.step = 10; s.seenAt = Date.now();
    const pg = await boot(s);
    const R = await H(pg, 'res167');
    const want = { post: [4, 10, 8, 20], railH: [16, 7, 32, 14], railV: [4, 10, 8, 20] };
    for (const k of Object.keys(want)) { const f = R.fence[k], [w, h, hw, hh] = want[k];
      ok(f.w === w && f.h === h, '③ ' + k + '：表示の枠は今までどおり ' + w + '×' + h, JSON.stringify(f));
      ok(f.hw === hw && f.hh === hh, '③ ' + k + '：絵は2倍の格子 ' + hw + '×' + hh, JSON.stringify(f)); }
    const art = await pg.evaluate(() => { const S = window.__clockseed.world160; return ['post', 'railH', 'railV'].map(k => { const hi = S.spr(k).hi, d = hi.getContext('2d').getImageData(0, 0, hi.width, hi.height).data, cols = new Set();
      for (let i = 0; i < d.length; i += 4) if (d[i + 3]) cols.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]); return [k, cols.size]; }); });
    ok(art.every(([, n]) => n >= 6), '③ 3つの絵とも木目・継ぎ目・釘・上下の陰影の色を使う（6色以上）', JSON.stringify(art));
    await H(pg, 'camSet', 150, 70, 4); await pg.waitForTimeout(400);
    await pg.screenshot({ path: '/home/user/clockseed/screenshots/ext64_fence.png' });
    await pg.context().close();
  }

  // ---------- ⑤ おねがいは上位互換品でもOK ----------
  {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    await ctx.addInitScript(() => localStorage.setItem('clockseed.seedwish', '1'));
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(URL); await pg.waitForTimeout(600);
    const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
    const K = await pg.evaluate(() => ({ B: Object.fromEntries(Object.entries(window.__clockseed.constants().BUILDINGS).map(([k, v]) => [k, v.unlockLv])), need: Array.from({ length: 21 }, (_, i) => window.__clockseed.expNeed(i + 1)) }));
    s.tutorial.done = true; s.tutorial.step = 10; s.gold = 5000; s.townExp = K.need[14];
    for (const [k, u] of Object.entries(K.B)) if (u <= 15) s.buildings[k] = { startedAt: 1000, builtAt: 1000, jobs: [], lv: 1 };
    await ctx.addInitScript(v => { if (sessionStorage.getItem('__mut') !== '1') { sessionStorage.setItem('__mut', '1'); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(s));
    await pg.goto(URL);
    await pg.waitForFunction(() => { try { const q = window.__clockseed && window.__clockseed.quests; return !!(q && q.state() && q.state().quests); } catch (e) { return false; } }, null, { timeout: 20000 });
    await pg.waitForTimeout(600);
    const Q = (m, ...a) => pg.evaluate(([m, a]) => m.split('.').reduce((o, p) => o[p], window.__clockseed.quests)(...a), [m, a]);
    // 町にいる住人の本編から「作物1品のお届け（変種がある）」と「加工品1品のお届け（特上版がある）」をさがす
    const pick = await pg.evaluate(() => { const Q = window.__clockseed.quests, D = Q.data(), rids = Q.houses().map(h => h.rid).filter(Boolean); let crop = null, prod = null;
      for (const rid of rids) D[rid].eps.forEach((q, i) => { if (q.type !== 'deliver' || i > 2) return; const ks = Object.keys(q.need); if (ks.length !== 1) return; const k = ks[0];
        if (!crop && Q.variantsOf(k).length) crop = { rid, i, k, n: q.need[k], v: Q.variantsOf(k)[0] };
        if (!prod && !Q.variantsOf(k).length && Q.accepts(k, 'pr_' + k)) prod = { rid, i, k, n: q.need[k], v: 'pr_' + k }; });
      return { crop, prod, rids }; });
    ok(!!pick.crop && !!pick.prod, '⑤ 作物のお届け・加工品のお届けの話が町にある', JSON.stringify(pick));
    const run = async (c, have, label, expect) => {          // 話 c を引き受け、倉庫を have にして完了 → 残りが expect か
      await Q('setEp', c.rid, c.i); const acc = await Q('accept', c.rid);
      await Q('store', Object.assign({ [c.k]: 0, [c.v]: 0 }, have));
      const ready = await Q('ready', c.rid), need = await Q('needText', c.rid);
      const r = await Q('complete', c.rid, {}), left = await Q('store', null, [c.k, c.v]);
      ok(acc === 'ok' && ready && !!r && JSON.stringify(left) === JSON.stringify(expect), '⑤ ' + label, JSON.stringify({ acc, ready, done: !!r, have, left, need }));
      return need;
    };
    if (pick.crop) { const c = pick.crop;
      const need = await run(c, { [c.v]: c.n }, '作物のおねがい（' + c.k + '×' + c.n + '）が変種（' + c.v + '）だけで達成でき、変種が減る', { [c.k]: 0, [c.v]: 0 });
      ok(need.includes('（変種でも可）'), '⑤ 作物の必要品に「（変種でも可）」', need);
      await run(c, { [c.k]: c.n, [c.v]: c.n }, '通常品と変種が両方あるときは通常品から消費（変種は減らない）', { [c.k]: 0, [c.v]: c.n });
      await run(c, { [c.k]: c.n - 1, [c.v]: c.n }, '通常品が1つ足りないときは、足りない1つだけ変種から', { [c.k]: 0, [c.v]: c.n - 1 });
      await Q('setEp', c.rid, c.i); await Q('accept', c.rid); await Q('store', { [c.k]: c.n - 1, [c.v]: 0 });
      ok(!(await Q('ready', c.rid)) && (await Q('complete', c.rid, {})) === null, '⑤ 通常品も変種も足りなければ達成できない');
      await Q('quit', c.rid);
      // 台詞パネル（家のタップ）にも出る
      await Q('setEp', c.rid, c.i); await Q('accept', c.rid); await Q('store', { [c.v]: c.n });
      const hid = (await Q('houses')).find(h => h.rid === c.rid).hid, tap = await Q('tapHouse', hid);
      ok(tap.text.includes('（変種でも可）'), '⑤ 家のタップの台詞パネルにも「（変種でも可）」', tap.text.replace(/\n/g, ' ').slice(0, 160));
      await pg.screenshot({ path: '/home/user/clockseed/screenshots/ext64_quest_variant.png' });
      await pg.evaluate(() => { const p = document.getElementById('questPanel'); if (p) p.style.display = 'none'; });
      await Q('quit', c.rid);
    }
    if (pick.prod) { const c = pick.prod;
      const need = await run(c, { [c.v]: c.n }, '加工品のおねがい（' + c.k + '×' + c.n + '）が特上版（' + c.v + '）だけで達成でき、特上版が減る', { [c.k]: 0, [c.v]: 0 });
      ok(need.includes('（特上でも可）'), '⑤ 加工品の必要品に「（特上でも可）」', need);
      await run(c, { [c.k]: c.n, [c.v]: c.n }, '加工品：通常品があるときは通常品から消費（特上版は減らない）', { [c.k]: 0, [c.v]: c.n });
    }
    ok(!(await Q('accepts', 'flour', 'v_sd01')) && !(await Q('accepts', 'wheat', 'pr_flour')) && !(await Q('accepts', 'tomato', 'v_sd01')), '⑤ 別の品の変種・特上版では代わりにならない');
    // ---- 補足：見せて型・進み具合・なぞなぞ・混ざった所持 ----
    if (pick.crop && pick.prod) {
      const C = pick.crop, P = pick.prod;
      // 進み具合（お届け）：通常0・変種だけで「n/n」
      await Q('setEp', C.rid, C.i); await Q('accept', C.rid); await Q('store', { [C.k]: 0, [C.v]: C.n });
      const nt = await Q('needText', C.rid);
      ok(nt.includes(C.n + '/' + C.n) && await Q('ready', C.rid), '⑤ 進み具合（お届け）：通常0・変種' + C.n + 'で「' + C.n + '/' + C.n + '」、達成できる状態と一致', nt);
      await Q('store', { [C.k]: 1, [C.v]: 0 });
      const nt1 = await Q('needText', C.rid);
      ok(nt1.includes(Math.min(1, C.n) + '/' + C.n), '⑤ 進み具合（お届け）：通常1・変種0なら「1/' + C.n + '」', nt1);
      await Q('quit', C.rid);
      // 混ざった所持（加工品）：通常2＋特上2で3つ必要 → 通常2＋特上1を消費、特上1が残る
      if (P.n === 3) {
        await Q('setEp', P.rid, P.i); await Q('accept', P.rid); await Q('store', { [P.k]: 2, [P.v]: 2 });
        const nt2 = await Q('needText', P.rid), r = await Q('complete', P.rid, {}), left = await Q('store', null, [P.k, P.v]);
        ok(nt2.includes('3/3') && !!r && left[P.k] === 0 && left[P.v] === 1, '⑤ 混ざった所持（' + P.k + '×3・通常2＋特上2）：通常2＋特上1を消費し、特上1が残る', JSON.stringify({ nt2, left }));
      }
      // 見せて型（サブクエ）：通常＋上位品の合計で達成・消費なし
      const sr = pick.rids.find(r => r !== C.rid && r !== P.rid);
      for (const [c, n, have] of [[C, 5, { [C.k]: 2, [C.v]: 3 }], [C, 3, { [C.k]: 0, [C.v]: 3 }], [P, 4, { [P.k]: 1, [P.v]: 3 }]]) {
        await Q('setEp', sr, 3); await Q('sub.setQ', sr, { type: 'show', k: c.k, n }); await Q('store', Object.assign({ [c.k]: 0, [c.v]: 0 }, have));
        const need = await Q('subNeedText', sr), ready = await Q('sub.ready', sr), r = await Q('sub.complete', sr, {}), left = await Q('store', null, [c.k, c.v]);
        ok(ready && !!r && need.includes(n + '/' + n) && JSON.stringify(left) === JSON.stringify(Object.assign({ [c.k]: 0, [c.v]: 0 }, have)), '⑤ サブクエ「見せて」（' + c.k + '×' + n + '・' + JSON.stringify(have) + '）：合計で達成・進み具合「' + n + '/' + n + '」・消費なし', JSON.stringify({ need, left }));
      }
      await Q('setEp', sr, 3); await Q('sub.setQ', sr, { type: 'show', k: C.k, n: 5 }); await Q('store', { [C.k]: 1, [C.v]: 3 });
      ok(!(await Q('sub.ready', sr)) && (await Q('subNeedText', sr)).includes('4/5') && (await Q('sub.complete', sr, {})) === null, '⑤ サブクエ「見せて」：合計が足りなければ「4/5」で未達成', await Q('subNeedText', sr));
      await Q('sub.quit', sr);
      // 見せて型（本編）：町の住人の本編に「見せて（品）」があれば、上位品だけで達成・消費なし
      const show = await pg.evaluate(() => { const Q = window.__clockseed.quests, D = Q.data(); for (const rid of Q.houses().map(h => h.rid).filter(Boolean)) for (let i = 0; i < 3; i++) { const q = D[rid].eps[i]; if (q.type === 'show' && q.have) { const [k, n] = Object.entries(q.have)[0], v = Q.variantsOf(k)[0] || (Q.accepts(k, 'pr_' + k) ? 'pr_' + k : null); if (v) return { rid, i, k, n, v }; } } return null; });
      if (show) {
        await Q('setEp', show.rid, show.i); await Q('accept', show.rid); await Q('store', { [show.k]: 0, [show.v]: show.n });
        const need = await Q('needText', show.rid), r = await Q('complete', show.rid, {}), left = await Q('store', null, [show.k, show.v]);
        ok(!!r && need.includes(show.n + '/' + show.n) && left[show.v] === show.n, '⑤ 本編「見せて」（' + show.rid + ' ' + show.k + '×' + show.n + '）：上位品（' + show.v + '）だけで達成・消費なし', JSON.stringify({ need, left }));
      } else console.log('（本編に品の「見せて」型が無いので、本編の見せては省略）');
      // なぞなぞ（サブクエ）：答えの変種・特上版しか持っていなくても、倉庫から選んで正解
      for (const [k, v] of [['tomato', C.k === 'tomato' ? C.v : (await Q('variantsOf', 'tomato'))[0]], ['flour', 'pr_flour']]) {
        await Q('setEp', sr, 3); await Q('sub.setQ', sr, { type: 'riddle', k }); await Q('store', { [k]: 0, [v]: 1 });
        const hid = (await Q('houses')).find(h => h.rid === sr).hid; await Q('tapHouse', hid); await pg.waitForTimeout(150);
        const btn = pg.locator('#questBody [data-qans="' + v + '"]'), shown = await btn.count();
        if (shown) await btn.first().click(); await pg.waitForTimeout(150);
        const st = await Q('sub.st', sr), left = await Q('store', null, [k, v]);
        ok(shown === 1 && !st.act && left[v] === 1, '⑤ サブクエのなぞなぞ（答え ' + k + '）：' + v + ' しか無くても倉庫の品から選べて正解（品は減らない）', JSON.stringify({ shown, act: st.act, left }));
        await pg.evaluate(() => { const p = document.getElementById('questPanel'); if (p) p.style.display = 'none'; });
      }
      // なぞなぞ（本編）：町の住人の本編のなぞなぞで、答えの上位品だけで正解
      const rq = await pg.evaluate(() => { const Q = window.__clockseed.quests, D = Q.data(); for (const rid of Q.houses().map(h => h.rid).filter(Boolean)) for (let i = 0; i < 3; i++) { const q = D[rid].eps[i]; if (q.type === 'riddle') { const k = q.answer, v = Q.variantsOf(k)[0] || (Q.accepts(k, 'pr_' + k) ? 'pr_' + k : null); if (v) return { rid, i, k, v }; } } return null; });
      if (rq) {
        await Q('setEp', rq.rid, rq.i); await Q('accept', rq.rid); await Q('store', { [rq.k]: 0, [rq.v]: 1 });
        const hid = (await Q('houses')).find(h => h.rid === rq.rid).hid; await Q('tapHouse', hid); await pg.waitForTimeout(150);
        const btn = pg.locator('#questBody [data-qans="' + rq.v + '"]'), shown = await btn.count();
        if (shown) await btn.first().click(); await pg.waitForTimeout(150);
        const ep = (await Q('state')).quests.res[rq.rid].ep;
        ok(shown === 1 && ep === rq.i + 1, '⑤ 本編のなぞなぞ（' + rq.rid + ' 答え ' + rq.k + '）：' + rq.v + ' だけで選べて正解', JSON.stringify({ shown, ep }));
        await pg.evaluate(() => { const p = document.getElementById('questPanel'); if (p) p.style.display = 'none'; });
      } else console.log('（本編に上位品のあるなぞなぞが無いので、本編のなぞなぞは省略）');
    }
    // サブクエのお届け（3話目を終えた住人に、お届けのお願いを直接置く）
    if (pick.crop && pick.prod) {
      for (const c of [pick.crop, pick.prod]) {
        const rid = pick.rids.find(r => r !== c.rid) || c.rid; await Q('setEp', rid, 3);
        const tag = c === pick.crop ? '変種' : '特上版';
        await Q('sub.setQ', rid, { type: 'deliver', k: c.k, n: 2 }); await Q('store', { [c.k]: 0, [c.v]: 2 });
        const need = await Q('subNeedText', rid), ready = await Q('sub.ready', rid), r = await Q('sub.complete', rid, {}), left = await Q('store', null, [c.k, c.v]);
        ok(ready && !!r && left[c.v] === 0 && need.includes(c === pick.crop ? '（変種でも可）' : '（特上でも可）'), '⑤ サブクエのお届け（' + c.k + '×2）が' + tag + 'だけで達成でき、表示に「でも可」', JSON.stringify({ ready, done: !!r, left, need }));
        await Q('setEp', rid, 3); await Q('sub.setQ', rid, { type: 'deliver', k: c.k, n: 2 }); await Q('store', { [c.k]: 2, [c.v]: 2 });
        const r2 = await Q('sub.complete', rid, {}), left2 = await Q('store', null, [c.k, c.v]);
        ok(!!r2 && left2[c.k] === 0 && left2[c.v] === 2, '⑤ サブクエ：通常品があるときは通常品から消費（' + tag + 'は減らない）', JSON.stringify(left2));
      }
    }
    await ctx.close();
  }

  // ---------- ⑥ 畑を続けて作れる ----------
  {
    const NEED = await (async () => { const pg = await boot(null); const n = await pg.evaluate(() => Array.from({ length: 21 }, (_, i) => window.__clockseed.expNeed(i + 1))); await pg.context().close(); return n; })();
    const town = (gold, lv = 6) => { const s = JSON.parse(JSON.stringify(FRESH)); s.tutorial.done = true; s.tutorial.step = 10; s.gold = gold; s.townExp = NEED[lv - 1]; return s; };
    const R = (pg, m, ...a) => pg.evaluate(([m, a]) => window.__clockseed.reloc[m](...a), [m, a]);
    const ui = pg => pg.evaluate(() => ({ mode: window.__clockseed.reloc.mode(), pb: window.__clockseed.reloc.plotBuild(), tip: document.getElementById('moveBarTip').textContent, title: document.getElementById('moveBarTitle').textContent,
      toast: document.getElementById('toast').style.display !== 'none' ? document.getElementById('toast').textContent : '', gold: JSON.parse(localStorage.getItem('clockseed.save')).gold }));
    const buildOne = async pg => {                     // いま配置中の畑を、置ける場所に仮置きして「ここに作る」で確定
      const id = await R(pg, 'plotBuild'), list = (await R(pg, 'ok', 'plot', id)).map(k => k.split(',').map(Number));
      for (const [x, y] of list) { if ((await R(pg, 'place', x, y)) !== 'pending') continue; await pg.click('#movePlotOk'); await pg.waitForTimeout(150); return id; }
      return null;
    };
    { // 続く → 「やめる」
      const pg = await boot(town(1000));
      await R(pg, 'enterPlot'); await pg.waitForTimeout(200);
      const u0 = await ui(pg), a = await buildOne(pg), u1 = await ui(pg);
      ok(u0.mode && a !== null && u1.mode && u1.pb !== null && u1.pb !== a && u1.title === '畑の場所えらび中', '⑥ 畑を確定したあとも、次の未建設の畑の配置モードが続く', JSON.stringify({ a, next: u1.pb, gold: u1.gold }));
      ok(/続けて次の畑の場所を選べます（あと\d+区画作れます・所持\d+G）/.test(u1.tip) && u1.tip.includes('所持' + u1.gold + 'G'), '⑥ 帯の案内が「続けて次の畑の場所を選べます（あと○区画作れます・所持○G）」', u1.tip.slice(0, 80));
      const b2 = await buildOne(pg), u2 = await ui(pg);
      ok(b2 === u1.pb && u2.mode && u2.gold === u1.gold - 100, '⑥ 2つ目も同じ流れ（仮置き →「ここに作る」・100G）で作れて、まだ続く', JSON.stringify({ b2, gold: u2.gold }));
      await pg.screenshot({ path: '/home/user/clockseed/screenshots/ext64_plot_chain.png' });
      await pg.click('#moveCancel'); await pg.waitForTimeout(200);
      const u3 = await ui(pg), sv = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
      ok(!u3.mode && u3.pb === null && !(await pg.isVisible('#moveBar')) && u3.toast.includes('畑づくりを終えました'), '⑥「やめる」で通常の状態に戻る（作った数を伝える）', u3.toast);
      ok(Object.keys(sv.plotWip || {}).length === 2 && sv.gold === 800, '⑥ 工事は2件同時に進み、払ったのは 200G だけ', JSON.stringify({ wip: Object.keys(sv.plotWip || {}), gold: sv.gold }));
      await pg.context().close();
    }
    { // ゴールドが尽きたら自動で終わる
      const pg = await boot(town(250));
      await R(pg, 'enterPlot'); await pg.waitForTimeout(200);
      await buildOne(pg); const u1 = await ui(pg);
      await buildOne(pg); const u2 = await ui(pg);
      ok(u1.mode && !u2.mode && u2.gold === 50 && u2.toast.includes('ゴールドが足りないので畑づくりを終えました'), '⑥ ゴールドが 100G 未満になると自動で終わり、その旨を表示', JSON.stringify({ mid: u1.mode, gold: u2.gold, toast: u2.toast }));
      await pg.context().close();
    }
    { // 上限まで作ったら終わる
      const pg = await boot(town(9000));
      const n0 = await pg.evaluate(() => { const p = JSON.parse(localStorage.getItem('clockseed.save')); return p; });
      await R(pg, 'enterPlot'); await pg.waitForTimeout(200);
      let n = 0, u; for (; n < 40; n++) { if ((await buildOne(pg)) === null) break; u = await ui(pg); if (!u.mode) { n++; break; } }
      const left = await pg.evaluate(() => { const S = window.__clockseed; return S.reloc.plotBuild(); });
      ok(n >= 2 && !u.mode && left === null && u.toast.includes('畑が上限に達したので、畑づくりを終えました'), '⑥ 上限まで作ったら終わる（' + n + '区画を続けて作成）', u && u.toast);
      ok(await R(pg, 'enterPlot') === false, '⑥ 上限のあとは畑づくりに入れない（今までどおり）');
      await pg.context().close();
    }
    { // 補足：上限＝いまの町Lvの区画数。「あと○区画」は未建設・工事中でない区画（工事中は数えない）
      for (const [lv, last] of [[3, 11], [6, 17]]) {   // 工事中の区画を、上限の内側の最後の区画に置く（作ってある区画ではない）
        const sv = town(1000, lv), t = Date.now(); sv.plotWip = { [last]: { startedAt: t, readyAt: t + 3600e3 } };
        const pg = await boot(sv);
        const cap = await H(pg, 'plotCap'), built = await pg.evaluate(c => { let n = 0; for (let i = 0; i < c; i++) if (window.__clockseed.plotBuiltAt(i)) n++; return n; }, cap);
        await R(pg, 'enterPlot'); await pg.waitForTimeout(200); await buildOne(pg);
        const u = await ui(pg), wip = Object.keys(await H(pg, 'plotWip')).filter(i => +i < cap).length, exp = cap - built - wip, m = u.tip.match(/あと(\d+)区画/);
        ok(u.mode && m && +m[1] === exp && wip === 2, '⑥ 町Lv' + lv + '：上限 ' + cap + '区画・作った ' + built + '・工事中 ' + wip + ' →「あと' + exp + '区画」', u.tip.slice(0, 40));
        await pg.context().close();
      }
    }
    { // チュートリアル中は今までどおり1つで終わる（ext41 ⑦ と同じ「畑がいっぱい」の案内。お金は十分にある）
      const sv = JSON.parse(JSON.stringify(FRESH)), past = Date.now() - 60000, future = Date.now() + 3600000;
      sv.townExp = 40; sv.gold = 1000; sv.tutorial.done = false; sv.tutorial.step = 9; sv.buildings.mill = { builtAt: past, jobs: [] };
      for (let i = 0; i < 6; i++) sv.plots[i] = { crop: 'carrot', plantedAt: past, readyAt: future };
      sv.storage.wheat = 0; sv.storage.flour = 0;
      const pg = await boot(sv);
      await pg.locator('#palette [data-crop="wheat"]').click(); await pg.waitForTimeout(700);
      const entered = await R(pg, 'enterPlot'); await pg.waitForTimeout(200);
      const a = entered ? await buildOne(pg) : null, u = await ui(pg);
      ok(entered && a === 6 && !u.mode && u.gold === 900, '⑥ チュートリアル中は今までどおり1つ作ったら終わる', JSON.stringify({ entered, a, mode: u.mode, gold: u.gold }));
      await pg.context().close();
    }
  }

  ok(errs.length === 0, '④ JS エラー 0', errs.slice(0, 5));
  await b.close();
  console.log(fail ? '\n不合格 ' + fail + ' 件' : '\nすべて合格');
  process.exit(fail ? 1 : 0);
})();
