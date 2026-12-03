// 拡張17（フェーズ1）「特産品」の通しテスト
//  ① タイトル Ver. 1.41／レシピ4品のデータ（施設・材料・時間・単価・解放Lv）
//  ② ジャム詰め合わせ：材料を消費して開始でき、完成を受け取ると倉庫に入る
//  ③ パンの詰め合わせ・特産ランチセットも開始できる
//  ④ 特産ケーキセット：町Lv8では「町Lv9で解放」で開始できない／Lv9では開始できる
//  ⑤ 特上の材料（特上ジャム）だけで作ると、ジョブが特上になる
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
  async function boot({ exp = 2800, buildings = {}, storage = {} } = {}) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(url); await pg.waitForTimeout(400);
    const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
    s.tutorial.done = true; s.tutorial.step = 10; s.gold = 99999; s.townExp = exp;
    for (const k of Object.keys(buildings)) s.buildings[k] = buildings[k];
    Object.assign(s.storage, storage);
    await pg.evaluate((sv) => { localStorage.setItem('clockseed.save', sv); }, JSON.stringify(s));
    await pg.goto(url); await pg.waitForTimeout(600);
    return [ctx, pg];
  }
  const openFac = async (pg, k) => { for (let i = 0; i < 6 && await pg.locator('#zoomOut').isEnabled(); i++) { await pg.locator('#zoomOut').click(); await pg.waitForTimeout(80); } await pg.waitForTimeout(500); const c = await H(pg, 'facCenter', k); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(300); };

  // ===== ① データ =====
  let [ctx, pg] = await boot({});
  ok(await pg.locator('.tver').innerText() === 'Ver. 1.41', '① タイトルは Ver. 1.41');
  const C = await H(pg, 'constants'), R = C.RECIPES;
  const want = {
    jamset: ['jam', 8, 3600e3, 1300, { sjam: 2, gjam: 1 }],
    breadset: ['bakery', 8, 3600e3, 800, { bread: 2, jambread: 1 }],
    lunchset: ['restaurant', 8, 7200e3, 1100, { pizza: 1, ppie: 1 }],
    cakeset: ['cake', 9, 14400e3, 2600, { gcake: 1, melcake: 1 }]
  };
  let dataOk = true;
  for (const [k, [bd, lv, ms, price, ins]] of Object.entries(want)) {
    const r = R[k];
    if (!r || r.building !== bd || r.unlockLv !== lv || r.ms !== ms || r.product.price !== price || JSON.stringify(r.inputs) !== JSON.stringify(ins)) { dataOk = false; console.log('  不一致', k, JSON.stringify(r)); }
  }
  ok(dataOk, '① レシピ4品のデータが設計どおり');
  const s0 = await st(pg);
  ok(['jamset', 'breadset', 'lunchset', 'cakeset'].every(k => k in s0.storage), '① 倉庫に4品のキーができている');
  await ctx.close();

  // ===== ② ジャム詰め合わせ：開始→受け取り =====
  [ctx, pg] = await boot({ buildings: { jam: built() }, storage: { sjam: 2, gjam: 1 } });
  await openFac(pg, 'jam');
  ok(await pg.locator('#facJob_jamset').count() === 1, '② ジャム工房に詰め合わせの開始ボタンがある');
  await pg.locator('#facJob_jamset').click(); await pg.waitForTimeout(200);
  let s = await st(pg);
  const dur = s.buildings.jam.jobs.length === 1 ? s.buildings.jam.jobs[0].readyAt - s.buildings.jam.jobs[0].startedAt : 0;
  ok(s.buildings.jam.jobs.length === 1 && s.buildings.jam.jobs[0].recipe === 'jamset' && s.storage.sjam === 0 && s.storage.gjam === 0 && dur >= 3000e3 && dur <= 3605e3, '② 材料を消費して開始（所要 約1時間）', 'dur=' + Math.round(dur / 1000) + 's');
  await pg.evaluate(() => { const sv = JSON.parse(localStorage.getItem('clockseed.save')); sv.buildings.jam.jobs[0].readyAt = Date.now() - 1000; localStorage.setItem('clockseed.save', JSON.stringify(sv)); });
  await pg.goto(url); await pg.waitForTimeout(600);
  await openFac(pg, 'jam');
  await pg.locator('#facCollect_0').click(); await pg.waitForTimeout(200);
  s = await st(pg);
  ok(s.storage.jamset === 1 && s.buildings.jam.jobs.length === 0, '② 受け取ると倉庫にジャム詰め合わせ×1', 'jamset=' + s.storage.jamset);
  await ctx.close();

  // ===== ③ パンの詰め合わせ・ランチセット =====
  [ctx, pg] = await boot({ buildings: { bakery: built() }, storage: { bread: 2, jambread: 1 } });
  await openFac(pg, 'bakery');
  await pg.locator('#facJob_breadset').click(); await pg.waitForTimeout(200);
  s = await st(pg);
  ok(s.buildings.bakery.jobs.length === 1 && s.buildings.bakery.jobs[0].recipe === 'breadset' && s.storage.bread === 0 && s.storage.jambread === 0, '③ パンの詰め合わせを開始できた');
  await ctx.close();
  [ctx, pg] = await boot({ buildings: { restaurant: built() }, storage: { pizza: 1, ppie: 1 } });
  await openFac(pg, 'restaurant');
  await pg.locator('#facJob_lunchset').click(); await pg.waitForTimeout(200);
  s = await st(pg);
  ok(s.buildings.restaurant.jobs.length === 1 && s.buildings.restaurant.jobs[0].recipe === 'lunchset', '③ 特産ランチセットを開始できた');
  await ctx.close();

  // ===== ④ ケーキセットの解放Lv =====
  [ctx, pg] = await boot({ exp: 2800, buildings: { cake: built() }, storage: { gcake: 1, melcake: 1 } });
  await openFac(pg, 'cake');
  const bodyTxt = await pg.locator('#facBody').innerText();
  ok(bodyTxt.includes('特産ケーキセット') && bodyTxt.includes('町Lv9で解放') && (await pg.locator('#facJob_cakeset').count()) === 0, '④ Lv8ではケーキセットは解放前（開始ボタンなし）');
  await ctx.close();
  [ctx, pg] = await boot({ exp: 4000, buildings: { cake: built() }, storage: { gcake: 1, melcake: 1 } });
  await openFac(pg, 'cake');
  ok((await pg.locator('#facJob_cakeset').count()) === 1, '④ Lv9ではケーキセットの開始ボタンがある');
  await pg.locator('#facJob_cakeset').click(); await pg.waitForTimeout(200);
  s = await st(pg);
  const dur9 = s.buildings.cake.jobs.length === 1 ? s.buildings.cake.jobs[0].readyAt - s.buildings.cake.jobs[0].startedAt : 0;
  ok(s.buildings.cake.jobs.length === 1 && s.storage.gcake === 0 && s.storage.melcake === 0 && dur9 >= 12000e3 && dur9 <= 14405e3, '④ Lv9でケーキセット開始（所要 約4時間）', 'dur=' + Math.round(dur9 / 1000) + 's');
  await ctx.close();

  // ===== ⑤ 特上の材料で特上になる =====
  [ctx, pg] = await boot({ buildings: { jam: built() }, storage: { pr_sjam: 2, gjam: 1 } });
  await openFac(pg, 'jam');
  await pg.locator('#facJob_jamset').click(); await pg.waitForTimeout(200);
  s = await st(pg);
  ok(s.buildings.jam.jobs.length === 1 && s.buildings.jam.jobs[0].premium === true && s.storage.pr_sjam === 0, '⑤ 特上ジャムだけで作るとジョブが特上になる');
  await ctx.close();

  ok(errs.length === 0, 'JSエラーなし', errs.join(';'));
  console.log(fail === 0 ? '=== 全て合格 ===' : '=== 不合格 ' + fail + ' 件 ===');
  await b.close(); process.exit(fail ? 1 : 0);
})();
