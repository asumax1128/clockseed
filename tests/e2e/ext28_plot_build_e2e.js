// 拡張28「畑の手作り化」の通しテスト（拡張41で畑の作り方が自由配置に変わったため、入口は ext41 が担当。
// このファイルは上限・工事・時短・移行・即完成の確認に絞る）
//  ① Ver. 1.41。新規の町は最初の6区画だけ作ってある
//  ② レベルが上がると上限だけ増える（フックで工事開始→100G→工事中は植えられない）
//  ③ 工事が終わると畑になり、植えられる
//  ④ 時短（最大まで）で工事を終えられる（工事中の畑タップでパネルが開く）
//  ⑤ 旧セーブ（plotBuilt 無し）は上限まで全部作ってある状態で引き継がれる
//  ⑥ テストモードの即完成で畑の工事も終わる
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const url = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const save = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const setSave = (pg, fn) => pg.evaluate(fn2 => { const s = JSON.parse(localStorage.getItem('clockseed.save')); eval(fn2)(s); localStorage.setItem('clockseed.save', JSON.stringify(s)); }, fn.toString());
  async function bootFresh() {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(url); await pg.waitForTimeout(400);
    await pg.evaluate(() => localStorage.removeItem('clockseed.save'));
    await pg.goto(url); await pg.waitForTimeout(600);
    if (await pg.locator('#titleScreen').isVisible()) { await pg.evaluate(() => document.getElementById('titleContinue').click()); await pg.waitForTimeout(500); }
    await pg.waitForFunction(() => !!localStorage.getItem('clockseed.save'), null, { timeout: 5000 }).catch(() => {});
    return [ctx, pg];
  }
  async function reload(pg) {
    await pg.goto(url); await pg.waitForTimeout(600);
    if (await pg.locator('#titleScreen').isVisible()) { await pg.evaluate(() => document.getElementById('titleContinue').click()); await pg.waitForTimeout(500); }
  }
  const clickPlot = async (pg, i) => { const c = await pg.evaluate(k => window.__clockseed.plotCenter(k), i); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(350); };

  // ===== ①②③ 新規の町 → 上限だけ増える → 作る → 植える =====
  {
    let [ctx, pg] = await bootFresh();
    ok(await pg.locator('.tver').innerText() === 'Ver. 1.58', '① タイトルは Ver. 1.41');
    ok((await H(pg, 'plotCap')) === 6, '① 新規の町の上限は6区画', await H(pg, 'plotCap'));
    ok(await pg.evaluate(() => [0, 1, 2, 3, 4, 5].every(i => window.__clockseed.plotBuiltAt(i))), '① 最初の6区画は作ってある');
    // レベルを2へ（上限9）＋お金を用意
    await setSave(pg, s => { s.townExp = 40; s.gold = 1000; s.tutorial.done = true; s.tutorial.step = 10; });
    await reload(pg);
    ok((await H(pg, 'plotCap')) === 9, '② Lv2で上限は9区画');
    ok(!(await H(pg, 'plotBuiltAt', 6)) && !(await H(pg, 'plotBuiltAt', 8)), '② 増えた分は、まだ作っていない');
    // フックで6番の工事開始（位置は元の位置。自由配置の入口は ext41 で確認）
    const g0 = (await save(pg)).gold;
    ok(await H(pg, 'startPlotBuild', 6), '② 工事を開始できる');
    await pg.waitForTimeout(300);
    let sv = await save(pg);
    ok(sv.gold === g0 - 100, '② 100G払って工事が始まる', sv.gold);
    ok(sv.plotWip && sv.plotWip[6] && sv.plotWip[6].readyAt > Date.now(), '② 工事中データが入る');
    // 工事中の畑には植えられない：パレットで小麦を選んでタップしても植わらず、パネルが開く
    await pg.locator('#palette [data-crop="wheat"]').click(); await pg.waitForTimeout(150);
    await clickPlot(pg, 6);
    sv = await save(pg);
    ok(!sv.plots[6], '② 工事中は植えられない');
    ok(await pg.locator('#plotBuildPanel').isVisible(), '② 工事中タップでパネルが開く');
    ok((await pg.locator('#pbBody').innerText()).includes('工事中'), '② パネルが工事中表示になる');
    await pg.locator('#pbClose').click(); await pg.waitForTimeout(200);
    await pg.evaluate(() => { const el = document.querySelector('#palette [data-crop="wheat"]'); if (el.classList.contains('sel')) el.click(); });
    // 工事を終える（readyAt を過去にして読み直し）
    await setSave(pg, s => { s.plotWip[6].readyAt = Date.now() - 1000; });
    await reload(pg);
    ok(await H(pg, 'plotBuiltAt', 6), '③ 工事が終わると畑になる');
    ok(!(await save(pg)).plotWip[6], '③ 工事データは片付く');
    // 植えられる
    await pg.locator('#palette [data-crop="wheat"]').click(); await pg.waitForTimeout(150);
    await clickPlot(pg, 6);
    sv = await save(pg);
    ok(sv.plots[6] && sv.plots[6].crop === 'wheat', '③ 作った畑に植えられる');
    await ctx.close();
  }

  // ===== ④ 時短で工事を終える =====
  {
    let [ctx, pg] = await bootFresh();
    await setSave(pg, s => { s.townExp = 40; s.gold = 1000; s.tutorial.done = true; s.tutorial.step = 10; s.drill.stock = 99999; });
    await reload(pg);
    ok(await H(pg, 'startPlotBuild', 7), '④ 工事を開始できる');
    await pg.waitForTimeout(300);
    await clickPlot(pg, 7);
    const btn = pg.locator('#pbBody button', { hasText: '最大まで' });
    ok(await btn.count() === 1, '④ 工事中パネルに時短ボタンがある');
    await btn.click(); await pg.waitForTimeout(900);
    ok(await H(pg, 'plotBuiltAt', 7), '④ 時短（最大まで）で工事が終わる');
    await ctx.close();
  }

  // ===== ⑤ 旧セーブの移行 =====
  {
    let [ctx, pg] = await bootFresh();
    await setSave(pg, s => { s.townExp = 180; s.gold = 500; s.tutorial.done = true; s.tutorial.step = 10; delete s.plotBuilt; delete s.plotWip; });
    await reload(pg);
    ok((await H(pg, 'plotCap')) === 12, '⑤ Lv3の上限は12区画');
    ok(await pg.evaluate(() => [...Array(12).keys()].every(i => window.__clockseed.plotBuiltAt(i))), '⑤ 旧セーブは上限まで全部、作ってある状態で引き継がれる');
    await ctx.close();
  }

  // ===== ⑥ テストモードの即完成 =====
  {
    let [ctx, pg] = await bootFresh();
    await setSave(pg, s => { s.townExp = 40; s.gold = 1000; s.tutorial.done = true; s.tutorial.step = 10; });
    await reload(pg);
    pg.on('dialog', async d => { await d.accept('1125'); });
    await pg.evaluate(() => { const v = document.querySelector('.tver'); for (let i = 0; i < 5; i++) v.click(); });
    await pg.waitForTimeout(400);
    await pg.locator('#devHud').click(); await pg.waitForTimeout(250);
    await pg.locator('#devInstantBtn').click(); await pg.waitForTimeout(250);
    await pg.locator('#devClose').click(); await pg.waitForTimeout(200);
    ok(await H(pg, 'startPlotBuild', 8), '⑥ 工事を開始できる');
    await pg.waitForTimeout(1200);
    ok(await H(pg, 'plotBuiltAt', 8), '⑥ 即完成ONでは畑の工事もすぐ終わる');
    await ctx.close();
  }

  ok(errs.length === 0, 'JSエラーなし', errs[0] || '');
  console.log(fail ? '=== ext28 不合格 ' + fail + '件 ===' : '=== ext28 全て合格 ===');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
