// Ver. 1.61「アイテムアイコン66点＋パン屋の作り直し＋世界樹の段階別」の通しテスト（Ver. 1.61 実装プロンプト）
//  ① 版（Ver. 1.61・セーブ v26 のまま）・集計ビーコンがちょうど1回
//  ② アイコン：docs/icons161.json の66点すべてが、ゲーム内に焼いた絵と画素単位で一致し、その絵で描かれる（枠 12×12 は今までどおり）
//     残り27点（次の版で差しかえ）は今の絵のまま。変種のアイコン（v_sd01〜16_ic）は新しい素の作物アイコンから作られる
//  ③ パン屋：docs/world161.json の bakery と一致。加工中は煙突（新しい絵の煙突の口）から煙が出る（描画が呼ばれ、画素が時間で変わる）
//  ④ 世界樹 dc14：5段階すべてで、その段階の絵が docs/world161.json と一致（枠 12/18/26/34/42 は今までどおり）。図鑑などは最終段階（s4）
//  ⑤ 倉庫・注文・図鑑の画面が開けて、新しいアイコンが出る
//  ⑥ JS エラー 0
//  検品用の画像（コミットしない）：screenshots/250_icons_warehouse.png・251_icons_dex.png・252_bakery_smoke.png
const { chromium } = require('playwright');
const UI164 = (pg, id) => pg.evaluate(id => { const e = document.getElementById(id); if (!e || e.offsetParent) return; const bar = e.closest('#editBar'), menu = e.closest('#menuPanel'); if (bar && bar.style.display !== 'flex') document.getElementById('editHud').click(); if (menu && menu.style.display !== 'flex') document.getElementById('menuHud').click(); }, id);   // Ver. 1.64：建設・道・橋・柵・引越しは「つくる」の中、図鑑・交換掲示板は「メニュー」の中。押す前に入れ物を開く
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0', O = '/home/user/clockseed/screenshots/';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  const IC = JSON.parse(fs.readFileSync('/home/user/clockseed/docs/icons161.json', 'utf8'));
  const KEEP = ['ic_apie', 'ic_butter', 'ic_cakeset', 'ic_cheese', 'ic_cornpotage', 'ic_fries', 'ic_gcake', 'ic_hcake', 'ic_helper', 'ic_jamset', 'ic_juice', 'ic_kanroni', 'ic_karaage', 'ic_kpudding', 'ic_melcake', 'ic_meuniere', 'ic_mjam', 'ic_momodaifuku', 'ic_omelette', 'ic_onigiri', 'ic_oyako', 'ic_pizza', 'ic_potion', 'ic_ppie', 'ic_tsauce', 'ic_wchair', 'ic_yakiimo'];   // 次の版で差しかえる27点（今の絵のまま）
  const W161 = JSON.parse(fs.readFileSync('/home/user/clockseed/docs/world161.json', 'utf8'));
  async function boot(mutate) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    const t0 = Date.now();
    await pg.goto(URL); await pg.waitForFunction(() => !!(window.__clockseed && window.__clockseed.spriteSizes), null, { timeout: 20000 });
    pg.loadMs = Date.now() - t0; await pg.waitForTimeout(600);
    if (mutate) {
      const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
      const K = await pg.evaluate(() => ({ B: Object.fromEntries(Object.entries(window.__clockseed.constants().BUILDINGS).map(([k, v]) => [k, v.unlockLv])), need: Array.from({ length: 21 }, (_, i) => window.__clockseed.expNeed(i + 1)) }));
      mutate(s, K);
      await ctx.addInitScript(v => { if (sessionStorage.getItem('__mut') !== '1') { sessionStorage.setItem('__mut', '1'); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(s));
      await pg.goto(URL); await pg.waitForFunction(() => !!(window.__clockseed && window.__clockseed.spriteSizes), null, { timeout: 20000 }); await pg.waitForTimeout(900);
    }
    return pg;
  }
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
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
  ok((await pg0.textContent('.tver')).trim() === 'Ver. 1.64', '① タイトルの版が Ver. 1.64', await pg0.textContent('.tver'));
  ok((await pg0.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')).saveVersion)) === 26, '① セーブは v26 のまま');
  ok(html.split("var GAME_ID='clockseed';").length - 1 === 1, '① 集計ビーコン（GAME_ID）がちょうど1回');
  console.log('参考 読み込み（スクリプト実行完了まで）', pg0.loadMs, 'ms');

  // ---------- ② アイコン ----------
  const ic = await pg0.evaluate(([J, CMP]) => {
    const cmp = eval(CMP), I = window.__clockseed.icons161, W = window.__clockseed.world160, S = window.__clockseed.spriteSizes(), out = { bad: [], used: I.used(), notGame: [], wrongSpr: [], box: [] };
    for (const k of Object.keys(J)) { const r = cmp(I.art(k), J[k]); if (r) out.bad.push(k + ':' + r); if (!S[k]) out.notGame.push(k); }
    for (const k of out.used) { const sp = W.spr(k); if (!sp || sp.hi !== I.art(k)) out.wrongSpr.push(k); if (!sp || sp.width !== 12 || sp.height !== 12) out.box.push(k); }
    out.allGame = Object.keys(S).filter(k => /^ic_/.test(k));
    return out;
  }, [IC, CMP]);
  ok(Object.keys(IC).length === 66 && ic.bad.length === 0, '② docs/icons161.json の66点すべてが、ゲーム内に焼いた絵と画素単位で一致', ic.bad.slice(0, 6).join(' '));
  ok(Object.keys(IC).every(k => ic.used.includes(k)) && ic.notGame.length === 0, '② 66点すべてがゲームの ic_* で、すべて差しかえている（Ver. 1.62 からは残り27点も）', '差しかえ ' + ic.used.length + '／ゲームにない ' + ic.notGame.join(' '));
  ok(ic.allGame.length === 93 && ic.allGame.filter(k => !IC[k]).sort().join() === KEEP.slice().sort().join(), '② ゲームの ic_* は93点＝1.61 の66点＋残り27点（Ver. 1.62 で差しかえ）', ic.allGame.length, ic.allGame.filter(k => !IC[k]).join(' '));
  const keep = await pg0.evaluate(K => { const W = window.__clockseed.world160, I = window.__clockseed.icons161, bad = [];
    for (const k of K) { const sp = W.spr(k), o = I.orig(k); if (!sp || !sp.hi || sp.hi !== I.art(k) || sp.width !== o.width || sp.height !== o.height) bad.push(k); }   // Ver. 1.62：残り27点も新しい絵（icons162）に。絵の一致は ext59 で確かめる
    return bad; }, KEEP);
  ok(keep.length === 0, '② 残り27点は Ver. 1.62 で新しい絵に差しかえ（枠 12×12 はそのまま。絵の一致は ext59）', keep.join(' '));
  ok(ic.wrongSpr.length === 0, '② 差しかえたアイコンは新しい絵（元の解像度）で描かれる', ic.wrongSpr.join(' '));
  ok(ic.box.length === 0, '② アイコンの表示の枠は 12×12 のまま', ic.box.join(' '));
  const fit = await pg0.evaluate(() => { const W = window.__clockseed.world160, out = []; for (const k of ['ic_wheat', 'ic_unagi', 'ic_milk', 'ic_shioyaki', 'ic_hourglass'].filter(k => W.spr(k))) { const s = W.spr(k); out.push([k, +s.hx.toFixed(2), +s.hy.toFixed(2), +s.hw.toFixed(2), +s.hh.toFixed(2)]); } return out; });
  ok(fit.every(([, x, y, w, h]) => x >= -1e-6 && y >= -1e-6 && x + w <= 12 + 1e-6 && y + h <= 12 + 1e-6 && (Math.abs(w - 12) < 0.01 || Math.abs(h - 12) < 0.01) && Math.abs(x * 2 + w - 12) < 0.05 && Math.abs(y * 2 + h - 12) < 0.05), '② 縦長・横長のアイコンも縦横比のまま枠に収まり、中央に置かれる', JSON.stringify(fit));
  const vic = await pg0.evaluate(() => { const W = window.__clockseed.world160, I = window.__clockseed.icons161, C = window.__clockseed.constants(), bad = [];
    for (const [sd, V] of Object.entries(C.VARIANTS)) { const ik = C.CROPS[V.crop].icon, s = W.spr('v_' + sd + '_ic'), a = I.art(ik);
      if (!s || !s.hi || s.hi.width !== a.width || s.hi.height !== a.height || Math.abs(s.hw - W.spr(ik).hw) > 1e-6) { bad.push(sd); continue; }
      const x = s.hi.getContext('2d').getImageData(0, 0, a.width, a.height).data, y = a.getContext('2d').getImageData(0, 0, a.width, a.height).data; let ch = 0; for (let i = 0; i < x.length; i += 4) if (x[i] !== y[i] || x[i + 1] !== y[i + 1] || x[i + 2] !== y[i + 2]) ch++; if (!ch) bad.push(sd + ':same'); }
    return { n: Object.keys(C.VARIANTS).length, bad }; });
  ok(vic.n === 16 && vic.bad.length === 0, '② 変種のアイコン16種は、新しい素の作物アイコンから同じ色替えで作られる', vic.bad.join(' '));

  // ---------- ③ パン屋 ----------
  const bk = await pg0.evaluate(([a, CMP]) => { const cmp = eval(CMP), W = window.__clockseed.world160, s = W.spr('bakery'); return { px: cmp(s.hi, a), same: s.hi === window.__clockseed.icons161.w161('bakery'), box: [s.width, s.height], ch: window.__clockseed.icons161.chimney() }; }, [W161.bakery, CMP]);
  ok(bk.px === 0 && bk.same, '③ パン屋の絵が docs/world161.json の bakery と画素単位で一致', bk.px);
  ok(bk.box[0] === 36 && bk.box[1] === 40, '③ パン屋の枠（敷地・足もと）は 36×40 のまま', JSON.stringify(bk.box));
  ok(bk.ch && bk.ch.x === 28 && bk.ch.y === 3, '③ 煙の出どころは新しい絵の煙突の口（枠の (28, 3)）', JSON.stringify(bk.ch));

  // ---------- ④ 世界樹 ----------
  const tr = await pg0.evaluate(([J, CMP]) => { const cmp = eval(CMP), W = window.__clockseed.world160, out = [];
    for (let k = 0; k < 5; k++) { const s = W.spr('d_dc14_' + k); out.push({ k, px: cmp(s.hi, J['dc14_s' + k]), same: s.hi === window.__clockseed.icons161.w161('dc14_s' + k), box: [s.width, s.height] }); } return out; }, [W161, CMP]);
  ok(tr.every(t => t.px === 0 && t.same), '④ 世界樹の5段階すべてで、その段階の絵が docs/world161.json と一致', JSON.stringify(tr.map(t => t.px)));
  ok(JSON.stringify(tr.map(t => t.box[0])) === '[12,18,26,34,42]' && JSON.stringify(tr.map(t => t.box[1])) === '[14,24,34,44,54]', '④ 段階ごとの枠は 12/18/26/34/42（高さも今までどおり）', JSON.stringify(tr.map(t => t.box)));
  await pg0.context().close();

  // ---------- ③ 煙・⑤ 画面 ----------
  const pg = await boot((s, K) => { s.tutorial.done = true; s.tutorial.step = 10; s.gold = 5000; s.townExp = K.need[7];
    for (const [k, u] of Object.entries(K.B)) if (u <= 8) s.buildings[k] = { startedAt: 1000, builtAt: 1000, jobs: [], lv: 1 };
    const t = Date.now(); s.buildings.bakery.jobs = [{ recipe: 'bread', startedAt: t - 1000, readyAt: t + 3600e3 }];
    Object.assign(s.storage, { wheat: 5, carrot: 4, potato: 3, flour: 2, bread: 1, egg: 2, milk: 1 });
    s.gacha.items.dc14 = 1; });
  const n0 = (await pg.evaluate(() => window.__clockseed.icons161.smokeN())).bakery || 0;
  await pg.waitForTimeout(1200);
  const n1 = (await pg.evaluate(() => window.__clockseed.icons161.smokeN())).bakery || 0;
  ok(n1 > n0 + 5, '③ パン屋が加工中は、煙の描画が毎フレーム呼ばれる', n0, '→', n1);
  // 煙突の口の上の画素を、時間をおいて2回読む
  const cp = await pg.evaluate(() => window.__clockseed.icons161.chimneyAt());
  await H(pg, 'camSet', cp.x, cp.y + 10, 2); await pg.waitForTimeout(500);
  const grab = () => pg.evaluate(c => { const C = window.__clockseed, cv = document.getElementById('world'), b = cv.getBoundingClientRect(), p = C.worldToScreen(c.x, c.y), sx = cv.width / b.width;
    return Array.from(cv.getContext('2d').getImageData(Math.round((p.x - b.x - 14) * sx), Math.round((p.y - b.y - 30) * sx), Math.round(28 * sx), Math.round(30 * sx)).data); }, cp);
  const g1 = await grab(); await pg.waitForTimeout(700); const g2 = await grab();
  let d = 0; for (let i = 0; i < g1.length; i += 4) if (Math.abs(g1[i] - g2[i]) + Math.abs(g1[i + 1] - g2[i + 1]) + Math.abs(g1[i + 2] - g2[i + 2]) > 30) d++;
  ok(d > 10, '③ 煙突の上の画素が時間で変わる（煙が動く）', d);
  await pg.screenshot({ path: O + '252_bakery_smoke.png' });
  await pg.locator('#warehouse').click(); await pg.waitForTimeout(300);
  ok(await pg.locator('#warehousePanel').isVisible(), '⑤ 倉庫が開く');
  const whImgs = await pg.$$eval('#warehouseList img', x => x.map(i => ({ w: i.naturalWidth, h: i.naturalHeight, ok: i.complete })));
  ok(whImgs.length > 0 && whImgs.every(i => i.ok && i.w > 0 && i.w === i.h), '⑤ 倉庫のアイコンが出る（正方形の画像）', JSON.stringify(whImgs.slice(0, 4)));
  await pg.screenshot({ path: O + '250_icons_warehouse.png' });
  await pg.locator('#warehouseClose').click(); await pg.waitForTimeout(200);
  await pg.reload(); await pg.waitForFunction(() => !!(window.__clockseed && window.__clockseed.spriteSizes), null, { timeout: 20000 }); await pg.waitForTimeout(900);
  const bc = await H(pg, 'boardCenter'); await pg.mouse.click(bc.x, bc.y); await pg.waitForTimeout(400);
  ok(await pg.locator('#ordersPanel').isVisible(), '⑤ 注文掲示板が開く');
  ok((await pg.$$eval('#orderList img', x => x.filter(i => i.complete && i.naturalWidth > 0).length)) > 0, '⑤ 注文にアイコンが出る');
  await pg.locator('#ordersClose').click(); await pg.waitForTimeout(200);
  await UI164(pg,'dexHud').then(()=>pg.locator('#dexHud').click()); await pg.waitForTimeout(400);
  ok(await pg.locator('#dexPanel').isVisible(), '⑤ 図鑑が開く');
  ok((await pg.$$eval('#dexPanel img', x => x.filter(i => i.complete && i.naturalWidth > 0).length)) > 0, '⑤ 図鑑にアイコンが出る');
  await pg.screenshot({ path: O + '251_icons_dex.png' });
  const dexTree = await pg.evaluate(() => { const W = window.__clockseed.world160; return W.spr('d_dc14_4').hi === window.__clockseed.icons161.w161('dc14_s4'); });
  ok(dexTree, '④ 図鑑・飾りの一覧の世界樹は最終段階（s4）の絵');
  await pg.context().close();

  ok(errs.length === 0, '⑥ JS エラー 0', errs.slice(0, 5).join(' | '));
  console.log(fail ? `不合格 ${fail}件` : 'すべて合格');
  await b.close(); process.exit(fail ? 1 : 0);
})();
