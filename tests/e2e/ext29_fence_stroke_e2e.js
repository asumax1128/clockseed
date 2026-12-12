// Ver. 1.41「柵ストローク修正」の通しテスト
//  ① Ver. 1.41
//  ② 速いなぞり（マウスを一気に飛ばす）でも、間のマスに全部柵が置ける（補間）
//  ③ 既存の柵の上からなぞり始めて空き地に出ると「並べる」になる（先頭の柵は消えない）
//  ④ 柵の上を続けてなぞれば今までどおり片付け／タップ単体でも1枚片付く
//  ⑤ 道モードでも速いなぞりで間が埋まる
const { chromium } = require('playwright');
const UI164 = (pg, id) => pg.evaluate(id => { const e = document.getElementById(id); if (!e || e.offsetParent) return; const bar = e.closest('#editBar'), menu = e.closest('#menuPanel'); if (bar && bar.style.display !== 'flex') document.getElementById('editHud').click(); if (menu && menu.style.display !== 'flex') document.getElementById('menuHud').click(); }, id);   // Ver. 1.64：建設・道・橋・柵・引越しは「つくる」の中、図鑑・交換掲示板は「メニュー」の中。押す前に入れ物を開く
(async () => {
const okPend=async pg=>{for(const id of ['roadOk','fenceOk','plantOk','moveOk'])if(await pg.isVisible('#'+id)){await pg.click('#'+id);await pg.waitForTimeout(120);}};   // Ver. 1.46：なぞり設置は仮置き → 帯の確定ボタンで適用
  const b = await chromium.launch();
  const url = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
  const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(url); await pg.waitForTimeout(400);
  const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  s.tutorial.done = true; s.tutorial.step = 10; s.gold = 5000; s.townExp = 180; s.fences = null; s.storage.wood = 100;   // 拡張43：柵は木材で買う
  await pg.evaluate(sv => { localStorage.setItem('clockseed.save', sv); }, JSON.stringify(s));
  await pg.goto(url); await pg.waitForTimeout(600);
  const R = (f, ...a) => pg.evaluate(([f, a]) => window.__clockseed.reloc[f](...a), [f, a]);
  const scr = (x, y) => pg.evaluate(([x, y]) => window.__clockseed.road.tileScreen(x, y), [x, y]);
  const gold = () => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')).gold);
  const wood = () => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')).storage.wood || 0);
  const fenceAt = (x, y) => R('fenceAt', x, y);
  const freeRow = async (n) => pg.evaluate((n) => {
    const onScreen = (x, y) => { const p = window.__clockseed.road.tileScreen(x, y); const el = document.elementFromPoint(p.x, p.y); return el && el.id === 'world'; };
    for (let y = 6; y <= 16; y++) {
      const out = [];
      for (let x = 18; x <= 34; x++) { if (window.__clockseed.reloc.fenceWhy(x, y) === '' && onScreen(x, y)) { out.push([x, y]); if (out.length >= n) return out.slice(0, n); } else out.length = 0; }
      // 拡張41：未建設の畑予定地はただの草地になったので、行の先頭の空きが別の障害物で切れることがある。「どこかにnマス連続の空きがある」を見る（先頭の空きだけを見る旧判定は予定地の分だけ空きが広がった結果ずれた）
    }
    return null;
  }, n);

  ok(await pg.locator('.tver').innerText() === 'Ver. 1.64', '① タイトルは Ver. 1.41');

  // ===== ② 補間：5マスを一気に飛ばす =====
  const row = await freeRow(5);
  ok(!!row, '② 置ける空き地が横に5マスある', JSON.stringify(row));
  await pg.locator('#editHud').click(); await pg.waitForTimeout(150);
  await UI164(pg,'fenceHud').then(()=>pg.locator('#fenceHud').click()); await pg.waitForTimeout(250);
  const g0 = await gold(); const w0 = await wood();
  let p = await scr(row[0][0], row[0][1]); await pg.mouse.move(p.x, p.y); await pg.mouse.down();
  p = await scr(row[4][0], row[4][1]); await pg.mouse.move(p.x, p.y); await pg.mouse.up(); await pg.waitForTimeout(300); await okPend(pg);
  let all = true; for (const [x, y] of row) all = all && await fenceAt(x, y);
  ok(all, '② 一気に飛ばしても間のマスまで全部置ける（5枚）');
  ok((await wood()) === w0 - 5 && (await gold()) === g0, '② 5枚ぶん 木材×5（ゴールドは減らない）', await wood(), await gold());
  await pg.locator('#fenceExit').click(); await pg.waitForTimeout(200);

  // ===== ③ 柵から始めて空き地へ：並べるに切り替わる =====
  // A = ②で置いた行の真ん中の柵。B・C = その真下と右下の空き地（隣接マスで確実に切り替えを踏む）
  const found = await pg.evaluate((rowTiles) => {
    const onScr = (x, y) => { const p = window.__clockseed.road.tileScreen(x, y); const el = document.elementFromPoint(p.x, p.y); return el && el.id === 'world'; };
    const W = (x, y) => window.__clockseed.reloc.fenceWhy(x, y) === '' && onScr(x, y);
    for (const [ax, ay] of rowTiles) for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const B = [ax + dx, ay + dy], C = [ax + dx * 2, ay + dy * 2];
      if (W(B[0], B[1]) && W(C[0], C[1])) return { A: [ax, ay], B, C };
    }
    return null;
  }, row);
  ok(!!found, '③ 柵の隣に空き地が2マスある', JSON.stringify(found));
  const { A, B, C } = found;
  await pg.locator('#editHud').click(); await pg.waitForTimeout(150);
  await UI164(pg,'fenceHud').then(()=>pg.locator('#fenceHud').click()); await pg.waitForTimeout(250);
  const g1 = await gold(); const w1 = await wood();
  p = await scr(A[0], A[1]); await pg.mouse.move(p.x, p.y); await pg.mouse.down();
  p = await scr(B[0], B[1]); await pg.mouse.move(p.x, p.y, { steps: 2 });
  p = await scr(C[0], C[1]); await pg.mouse.move(p.x, p.y, { steps: 2 }); await pg.mouse.up(); await pg.waitForTimeout(300); await okPend(pg);
  ok(await fenceAt(A[0], A[1]), '③ 先頭の柵は消えていない（復元される）');
  ok((await fenceAt(B[0], B[1])) && (await fenceAt(C[0], C[1])), '③ 空き地に出たら並べるようになる（2枚）');
  ok((await wood()) === w1 - 2 && (await gold()) === g1, '③ 木材は新しい2枚ぶんだけ −2', await wood(), await gold());
  await pg.locator('#fenceExit').click(); await pg.waitForTimeout(200);
  const row2 = [B, C];

  // ===== ④ 柵の上を続けてなぞる＝片付け／タップ＝1枚片付け =====
  await pg.locator('#editHud').click(); await pg.waitForTimeout(150);
  await UI164(pg,'fenceHud').then(()=>pg.locator('#fenceHud').click()); await pg.waitForTimeout(250);
  const g2 = await gold();
  p = await scr(row2[0][0], row2[0][1]); await pg.mouse.move(p.x, p.y); await pg.mouse.down();
  p = await scr(row2[1][0], row2[1][1]); await pg.mouse.move(p.x, p.y, { steps: 3 }); await pg.mouse.up(); await pg.waitForTimeout(300); await okPend(pg);
  let gone = true; for (const [x, y] of row2) gone = gone && !(await fenceAt(x, y));
  ok(gone, '④ 柵の上を続けてなぞれば片付く（2枚）');
  ok((await gold()) === g2, '④ 片付けは無料');
  p = await scr(row[0][0], row[0][1]); await pg.mouse.click(p.x, p.y); await pg.waitForTimeout(300); await okPend(pg);
  ok(!(await fenceAt(row[0][0], row[0][1])), '④ タップ単体で1枚片付く');
  await pg.locator('#fenceExit').click(); await pg.waitForTimeout(200);

  // ===== ⑤ 道の補間 =====
  await pg.locator('#editHud').click(); await pg.waitForTimeout(150);
  await UI164(pg,'roadHud').then(()=>pg.locator('#roadHud').click()); await pg.waitForTimeout(250);
  await pg.evaluate(() => window.__clockseed.camSet(26 * 16, 11 * 16, 1.2)); await pg.waitForTimeout(250);   // 拡張42：seed地形で空き地の場所が変わるので、東の野原を画面に入れてから探す
  const roadFree = await pg.evaluate(() => {
    for (let y = 6; y <= 16; y++) {
      const out = [];
      for (let x = 16; x <= 34; x++) { const p = window.__clockseed.road.tileScreen(x, y); const el = document.elementFromPoint(p.x, p.y); if (window.__clockseed.road.why(x, y) === '' && el && el.id === 'world') { out.push([x, y]); if (out.length === 4) return out; } else out.length = 0; }
    }
    return null;
  });
  ok(!!roadFree, '⑤ 道を敷ける空き地が横に4マスある', JSON.stringify(roadFree));
  if (roadFree) {
    const g3 = await gold();
    p = await scr(roadFree[0][0], roadFree[0][1]); await pg.mouse.move(p.x, p.y); await pg.mouse.down();
    p = await scr(roadFree[3][0], roadFree[3][1]); await pg.mouse.move(p.x, p.y); await pg.mouse.up(); await pg.waitForTimeout(300); await okPend(pg);
    const roads = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')).roads);
    const has = ([x, y]) => roads.some(r => r[0] === x && r[1] === y);
    ok(roadFree.every(has), '⑤ 道も一気に飛ばして間が埋まる（4マス）');
    ok((await gold()) === g3 - 40, '⑤ 土の道4マス −40G', await gold());
  }

  ok(errs.length === 0, 'JSエラーなし', errs[0] || '');
  console.log(fail ? '=== ext29 不合格 ' + fail + '件 ===' : '=== ext29 全て合格 ===');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
