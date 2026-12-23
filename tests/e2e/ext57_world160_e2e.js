// Ver. 1.60「世界の絵の差し替え（world160.json・86点）＋町長と案内役は畑を歩かない」の通しテスト（Ver. 1.60 実装プロンプト）
//  ① 版（Ver. 1.60・セーブ v26 のまま）・集計ビーコンがちょうど1回
//  ② 86点すべて、ゲームが使う絵（元の解像度）が docs/world160.json の pal＋rows と1ドットずつ一致
//  ③ 季節の派生（oak_spring/autumn/winter・pine_winter・bush/bushB の春秋冬・建物の雪）が新しい絵から作られている。さくらは専用の絵（oak の色替えではない）
//  ④ 時計塔：段階0〜5で文字盤・針・（段階5）金の縁と鐘が描かれ、JS エラーが出ない。文字盤の中心は新しい絵の無地の文字盤の上
//  ⑤ 変種の作物（v_sd01〜sd16 × 3段階）が新しい作物の絵から作られている
//  ⑥ 施設などの枠（表示フットプリント）と足もとは今までどおり（抜き取り）。絵は枠の下端にそろう
//  ⑦ 工程2：畑のタップで町長は畑の外で止まる／畑の向こうをタップしても畑を越えない／案内役（カナタ）は畑の上を歩かず、畑の上で止まらない
//     畑のタップで植えられる（植え付けはそのまま）
//  ⑧ 読み込み時間（参考）・JS エラー 0
//  検品用の画像（コミットしない）：screenshots/240_world160_town.png・241_world160_tower.png
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0', O = '/home/user/clockseed/screenshots/';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  const W160 = JSON.parse(fs.readFileSync('/home/user/clockseed/docs/world160.json', 'utf8'));
  async function boot(mutate, url = URL) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    const t0 = Date.now();
    await pg.goto(url); await pg.waitForFunction(() => !!(window.__clockseed && window.__clockseed.spriteSizes), null, { timeout: 20000 });
    const loadMs = Date.now() - t0;
    await pg.waitForTimeout(600);
    if (mutate) {
      const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
      const K = await pg.evaluate(() => ({ B: Object.fromEntries(Object.entries(window.__clockseed.constants().BUILDINGS).map(([k, v]) => [k, v.unlockLv])), need: Array.from({ length: 21 }, (_, i) => window.__clockseed.expNeed(i + 1)) }));
      mutate(s, K);
      await ctx.addInitScript(v => { if (sessionStorage.getItem('__mut') !== '1') { sessionStorage.setItem('__mut', '1'); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(s));
      await pg.goto(url); await pg.waitForFunction(() => !!(window.__clockseed && window.__clockseed.guideMap), null, { timeout: 20000 }); await pg.waitForTimeout(800);
    }
    pg.loadMs = loadMs;
    return pg;
  }
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const town = lv => (s, K) => { s.tutorial.done = true; s.tutorial.step = 10; s.gold = 5000; s.townExp = K.need[lv - 1]; s.guide.met = true;
    for (const [k, u] of Object.entries(K.B)) if (u <= lv) s.buildings[k] = { startedAt: 1000, builtAt: 1000, jobs: [], lv: 1 }; };

  // ---------- ① 版・セーブ・ビーコン ----------
  const html = fs.readFileSync('/home/user/clockseed/index.html', 'utf8');
  const pg0 = await boot();
  ok((await pg0.textContent('.tver')).trim() === 'Ver. 1.70', '① タイトルの版が Ver. 1.67', await pg0.textContent('.tver'));
  ok((await pg0.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')).saveVersion)) === 26, '① セーブは v26 のまま');
  ok(html.split("var GAME_ID='clockseed';").length - 1 === 1, '① 集計ビーコン（GAME_ID）がちょうど1回');
  console.log('参考 読み込み（スクリプト実行完了まで）', pg0.loadMs, 'ms');
  ok(pg0.loadMs < 15000, '⑧ 読み込みが15秒以内', pg0.loadMs);

  // ---------- ② 86点が docs/world160.json と1ドットずつ一致 ----------
  const keys = await pg0.evaluate(() => window.__clockseed.world160.keys());
  ok(keys.length === 86 && Object.keys(W160).length === 86 && keys.every(k => W160[k]), '② 86点（ゲーム内のデータと docs/world160.json のキーが同じ）', keys.length);
  const cmp = await pg0.evaluate(J => {
    const W = window.__clockseed.world160, out = [];
    for (const k of Object.keys(J)) {
      const a = J[k], sp = W.spr(W.target(k)), hi = sp && sp.hi;
      if (/^(bakery|d_dc14_\d|tower)$/.test(W.target(k))) continue;   // Ver. 1.61：パン屋と世界樹（5段階）は world161 の絵に差しかえ（ext58 で検品）。Ver. 1.62：時計塔は world162 の絵に差しかえ（ext59 で検品）
      if (!hi || hi !== W.art(k)) { out.push(k + ':no-hi'); continue; }
      const w = a.rows[0].length, h = a.rows.length; if (hi.width !== w || hi.height !== h) { out.push(k + ':size'); continue; }
      const d = hi.getContext('2d').getImageData(0, 0, w, h).data; let bad = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const ch = a.rows[y][x], o = (y * w + x) * 4;
        if (ch === '.') { if (d[o + 3] !== 0) bad++; continue; }
        const hx = a.pal[ch].toLowerCase(), r = parseInt(hx.slice(1, 3), 16), g = parseInt(hx.slice(3, 5), 16), bb = parseInt(hx.slice(5, 7), 16);
        if (d[o + 3] !== 255 || d[o] !== r || d[o + 1] !== g || d[o + 2] !== bb) bad++; }
      if (bad) out.push(k + ':' + bad);
    }
    return out;
  }, W160);
  ok(cmp.length === 0, '② 86点すべてのドットが docs/world160.json と一致（透明も）', cmp.slice(0, 8).join(' '));

  // ---------- ③ 季節の派生・さくら ----------
  const ses = await pg0.evaluate(() => {
    const W = window.__clockseed.world160, diff = (a, c) => { const x = a.getContext('2d').getImageData(0, 0, a.width, a.height).data, y = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) n++; return n; };
    const r = {};
    for (const [k, base] of [['oak_spring', 'oak'], ['oak_autumn', 'oak'], ['oak_winter', 'oak'], ['pine_winter', 'pine'], ['bush_spring', 'bush'], ['bush_autumn', 'bush'], ['bush_winter', 'bush'], ['bushB_spring', 'bushB'], ['bushB_autumn', 'bushB'], ['bushB_winter', 'bushB'], ['house0_win', 'house0'], ['mill_win', 'mill'], ['museum_win', 'museum'], ['mine_win', 'mine']]) {
      const s = W.spr(k), a = W.art(base); r[k] = { hi: !!(s && s.hi), same: !!(s && s.hi && s.hi.width === a.width && s.hi.height === a.height), box: !!(s && s.width === W.spr(base).width && s.height === W.spr(base).height), changed: s && s.hi ? diff(s.hi, a) : 0 };
    }
    const sk = W.spr('sakura'), oak = W.art('oak');
    r.sakura = { dedicated: !!(sk && sk.hi === W.art('sakura')), notOak: sk && sk.hi ? (sk.hi.width !== oak.width || sk.hi.height !== oak.height || diff(sk.hi, oak) > 0) : false, box: sk.width === W.spr('oak').width && sk.height === W.spr('oak').height };
    return r;
  });
  const sk = ses.sakura; delete ses.sakura;
  const badS = Object.entries(ses).filter(([, v]) => !(v.hi && v.same && v.box && v.changed > 0)).map(([k]) => k);
  ok(badS.length === 0, '③ 季節の派生（木・茂み・建物の雪）が新しい絵（元の解像度）から作られ、枠は今までどおり', badS.join(' ') || Object.entries(ses).map(([k, v]) => k + ':' + v.changed).slice(0, 4).join(' '));
  ok(sk.dedicated && sk.notOak && sk.box, '③ さくらは world160 の専用の絵（oak の色替えではない）・枠は oak と同じ', JSON.stringify(sk));

  // ---------- ④ 時計塔の段階 ----------
  const e0 = errs.length;
  const tw = await pg0.evaluate(() => {
    const Q = window.__clockseed.quests, W = window.__clockseed.world160, T = W.tower(), sp = W.spr('tower'), hi = sp.hi;
    const kx = hi.width / sp.width, ky = hi.height / sp.hp, top = sp.height - sp.hp;
    const nx = Math.floor(T.cx * kx), ny = Math.floor((T.cy - top) * ky),   // Ver. 1.62：中心は枠の上の連続した座標
          d = hi.getContext('2d').getImageData(nx, ny, 1, 1).data;
    const sig = {}; for (let k = 0; k <= 5; k++) { Q.towerPicURL(k, 4); sig[k] = { face: Q.towerPicSig(k, 'face'), pend: Q.towerPicSig(k, 'pend'), bell: Q.towerPicSig(k, 'bell') }; }
    return { T, onFace: [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join(''), sig };
  });
  ok(tw.onFace === 'f5ecd9', '④ 文字盤の中心は新しい絵の無地の文字盤（Ver. 1.62 の塔は #f5ecd9）の上', JSON.stringify(tw.T), tw.onFace);
  ok(tw.T.R >= 6 && tw.T.R <= 8, '④ 文字盤の半径（表示の枠で6〜8ドット。Ver. 1.62 の塔は文字盤が小さく、上の絵は半ドットで描く。Ver. 1.67 で塔の枠を2倍にしたので半径も2倍）', tw.T.R);
  const S = tw.sig;
  ok(S[0].face !== S[1].face, '④ 段階0（汚れ）と段階1（目盛り）で文字盤が変わる');
  ok(S[1].pend !== S[2].pend, '④ 段階2で振り子が描かれる');
  ok(S[3].face !== S[4].face, '④ 段階4で針が描かれる');
  ok(S[4].face !== S[5].face && S[4].bell !== S[5].bell, '④ 段階5で赤と金の文字盤（金の縁）と鐘が描かれる');
  // Ver. 1.61：針は時刻で動くので、文字盤の地の4か所のどれかが赤ならよい。Ver. 1.62：座標は枠の上の連続した値（半ドットの格子）で読む
  const red = await pg0.evaluate(() => { const Q = window.__clockseed.quests, T = window.__clockseed.world160.tower(); return new Promise(res => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const at = (x, y) => Array.from(g.getImageData(Math.floor(x * 4), Math.floor(y * 4), 1, 1).data.slice(0, 3)); res({ rim: at(T.cx - T.R, T.cy), in: [[-2, 2], [2, 2], [-2, -2], [2, -2]].map(([dx, dy]) => at(T.cx + dx, T.cy + dy)).find(c => c[0] > 170 && c[1] < 110) || at(T.cx - 2, T.cy + 2) }); }; im.src = Q.towerPicURL(5, 4); }); });
  ok(red.rim[0] > 200 && red.rim[1] > 150 && red.rim[2] < 140, '④ 段階5：文字盤の縁が金', JSON.stringify(red.rim));
  ok(red.in[0] > 170 && red.in[1] < 110, '④ 段階5：文字盤の地が赤', JSON.stringify(red.in));
  ok(errs.length === e0, '④ 塔の各段階の描画で JS エラーなし', errs.slice(e0).join(' | '));

  // ---------- ⑤ 変種の作物 ----------
  const vr = await pg0.evaluate(() => {
    const W = window.__clockseed.world160, C = window.__clockseed.constants(), bad = []; let n = 0;
    const V = C.VARIANTS || {};
    for (const sd of Object.keys(V)) for (const st of [1, 2, 3]) { n++;
      const s = W.spr('v_' + sd + '_' + st), a = W.art(V[sd].crop + st);
      if (!s || !s.hi || s.hi.width !== a.width || s.hi.height !== a.height || s.width !== W.spr(V[sd].crop + st).width) { bad.push(sd + '_' + st); continue; }
      const x = s.hi.getContext('2d').getImageData(0, 0, a.width, a.height).data, y = a.getContext('2d').getImageData(0, 0, a.width, a.height).data; let ch = 0, mask = 0;
      for (let i = 0; i < x.length; i += 4) { if ((x[i + 3] > 0) !== (y[i + 3] > 0)) mask++; if (x[i] !== y[i] || x[i + 1] !== y[i + 1] || x[i + 2] !== y[i + 2]) ch++; }
      const u = Math.max(1, Math.round(a.width / s.width));   // 3段階目の右上の星（変種のしるし）は元の絵の倍率ぶん大きい
      if (!ch) bad.push(sd + '_' + st + ':same'); if (mask > (st === 3 ? 9 * u * u : 0)) bad.push(sd + '_' + st + ':mask' + mask); }
    return { n, bad };
  });
  ok(vr.n === 48 && vr.bad.length === 0, '⑤ 変種 16種×3段階が新しい作物の絵から作られている（形は同じ・色だけ替わる）', vr.n, vr.bad.slice(0, 6).join(' '));

  // ---------- ⑥ 枠と足もと（抜き取り） ----------
  const sizes = await H(pg0, 'spriteSizes');
  const OLD = { mill: [36, 44], kitchen: [36, 40], bakery: [36, 40], ranch: [36, 40], museum: [46, 42], tower: [60, 154], mine: [40, 44], house0: [32, 32], board: [24, 24], stall0: [24, 22], fishspot: [20, 18], wheat3: [11, 15], corn2: [9, 17], oak: [20, 22], pine: [14, 20], d_dc14_4: [42, 54], d_dc14_0: [12, 14], d_dc07: [40, 48], d_qd09: [12, 14], d_bell: [10, 10] };
  const badB = Object.entries(OLD).filter(([k, v]) => !sizes[k] || sizes[k][0] !== v[0] || sizes[k][1] !== v[1]).map(([k]) => k + ':' + JSON.stringify(sizes[k]));
  ok(badB.length === 0, '⑥ 表示の枠（幅・高さ）が Ver. 1.59 と同じ（施設・塔・家・作物・木・飾りの抜き取り。塔だけは Ver. 1.67 で 30×77 → 60×154）', badB.join(' '));
  const foot = await pg0.evaluate(() => { const W = window.__clockseed.world160, out = {};
    for (const k of ['mill', 'kitchen', 'museum', 'house0', 'tower', 'wheat3', 'oak', 'd_dc14_4']) { const sp = W.spr(k), c = document.createElement('canvas'); c.width = sp.width; c.height = sp.height + 40; const g = c.getContext('2d'); g.drawImage(sp, 0, 40);
      const d = g.getImageData(0, 0, c.width, c.height).data; let bottom = -1, l = 1e9, r = -1; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3]) { bottom = y; l = Math.min(l, x); r = Math.max(r, x); }
      out[k] = { bottom: bottom - 40, h: sp.height, l, r, w: sp.width }; }
    return out; });
  const badF = Object.entries(foot).filter(([k, v]) => v.bottom !== v.h - 1 || (k !== 'tower' && (v.l > 1 || v.r < v.w - 2)))   // Ver. 1.62：新しい塔の絵（world162）は左右に透明の余白があるので、塔は足もとだけ見る.map(([k, v]) => k + ':' + JSON.stringify(v));
  ok(badF.length === 0, '⑥ 絵は枠の下端（足もと）にそろい、幅は枠いっぱい（幅基準）', badF.join(' '));
  await pg0.context().close();

  // ---------- ⑦ 工程2：畑を歩かない ----------
  const pg = await boot(town(8), URL + '&guide=1');   // 町長と案内役は物語モード（?guide=1 の検品）で出る
  ok((await H(pg, 'guideMap')).on, '⑦ 町長と案内役が出ている');
  const built = await H(pg, 'builtPlots');
  ok(built.length >= 4, '⑦ 作ってある畑がある', built.length);
  await pg.screenshot({ path: O + '240_world160_town.png' });
  const R = await H(pg, 'plotWorld', built[0]);
  const track = async (ms, who = 'hero') => pg.evaluate(([ms, who]) => new Promise(res => { const C = window.__clockseed, out = []; const t0 = performance.now();
    (function tick() { const m = C.guideMap(); out.push({ x: m[who].x, y: m[who].y, on: C.onPlot(m[who].x, m[who].y), m: m[who].moving }); if (performance.now() - t0 < ms) requestAnimationFrame(tick); else res(out); })(); }), [ms, who]);
  // (a) 畑の真ん中をタップ → 畑の外で止まる
  await H(pg, 'followPlace', R.x - 30, R.y + R.h / 2, R.x - 45, R.y + R.h / 2);
  await H(pg, 'heroGo', R.x + R.w / 2, R.y + R.h / 2 - 6);
  let tr = await track(2200);
  let m = await H(pg, 'guideMap');
  const distOut = (x, y) => Math.max(R.x - x, x - (R.x + R.w), R.y - y, y - (R.y + R.h));
  ok(!m.hero.moving && !(await H(pg, 'onPlot', m.hero.x, m.hero.y)) && distOut(m.hero.x, m.hero.y) <= 4 && distOut(m.hero.x, m.hero.y) > 0, '⑦ 畑のタップ：町長は畑の縁のすぐ外で止まる', JSON.stringify({ x: m.hero.x, y: m.hero.y, R }));
  ok(tr.every(p => !p.on), '⑦ 歩くあいだも畑の上に入らない（町長）', tr.filter(p => p.on).length);
  // (b) 畑の向こう（真下）をタップ → 越えない
  await H(pg, 'followPlace', R.x + R.w / 2, R.y - 8, R.x + R.w / 2, R.y - 22);
  await H(pg, 'heroGo', R.x + R.w / 2, R.y + R.h + 14);
  tr = await track(7000); m = await H(pg, 'guideMap');   // Ver. 1.65：畑は越えずに、まわり道をして向こう側の近くまで行く（1.60 は縁で止まっていた）
  ok(tr.every(p => !p.on), '⑦ 畑の向こうをタップしても畑の上は通らない（まわり道）', JSON.stringify({ x: m.hero.x, y: m.hero.y, top: R.y }), tr.filter(p => p.on).length);
  ok(!m.hero.moving && !(await pg.evaluate(([x, y]) => window.__clockseed.nav.solidAt(x, y), [m.hero.x, m.hero.y])), '⑦ 着いたら止まる（物の上でない所で・足踏みしない）', JSON.stringify(m.hero));
  // (c) ななめ：畑に入る軸だけ止めて縁に沿ってすべる
  await H(pg, 'followPlace', R.x + 6, R.y - 6, R.x - 8, R.y - 10);
  await H(pg, 'heroGo', R.x + R.w + 20, R.y + 8);
  tr = await track(7000); m = await H(pg, 'guideMap');
  ok(tr.every(p => !p.on), '⑦ ななめに畑をかすめても畑の上に入らない', tr.filter(p => p.on).length);
  { const goal = await pg.evaluate(([a, b, c, d]) => window.__clockseed.nav.path(a, b, c, d), [m.hero.x, m.hero.y, R.x + R.w + 20, R.y + 8]); ok(!m.hero.moving && goal.length === 0, '⑦ 畑の向こう側の、目的地にいちばん近い空きまでたどり着く', JSON.stringify({ x: m.hero.x, y: m.hero.y })); }
  // (d) 案内役：畑をはさんで追いかけても畑の上を歩かない
  await H(pg, 'followPlace', R.x + R.w / 2, R.y + R.h + 6, R.x + R.w / 2, R.y - 8);
  await H(pg, 'heroGo', R.x + R.w / 2, R.y + R.h + 40);
  tr = await track(2500, 'buddy'); m = await H(pg, 'guideMap');
  ok(tr.every(p => !p.on), '⑦ カナタは畑の上を歩かない', tr.filter(p => p.on).length);
  ok(!(await H(pg, 'onPlot', m.buddy.x, m.buddy.y)), '⑦ カナタは畑の上で止まらない', JSON.stringify(m.buddy));
  // (e) 案内役が畑の上にいたら（畑を作った直後など）、縁の外まで歩いて出る
  await H(pg, 'followPlace', R.x - 30, R.y + R.h + 30, R.x + R.w / 2, R.y + R.h / 2);
  tr = await track(2000, 'buddy'); m = await H(pg, 'guideMap');
  ok(!(await H(pg, 'onPlot', m.buddy.x, m.buddy.y)), '⑦ 畑の上で止まっていたカナタは、縁の外へ出る', JSON.stringify(m.buddy));
  // (f) 更地は対象外（作っていない畑の上は歩ける）
  const nb = await pg.evaluate(() => { const C = window.__clockseed, n = C.mapInfo().plots; for (let i = 0; i < n + 40; i++) { const r = C.plotWorld(i); if (!r.built) return r; } return null; });
  if (nb) ok(!(await H(pg, 'onPlot', nb.x + nb.w / 2, nb.y + nb.h / 2)), '⑦ 更地（作っていない畑）は歩ける場所のまま');
  // (g) 畑のタップで植えられる
  await pg.locator('#palette .tool', { hasText: '小麦' }).click(); await pg.waitForTimeout(200);
  if (await pg.isVisible('#variantPop')) { await pg.locator('#variantPop .vbtn[data-v=""]').click(); await pg.waitForTimeout(100); }
  const i0 = built.find(i => true);
  const c = await H(pg, 'plotCenter', i0); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(400);
  const sv = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  ok(sv.plots[i0] && sv.plots[i0].crop === 'wheat', '⑦ 畑のタップで植えられる（植え付けはそのまま）', JSON.stringify(sv.plots[i0]));
  await pg.waitForTimeout(1800); m = await H(pg, 'guideMap');
  ok(!(await H(pg, 'onPlot', m.hero.x, m.hero.y)), '⑦ 植えたあと、町長は畑の外にいる', JSON.stringify(m.hero));
  await pg.evaluate(() => window.__clockseed.camSet(window.__clockseed.guideMap().hero.x, 60, 1.5)); await pg.waitForTimeout(300);
  await pg.screenshot({ path: O + '241_world160_tower.png' });
  await pg.context().close();

  ok(errs.length === 0, '⑧ JS エラー 0', errs.slice(0, 5).join(' | '));
  console.log(fail ? `不合格 ${fail}件` : 'すべて合格');
  await b.close(); process.exit(fail ? 1 : 0);
})();
