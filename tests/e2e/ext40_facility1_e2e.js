// Ver. 1.41「施設バッチ第1弾（養蜂場・果樹園）」の通しテスト
//  ① Ver. 1.41／データ（新施設2・新レシピ8・博物館89品目）
//  ② 養蜂場を建てる（4000G・Lv9）と、はちみつ（20分×2）が材料なしで作れる
//  ③ 果樹園を建てる（5000G・Lv10）と、りんご（30分×2）・もも（45分×2）が作れる
//  ④ 加工品（はちみつパン・アップルパイ・ももジャム）が作れて、新品目が注文に出る
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const url = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
  const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
  const H = (f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const save = () => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const setSave = s => pg.evaluate(sv => { localStorage.setItem('clockseed.save', sv); }, JSON.stringify(s));
  const storage = async k => (await save()).storage[k] || 0;
  const openFac = async k => { for (let i = 0; i < 6 && await pg.locator('#zoomOut').isEnabled(); i++) { await pg.locator('#zoomOut').click(); await pg.waitForTimeout(80); } await pg.waitForTimeout(400); const c = await H('facCenter', k); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(350); };
  const fastForwardJob = async (fac, rk) => { const s = await save(); const j = (s.buildings[fac].jobs || []).find(j => j.recipe === rk); if (j) { j.readyAt = 1; j.startedAt = 0; } await setSave(s); await pg.goto(url); await pg.waitForTimeout(700); };
  const collectFirst = async fac => { await openFac(fac); await pg.evaluate(() => document.querySelector('#facCollect_0').click()); await pg.waitForTimeout(250); await pg.evaluate(() => document.querySelector('#facClose').click()); await pg.waitForTimeout(150); };
  const buildVia = async k => { await pg.evaluate(() => document.querySelector('#buildHud').click()); await pg.waitForTimeout(300); await pg.evaluate(kk => document.querySelector('#brow_' + kk + ' button').click(), k); await pg.waitForTimeout(300); await pg.evaluate(kk => { const H = window.__clockseed, home = H.reloc.home()[kk]; H.reloc.place(home.tx, home.ty); }, k); await pg.waitForTimeout(300); const s = await save(); s.buildings[k].builtAt = 1; s.buildings[k].startedAt = 0; await setSave(s); await pg.goto(url); await pg.waitForTimeout(700); };   // 拡張43：建設予定地は廃止。建設パネルから建てる
  const runJob = async (fac, rk) => { await openFac(fac); await pg.evaluate(r => document.querySelector('#facJob_' + r).click(), rk); await pg.waitForTimeout(250); await pg.evaluate(() => document.querySelector('#facClose').click()); await fastForwardJob(fac, rk); await collectFirst(fac); };

  await pg.goto(url); await pg.waitForTimeout(400);
  const s0 = await save();
  s0.tutorial.done = true; s0.tutorial.step = 10; s0.gold = 99999; s0.townExp = 4100; s0.storage.wood = 20;   // 町Lv10／拡張43：養蜂場・果樹園の建設に木材が要る
  for (const k of ['mill', 'kitchen', 'bakery', 'jam', 'cake']) s0.buildings[k] = { startedAt: 0, builtAt: 1, jobs: [], lv: 1 };
  await setSave(s0);
  await pg.goto(url); await pg.waitForTimeout(600);

  // ===== ① データ =====
  ok(await pg.locator('.tver').innerText() === 'Ver. 1.54', '① タイトルは Ver. 1.41');
  const C = await H('constants');
  ok(C.BUILDINGS.apiary && C.BUILDINGS.apiary.unlockLv === 9 && C.BUILDINGS.apiary.cost === 4000, '① 養蜂場は町Lv9・4000G', JSON.stringify(C.BUILDINGS.apiary));
  ok(C.BUILDINGS.orchard && C.BUILDINGS.orchard.unlockLv === 10 && C.BUILDINGS.orchard.cost === 5000, '① 果樹園は町Lv10・5000G', JSON.stringify(C.BUILDINGS.orchard));
  ok(Object.keys(C.BUILDINGS).length === 14, '① 施設は14種', Object.keys(C.BUILDINGS).length);
  ok(Object.keys(C.RECIPES).filter(k => !C.RECIPES[k].home).length === 50, '① レシピは50品（Ver. 1.50 の家庭のレシピは数えない）', Object.keys(C.RECIPES).length);
  ok(C.RECIPES.honey.building === 'apiary' && C.RECIPES.honey.ms === 1200000 && C.RECIPES.honey.product.qty === 2 && C.RECIPES.honey.product.price === 55, '① はちみつ：養蜂場・20分・×2・55G');
  ok(C.RECIPES.apple.building === 'orchard' && C.RECIPES.apple.ms === 1800000 && C.RECIPES.peach.ms === 2700000, '① りんご30分・もも45分（果樹園）');
  ok(C.RECIPES.honeybread.building === 'bakery' && JSON.stringify(C.RECIPES.honeybread.inputs) === JSON.stringify({ flour: 1, honey: 1 }), '① はちみつパン：パン屋・小麦粉+はちみつ');
  ok(C.RECIPES.applepie.building === 'cake' && JSON.stringify(C.RECIPES.applepie.inputs) === JSON.stringify({ flour: 1, apple: 2 }), '① アップルパイ：ケーキ屋・小麦粉+りんご2');
  ok(C.RECIPES.mjam.building === 'jam' && JSON.stringify(C.RECIPES.mjam.inputs) === JSON.stringify({ peach: 3 }), '① ももジャム：ジャム工房・もも3');
  const mi = await H('museumInfo');
  ok(mi.total === 95 && mi.cats.join() === '27,50,7,11', '① 博物館カタログは95品目（加工品50）', JSON.stringify(mi.cats));

  // ===== ② 養蜂場 =====
  const g0 = (await save()).gold;
  await buildVia('apiary');
  ok((await save()).gold === g0 - 4000, '② 養蜂場の建設で −4000G', (await save()).gold);
  await runJob('apiary', 'honey');
  ok((await storage('honey')) === 2, '② はちみつが×2 受け取れた', await storage('honey'));

  // ===== ③ 果樹園 =====
  const g1 = (await save()).gold;
  await buildVia('orchard');
  ok((await save()).gold === g1 - 5000, '③ 果樹園の建設で −5000G', (await save()).gold);
  await runJob('orchard', 'apple');
  ok((await storage('apple')) === 2, '③ りんごが×2 受け取れた', await storage('apple'));
  await runJob('orchard', 'peach');
  ok((await storage('peach')) === 2, '③ ももが×2 受け取れた', await storage('peach'));

  // ===== ④ 加工品と注文 =====
  { const s = await save(); s.storage.flour = 5; s.storage.honey = 3; s.storage.apple = 5; s.storage.peach = 3; s.storage.butter = 2; await setSave(s); await pg.goto(url); await pg.waitForTimeout(600); }
  await runJob('bakery', 'honeybread');
  ok((await storage('honeybread')) === 1, '④ はちみつパンが作れた', await storage('honeybread'));
  await runJob('cake', 'applepie');
  ok((await storage('applepie')) === 1, '④ アップルパイが作れた', await storage('applepie'));
  await runJob('jam', 'mjam');
  ok((await storage('mjam')) === 1, '④ ももジャムが作れた', await storage('mjam'));
  { const s = await save(); s.orders[0] = { crop: 'honey', qty: 3 }; s.orders[1] = { crop: 'honeybread', qty: 2 }; await setSave(s); await pg.goto(url); await pg.waitForTimeout(600);
    const s2 = await save();
    ok(s2.orders[0] && s2.orders[0].crop === 'honey', '④ はちみつの注文が残る（注文に出る）', JSON.stringify(s2.orders[0]));
    ok(s2.orders[1] && s2.orders[1].crop === 'honeybread', '④ はちみつパンの注文が残る（注文に出る）', JSON.stringify(s2.orders[1])); }

  ok(errs.length === 0, 'JSエラーなし', errs.join(' / '));
  console.log(fail === 0 ? '=== 全て合格 ===' : '=== 不合格 ' + fail + '件 ===');
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
