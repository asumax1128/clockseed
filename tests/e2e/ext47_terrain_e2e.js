// 拡張47「全面地形（川・岩山・丘・森・家）と麓の鉱山」の通しテスト
//  1. Ver. 1.47／セーブ v25／terrainV=3（古い terrainV の町は再生成）
//  2. seed 2・4・11・999：川1本（seed で縦横）・岩山は選ばれた辺（W/N/E）・丘は0か1（最小 8×6）
//  3. 100 seed 自動検証：§3 の保証（広場の平地・初期の土地が川で孤立しない・岩山/丘が広場と固定施設を食わない・鉱山の敷地）
//     家の重なり0（見た目のはみ出し込み）・再ロール率
//  4. 鉱山：Lv6 で麓の敷地が使え掘れる／段階で見た目が増える／洞窟の口は1マス／丘の鉱山・移設は無い
//  5. 北の丘・石段・丘の道が無い
//  6. JS エラー 0
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const URLI = 'file:///home/user/clockseed/index.html?debug=1&intro=0', URLT = 'file:///home/user/clockseed/index.html?debug=1';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  async function openWith(saveObj, { title = false } = {}) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    await ctx.addInitScript(v => { localStorage.clear(); localStorage.setItem('clockseed.save', v); }, JSON.stringify(saveObj));
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    pg.on('dialog', async d => { await d.accept('1125'); });
    await pg.goto(title ? URLT : URLI); await pg.waitForTimeout(700);
    return pg;
  }
  const fresh = {};
  async function boot(seed, mutate, opt) {
    if (!fresh[seed]) {
      const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
      await ctx.addInitScript(w => { localStorage.clear(); localStorage.setItem('clockseed.seedwish', w); }, String(seed));
      const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
      await pg.goto(URLI); await pg.waitForTimeout(500);
      fresh[seed] = await pg.evaluate(() => localStorage.getItem('clockseed.save')); await ctx.close();
    }
    const s = JSON.parse(fresh[seed]); s.tutorial.done = true; s.tutorial.step = 10;
    if (mutate) mutate(s);
    return openWith(s, opt);
  }
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const M = pg => H(pg, 'mtn');
  const st = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const look = async (pg, wx, wy, z = 1.6) => { await H(pg, 'camSet', wx, wy, z); await pg.waitForTimeout(250); };
  const toast = pg => pg.evaluate(() => { const l = window.__clockseed.pend.log(), t = document.getElementById('toast'); return (l.length ? l[l.length - 1].m : '') + '｜' + (t.style.display !== 'none' ? t.textContent : ''); });
  const K = (x, y) => x + ',' + y;

  // ===== 1. 版・セーブ・terrainV =====
  {
    const pg = await boot(11, null, { title: true });
    ok((await pg.locator('#titleScreen .tver').innerText()) === 'Ver. 1.63', '1. タイトルは Ver. 1.47');
    const s = await st(pg), t = await H(pg, 'terrain');
    ok(s.saveVersion === 26 && s.terrainV === 3 && t.terrainV === 3, '1. 新しい町はセーブ v25・terrainV=3', JSON.stringify([s.saveVersion, s.terrainV, t.terrainV]));
    await pg.context().close();
    // 古い町（terrainV=2・1）は再生成されて terrainV=3 になる
    for (const v of [1, 2]) {
      const p2 = await boot(11, s2 => { s2.terrainV = v; });
      const s2 = await st(p2), t2 = await H(p2, 'terrain');
      ok(s2.terrainV === 3 && t2.terrainV === 3 && t2.seed === s.seed, '1. terrainV=' + v + ' の町は新しい生成で作り直す（seed はそのまま・terrainV=3）');
      await p2.context().close();
    }
  }

  // ===== 2. 指定 seed =====
  const page = await (await b.newContext()).newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(URLI); await page.waitForTimeout(700);
  const FX = await H(page, 'fixedInfo');
  for (const seed of [2, 4, 11, 999]) {
    const g = await H(page, 'terrainGen', seed);
    // 川1本：連結成分が1つ／向きどおりに端から端へ
    const rs = new Set(g.river.map(([x, y]) => K(x, y)));
    const seen = new Set(); let comps = 0;
    for (const [x0, y0] of g.river) { const k0 = K(x0, y0); if (seen.has(k0)) continue; comps++; const q = [[x0, y0]]; seen.add(k0);
      while (q.length) { const [x, y] = q.pop(); for (const [a, c] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1], [x + 1, y + 1], [x - 1, y - 1], [x + 1, y - 1], [x - 1, y + 1]]) { const k = K(a, c); if (rs.has(k) && !seen.has(k)) { seen.add(k); q.push([a, c]); } } } }
    const xs = g.river.map(p => p[0]), ys = g.river.map(p => p[1]);
    const spanH = Math.max(...xs) - Math.min(...xs), spanV = Math.max(...ys) - Math.min(...ys);
    const along = g.orient === 'h' ? spanH : spanV;
    const lenOk = g.orient === 'h' ? along >= (FX.map.x1 - FX.map.x0) * .6 : along >= (FX.map.y1 - FX.map.y0) * .6;
    // 岩山の辺：岩マスの重心が選ばれた辺の側
    const rk = g.rock.map(k => k.split(',').map(Number)), cx = rk.reduce((a, p) => a + p[0], 0) / rk.length, cy = rk.reduce((a, p) => a + p[1], 0) / rk.length;
    const midX = (FX.map.x0 + FX.map.x1) / 2, midY = (FX.map.y0 + FX.map.y1) / 2;
    const edgeOk = g.edge === 'W' ? cx < midX - 15 : g.edge === 'E' ? cx > midX + 15 : g.edge === 'N' ? cy < midY - 6 : false;
    const hillOk = !g.hill || (g.hill.w >= 8 && g.hill.h >= 6);
    ok(comps === 1 && lenOk && (g.orient === 'h' || g.orient === 'v') && edgeOk && hillOk && g.frac >= .85 && g.frac <= .92,
      '2. seed ' + seed + '：川1本（向き ' + g.orient + '・長さ ' + along + '）・岩山は ' + g.edge + ' 辺（被覆 ' + (g.frac * 100).toFixed(1) + '%）・丘 ' + (g.hill ? g.hill.w + '×' + g.hill.h : 'なし'), 'comps=' + comps);
  }

  // ===== 3. 100 seed 自動検証 =====
  {
    const plaza = FX.plaza, PZ = new Set(); for (let y = plaza.y - 1; y < plaza.y + plaza.h + 1; y++) for (let x = plaza.x - 1; x < plaza.x + plaza.w + 1; x++) PZ.add(K(x, y));
    const plotT = new Set(); for (const [x, y] of FX.plots) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) plotT.add(K(x + dx, y + dy));
    const facT = new Set(Object.values(FX.fac).map(f => K(f.tx, f.ty)));
    const B2 = FX.b2;
    let rerolls = 0, failsN = 0, hills = 0; const bad = [], edges = {}, cutList = {}; let overlaps = 0, houses = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const g = await H(page, 'terrainGen', seed);
      rerolls += g.rerolls; if (g.fails && g.fails.length) failsN++;
      edges[g.edge] = (edges[g.edge] || 0) + 1; if (g.hill) hills++;
      for (const c of g.houseCut) (cutList[c] = cutList[c] || []).push(seed);
      const river = new Set(g.river.map(([x, y]) => K(x, y))), rock = new Set(g.rock), site = new Set(g.site);
      const hill = new Set(g.hill ? g.hill.top.concat(g.hill.edge) : []), hillEdge = new Set(g.hill ? g.hill.edge : []);
      const why = [];
      if (g.edge === 'S' || !['W', 'N', 'E'].includes(g.edge)) why.push('edge');
      if (!(g.frac >= .85 && g.frac <= .92)) why.push('frac' + g.frac.toFixed(3));
      if (g.hill && (g.hill.w < 8 || g.hill.h < 6)) why.push('hillsize');
      // 広場の平地：広場+1 に川・岩・丘・敷地が無い
      for (const k of PZ) if (river.has(k) || rock.has(k) || hill.has(k) || site.has(k)) { why.push('plaza ' + k); break; }
      // 固定施設・畑を岩山・丘・川が食わない
      for (const k of [...plotT, ...facT]) if (river.has(k) || rock.has(k) || hill.has(k) || site.has(k)) { why.push('fixed ' + k); break; }
      // 初期の土地（BOUNDS0(2)）に岩・丘・敷地が無い
      for (let y = B2.y0; y < B2.y1 && !why.some(w => w.startsWith('b2')); y++) for (let x = B2.x0; x < B2.x1; x++) { const k = K(x, y); if (rock.has(k) || hill.has(k) || site.has(k)) { why.push('b2 ' + k); break; } }
      // 川が初期の土地を孤立させない：広場から（川・岩・丘の縁を通らずに）初期の土地の平地すべて・畑・施設に届く
      const block = k => river.has(k) || rock.has(k) || hillEdge.has(k);
      const reach = new Set(), q = []; const s0 = K(plaza.x + 3, plaza.y + 3); reach.add(s0); q.push([plaza.x + 3, plaza.y + 3]);
      while (q.length) { const [x, y] = q.pop(); for (const [a, c] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { if (a < FX.map.x0 || a >= FX.map.x1 || c < FX.map.y0 || c >= FX.map.y1) continue; const k = K(a, c); if (!reach.has(k) && !block(k)) { reach.add(k); q.push([a, c]); } } }
      for (let y = B2.y0; y < B2.y1; y++) for (let x = B2.x0; x < B2.x1; x++) { const k = K(x, y); if (!block(k) && !reach.has(k)) { why.push('isolated ' + k); y = B2.y1; break; } }
      for (const k of [...plotT, ...facT]) if (!reach.has(k)) { why.push('unreach ' + k); break; }
      // 鉱山の敷地：小屋の平地 4×2＋口の前の平地は平地（岩・川・丘でない）・口は岩の手前1マス・敷地は岩以外を通って広場から届く
      const hutOk = g.hut.length === 8 && g.hut.every(([x, y]) => !rock.has(K(x, y)) && !river.has(K(x, y)) && !hill.has(K(x, y)));
      const apOk = !rock.has(K(...g.apron)) && !river.has(K(...g.apron)) && site.has(K(...g.apron));
      if (!hutOk || !apOk) why.push('site');
      const r2 = new Set([s0]), q2 = [[plaza.x + 3, plaza.y + 3]];
      while (q2.length) { const [x, y] = q2.pop(); for (const [a, c] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { if (a < FX.map.x0 || a >= FX.map.x1 || c < FX.map.y0 || c >= FX.map.y1) continue; const k = K(a, c); if (!r2.has(k) && !rock.has(k) && !hillEdge.has(k)) { r2.add(k); q2.push([a, c]); } } }
      if (!r2.has(K(...g.apron))) why.push('siteReach');
      // 洞窟の口は岩の1マス
      if (!rock.has(K(...g.cave))) why.push('cave');
      // 家：見た目のはみ出し込みの矩形（tx..tx+2 × ty-1..ty+2）で重なり0・地形の上に無い
      const rects = Object.entries(g.housePos).map(([id, p]) => ({ id, x0: p.tx, y0: p.ty - 1, x1: p.tx + 2, y1: p.ty + 2 }));
      houses += rects.length;
      for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) { const A = rects[i], B = rects[j]; if (A.x0 < B.x1 && B.x0 < A.x1 && A.y0 < B.y1 && B.y0 < A.y1) { overlaps++; why.push('ovl ' + A.id + '/' + B.id); } }
      for (const R of rects) for (let y = R.y0; y < R.y1; y++) for (let x = R.x0; x < R.x1; x++) { const k = K(x, y); if (river.has(k) || rock.has(k) || hill.has(k) || site.has(k) || PZ.has(k) && y >= plaza.y && y < plaza.y + plaza.h && x >= plaza.x && x < plaza.x + plaza.w || plotT.has(k)) { why.push('houseOn ' + R.id + '@' + k); y = R.y1; break; } }
      if (why.length) bad.push(seed + ':' + why.slice(0, 3).join(' '));
    }
    ok(bad.length === 0, '3. 100 seed すべてで §3 の保証（広場・固定施設・初期の土地・川で孤立しない・鉱山の敷地・洞窟1マス）', bad.slice(0, 8).join('／'));
    ok(overlaps === 0, '3. 家の重なり 0 件（見た目のはみ出し込み・家 ' + houses + '軒）');
    ok(failsN === 0, '3. 30回の再ロールで解けない seed は 0');
    console.log('    再ロール率：' + rerolls + ' 回／100 seed（' + rerolls + '%）・岩山の辺 ' + JSON.stringify(edges) + '・丘あり ' + hills + '/100');
    console.log('    家を減らした地区：' + (Object.keys(cutList).length ? Object.entries(cutList).map(([k, v]) => k + '×' + v.length).join('、') : 'なし'));
  }
  await page.context().close();

  // ===== 5. 北の丘・石段・丘の道が無い =====
  {
    const pg = await boot(11, s => { s.townExp = 99999999; s.gold = 500000; });
    const r = await pg.evaluate(() => {
      const t = window.__clockseed.terrain(), m = window.__clockseed.mtn(); let stairs = 0, hillT = 0, path = 0;
      for (let y = -12; y < 24; y++) for (let x = -34; x < 42; x++) { const v = m.tile(x, y); if (v === 'STAIRS' || v === 'stairs') stairs++; }
      for (let y = 0; y <= 6; y++) { const v = m.tile(7, y); if (v === 'PATH' || v === 'path' || v === 'DIRT') path++; }
      return { hill: t.hill, stairs, path, unlock4: JSON.stringify(window.__clockseed.levelUnlocks(4)) };
    });
    ok(r.stairs === 0, '5. 石段のマスが無い');
    ok(r.path === 0, '5. 丘の道（x=7, y=0〜6）が無い');
    ok(!/丘/.test(r.unlock4), '5. Lv4 の解放表に北の丘の行が無い：' + r.unlock4.slice(0, 120));
    ok(!r.hill || r.hill.y0 + r.hill.h <= -6 || r.hill.y0 >= 24 || r.hill.x0 + r.hill.w <= 0 || r.hill.x0 >= 32, '5. 北の帯の丘が無い（丘は町の外側にだけ・' + (r.hill ? r.hill.x0 + ',' + r.hill.y0 + ' ' + r.hill.w + '×' + r.hill.h : 'なし') + '）');
    await pg.context().close();
  }

  // ===== 4. 鉱山 =====
  const LV = n => s => { s.townExp = [0, 40, 180, 520, 870, 1550, 2160, 2770, 3410, 4100, 4540, 4910][n - 1] ?? 0; s.gold = 500000; };
  {
    // Lv5：まだ掘れない
    const p5 = await boot(11, LV(5)); let m = await M(p5); const F5 = m.foot; await look(p5, F5.x, F5.y - 20);
    let mc = await H(p5, 'mineCenter'); await p5.mouse.click(mc.x, mc.y); await p5.waitForTimeout(350);
    ok(!(await p5.isVisible('#minePanel')), '4. Lv5 では麓の鉱山の採掘パネルは開かない');
    await p5.context().close();
    // Lv6：敷地が使え、掘れる
    const pg = await boot(11, LV(6)); m = await M(pg);
    ok((await H(pg, 'mapInfo')).level === 6, '4. 町 Lv6');
    const G = m.geo, F = m.foot;
    ok(!('moved' in m) || !m.moved, '4. 移設の状態が無い（丘の鉱山・移設演出なし）');
    await look(pg, F.x, F.y - 20); mc = await H(pg, 'mineCenter'); await pg.mouse.click(mc.x, mc.y); await pg.waitForTimeout(350);
    ok(await pg.isVisible('#minePanel') && /鉱山 B1階/.test(await pg.innerText('#mineTitle')), '4. Lv6：麓の鉱山をタップすると採掘パネル（足もと ' + F.x + ',' + F.y + '・辺 ' + G.edge + '）');
    const cell = pg.locator('[id^="mineCell_"]').first(); await cell.click(); await pg.waitForTimeout(300);
    const dug = Object.values((await H(pg, 'mine')).floors).flat().filter(c => c.s >= 1).length;
    ok(dug >= 1, '4. Lv6：掘削ができる（掘っている・掘ったマス ' + dug + '）');
    await pg.locator('#mineClose').click();
    // 敷地の判定：小屋の平地に置くと「鉱山の小屋があります」
    const hw = await pg.evaluate(([x, y]) => window.__clockseed.mtn().relocWhy(x, y), G.hut[0]);
    ok(hw === '鉱山の小屋があります', '4. 小屋の平地に置こうとすると「' + hw + '」');
    // 整備は Lv16 から
    const sc = m.signCenter; await look(pg, F.x, F.y - 20); const sc1 = (await M(pg)).signCenter; await pg.mouse.click(sc1.x, sc1.y); await pg.waitForTimeout(300);
    const t1 = await toast(pg), vis = await pg.isVisible('#mtnGo');
    ok(!vis, '4. Lv6 では整備はまだ（整備ボタンが出ない）：' + t1);
    await pg.context().close();
  }
  {
    // 段階ごとの見た目：鉱山まわりの切り出し画像の違い・部品
    const shots = [], parts = [];
    let G0 = null;
    for (const stg of [0, 1, 2, 3]) {
      const pg = await boot(11, s => { LV(12)(s); s.townExp = 99999999; s.mtn = { stage: stg, until: 0 }; });
      const m = await M(pg); G0 = m.geo; parts.push(m.parts);
      const F = m.foot, CX = (F.x + m.geo.cave[0] * 16 + 8) / 2, CY = (F.y - 16 + m.geo.cave[1] * 16 + 8) / 2;   // 鉱山の足もとと洞窟の口の間
      await look(pg, CX, CY, 2);
      const p = await H(pg, 'worldToScreen', CX, CY);
      const buf = await pg.screenshot({ clip: { x: p.x - 260, y: p.y - 200, width: 520, height: 400 } });
      shots.push(buf);
      if (stg === 0 || stg === 3) await pg.screenshot({ path: '/home/user/clockseed/screenshots/200_mine_stage' + stg + '.png' });
      if (stg === 3) {
        // 洞窟の口は1マス：口のマスでは「まだ先へは進めない」、となりのマスでは出ない
        const cave = m.geo.cave; await look(pg, cave[0] * 16 + 8, cave[1] * 16 + 8, 2);
        const c = await H(pg, 'worldToScreen', cave[0] * 16 + 8, cave[1] * 16 + 8); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(300);
        const tc = await toast(pg);
        ok(/洞窟の奥は暗くて、まだ先へは進めない/.test(tc), '4. 第3段：洞窟の口をタップ →「' + tc + '」');
        await pg.evaluate(() => { const t = document.getElementById('toast'); t.style.display = 'none'; t.textContent = ''; });
        let hits = 0;
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const q = await H(pg, 'worldToScreen', (cave[0] + dx) * 16 + 8, (cave[1] + dy) * 16 + 8); await pg.mouse.click(q.x, q.y); await pg.waitForTimeout(250);
          const tq = await pg.evaluate(() => { const t = document.getElementById('toast'); return t.style.display !== 'none' ? t.textContent : ''; });
          if (/まだ先へは進めない/.test(tq)) hits++;
          await pg.evaluate(() => { const t = document.getElementById('toast'); t.style.display = 'none'; t.textContent = ''; for (const id of ['mtnPanel', 'minePanel']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } });
        }
        ok(hits === 0, '4. 洞窟の口は1マス（となり4マスでは反応しない・反応 ' + hits + '）');
      }
      await pg.context().close();
    }
    const diff = (a, c) => { let n = 0; const L = Math.min(a.length, c.length); for (let i = 0; i < L; i += 7) if (a[i] !== c[i]) n++; return n + Math.abs(a.length - c.length); };
    const d01 = diff(shots[0], shots[1]), d12 = diff(shots[1], shots[2]), d23 = diff(shots[2], shots[3]);
    ok(d01 > 0 && d12 > 0 && d23 > 0, '4. 段階ごとに鉱山まわりの見た目が変わる（差 ' + [d01, d12, d23].join('／') + '）');
    const P = parts;
    ok(P[0].prospect && !P[0].tower && P[0].rails === 0 && P[1].tower && P[1].rails > 0 && P[1].carts === 1 && P[2].rails > P[1].rails && P[2].materials && P[2].carts === 2 && P[3].cave && !P[2].cave,
      '4. 部品：段階0 試掘小屋／1 やぐら＋短いレール／2 長いレール・資材・トロッコ2台／3 洞窟の口', JSON.stringify(P));
  }
  {
    // 整備は Lv16 から（Ver. 1.52）：費用・時間はそのまま／整備の名前
    const pg = await boot(11, s => { s.townExp = 99999999; s.gold = 500000; });
    const m = await M(pg);
    ok(JSON.stringify(m.steps.map(x => x.cost)) === '[30000,60000,100000]' && m.steps.every(x => x.ms === 24 * 3600e3), '4. 整備の費用 30,000／60,000／100,000G・各24時間');
    await look(pg, m.foot.x, m.foot.y - 20); const sc = (await M(pg)).signCenter; await pg.mouse.click(sc.x, sc.y); await pg.waitForTimeout(300);
    const body = (await pg.innerText('#mtnBody').catch(() => '')).replace(/\s+/g, ' ');
    ok(await pg.isVisible('#mtnGo') && /30,000G/.test(body), '4. Lv16 以上で看板から整備パネル：「' + body.slice(0, 70) + '…」');
    const lu = JSON.stringify(await H(pg, 'levelUnlocks', 16)), l6 = JSON.stringify(await H(pg, 'levelUnlocks', 6));
    ok(/鉱山の整備/.test(lu), '4. 解放表 Lv16 に「鉱山の整備」');
    ok(/岩山の麓の鉱山/.test(l6), '4. 解放表 Lv6 は麓の鉱山');
    const src = require('fs').readFileSync('/home/user/clockseed/index.html', 'utf8');
    ok(!/mineMoved|mtnMineFoot|paintStairs/.test(src), '4. 丘の鉱山・移設演出・石段のコードが残っていない');
    await pg.context().close();
  }

  ok(errs.length === 0, '[JS エラー] ' + errs.length + '件', errs.slice(0, 3));
  console.log(fail ? '=> 不合格 ' + fail + '件' : '=> 全て合格');
  await b.close(); process.exit(fail ? 1 : 0);
})();
