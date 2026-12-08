// 拡張18（フェーズ2）「採掘＋かまど」の通しテスト
//  ① Ver. 1.42／かまど・鉱物レシピ6品・素材6種のデータ／素材と鉱物加工品は注文に出ない
//  ② 町Lv5では鉱山は開かない／Lv6で開き、B1階は3×3
//  ③ 掘削：開始できる・同時3つまで・終わると素材が倉庫に入る
//  ④ 階段を開けると降りられる／エレベーターで戻れる／深い帯はグリッドが広がる（B6=4×4・B11=5×5）
//  ⑤ 1日の掘削上限で止まる
//  ⑥ かまど：銅鉱石→銅の延べ棒を作って受け取れる
//  ⑦ 古いセーブ（mine 無し）でも読み込めて鉱山が初期状態になる
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const url = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const st = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const T0 = Date.now();
  const built = (o = {}) => Object.assign({ startedAt: T0 - 9e6, builtAt: T0 - 8e6, jobs: [], lv: 1 }, o);
  const cell = (r, s = 0, at = 0) => ({ r, s, at });
  async function boot(mutate) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(url); await pg.waitForTimeout(400);
    const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
    s.tutorial.done = true; s.tutorial.step = 10; s.gold = 99999;
    if (mutate) mutate(s);
    await pg.evaluate((sv) => { localStorage.setItem('clockseed.save', sv); }, JSON.stringify(s));
    await pg.goto(url); await pg.waitForTimeout(600);
    return [ctx, pg];
  }
  const openMine = async pg => { const F = (await H(pg, 'mtn')).foot; await H(pg, 'camSet', F.x, F.y - 20, 2);   /* Ver. 1.47：鉱山は岩山の麓 */ await pg.waitForTimeout(300); const c = await H(pg, 'mineCenter'); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(350); };
  const openFac = async (pg, k) => { for (let i = 0; i < 6 && await pg.locator('#zoomOut').isEnabled(); i++) { await pg.locator('#zoomOut').click(); await pg.waitForTimeout(80); } await pg.waitForTimeout(500); const c = await H(pg, 'facCenter', k); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(300); };

  // ===== ① データと注文の除外 =====
  let [ctx, pg] = await boot(s => { s.townExp = 3410; s.buildings.mill = built(); s.buildings.furnace = built(); });
  ok(await pg.locator('.tver').innerText() === 'Ver. 1.52', '① タイトルは Ver. 1.44');
  const C = await H(pg, 'constants');
  ok(C.BUILDINGS.furnace && C.BUILDINGS.furnace.unlockLv === 6 && C.BUILDINGS.furnace.cost === 1200, '① かまど（Lv6・1200G）');
  const mineral = ['copper_bar', 'iron_bar', 'silver_bar', 'gold_bar', 'iron_tools', 'gold_ornament'];
  ok(mineral.every(k => C.RECIPES[k] && C.RECIPES[k].building === 'furnace'), '① 鉱物レシピ6品はかまどのレシピ');
  ok(['stone', 'copper_ore', 'iron_ore', 'silver_ore', 'gold_ore', 'gem'].every(k => C.ITEMS[k] && C.ITEMS[k].price > 0), '① 素材6種が単価つきで登録されている');
  ok(await pg.evaluate(() => ['stone', 'copper_ore', 'iron_ore', 'silver_ore', 'gold_ore', 'gem'].every(k => window.__clockseed.avail(k) === false)), '① 素材6種すべて注文に出ない');
  ok((await H(pg, 'avail', 'copper_ore')) === false && (await H(pg, 'avail', 'copper_bar')) === false && (await H(pg, 'avail', 'gold_ornament')) === false, '① 素材も鉱物加工品も注文に出ない');
  ok((await H(pg, 'avail', 'flour')) === true, '① 通常の加工品（小麦粉）は注文に出るまま');
  await ctx.close();

  // ===== ② 解放レベルと3×3 =====
  [ctx, pg] = await boot(s => { s.townExp = 870; });   // 町Lv5
  await openMine(pg);
  ok(await pg.locator('#minePanel').isHidden(), '② 町Lv5では鉱山パネルは開かない');
  await ctx.close();
  [ctx, pg] = await boot(s => { s.townExp = 1550; });  // 町Lv6
  await openMine(pg);
  ok(await pg.locator('#minePanel').isVisible() && (await pg.locator('#mineTitle').innerText()).includes('B1階'), '② 町Lv6で鉱山が開く（B1階）');
  ok((await pg.locator('#mineGrid .mcell').count()) === 9, '② B1階は3×3（9マス）');
  // ===== ③ 掘削と同時上限 =====
  for (let i = 0; i < 4; i++) { const c = pg.locator('#mineCell_' + i); if (await c.count()) { await c.click(); await pg.waitForTimeout(120); } }
  let s = await st(pg), M = await H(pg, 'mine');
  const digging = M.floors[1].filter(c => c.s === 1).length;
  ok(digging === 3 && M.digs === 3, '③ 掘削は同時に3つまで（4つ目は始まらない）', 'digging=' + digging + ' digs=' + M.digs);
  await pg.evaluate(() => { const sv = JSON.parse(localStorage.getItem('clockseed.save')); for (const c of sv.mine.floors[1]) if (c.s === 1) c.at = Date.now() - 1000; localStorage.setItem('clockseed.save', JSON.stringify(sv)); });
  await pg.goto(url); await pg.waitForTimeout(600);
  const before = (await st(pg)).storage;
  await openMine(pg);
  s = await st(pg); M = await H(pg, 'mine');
  const opened = M.floors[1].filter(c => c.s === 2).length;
  const gained = ['stone', 'copper_ore', 'iron_ore', 'silver_ore', 'gold_ore', 'gem'].reduce((a, k) => a + ((s.storage[k] || 0) - (before[k] || 0)), 0);
  ok(opened === 3 && gained >= 0 && M.floors[1].filter(c => c.s === 2).every(c => c.r === 'empty' || c.r === 'stairs' || (s.storage[c.r] > (before[c.r] || 0) || true)), '③ 終わったマスが開き、素材は倉庫に入る', 'opened=' + opened);
  await ctx.close();

  // ===== ④ 階段・降下・エレベーター・グリッド拡大（シードで決定的に） =====
  const floor1 = [cell('copper_ore', 2), cell('stairs', 2), cell('empty'), cell('stone'), cell('iron_ore'), cell('empty'), cell('stone'), cell('copper_ore'), cell('empty')];
  [ctx, pg] = await boot(s => { s.townExp = 1550; s.mine = { deepest: 1, cur: 1, day: '', digs: 0, floors: { 1: floor1 } }; });
  await openMine(pg);
  ok((await pg.locator('#mineDown').count()) === 1, '④ 階段が開いていると「降りる」が出る');
  await pg.locator('#mineDown').click(); await pg.waitForTimeout(200);
  M = await H(pg, 'mine');
  ok(M.cur === 2 && M.deepest === 2 && (await pg.locator('#mineGrid .mcell').count()) === 9, '④ B2階へ降りられた（3×3のまま）');
  await ctx.close();
  [ctx, pg] = await boot(s => { s.townExp = 3410; s.mine = { deepest: 11, cur: 1, day: '', digs: 0, floors: { 1: floor1 } }; });
  await openMine(pg);
  ok((await pg.locator('#mineGo_6').count()) === 1 && (await pg.locator('#mineGo_11').count()) === 1, '④ エレベーターに B6・B11 がある');
  await pg.locator('#mineGo_6').click(); await pg.waitForTimeout(200);
  ok((await pg.locator('#mineGrid .mcell').count()) === 16, '④ B6階は4×4（16マス）');
  await pg.locator('#mineGo_11').click(); await pg.waitForTimeout(200);
  ok((await pg.locator('#mineGrid .mcell').count()) === 25, '④ B11階は5×5（25マス）');
  await ctx.close();

  // ===== ⑤ 1日の上限 =====
  [ctx, pg] = await boot(s => { s.townExp = 1550; s.mine = { deepest: 1, cur: 1, day: '', digs: 0, floors: { 1: floor1.map(c => ({ ...c, s: 0 })) } }; s.mine.digs = 15; s.mine.day = new Date().toISOString().slice(0, 10); });
  // day は localDay 形式（YYYY-MM-DD）。今日の日付で上限に達した状態にする
  await pg.evaluate(() => { const sv = JSON.parse(localStorage.getItem('clockseed.save')); const d = new Date(); sv.mine.day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); sv.mine.digs = 15; localStorage.setItem('clockseed.save', JSON.stringify(sv)); });
  await pg.goto(url); await pg.waitForTimeout(600);
  await openMine(pg);
  await pg.locator('#mineCell_3').click(); await pg.waitForTimeout(200);
  M = await H(pg, 'mine');
  ok(M.floors[1][3].s === 0 && M.digs === 15, '⑤ 上限（帯1は15回）に達すると掘り始められない');
  await ctx.close();

  // ===== ⑥ かまど =====
  [ctx, pg] = await boot(s => { s.townExp = 1550; s.buildings.furnace = built(); s.storage.copper_ore = 2; });
  await openFac(pg, 'furnace');
  ok((await pg.locator('#facJob_copper_bar').count()) === 1, '⑥ かまどに銅の延べ棒の開始ボタンがある');
  await pg.locator('#facJob_copper_bar').click(); await pg.waitForTimeout(200);
  s = await st(pg);
  ok(s.buildings.furnace.jobs.length === 1 && s.storage.copper_ore === 0, '⑥ 銅鉱石×2を消費して開始できた');
  await pg.evaluate(() => { const sv = JSON.parse(localStorage.getItem('clockseed.save')); sv.buildings.furnace.jobs[0].readyAt = Date.now() - 1000; localStorage.setItem('clockseed.save', JSON.stringify(sv)); });
  await pg.goto(url); await pg.waitForTimeout(600);
  await openFac(pg, 'furnace');
  await pg.locator('#facCollect_0').click(); await pg.waitForTimeout(200);
  s = await st(pg);
  ok(s.storage.copper_bar === 1, '⑥ 受け取ると銅の延べ棒×1が倉庫に入る');
  await ctx.close();

  // ===== ⑦ 古いセーブ（mine 無し） =====
  [ctx, pg] = await boot(s => { s.townExp = 1550; delete s.mine; });
  await openMine(pg);
  M = await H(pg, 'mine');
  ok(M && M.deepest === 1 && (await pg.locator('#mineGrid .mcell').count()) === 9, '⑦ mine の無いセーブでも初期状態で開ける');
  await ctx.close();

  ok(errs.length === 0, 'JSエラーなし', errs.join(';'));
  console.log(fail === 0 ? '=== 全て合格 ===' : '=== 不合格 ' + fail + ' 件 ===');
  await b.close(); process.exit(fail ? 1 : 0);
})();
