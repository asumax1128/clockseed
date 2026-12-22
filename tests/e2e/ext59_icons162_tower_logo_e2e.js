// Ver. 1.62「アイコン残り27点＋新しい時計塔（world162）＋クリア版のタイトルロゴ」の通しテスト（Ver. 1.62 実装指示）
//  ① 版（Ver. 1.62・セーブ v26 のまま）・集計ビーコンがちょうど1回
//  ② アイコン：27点が docs/icons162.json と画素単位で一致／66点（docs/icons161.json）は 1.61 から変わらない／ゲームの ic_* 93点すべてが新しい絵（今までの絵のままのキーがない）。枠 12×12 のまま
//  ③ 時計塔：docs/world162.json の tower と画素単位で一致・枠 30×77 と足もとはそのまま。文字盤の中心は新しい絵の無地の文字盤の上
//     段階0〜5の上の絵（汚れ・目盛り・針・赤と金の文字盤・振り子・歯車）は、文字盤／振り子の窓／歯車の小窓の中にだけ描かれる
//     金の鐘は段階5でだけ、鐘楼の梁の金具から吊るした位置（開口部の中）に描かれる
//  ④ タイトルのロゴ：未クリアの町は通常のロゴ（title-logo.webp）、クリア済みの町はクリア版（docs/title-logo-clear.webp）
//  ⑤ 倉庫・注文・図鑑が開ける ⑥ JS エラー 0
//  検品用の画像（コミットしない）：screenshots/260_tower162_stages.png・261_title_normal.png・262_title_clear.png・263_tower162_town.png
const { chromium } = require('playwright');
const UI164 = (pg, id) => pg.evaluate(id => { const e = document.getElementById(id); if (!e || e.offsetParent) return; const bar = e.closest('#editBar'), menu = e.closest('#menuPanel'); if (bar && bar.style.display !== 'flex') document.getElementById('editHud').click(); if (menu && menu.style.display !== 'flex') document.getElementById('menuHud').click(); }, id);   // Ver. 1.64：建設・道・橋・柵・引越しは「つくる」の中、図鑑・交換掲示板は「メニュー」の中。押す前に入れ物を開く
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0', TITLE_URL = 'file:///home/user/clockseed/index.html?debug=1', O = '/home/user/clockseed/screenshots/';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  const IC1 = JSON.parse(fs.readFileSync('/home/user/clockseed/docs/icons161.json', 'utf8'));
  const IC2 = JSON.parse(fs.readFileSync('/home/user/clockseed/docs/icons162.json', 'utf8'));
  const W162 = JSON.parse(fs.readFileSync('/home/user/clockseed/docs/world162.json', 'utf8'));
  async function ready(pg) { await pg.waitForFunction(() => { try { const q = window.__clockseed && window.__clockseed.quests; return !!(q && q.state()); } catch (e) { return false; } }, null, { timeout: 20000 }); await pg.waitForTimeout(600); }
  async function boot(wish, mutate) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    if (wish) await ctx.addInitScript(w => { localStorage.setItem('clockseed.seedwish', w); }, wish);
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(URL); await ready(pg);
    if (mutate) {
      const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
      const K = await pg.evaluate(() => ({ B: Object.fromEntries(Object.entries(window.__clockseed.constants().BUILDINGS).map(([k, v]) => [k, v.unlockLv])), need: Array.from({ length: 21 }, (_, i) => window.__clockseed.expNeed(i + 1)) }));
      mutate(s, K);
      await ctx.addInitScript(v => { if (sessionStorage.getItem('__mut') !== '1') { sessionStorage.setItem('__mut', '1'); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(s));
      await pg.goto(URL); await ready(pg);
    }
    return pg;
  }
  const carry = async (pg, raw) => { const tok = 'c' + Math.random().toString(36).slice(2); await pg.context().addInitScript(([v, t]) => { if (!sessionStorage.getItem('__carry_' + t)) { sessionStorage.setItem('__carry_' + t, '1'); localStorage.setItem('clockseed.save', v); } }, [raw, tok]); };
  const reload = async (pg, url) => { await carry(pg, await pg.evaluate(() => localStorage.getItem('clockseed.save'))); await pg.goto(url); await ready(pg); };
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const Q = (pg, m, ...a) => pg.evaluate(([m, a]) => window.__clockseed.quests[m](...a), [m, a]);
  const CE = (pg, m, ...a) => pg.evaluate(([m, a]) => window.__clockseed.quests.ceremony[m](...a), [m, a]);
  const built = () => ({ startedAt: 1000, builtAt: 1000, jobs: [], lv: 1 });
  const BUNDLES = ['field', 'river', 'craft', 'specialty', 'mountain', 'variants'];
  const town = (lv, nb = 0) => (s, K) => { s.tutorial.done = true; s.tutorial.step = 10; s.gold = 999999; s.townExp = K.need[lv - 1];
    for (const [k, u] of Object.entries(K.B)) if (u <= lv) s.buildings[k] = built();
    s.museum = s.museum || { donated: {}, bundles: {} }; s.museum.bundles = Object.fromEntries(BUNDLES.slice(0, nb).map(k => [k, true])); };
  const doneAll = async pg => { await pg.evaluate(() => { const C = window.__clockseed.quests; C.houses().forEach(h => { if (h.rid) C.setEp(h.rid, 3); }); C.bump('fish', 0); }); await pg.waitForTimeout(150); };
  const repairTo4 = async pg => { for (let k = 0; k < 4; k++) await Q(pg, 'towerRepair'); await pg.waitForTimeout(100); };
  // ページ内で「焼いた絵（canvas）」と pal＋rows を画素ごとに比べる関数の文字列
  const CMP = `(cv, a) => { const w = a.rows[0].length, h = a.rows.length; if (!cv || cv.width !== w || cv.height !== h) return 'size';
    const d = cv.getContext('2d').getImageData(0, 0, w, h).data; let bad = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const ch = a.rows[y][x], o = (y * w + x) * 4;
      if (ch === '.') { if (d[o + 3] !== 0) bad++; continue; }
      const hx = a.pal[ch].toLowerCase(); if (d[o + 3] !== 255 || d[o] !== parseInt(hx.slice(1, 3), 16) || d[o + 1] !== parseInt(hx.slice(3, 5), 16) || d[o + 2] !== parseInt(hx.slice(5, 7), 16)) bad++; }
    return bad; }`;

  // ---------- ① 版・セーブ・ビーコン ----------
  const html = fs.readFileSync('/home/user/clockseed/index.html', 'utf8');
  const pg0 = await boot();
  ok((await pg0.textContent('.tver')).trim() === 'Ver. 1.69', '① タイトルの版が Ver. 1.67', await pg0.textContent('.tver'));
  ok((await pg0.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')).saveVersion)) === 26, '① セーブは v26 のまま');
  ok(html.split("var GAME_ID='clockseed';").length - 1 === 1, '① 集計ビーコン（GAME_ID）がちょうど1回');

  // ---------- ② アイコン ----------
  const ic = await pg0.evaluate(([J1, J2, CMP]) => {
    const cmp = eval(CMP), I = window.__clockseed.icons161, W = window.__clockseed.world160, S = window.__clockseed.spriteSizes(), out = { bad2: [], bad1: [], spr: [], box: [], old: [] };
    for (const k of Object.keys(J2)) { const r = cmp(I.art(k), J2[k]); if (r) out.bad2.push(k + ':' + r); }
    for (const k of Object.keys(J1)) { const r = cmp(I.art(k), J1[k]); if (r) out.bad1.push(k + ':' + r); }
    out.game = Object.keys(S).filter(k => /^ic_/.test(k));
    for (const k of out.game) { const sp = W.spr(k); if (!J1[k] && !J2[k]) out.old.push(k + ':nodata'); else if (!sp || !sp.hi || sp.hi !== I.art(k)) out.old.push(k); if (!sp || sp.width !== 12 || sp.height !== 12) out.box.push(k); }
    return out;
  }, [IC1, IC2, CMP]);
  ok(Object.keys(IC2).length === 27 && ic.bad2.length === 0, '② docs/icons162.json の27点すべてが、ゲーム内に焼いた絵と画素単位で一致', ic.bad2.slice(0, 6).join(' '));
  ok(Object.keys(IC1).length === 66 && ic.bad1.length === 0, '② 1.61 の66点（docs/icons161.json）は変わらない（画素単位で一致）', ic.bad1.slice(0, 6).join(' '));
  ok(ic.game.length === 93 && ic.old.length === 0, '② ゲームの ic_* 93点すべてが新しい絵（今までの絵のままのキーがない）', ic.game.length, ic.old.join(' '));
  ok(ic.box.length === 0, '② アイコンの表示の枠は 12×12 のまま', ic.box.join(' '));
  const fit = await pg0.evaluate(() => { const W = window.__clockseed.world160; return ['ic_wchair', 'ic_jamset', 'ic_apie'].map(k => { const s = W.spr(k); return [k, s.hx, s.hy, s.hw, s.hh]; }); });
  ok(fit.every(([, x, y, w, h]) => x >= -1e-6 && y >= -1e-6 && x + w <= 12 + 1e-6 && y + h <= 12 + 1e-6 && (Math.abs(w - 12) < .01 || Math.abs(h - 12) < .01) && Math.abs(x * 2 + w - 12) < .05 && Math.abs(y * 2 + h - 12) < .05), '② 27点も縦横比のまま枠に収まり、中央に置かれる', JSON.stringify(fit));
  const url48 = await pg0.evaluate(() => new Promise(res => { const im = new Image(); im.onload = () => res([im.width, im.height]); im.src = window.__clockseed.icons161.url('ic_wchair'); }));
  ok(url48[0] === 48 && url48[1] === 48, '② HTML の画像は 48×48（表示の大きさは今までどおり）', JSON.stringify(url48));

  // ---------- ③ 時計塔 ----------
  const tw = await pg0.evaluate(([a, CMP]) => { const cmp = eval(CMP), W = window.__clockseed.world160, s = W.spr('tower'), T = W.tower(), hi = s.hi;
    const kx = hi.width / s.width, ky = hi.height / s.hp, top = s.height - s.hp, d = hi.getContext('2d').getImageData(Math.floor(T.cx * kx), Math.floor((T.cy - top) * ky), 1, 1).data;
    return { px: cmp(hi, a), box: [s.width, s.height], hp: s.hp, T, onFace: [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join('') }; }, [W162.tower, CMP]);
  ok(tw.px === 0, '③ 時計塔の絵が docs/world162.json の tower と画素単位で一致', tw.px);
  ok(tw.box[0] === 60 && tw.box[1] === 154, '③ 時計塔の表示の枠は 60×154（Ver. 1.67 で 30×77 から縦横2倍。足もと・障害物は ext64 で確認）', JSON.stringify(tw.box));
  ok(tw.onFace === 'f5ecd9', '③ 文字盤の中心は新しい絵の無地の文字盤（#f5ecd9）の上', tw.onFace, JSON.stringify(tw.T));
  // 段階ごとの絵（4倍）を、上の絵のない塔と比べる
  const st = await pg0.evaluate(async () => {
    const C = window.__clockseed, W = C.world160, Qs = C.quests, T = W.tower(), s = W.spr('tower'), S4 = 4, w = s.width * S4, h = s.height * S4;
    const plainCv = document.createElement('canvas'); plainCv.width = w; plainCv.height = h; { const c = plainCv.getContext('2d'); c.imageSmoothingEnabled = false; c.scale(S4, S4); c.drawImage(s, 0, 0); }
    const plain = plainCv.getContext('2d').getImageData(0, 0, w, h).data;
    const load = u => new Promise(r => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); r(g.getImageData(0, 0, im.width, im.height).data); }; im.src = u; });
    const F = s.width / 30, B = T.bell, P = T.pend, m = .5 * F;   // Ver. 1.67：枠が縦横2倍（F＝2）。枠の座標の物差しも F 倍
    const inFace = (x, y) => Math.hypot(x - T.cx, y - T.cy) <= T.R + m, inPend = (x, y) => x >= P.x - .75 * F && x <= P.x + P.w + .75 * F && y >= P.y - .75 * F && y <= P.y + P.h + .75 * F;   // 窓の枠（半ドット1つ分）を含む
    const inGear = (x, y) => T.winX.some(wx => Math.abs(x - wx) <= 2.25 * F + m && Math.abs(y - T.gearY) <= 2.25 * F + m), inBell = (x, y) => x >= 12 * F && x <= 18 * F && y >= 30 * F && y <= 40 * F;
    const out = [];
    for (let k = 0; k <= 5; k++) {
      const d = await load(Qs.towerPicURL(k, S4)); const r = { k, face: 0, pend: 0, gear: 0, bell: 0, other: 0, fx: 0, fy: 0, bb: [99, 99, -1, -1] };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; if (Math.abs(d[o] - plain[o]) + Math.abs(d[o + 1] - plain[o + 1]) + Math.abs(d[o + 2] - plain[o + 2]) + Math.abs(d[o + 3] - plain[o + 3]) < 24) continue;
        const bx = (x + .5) / S4, by = (y + .5) / S4;
        if (inFace(bx, by)) { r.face++; r.fx += bx; r.fy += by; } else if (inPend(bx, by)) r.pend++; else if (inGear(bx, by)) r.gear++; else if (inBell(bx, by)) { r.bell++; r.bb = [Math.min(r.bb[0], bx), Math.min(r.bb[1], by), Math.max(r.bb[2], bx), Math.max(r.bb[3], by)]; } else r.other++; }
      if (r.face) { r.fx /= r.face; r.fy /= r.face; }
      if (k === 5) {   // 赤と金：文字盤の地（無地のクリーム色）がほぼ残らず塗りかわる
        let cream = 0, tot = 0; for (let y = Math.floor((T.cy - T.R) * S4); y <= (T.cy + T.R) * S4; y++) for (let x = Math.floor((T.cx - T.R) * S4); x <= (T.cx + T.R) * S4; x++) { const o = (y * w + x) * 4;
          if (plain[o] === 0xf5 && plain[o + 1] === 0xec && plain[o + 2] === 0xd9) { tot++; if (d[o] === 0xf5 && d[o + 1] === 0xec && d[o + 2] === 0xd9) cream++; } }
        r.cream = [cream, tot];
        const at = (x, y) => { const o = (Math.floor(y * S4) * w + Math.floor(x * S4)) * 4; return [d[o], d[o + 1], d[o + 2]]; };
        r.rim = at(T.cx - T.R, T.cy); r.red = [[-2, 2], [2, 2], [-2, -2], [2, -2]].map(([dx, dy]) => at(T.cx + dx, T.cy + dy));
      }
      out.push(r);
    }
    const hk = s.hi.getContext('2d').getImageData(58, 65, 4, 1).data, beam = s.hi.getContext('2d').getImageData(56, 63, 8, 1).data;
    return { out, T, F, hook: [hk[3], hk[7], hk[11], hk[15]], beamA: Array.from(beam).filter((v, i) => i % 4 === 3) };
  });
  const S = st.out;
  ok(S.every(r => r.other === 0), '③ 段階0〜5の上の絵は、文字盤・振り子の窓・歯車の小窓・鐘楼の中にだけ描かれる（ほかの場所は塔の絵のまま）', JSON.stringify(S.map(r => r.other)));
  ok(S.every(r => r.face > 0), '③ 段階0〜5のすべてで文字盤の上に絵がある（汚れ・目盛り・針・赤と金）', JSON.stringify(S.map(r => r.face)));
  ok(Math.abs(S[5].fx - st.T.cx) < .4 * st.F && Math.abs(S[5].fy - st.T.cy) < .4 * st.F, '③ 段階5の文字盤（赤と金）の中心が新しい文字盤の中心', S[5].fx.toFixed(2), S[5].fy.toFixed(2), st.T.cx, st.T.cy);
  ok(S[5].cream[1] > 0 && S[5].cream[0] / S[5].cream[1] < .03, '③ 段階5：無地の文字盤（クリーム色）がほぼすべて赤と金に塗りかわる（文字盤の大きさに合っている）', JSON.stringify(S[5].cream));
  ok(S[5].rim[0] > 200 && S[5].rim[1] > 150 && S[5].rim[2] < 140, '③ 段階5：文字盤の縁が金', JSON.stringify(S[5].rim));
  ok(S[5].red.some(c => c[0] > 170 && c[1] < 110), '③ 段階5：文字盤の地が赤', JSON.stringify(S[5].red));
  ok(S[3].face !== S[4].face, '③ 段階4で針が描かれる（文字盤の上が変わる）', S[3].face, S[4].face);
  ok(S[0].pend === 0 && S[1].pend === 0 && S.slice(2).every(r => r.pend > 0), '③ 振り子は段階2から、文字盤の真下の窓に描かれる', JSON.stringify(S.map(r => r.pend)));
  ok(S.slice(0, 3).every(r => r.gear === 0) && S.slice(3).every(r => r.gear > 0), '③ 歯車は段階3から、振り子の左右の小窓に描かれる', JSON.stringify(S.map(r => r.gear)));
  ok(S.slice(0, 5).every(r => r.bell === 0) && S[5].bell > 0, '③ 金の鐘は段階5でだけ描かれる（段階0〜4では描かない）', JSON.stringify(S.map(r => r.bell)));
  const bb = S[5].bb, B = st.T.bell, F = st.F;
  ok(bb[0] >= 13.5 * F && bb[2] <= 16.5 * F && bb[1] >= (33.5 - .3) * F && bb[3] <= (36.25 + .3) * F, '③ 金の鐘は鐘楼の開口部（絵の x 54〜65・y 66〜76）の中', JSON.stringify(bb.map(v => +v.toFixed(2))));
  ok(Math.abs(bb[1] - B.y) < .5 * F && Math.abs((bb[0] + bb[2]) / 2 - B.x) < .5 * F && st.hook.every(a => a === 255) && st.beamA.every(a => a === 255), '③ 鐘のいちばん上は梁の金具の真下（金具 x 58〜61・y 65 と梁 y 63 は絵にある）', JSON.stringify({ top: +bb[1].toFixed(2), cx: +((bb[0] + bb[2]) / 2).toFixed(2), hookY: B.y, hookX: B.x }));
  { const urls = await pg0.evaluate(() => [0, 1, 2, 3, 4, 5].map(k => window.__clockseed.quests.towerPicURL(k, 6)));
    const p2 = await pg0.context().newPage(); await p2.setViewportSize({ width: 1200, height: 520 });
    await p2.setContent('<body style="background:#5a8c5a;margin:0;display:flex;gap:6px;align-items:flex-end">' + urls.map(u => '<img src="' + u + '">').join('') + '</body>'); await p2.waitForTimeout(300);
    await p2.screenshot({ path: O + '260_tower162_stages.png' }); await p2.close(); }
  await pg0.context().close();

  // ---------- ④ タイトルのロゴ ----------
  {
    const pg = await boot('1', town(15, 6));
    await reload(pg, TITLE_URL); await pg.waitForTimeout(1200);
    const L = await pg.evaluate(() => { const im = document.getElementById('titleLogoImg'); return { src: im.getAttribute('src'), w: im.naturalWidth, h: im.naturalHeight, vis: getComputedStyle(im).display !== 'none', clear: document.getElementById('titleLogo').classList.contains('clearlogo'), done: window.__clockseed.quests.ceremony.info().done, r: im.getBoundingClientRect().width, rh: im.getBoundingClientRect().height }; });
    ok(await pg.locator('#titleScreen').isVisible() && !L.done && L.src === 'title-logo.webp' && L.w === 1400 && L.vis && !L.clear && !(await pg.locator('#titleClear').isVisible()), '④ 未クリアの町：通常のロゴ（title-logo.webp）', JSON.stringify(L));
    await pg.screenshot({ path: O + '261_title_normal.png' });
    // 式典まで終えて（クリア）、タイトルへ
    await pg.locator('#titleScreen').click({ position: { x: 20, y: 400 } }).catch(() => {}); await pg.waitForTimeout(300);
    await doneAll(pg); await repairTo4(pg); await CE(pg, 'open', 'panel'); await CE(pg, 'skip'); await pg.waitForTimeout(200);
    await reload(pg, TITLE_URL); await pg.waitForFunction(() => document.getElementById('titleLogo').classList.contains('clearlogo'), null, { timeout: 15000 }).catch(() => {}); await pg.waitForTimeout(600);
    const L2 = await pg.evaluate(() => { const im = document.getElementById('titleLogoImg'), cv = document.getElementById('titleLogoCv'); return { src: im.getAttribute('src'), w: im.naturalWidth, h: im.naturalHeight, vis: getComputedStyle(im).display !== 'none', clear: document.getElementById('titleLogo').classList.contains('clearlogo'), patchedShown: !!(cv && getComputedStyle(cv).display !== 'none'), done: window.__clockseed.quests.ceremony.info().done, r: im.getBoundingClientRect().width, rh: im.getBoundingClientRect().height }; });
    ok(L2.done && await pg.locator('#titleClear').isVisible(), '④ 式典を終えた町は「★ クリア」の表示（ロゴの切りかえと同じ条件）');
    ok(L2.src === 'docs/title-logo-clear.webp' && L2.w === 2848 && L2.h === 1440 && L2.vis && L2.clear && !L2.patchedShown, '④ クリア済みの町：クリア版のロゴ（docs/title-logo-clear.webp）', JSON.stringify(L2));
    ok(L.vis && L2.vis && Math.abs(L2.r - L.r) < 2 && Math.abs(L2.rh - L.rh) < 3, '④ クリア版のロゴも、通常のロゴと同じ表示の大きさ・位置の仕組み（幅 55vw）', JSON.stringify([L.r, L.rh, L2.r, L2.rh]));
    await pg.screenshot({ path: O + '262_title_clear.png' });
    // 未クリアの町（新しい町）にもどると、通常のロゴ
    await pg.evaluate(() => localStorage.removeItem('clockseed.save'));
    const pg2 = await boot('2'); await pg2.goto(TITLE_URL); await ready(pg2); await pg2.waitForTimeout(800);
    const L3 = await pg2.evaluate(() => ({ src: document.getElementById('titleLogoImg').getAttribute('src'), clear: document.getElementById('titleLogo').classList.contains('clearlogo') }));
    ok(L3.src === 'title-logo.webp' && !L3.clear, '④ 新しい町は通常のロゴ', JSON.stringify(L3));
    await pg2.context().close();
    await pg.context().close();
  }

  // ---------- ⑤ 主な画面 ----------
  {
    const pg = await boot('3', (s, K) => { town(8, 0)(s, K); Object.assign(s.storage, { wheat: 5, carrot: 4, flour: 2, bread: 1, egg: 2, milk: 1, juice: 1, butter: 1, cheese: 1, apie: 1 }); });
    const tp = await H(pg, 'towerPos'); await H(pg, 'lookAt', tp.x, tp.y - 30, 3); await pg.waitForTimeout(400); await pg.screenshot({ path: O + '263_tower162_town.png' });
    await H(pg, 'camSet', tp.x, tp.y, 1.2); await pg.waitForTimeout(200);
    await pg.locator('#warehouse').click(); await pg.waitForTimeout(300);
    ok(await pg.locator('#warehousePanel').isVisible(), '⑤ 倉庫が開く');
    ok((await pg.$$eval('#warehouseList img', x => x.filter(i => i.complete && i.naturalWidth === 48).length)) > 0, '⑤ 倉庫に新しいアイコン（48×48 の画像）が出る');
    await pg.locator('#warehouseClose').click(); await pg.waitForTimeout(200);
    await pg.reload(); await ready(pg);
    const bc = await H(pg, 'boardCenter'); await pg.mouse.click(bc.x, bc.y); await pg.waitForTimeout(400);
    ok(await pg.locator('#ordersPanel').isVisible(), '⑤ 注文掲示板が開く');
    await pg.locator('#ordersClose').click(); await pg.waitForTimeout(200);
    await UI164(pg,'dexHud').then(()=>pg.locator('#dexHud').click()); await pg.waitForTimeout(400);
    ok(await pg.locator('#dexPanel').isVisible(), '⑤ 図鑑が開く');
    await pg.locator('#dexClose').click(); await pg.waitForTimeout(200);
    await pg.locator('#towerHud').click(); await pg.waitForTimeout(300);
    ok(await pg.locator('#towerPanel').isVisible(), '⑤ 時計塔のパネルが開く');
    await pg.context().close();
  }

  ok(errs.length === 0, '⑥ JS エラー 0', errs.slice(0, 5).join(' | '));
  console.log(fail ? `不合格 ${fail}件` : 'すべて合格');
  await b.close(); process.exit(fail ? 1 : 0);
})();
