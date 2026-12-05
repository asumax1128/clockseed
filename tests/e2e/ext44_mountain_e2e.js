// 拡張44「岩山と麓の鉱山の統合」の通しテスト
//  ① Ver. 1.44／新しい町はセーブ v25（terrainV=2・mtn）
//  1. seed を変えても岩山の被覆率は 85〜92%。同じ seed なら2回起動して同じ地形
//  2. 入口と麓の平地は東の地区境まで地続き（孤立した平地がない）。アンカー2マスは平地・入口は岩山
//  3. 岩山のマスには施設・畑・飾り・道・柵・植樹を置けない（理由文「岩山には置けません」）。家と木は岩山に無い
//  4. terrainV=1 の町には岩山が無い（地形・解放表とも）
//  5. 整備の段階（テストモードの即時完了）：段階1で鉱山が麓へ移り、丘では開かない。麓で採掘パネルが開き掘れる。段階2で麓の平地に置ける。段階3で洞窟の口
//     整備はドリルの時短の対象・費用は 30,000G／60,000G／100,000G・所要24時間
//  6. 段階0の間は d6 の平地に置けない（理由文「岩山の整備がまだです」）
//  7. レベル解放表に Lv15 の岩山の行
const { chromium } = require('playwright');
(async () => {
const okPend=async pg=>{for(const id of ['roadOk','fenceOk','plantOk','moveOk'])if(await pg.isVisible('#'+id)){await pg.click('#'+id);await pg.waitForTimeout(120);}};   // Ver. 1.46：なぞり設置は仮置き → 帯の確定ボタンで適用
  const b = await chromium.launch();
  const URLI = 'file:///home/user/clockseed/index.html?debug=1&intro=0', URLT = 'file:///home/user/clockseed/index.html?debug=1';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  // seed を決めて新しい町を作り、mutate でセーブを書き換えて開き直す
  // seed の新しい町を作り（1つ目の文脈）、セーブを mutate で書き換えて、2つ目の文脈で1回だけ読み込む
  // （同じ文脈で読み込み直すと、読み込みの最初に localStorage が古く見えることがあり、種を入れ直す仕組みが誤作動するため）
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
  const LV25 = s => { s.townExp = 99999999; s.gold = 500000; };
  const look = async (pg, wx, wy, z = 1.6) => { await H(pg, 'camSet', wx, wy, z); await pg.waitForTimeout(250); };
  const tapW = async (pg, wx, wy) => { const p = await H(pg, 'worldToScreen', wx, wy); await pg.mouse.click(p.x, p.y); await pg.waitForTimeout(250); await okPend(pg); };
  const toast = pg=>pg.evaluate(()=>{const l=window.__clockseed.pend.log(),t=document.getElementById('toast');return (l.length?l[l.length-1].m:'')+'｜'+(t.style.display!=='none'?t.textContent:'');});
  const geoInfo = pg => pg.evaluate(() => {   // 地形の検査（このファイルで数える）
    const m = window.__clockseed.mtn(), t = window.__clockseed.terrain(), R = m.geo.rect, rk = new Set(m.rock), K = (x, y) => x + ',' + y;
    const flat = []; for (let y = R.y0; y < R.y1; y++) for (let x = R.x0; x < R.x1; x++) if (!rk.has(K(x, y)) && !t.isRiver(x, y)) flat.push(K(x, y));
    const fs = new Set(flat), reach = new Set(), q = [];
    for (let y = R.y0; y < R.y1; y++) { const k = K(R.x1 - 1, y); if (fs.has(k)) { reach.add(k); q.push([R.x1 - 1, y]); } }
    while (q.length) { const [x, y] = q.pop(); for (const [a, c] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { const k = K(a, c); if (fs.has(k) && !reach.has(k)) { reach.add(k); q.push([a, c]); } } }
    const area = (R.x1 - R.x0) * (R.y1 - R.y0);
    return { n: m.rock.length, area, frac: m.rock.length / area, flat: flat.length, lone: flat.filter(k => !reach.has(k)), rock: m.rock.slice().sort().join(';'), geo: m.geo,
      anchorFlat: m.geo.anchor.every(([x, y]) => reach.has(K(x, y))), entRock: rk.has(K(m.geo.ex, m.geo.ey)), anyFlat: flat[0], housePos: t.housePos };
  });

  // ===== ① 版とセーブ =====
  {
    const pg = await boot(11, null, { title: true });
    ok((await pg.locator('#titleScreen .tver').innerText()) === 'Ver. 1.46', '① タイトルは Ver. 1.44');
    const s = await st(pg);
    ok(s.saveVersion === 25 && s.terrainV === 2 && s.mtn && s.mtn.stage === 0 && s.mtn.until === 0, '① 新しい町はセーブ v25・terrainV=2・mtn = { stage: 0, until: 0 }', JSON.stringify([s.saveVersion, s.terrainV, s.mtn]));
    await pg.context().close();
  }

  // ===== 1・2. 被覆率・決定論・地続き =====
  const SEEDS = [11, 12345, 999, 424242, 7, 2026, 31337, 8080];
  let same = true, inRange = true, conn = true; const rows = [];
  for (const seed of SEEDS) {
    const pg = await boot(seed, LV25); const g = await geoInfo(pg); await pg.context().close();
    if (!(g.frac >= .85 && g.frac <= .92)) inRange = false;
    if (g.lone.length || !g.anchorFlat || !g.entRock) conn = false;
    rows.push(seed + ':' + (g.frac * 100).toFixed(1) + '%');
    if (seed === 11 || seed === 424242) { const p2 = await boot(seed, LV25); const g2 = await geoInfo(p2); await p2.context().close(); if (g2.rock !== g.rock || JSON.stringify(g2.housePos) !== JSON.stringify(g.housePos)) same = false; }
  }
  ok(inRange, '1. seed を変えても岩山の被覆率は 85〜92%：' + rows.join('／'));
  ok(same, '1. 同じ seed（11・424242）は、2回起動して同じ岩山・同じ家の位置');
  ok(conn, '2. どの seed でも、岩山でないマスは東の地区境まで地続き（孤立なし）・麓のアンカー2マスは平地・入口は岩山');

  // ===== Ver. 1.44：岩山の縁のうねり・川の蛇行・森・用地と通路の廃止・置いてある物の回避 =====
  {
    // 岩山の東の縁（境界X）は直線でない
    let allWavy = true; const wv = [];
    for (const seed of [11, 999, 2026, 31337]) { const pg = await boot(seed, LV25); const g = await M(pg); await pg.context().close();
      const bx = Object.values(g.geo.bx), sp = Math.max(...bx) - Math.min(...bx); wv.push(seed + ':' + sp); if (sp < 3) allWavy = false; }
    ok(allWavy, 'V1. 岩山の東の縁は直線でない（境界Xの最小〜最大が3マス以上）：' + wv.join('／'));
    // 川の蛇行幅（横向きの seed）
    const rv = []; let riverOk = true;
    for (const seed of [7, 8080, 2]) { const pg = await boot(seed, LV25);
      const r = await pg.evaluate(() => { const t = window.__clockseed.terrain(), o = []; for (let x = -34; x <= 42; x++) if (x < 2 || x > 26) o.push(t.riverRowAt(x)); const inb = []; for (let x = 2; x <= 26; x++) inb.push(t.riverRowAt(x)); return { orient: t.orient, sp: Math.max(...o) - Math.min(...o), lo: Math.min(...o), hi: Math.max(...o), bl: Math.min(...inb), bh: Math.max(...inb) }; });
      await pg.context().close(); rv.push(seed + '(' + r.orient + '):' + r.lo + '〜' + r.hi + '・帯内' + r.bl + '〜' + r.bh);
      if (r.orient !== 'h' || r.sp < 3 || r.lo < 18 || r.hi > 24 || r.bl < 20 || r.bh > 22) riverOk = false; }
    ok(riverOk, 'V2. 横向きの川は、ホーム帯の外で3行以上うねる（18〜24行・帯の中は20〜22行）：' + rv.join('／'));
    // 森：8本以上が半径4マス以内に集まる場所が2つ以上
    const fr = []; let forestOk = true;
    for (const seed of [11, 1, 2026, 7, 8080, 2]) { const pg = await boot(seed, LV25);
      const r = await pg.evaluate(() => { const tr = window.__clockseed.reloc.trees(), used = new Set(); let cl = 0;
        for (const a of tr) { if (used.has(a.id)) continue; const g = tr.filter(q => Math.hypot(q.tx - a.tx, q.ty - a.ty) <= 4); if (g.length >= 8) { cl++; g.forEach(q => used.add(q.id)); } }
        return { cl, n: tr.length, ff: window.__clockseed.terrain().forestF }; });
      await pg.context().close(); fr.push(seed + ':林' + r.cl + '（木' + r.n + '・濃さ' + r.ff.toFixed(2) + '）'); if (r.cl < 2) forestOk = false; }
    ok(forestOk, 'V3. どの seed でも、8本以上の木が半径4マス以内に集まる林が2つ以上：' + fr.join('／'));
    // 用地と通路が無い（データ・描画タイル）
    { const pg = await boot(11, LV25);
      const r = await pg.evaluate(() => { const x = window.__clockseed.ext3(), m = window.__clockseed.mtn(); let lot = 0, dirt = 0, dirtWhere = [];
        for (const D of x.open) { const R = D.rect; for (let y = R.y0; y < R.y1; y++) for (let xx = R.x0; xx < R.x1; xx++) { const t = m.tile(xx, y); if (t === 13) lot++; if (t === 3) { dirt++; dirtWhere.push(xx + ',' + y); } } }
        return { keys: x.open.some(D => 'aisles' in D || 'lots' in D), lots: window.__clockseed.lotInfo().length, lot, dirt, dirtWhere, apron: m.geo.anchor[0].join(',') }; });
      await pg.context().close();
      ok(!r.keys && r.lots === 0 && r.lot === 0 && r.dirt === 1 && r.dirtWhere[0] === r.apron, 'V4. 区画に施設用地・自動の通路が無い（データに aisles・lots なし／用地のタイル0・土のタイルは入口のエプロン1マスだけ）', JSON.stringify(r)); }
    // 置いてある物は川・岩山にしない
    { const pg0 = await boot(7, LV25), nat = await pg0.evaluate(() => { const t = window.__clockseed.terrain(), m = window.__clockseed.mtn(); const xr = 30, ry = t.riverRowAt(xr);
        const rk = m.rock.map(k => k.split(',').map(Number)).find(([x, y]) => x === m.geo.rect.x1 - 3 && y !== m.geo.ey && Math.abs(y - m.geo.ey) > 1);
        return { xr, ry, x2: 35, ry2: t.riverRowAt(35), rk }; }); await pg0.context().close();
      const pg = await boot(7, s => { LV25(s); s.plotBuilt[30] = true; s.plotPos = { 30: { tx: nat.xr, ty: nat.ry } };
        s.buildings.mill = { startedAt: 1, builtAt: 2, jobs: [], lv: 1 }; s.facPos = { mill: { tx: nat.x2, ty: nat.ry2 } }; s.roads = [[nat.rk[0], nat.rk[1]]]; });
      const r = await pg.evaluate(n => { const t = window.__clockseed.terrain(), m = window.__clockseed.mtn(); const cells = [[n.xr, n.ry], [n.xr + 1, n.ry], [n.xr, n.ry + 1], [n.xr + 1, n.ry + 1], [n.x2, n.ry2], [n.x2 + 1, n.ry2 + 1]];
        return { river: cells.filter(([x, y]) => t.isRiver(x, y)).length, rock: m.rock.includes(n.rk.join(',')), tiles: cells.map(([x, y]) => m.tile(x, y)) }; }, nat);
      await pg.context().close();
      ok(r.river === 0 && !r.rock, 'V5. 畑（' + nat.xr + ',' + nat.ry + '）と施設（' + nat.x2 + ',' + nat.ry2 + '）を元の川の上に、道（' + nat.rk + '）を元の岩山の上に置いたセーブで開き直しても、川・岩山にならない', JSON.stringify(r)); }
  }

  // ===== 3・6・7. 置けない理由・家と木・解放表 =====
  {
    const pg = await boot(11, LV25); const g = await geoInfo(pg), m = await M(pg), G = m.geo;
    const rockT = m.rock[0].split(',').map(Number), [fx, fy] = g.anyFlat.split(',').map(Number);
    const wR = await pg.evaluate(([x, y]) => { const r = window.__clockseed.mtn(); return { reloc: r.relocWhy(x, y), road: r.roadWhy(x, y), tile: r.tile(x, y) }; }, rockT);
    ok(wR.reloc === '岩山には置けません' && wR.road === '岩山には置けません' && wR.tile === 14, '3. 岩山のマス（' + rockT + '）：施設・畑・飾り・柵・植樹（置き場所の判定）も道も「' + wR.reloc + '」', JSON.stringify(wR));
    // 本物の操作：道づくりで岩山をタップ → 理由が出て、道は増えない
    const r0 = (await st(pg)).roads.length;
    await look(pg, (G.ex - 2) * 16 + 8, G.ey * 16 + 8);
    await pg.locator('#editHud').click().catch(() => {}); await pg.waitForTimeout(150);
    const roadOn = await pg.evaluate(() => { const r = window.__clockseed.road; return r && r.set ? (r.set(true), r.mode()) : false; });
    await tapW(pg, (G.ex - 2) * 16 + 8, G.ey * 16 + 8);
    const t1 = await toast(pg), r1 = (await st(pg)).roads.length;
    ok(roadOn && r1 === r0 && /岩山には置けません/.test(t1), '3. 道づくりで岩山をタップしても敷けず、理由が出る：「' + t1 + '」');
    await pg.evaluate(() => window.__clockseed.road.set(false));
    // 段階0：d6 の平地
    const wF = await pg.evaluate(([x, y]) => window.__clockseed.mtn().relocWhy(x, y), [fx, fy]);
    const wFr = await pg.evaluate(([x, y]) => window.__clockseed.mtn().roadWhy(x, y), [fx, fy]);
    ok(wF === '岩山の整備がまだです' && wFr === '岩山の整備がまだです', '6. 段階0の間は d6 の平地（' + fx + ',' + fy + '）にも置けない：「' + wF + '」');
    // 家・木
    const houses = Object.entries(g.housePos).filter(([k]) => k.startsWith('d6')), rk = new Set(m.rock);
    ok(houses.length === 3 && houses.every(([, q]) => [0, 1].every(dx => [0, 1].every(dy => !rk.has((q.tx + dx) + ',' + (q.ty + dy))))), '3. 家の抽選は岩山を除く（西の奥2の家3軒はすべて平地）：' + houses.map(([k, q]) => k + '(' + q.tx + ',' + q.ty + ')').join(' '));
    const trees = await pg.evaluate(() => window.__clockseed.reloc.trees ? window.__clockseed.reloc.trees() : []);
    ok(trees.every(tr => !rk.has(tr.tx + ',' + tr.ty)), '3. 自然の木は岩山に生えない（木 ' + trees.length + '本）');
    const lots = await H(pg, 'lotInfo');
    ok(lots.length === 0, '3. 施設用地は廃止（用地 ' + lots.length + 'か所）');
    const un = await H(pg, 'levelUnlocks', 15);
    const row = un.find(u => u.kind === '岩山');
    ok(!!row && /岩山/.test(row.name) && /整備/.test(row.desc || ''), '7. レベル解放表の Lv15 に岩山の行：' + (row ? row.name + '／' + row.desc : 'なし'));
    await pg.context().close();
  }

  // ===== 4. terrainV=1 の町 =====
  {
    const pg = await boot(11, s => { LV25(s); s.terrainV = 1; s.saveVersion = 24; delete s.mtn; });
    const m = await M(pg), s = await st(pg);
    const d6 = await pg.evaluate(() => { let rock = 0; for (let y = -12; y < 24; y++) for (let x = -34; x < -23; x++) if (window.__clockseed.mtn().tile(x, y) === 14) rock++; return rock; });
    const un = await H(pg, 'levelUnlocks', 15);
    ok(!m.v2 && m.rock.length === 0 && d6 === 0 && s.terrainV === 1 && s.saveVersion === 25, '4. terrainV=1 の町には岩山が無い（西の奥2の岩山マス ' + d6 + '・v24 → v25 でも terrainV=1 のまま）');
    ok(!un.some(u => u.kind === '岩山'), '4. terrainV=1 の町の解放表には岩山の行は出ない');
    ok((await H(pg, 'mtn')).moved === false, '4. terrainV=1 の町の鉱山は北の丘のまま');
    await pg.context().close();
  }

  // ===== 5. 整備の段階 =====
  {
    const pg = await boot(11, s => { LV25(s); s.drill.stock = 3600; }, { title: true });
    for (let i = 0; i < 5; i++) { await pg.locator('.tver').click(); await pg.waitForTimeout(60); }
    await pg.waitForTimeout(300);
    ok(await H(pg, 'devUnlocked'), '5. テストモードを開く（合言葉）');
    await pg.evaluate(() => document.getElementById('titleContinue').click()); await pg.waitForTimeout(500);
    let m = await M(pg); const G = m.geo, hill = await H(pg, 'mineCenter');
    ok(!m.moved && m.stage === 0, '5. 整備前：鉱山は北の丘');
    // 看板をタップ → 岩山パネル
    const SG = await pg.evaluate(() => { const g = window.__clockseed.mtn().geo; return { x: g.anchor[1][0] * 16 + 11, y: (g.ey + 1) * 16 + 4 }; });
    await look(pg, SG.x, SG.y);
    const sc = (await M(pg)).signCenter; await pg.mouse.click(sc.x, sc.y); await pg.waitForTimeout(300);
    const body = (await pg.innerText('#mtnBody')).replace(/\s+/g, ' ');
    ok(await pg.isVisible('#mtnPanel') && /まだしていません/.test(body) && /30,000G/.test(body) && /24時間/.test(body) && await pg.isVisible('#mtnGo'), '5. 看板のタップで岩山パネル（段階・次の整備・費用・所要時間・整備ボタン）：「' + body.slice(0, 90) + '…」');
    const g0 = (await st(pg)).gold; await pg.locator('#mtnGo').click(); await pg.waitForTimeout(250);
    let s = await st(pg); m = await M(pg);
    ok(g0 - s.gold === 30000 && m.busy && s.mtn.until > Date.now() + 23 * 3600e3, '5. 第1段：30,000G を払って整備が始まる（24時間後に完了）');
    const tms = await H(pg, 'timers'), tm = tms.find(x => x.id === 'mtn');
    ok(!!tm, '5. 整備中は時短の対象（タイマー一覧に「岩山の整備」）');
    // 時短：ドリルのストックを使う
    await pg.locator('#mtnClose').click();
    await pg.locator('#drillHud').click(); await pg.waitForTimeout(250);
    await pg.locator('#drillSkipBtn').click().catch(() => {}); await pg.waitForTimeout(300);
    const u0 = s.mtn.until, row = pg.locator('.srow[data-id="mtn"] button').first();
    if (await row.count()) { await row.click(); await pg.waitForTimeout(300); }
    s = await st(pg);
    ok(s.mtn.until < u0 && s.drill.stock < 3600, '5. ドリルの時短で整備の完了が早まる（' + Math.round((u0 - s.mtn.until) / 1000) + '秒・ストック 3600 → ' + s.drill.stock + '）');
    await pg.keyboard.press('Escape').catch(() => {}); for (const id of ['skipPanel', 'drillPanel']) await pg.evaluate(i => { const e = document.getElementById(i); if (e) e.style.display = 'none'; }, id);
    // テストモードの即時完了
    await pg.locator('#devHud').click(); await pg.waitForTimeout(250); await pg.locator('#devInstantBtn').click(); await pg.waitForTimeout(900);
    await pg.locator('#devClose').click().catch(() => {}); await pg.waitForTimeout(300);
    m = await M(pg); s = await st(pg);
    ok(m.stage === 1 && !m.busy && m.moved && s.mtn.stage === 1, '5. 即時完了で第1段が終わる → 鉱山の入口が麓へ移る（mtn.stage=1）');
    // 丘の跡地をタップしても開かない
    await look(pg, 318, -50); const hp = await pg.evaluate(() => window.__clockseed.worldToScreen(318, -54)); await pg.mouse.click(hp.x, hp.y); await pg.waitForTimeout(300);
    ok(!(await pg.isVisible('#minePanel')), '5. 丘の小屋の跡地をタップしても、採掘パネルは開かない');
    // 麓の鉱山
    const F = (await M(pg)).foot; await look(pg, F.x, F.y - 20);
    const mc = await H(pg, 'mineCenter'); await pg.mouse.click(mc.x, mc.y); await pg.waitForTimeout(350);
    ok(await pg.isVisible('#minePanel') && /鉱山 B1階/.test(await pg.innerText('#mineTitle')), '5. 麓のアンカーの鉱山をタップすると採掘パネルが開く（足もと ' + F.x + ',' + F.y + '）');
    const before = (await H(pg, 'mine')).floors;
    const cell = pg.locator('[id^="mineCell_"]').first(); await cell.click(); await pg.waitForTimeout(300);
    const after = await H(pg, 'mine'), dug = Object.values(after.floors).flat().filter(c => c.s >= 1).length;
    ok(dug >= 1, '5. 麓の鉱山で掘削ができる（掘っている・掘ったマス ' + dug + '）');
    await pg.locator('#mineClose').click();
    // 第2段
    const near = await pg.evaluate(() => { const r = window.__clockseed.mtn(), g = r.geo, rk = new Set(r.rock); const R = g.rect; let n = null, f = null;
      for (let y = R.y0; y < R.y1; y++) for (let x = R.x0; x < R.x1; x++) { const k = x + ',' + y; if (rk.has(k) || window.__clockseed.terrain().isRiver(x, y) || g.anchor.some(([a, c]) => a === x && c === y)) continue;
        if (Math.abs(y - g.ey) <= g.nearRows) { if (!n || (r.roadWhy(n[0], n[1]) && !r.roadWhy(x, y))) n = [x, y]; } else if (!f) f = [x, y]; } return { n, f }; });
    ok(near.n && (await pg.evaluate(([x, y]) => window.__clockseed.mtn().relocWhy(x, y), near.n)) === '岩山の整備がまだです', '5. 第1段のあとも、麓の平地はまだ置けない');
    await look(pg, SG.x, SG.y); const sc2 = (await M(pg)).signCenter; await pg.mouse.click(sc2.x, sc2.y); await pg.waitForTimeout(300);
    const b2 = (await pg.innerText('#mtnBody')).replace(/\s+/g, ' ');
    ok(/第1段まで/.test(b2) && /60,000G/.test(b2), '5. パネルは第1段まで終了・次は 60,000G：「' + b2.slice(0, 60) + '…」');
    await pg.locator('#mtnGo').click(); await pg.waitForTimeout(1200); m = await M(pg);
    ok(m.stage === 2, '5. 第2段（60,000G）が即時完了');
    await pg.locator('#mtnClose').click(); await pg.waitForTimeout(150);
    const w2 = await pg.evaluate(([x, y]) => window.__clockseed.mtn().relocWhy(x, y), near.n);
    ok(w2 === '', '5. 第2段で麓の平地（入口のまわり ' + near.n + '）に置ける');
    // 実際に置く：植樹（テストモードの即時でなくても置けるか＝置き場所の判定）／道
    const rt = await pg.evaluate(() => { const r = window.__clockseed.mtn(), g = r.geo, R = g.rect; for (let y = g.ey - g.nearRows; y <= g.ey + g.nearRows; y++) for (let x = R.x0; x < R.x1; x++) if (r.tile(x, y) !== 14 && r.roadWhy(x, y) === '') return [x, y]; return null; });
    const r0 = (await st(pg)).roads.length; await pg.evaluate(() => window.__clockseed.road.set(true));
    await look(pg, rt[0] * 16 + 8, rt[1] * 16 + 8); await tapW(pg, rt[0] * 16 + 8, rt[1] * 16 + 8);
    const r1 = (await st(pg)).roads.length; await pg.evaluate(() => window.__clockseed.road.set(false));
    ok(r1 === r0 + 1, '5. 第2段のあと、麓の平地（' + rt + '）に道を敷けた（' + r0 + ' → ' + r1 + '）', await toast(pg));
    if (near.f) ok((await pg.evaluate(([x, y]) => window.__clockseed.mtn().relocWhy(x, y), near.f)) !== '', '5. 第2段では、入口から離れた平地（' + near.f + '）はまだ置けない');
    // 第3段
    await pg.locator('#mtnPanel').evaluate(e => { e.style.display = 'none'; });
    await look(pg, SG.x, SG.y); const sc3 = (await M(pg)).signCenter; await pg.mouse.click(sc3.x, sc3.y); await pg.waitForTimeout(300);
    ok(/100,000G/.test(await pg.innerText('#mtnBody')), '5. 次は第3段（100,000G）');
    await pg.locator('#mtnGo').click(); await pg.waitForTimeout(1200); m = await M(pg); await pg.locator('#mtnClose').click();
    ok(m.stage === 3 && (!near.f || (await pg.evaluate(([x, y]) => window.__clockseed.mtn().relocWhy(x, y), near.f)) === ''), '5. 第3段で麓の平地すべてに置ける');
    await look(pg, (G.ex - 1) * 16 + 8, (G.ey - 1) * 16 + 8); await tapW(pg, (G.ex - 1) * 16 + 8, (G.ey - 1) * 16 + 8);   // Ver. 1.44：洞窟の口は入口の奥（左上）
    const tc = await toast(pg);
    ok(/まだ先へは進めない/.test(tc), '5. 第3段で洞窟の口が出る：タップすると「' + tc + '」');
    await pg.screenshot({ path: '/home/user/clockseed/screenshots/190_mountain_stage3.png' });
    s = await st(pg);
    ok(s.mtn.stage === 3 && s.gold === 500000 - 30000 - 60000 - 100000 - 10, '5. 費用の合計：500,000 − 30,000 − 60,000 − 100,000 − 道1マス10 ＝ ' + s.gold + 'G');
    // 保存・再読み込み
    const sv3 = await st(pg); await pg.context().close(); const pr = await openWith(sv3); m = await M(pr);
    ok(m.stage === 3 && m.moved, '5. 再読み込みしても段階3・鉱山は麓のまま', JSON.stringify([sv3.mtn, (await st(pr)).mtn]));
    await pr.context().close();
  }
  // 見た目（段階0）
  {
    const pg = await boot(11, LV25); const G = (await M(pg)).geo; await look(pg, (G.ex - 1) * 16, G.ey * 16, 1.4);
    await pg.screenshot({ path: '/home/user/clockseed/screenshots/190_mountain_stage0.png' }); await pg.context().close();
  }

  ok(errs.length === 0, '[JS エラー] ' + errs.length + '件', errs.slice(0, 3));
  console.log(fail ? '=> 不合格 ' + fail + '件' : '=> 全て合格');
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
