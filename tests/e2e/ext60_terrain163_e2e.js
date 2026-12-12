// Ver. 1.63「地面テクスチャ（docs/terrain.json の6種）」の通しテスト（Ver. 1.63 実装指示）
//  ① 版（Ver. 1.63・セーブ v26 のまま・GAME_ID はちょうど1回）
//  ② 埋め込みの7テクスチャが docs/terrain.json と一致。草地・土・石畳・舗装・水面・畑の土のマスの地面（2倍解像度）がテクスチャの画素そのもの（反転は3×3マスの単位ごと）
//     川は2倍解像度の層の深い所もテクスチャ。畑の区画の絵（植え付け済み／空き）も畑の土テクスチャ
//     岩山の2倍解像度の層の表面は terr_rock（明るさの段の色＋テクスチャの濃淡×0.7）
//  ③ 季節：草地は季節で見た目が変わる（春・秋は夏との差、冬は雪色）。冬の川は氷の色
//  ④ 舗装の白線はつながる向きに引く（東西・南北・交差）
//  ⑤ 川の岸は水面テクスチャの上に描く（岸の土色の帯＋水色の線は現行のまま。2倍の層でも岸寄りは泡・浅瀬の色）
//  ⑥ 橋・広場・祭り広場は 1.62 と同じ絵（1.62 の地面と画素で比べる）
//  ⑦ JS エラー 0
//  検品用の画像（コミットしない）：screenshots/264_terrain_summer.png・265_terrain_winter.png・266_terrain_autumn.png・267_terrain_roads.png
const { chromium } = require('playwright');
const fs = require('fs'), cp = require('child_process');
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0', O = '/home/user/clockseed/screenshots/';
  const MAIN = '/tmp/clockseed_v162_ext60.html'; fs.writeFileSync(MAIN, cp.execSync('git -C /home/user/clockseed show 54e3854:index.html', { maxBuffer: 64e6 }));   // 1.62 の本体（比べる基準）
  const URL162 = 'file://' + MAIN + '?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  const TJ = JSON.parse(fs.readFileSync('/home/user/clockseed/docs/terrain.json', 'utf8'));
  const SEASON = { winter: '2026-11-30T12:00:00', spring: '2026-12-07T12:00:00', summer: '2026-12-14T12:00:00', autumn: '2026-12-21T12:00:00' };
  const SJ = { winter: '冬', spring: '春', summer: '夏', autumn: '秋' };
  async function ready(pg) { await pg.waitForFunction(() => { try { return !!(window.__clockseed && window.__clockseed.groundPx && window.__clockseed.terrain()); } catch (e) { return false; } }, null, { timeout: 20000 }); await pg.waitForTimeout(700); }
  async function boot(when, save, url = URL, watch = true) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    if (save) await ctx.addInitScript(v => { if (!sessionStorage.getItem('__boot')) { sessionStorage.setItem('__boot', '1'); localStorage.clear(); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(save));
    const pg = await ctx.newPage();
    if (watch) { pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); }
    await pg.clock.setFixedTime(new Date(when).getTime());
    await pg.goto(url); await ready(pg);
    await pg.evaluate(() => { const t = document.getElementById('titleScreen'); if (t && getComputedStyle(t).display !== 'none') { const c = document.getElementById('titleContinue'); if (c) c.click(); } });
    await pg.waitForTimeout(300);
    return pg;
  }
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => f.split('.').reduce((o, p) => o[p], window.__clockseed)(...a), [f, a]);
  const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const same = (a, b, tol = 0) => Math.abs(a[0] - b[0]) <= tol && Math.abs(a[1] - b[1]) <= tol && Math.abs(a[2] - b[2]) <= tol;
  // docs/terrain.json から、絶対座標（2倍）の画素の色（反転 f：bit0 左右・bit1 上下）
  const texel = (k, X, Y, f) => { const a = TJ['terr_' + k], N = 96; let u = ((X % N) + N) % N, v = ((Y % N) + N) % N; if (f & 1) u = N - 1 - u; if (f & 2) v = N - 1 - v; return hx(a.pal[a.rows[v][u]]); };

  // ---------- 町（seed 2・Lv25）＋自分の道（舗装・石畳）と橋 ----------
  let FRESH; { const pg = await boot(SEASON.summer, null); FRESH = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save'))); await pg.context().close(); }
  const base = () => { const s = JSON.parse(JSON.stringify(FRESH)); s.seed = 2; s.tutorial.done = true; s.tutorial.step = 10; s.seenAt = Date.now(); s.townExp = 999999; s.gold = 5000;
    for (const k of ['mill', 'kitchen', 'bakery', 'ranch', 'dairy']) s.buildings[k] = { startedAt: 0, builtAt: 1, jobs: [], lv: 1 }; return s; };
  let ry; { const pg = await boot(SEASON.summer, base()); ry = await pg.evaluate(() => window.__clockseed.terrain().riverRowAt(5)); await pg.context().close(); }
  const roads = s => { s.roads = []; for (let x = 2; x <= 9; x++) s.roads.push([x, ry - 3, 2]); for (let y = ry - 7; y <= ry - 1; y++) if (y !== ry - 3) s.roads.push([5, y, 2]);
    for (let x = 10; x <= 13; x++) s.roads.push([x, ry - 3, 1]); for (let x = 10; x <= 13; x++) s.roads.push([x, ry - 4, 1]); s.roads.push([5, ry + 2, 2]); s.roads.push([5, ry + 3, 2]);
    s.bridges = [{ x: 5, y: ry, k: 'wood' }, { x: 5, y: ry + 1, k: 'wood' }]; return s; };
  const SAVE = roads(base());

  // ---------- ① 版・セーブ・ビーコン ----------
  const html = fs.readFileSync('/home/user/clockseed/index.html', 'utf8');
  const pg = await boot(SEASON.summer, SAVE);
  ok((await pg.textContent('.tver')).trim() === 'Ver. 1.64', '① タイトルの版が Ver. 1.64', await pg.textContent('.tver'));
  ok((await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')).saveVersion)) === 26, '① セーブは v26 のまま');
  ok(html.split("var GAME_ID='clockseed';").length - 1 === 1, '① 集計ビーコン（GAME_ID）がちょうど1回');
  ok(fs.existsSync('/home/user/clockseed/docs/terrain.json'), '① docs/terrain.json（正本）がある');

  // ---------- ② テクスチャの一致と使われ方 ----------
  const keys = await H(pg, 'terrain163.keys');
  ok(JSON.stringify(keys) === JSON.stringify(Object.keys(TJ)) && keys.length === 7 && keys.includes('terr_rock'), '② 埋め込みのテクスチャは7種（' + keys.join('・') + '）');
  for (const k of Object.keys(TJ)) {
    const a = await H(pg, 'terrain163.art', k), t = TJ[k];
    ok(JSON.stringify(a) === JSON.stringify(t) && t.rows.length === 96 && t.rows.every(r => r.length === 96) && Object.keys(t.pal).length <= 24, '② ' + k + ' は docs/terrain.json と同じ（96×96・' + Object.keys(t.pal).length + '色）');
  }
  const TILE = await H(pg, 'terrain163.TILE'), G = await H(pg, 'terrain163.ground');
  ok(G.cw === G.w * 2 && G.ch === G.h * 2, '② 地面は2倍解像度で焼く（' + G.cw + '×' + G.ch + '・表示は ' + G.w + '×' + G.h + ' ドット）');
  const tiles = await pg.evaluate(([x0, y0, x1, y1]) => { const H = window.__clockseed.terrain163, out = {}; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const t = H.tile(x, y); (out[t] = out[t] || []).push([x, y]); } return out; }, [G.x / 16, G.y / 16, (G.x + G.w) / 16, (G.y + G.h) / 16]);
  const inner = (t, x, y) => [[0, 1], [0, -1], [1, 0], [-1, 0]].every(([dx, dy]) => (tiles[t] || []).some(p => p[0] === x + dx && p[1] === y + dy));
  // マスの内側（ドット d0..d1）の地面の画素が、テクスチャの画素と一致する割合
  async function match(p, k, x, y, d0 = 4, d1 = 12, season = '夏') {
    const X = x * 32 + d0 * 2, Y = y * 32 + d0 * 2, w = (d1 - d0) * 2, f = await H(p, 'terrain163.flip', x, y);
    const d = await H(p, 'terrain163.g2', X - G.x * 2, Y - G.y * 2, w, w); let hit = 0;
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const o = (j * w + i) * 4, e = season === '夏' ? texel(k, X + i, Y + j, f) : await H(p, 'terrain163.texPx', k, season, X + i, Y + j); if (same([d[o], d[o + 1], d[o + 2]], e)) hit++; }
    return hit / (w * w);
  }
  const pick = (t, n = 3, need = true) => (tiles[t] || []).filter(([x, y]) => !need || inner(t, x, y)).filter((_, i, a) => i % Math.max(1, Math.floor(a.length / n)) === 0).slice(0, n);
  const CASES = [['grass', TILE.GRASS, .85], ['dirt', TILE.DIRT, .97], ['stone', TILE.STONE, .97], ['paved', TILE.ASPHALT, .97], ['water', TILE.WATER, .97], ['soil', TILE.FIELD, .97]];
  for (const [k, t, th] of CASES) {
    let ps = pick(t, 3, k !== 'paved' && k !== 'stone'); if (!ps.length) ps = pick(t, 3, false);
    const rs = []; for (const [x, y] of ps) rs.push(k === 'paved' ? await match(pg, k, x, y, 2, 6) : k === 'water' ? await match(pg, k, x, y, 4, 12) : await match(pg, k, x, y));
    ok(ps.length > 0 && rs.every(r => r >= th), '② ' + k + ' のマスの地面はテクスチャの画素（' + ps.length + 'マス・一致 ' + rs.map(r => Math.round(r * 100) + '%').join('／') + '）', ps);
  }
  { // 反転：3×3マスの単位で4通りがすべて使われ、単位の中は同じ
    const fl = await pg.evaluate(([x0, y0]) => { const H = window.__clockseed.terrain163, s = new Set(); let inside = true; for (let uy = 0; uy < 6; uy++) for (let ux = 0; ux < 8; ux++) { const x = Math.ceil(x0 / 3) * 3 + ux * 3, y = Math.ceil(y0 / 3) * 3 + uy * 3, f = H.flip(x, y); s.add(f); for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (H.flip(x + i, y + j) !== f) inside = false; } return { n: s.size, inside }; }, [G.x / 16, G.y / 16]);
    ok(fl.n === 4 && fl.inside, '② 反転は3×3マスの単位ごと（hash2）で、4通り（そのまま・左右・上下・両方）がすべて出る', fl);
  }
  { // 川：2倍の層の深い所も水面テクスチャ
    const W = (tiles[TILE.WATER] || []).filter(([x, y]) => (tiles[TILE.WATER] || []).some(p => p[0] === x && p[1] === y + 1) && (tiles[TILE.WATER] || []).some(p => p[0] === x && p[1] === y - 1) || ((tiles[TILE.WATER] || []).some(p => p[0] === x && p[1] === y + 1) && (tiles[TILE.WATER] || []).some(p => p[0] === x - 1 && p[1] === y) && (tiles[TILE.WATER] || []).some(p => p[0] === x + 1 && p[1] === y)));
    const [x, y] = W[Math.floor(W.length / 2)]; let hit = 0, n = 0;
    const f = await H(pg, 'terrain163.flip', x, y);
    for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { const wx = x * 16 + 5 + i, wy = y * 16 + 13 + j * .5, c = await H(pg, 'terrain163.hiAt', wx, wy); n++; if (c && same(c, texel('water', Math.floor(wx * 2), Math.floor(wy * 2), await H(pg, 'terrain163.flip', Math.floor(wx / 16), Math.floor(wy / 16))))) hit++; }
    ok(hit / n >= .9, '② 川の2倍解像度の層の深い所は水面テクスチャ（' + hit + '/' + n + '）', [x, y, f]);
  }
  { // 畑の区画の絵：植え付け済み＝畑の土テクスチャの色、空き＝乾いた明るい土（土テクスチャを寄せた色）
    const pal = Object.values(TJ.terr_soil.pal).map(hx), dry = pal.map(c => c.map((v, j) => Math.max(0, Math.min(255, v + [52, 56, 50][j]))));
    for (const [wet, P, name] of [[true, pal, '植え付け済み'], [false, dry, '空き']]) {
      const im = await H(pg, 'terrain163.plot', 0, wet); let hit = 0, n = 0;
      for (let y = 8; y < im.h - 8; y++) for (let x = 8; x < im.w - 8; x++) { const o = (y * im.w + x) * 4; n++; if (P.some(c => same(c, [im.d[o], im.d[o + 1], im.d[o + 2]]))) hit++; }
      ok(im.w === 64 && hit / n >= .97, '② 畑の区画の絵（' + name + '）は2倍解像度で、土は畑の土テクスチャ（' + Math.round(hit / n * 100) + '%）');
    }
  }
  { // 岩山：2倍解像度の層の表面の画素 ＝ 明るさの段の色 PAL[t] ＋（terr_rock の画素 − テクスチャの平均）×0.7（輪郭線・苔は除く）
    const PAL = ['#222731', '#39414f', '#525d6e', '#6e7a8c', '#8f9bab', '#b4bfcc', '#dce3eb'].map(hx), R = TJ.terr_rock, RM = [0, 0, 0]; let nn = 0;
    for (const row of R.rows) for (const ch of row) { const c = hx(R.pal[ch]); for (let k = 0; k < 3; k++) RM[k] += c[k]; nn++; } for (let k = 0; k < 3; k++) RM[k] = Math.round(RM[k] / nn);
    const rk = (tiles[TILE.ROCK] || []).filter(([x, y]) => inner(TILE.ROCK, x, y));
    const pts = []; for (let n = 0; n < 600; n++) { const [x, y] = rk[(n * 7919) % rk.length]; pts.push([x * 16 + 1 + (n * 37 % 28) / 2, y * 16 + 1 + (n * 53 % 28) / 2]); }
    const got = await pg.evaluate(P => P.map(([a, c]) => window.__clockseed.terrain163.hiAt(a, c)), pts);
    const fl = await pg.evaluate(P => P.map(([a, c]) => window.__clockseed.terrain163.flip(Math.floor(a / 16), Math.floor(c / 16))), pts);
    const fits = (px, X, Y, f) => PAL.some(P => { const q = texel('rock', X, Y, f); return [0, 1, 2].every(k => Math.abs(px[k] - Math.max(0, Math.min(255, Math.round(P[k] + (q[k] - RM[k]) * .7)))) <= 1); });
    let hit = 0, ctl = 0, n = 0;
    for (let i = 0; i < pts.length; i++) { const px = got[i]; if (!px) continue; n++; const X = Math.floor(pts[i][0] * 2), Y = Math.floor(pts[i][1] * 2);
      if (fits(px, X, Y, fl[i])) hit++; if (fits(px, X + 37, Y + 21, fl[i])) ctl++; }
    ok(rk.length > 20 && n > 500 && hit / n >= .75 && ctl / n < .25, '② 岩山の表面は terr_rock（岩山の内側 ' + n + '点のうち ' + Math.round(hit / n * 100) + '% が「段の色＋岩肌テクスチャの濃淡」。ずらしたテクスチャでは ' + Math.round(ctl / n * 100) + '%）');
  }
  await pg.screenshot({ path: O + '264_terrain_summer.png' });

  // ---------- ④ 舗装の白線（つながる向き） ----------
  const WHITE = [233, 233, 226];
  const dotAt = async (x, y, dx, dy) => (await H(pg, 'terrain163.g2', (x * 16 + dx - G.x) * 2, (y * 16 + dy - G.y) * 2, 1, 1)).slice(0, 3);
  {
    const ew = [3, ry - 3], ns = [5, ry - 6], cross = [5, ry - 3];
    const e1 = same(await dotAt(...ew, 3, 7), WHITE) && same(await dotAt(...ew, 11, 7), WHITE) && !same(await dotAt(...ew, 7, 3), WHITE);
    const n1 = same(await dotAt(...ns, 7, 3), WHITE) && same(await dotAt(...ns, 7, 11), WHITE) && !same(await dotAt(...ns, 3, 7), WHITE);
    const c1 = same(await dotAt(...cross, 3, 7), WHITE) && same(await dotAt(...cross, 7, 3), WHITE);
    ok(await H(pg, 'terrain163.tile', ...ew) === TILE.ASPHALT && e1, '④ 東西につながる舗装は横の白線');
    ok(await H(pg, 'terrain163.tile', ...ns) === TILE.ASPHALT && n1, '④ 南北につながる舗装は縦の白線');
    ok(c1, '④ 交差点は縦横の白線');
    ok((await match(pg, 'paved', ...ew, 2, 6)) >= .97, '④ 白線のない所は舗装テクスチャ');
  }
  await H(pg, 'lookAt', 6 * 16, (ry - 2) * 16, 1.5); await pg.waitForTimeout(250); await pg.screenshot({ path: O + '267_terrain_roads.png' });

  // ---------- ⑤ 川の岸 ----------
  {
    const W = tiles[TILE.WATER] || [], isW = (x, y) => W.some(p => p[0] === x && p[1] === y) || (tiles[TILE.BRIDGE] || []).some(p => p[0] === x && p[1] === y);
    const top = W.find(([x, y]) => !isW(x, y - 1) && isW(x, y + 1) && x > 8), [x, y] = top, f = await H(pg, 'terrain163.flip', x, y);
    const band = await dotAt(x, y, 8, 0), line = await dotAt(x, y, 8, 2), mid = await dotAt(x, y, 8, 8);
    ok(same(band, hx('#c9b07c')) && same(line, hx('#3f86bd')), '⑤ 岸（上端）は現行の土色の帯と水色の線', { band, line });
    ok(same(mid, texel('water', (x * 16 + 8) * 2, (y * 16 + 8) * 2, f)), '⑤ 岸の内側は水面テクスチャ（岸はその上に重ねる）', mid);
    const shore = await H(pg, 'terrain163.hiAt', x * 16 + 8, y * 16 + .25), deep = await H(pg, 'terrain163.hiAt', x * 16 + 8, y * 16 + 14);
    const SH = ['#c8ecfa', '#9ed6f2', '#5e4630', '#a07a4c', '#c49a64'].map(hx);
    ok(shore && SH.some(c => same(c, shore)) && deep && same(deep, texel('water', (x * 16 + 8) * 2, (y * 16 + 14) * 2, f)), '⑤ 2倍の層でも、岸寄りは泡・浅瀬・岸の色、深い所は水面テクスチャ', { shore, deep });
  }

  // ---------- ③ 季節 ----------
  const gx = pick(TILE.GRASS, 1)[0];
  const mean = async p => { const d = await H(p, 'terrain163.g2', (gx[0] * 16 + 4 - G.x) * 2, (gx[1] * 16 + 4 - G.y) * 2, 16, 16), m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) m[j] += d[i + j] / (d.length / 4); return { m: m.map(Math.round), d }; };
  const sum = await mean(pg);
  const river = async p => { const [x, y] = (tiles[TILE.WATER] || []).find(([x, y]) => x > 8 && (tiles[TILE.WATER] || []).some(q => q[0] === x && q[1] === y + 1)); return H(p, 'terrain163.hiAt', x * 16 + 8, y * 16 + 15); };
  const rSum = await river(pg);
  await pg.context().close();
  for (const en of ['spring', 'autumn', 'winter']) {
    const p = await boot(SEASON[en], SAVE), m = await mean(p);
    ok((await H(p, 'terrain163.season')) === SJ[en], '③ ' + en + ' の地面は「' + SJ[en] + '」で焼く');
    let diff = 0; for (let i = 0; i < m.d.length; i += 4) if (!same([m.d[i], m.d[i + 1], m.d[i + 2]], [sum.d[i], sum.d[i + 1], sum.d[i + 2]])) diff++;
    const r = (await match(p, 'grass', gx[0], gx[1], 4, 12, SJ[en]));
    if (en === 'spring') ok(diff / (m.d.length / 4) > .9 && same(m.m.map((v, j) => v - sum.m[j]), [9, 7, 6], 2) && r >= .85, '③ 春の草地は夏から春の色へ寄せる（平均 ' + sum.m + ' → ' + m.m + '）');
    if (en === 'autumn') ok(diff / (m.d.length / 4) > .9 && m.m[0] > m.m[1] && same(m.m.map((v, j) => v - sum.m[j]), [45, -21, 2], 2) && r >= .85, '③ 秋の草地は枯れ色（平均 ' + m.m + '）');
    if (en === 'winter') {
      ok(m.m.every(v => v >= 215) && r >= .85, '③ 冬の草地は雪の色（平均 ' + m.m + '）');
      const rw = await river(p);
      ok(rw && same(rw, [195, 220, 238], 25) && !same(rw, rSum, 40), '③ 冬の川は凍った色（夏 ' + rSum + ' → 冬 ' + rw + '）');
      await p.screenshot({ path: O + '265_terrain_winter.png' });
    }
    if (en === 'autumn') await p.screenshot({ path: O + '266_terrain_autumn.png' });
    await p.context().close();
  }

  // ---------- ⑥ 橋・広場・祭り広場は 1.62 と同じ ----------
  async function cmp162(save, types, label) {
    const pn = await boot(SEASON.summer, save), po = await boot(SEASON.summer, save, URL162, false);
    const T2 = await H(pn, 'terrain163.TILE'), G2 = await H(pn, 'terrain163.ground');
    const all = await pn.evaluate(([x0, y0, x1, y1, ts]) => { const H = window.__clockseed.terrain163, out = []; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (ts.includes(H.tile(x, y))) out.push([x, y, H.tile(x, y)]); return out; }, [G2.x / 16, G2.y / 16, (G2.x + G2.w) / 16, (G2.y + G2.h) / 16, types.map(t => T2[t])]);
    let n = 0, bad = 0;
    for (const [x, y] of all) {
      const pts = []; for (let dy = 4; dy < 12; dy += 2) for (let dx = 4; dx < 12; dx += 2) pts.push([x * 16 + dx, y * 16 + dy]);
      const o = await po.evaluate(P => P.map(([a, b]) => window.__clockseed.groundPx(a, b)), pts), q = await pn.evaluate(P => P.map(([a, b]) => window.__clockseed.groundPx(a, b)), pts);
      for (let i = 0; i < pts.length; i++) { n++; if (!same(o[i], q[i])) bad++; }
    }
    const kinds = types.map(t => t + ' ' + all.filter(a => a[2] === T2[t]).length + 'マス').join('・');
    ok(all.length > 0 && types.every(t => all.some(a => a[2] === T2[t])) && bad === 0, '⑥ ' + label + 'の地面は 1.62 と同じ（' + kinds + '・' + n + '点中ちがい ' + bad + '）');
    await pn.context().close(); await po.context().close();
  }
  await cmp162(SAVE, ['FEST', 'BRIDGE'], '祭り広場（町Lv16〜）と橋');
  { const s = roads(base()); s.townExp = 2160; await cmp162(s, ['PLAZA'], '広場（祭りの前）'); }

  // ---------- ⑦ JS エラー ----------
  ok(errs.length === 0, '⑦ JS エラー 0', errs.slice(0, 5));
  console.log(fail ? '=> 不合格 ' + fail + '件' : '=> すべて合格');
  await b.close(); process.exit(fail ? 1 : 0);
})();
