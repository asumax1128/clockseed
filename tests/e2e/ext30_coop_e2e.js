// Ver. 1.41「養鶏場」の通しテスト
//  ① Ver. 1.41／データ（養鶏場・レシピ・特上なし・博物館）
//  ② 養鶏場を建てる（600G・丘の並び）
//  ③ 卵（10分×3）と鶏肉（45分×2）が材料なしで作れる
//  ④ レストランで親子丼・からあげが作れる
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
  const collectFirst = async fac => { await openFac(fac); await pg.evaluate(() => document.querySelector('#facCollect_0').click()); await pg.waitForTimeout(250); await pg.evaluate(() => document.querySelector('#facClose').click()); await pg.waitForTimeout(150); };   // 完成品は施設に留まるので「受け取る」を押す

  await pg.goto(url); await pg.waitForTimeout(400);
  const s0 = await save();
  s0.tutorial.done = true; s0.tutorial.step = 10; s0.gold = 5000; s0.townExp = 870;   // 町Lv5
  s0.buildings.restaurant = { startedAt: 1000, builtAt: 1000, jobs: [], lv: 1 };
  await setSave(s0);
  await pg.goto(url); await pg.waitForTimeout(600);

  // ===== ① データ =====
  ok(await pg.locator('.tver').innerText() === 'Ver. 1.62', '① タイトルは Ver. 1.41');
  const C = await H('constants');
  ok(C.BUILDINGS.coop && C.BUILDINGS.coop.unlockLv === 5 && C.BUILDINGS.coop.cost === 600, '① 養鶏場は町Lv5・600G', JSON.stringify(C.BUILDINGS.coop));
  ok(Object.keys(C.RECIPES).filter(k => !C.RECIPES[k].home).length === 50, '① レシピは50品（拡張43で+5・Ver. 1.50 の家庭のレシピは数えない）', Object.keys(C.RECIPES).length);
  ok(C.RECIPES.egg.building === 'coop' && C.RECIPES.egg.ms === 600000 && C.RECIPES.egg.product.qty === 3 && C.RECIPES.egg.product.price === 30, '① 卵：養鶏場・10分・×3・30G');
  ok(C.RECIPES.chicken.building === 'coop' && C.RECIPES.chicken.ms === 2700000 && C.RECIPES.chicken.product.qty === 2 && C.RECIPES.chicken.product.price === 110, '① 鶏肉：養鶏場・45分・×2・110G');
  ok(C.RECIPES.oyakodon.building === 'restaurant' && JSON.stringify(C.RECIPES.oyakodon.inputs) === JSON.stringify({ chicken: 1, egg: 1, rice: 1 }), '① 親子丼：レストラン・鶏肉+卵+米');
  ok(C.RECIPES.karaage.building === 'restaurant' && JSON.stringify(C.RECIPES.karaage.inputs) === JSON.stringify({ chicken: 1, flour: 1 }), '① からあげ：レストラン・鶏肉+小麦粉');
  ok(!C.ITEMS.pr_egg && !C.ITEMS.pr_chicken && !!C.ITEMS.pr_flour, '① 卵・鶏肉に特上版はない（小麦粉にはある）');
  const mi = await H('museumInfo');
  ok(mi.total === 95 && mi.cats.join() === '27,50,7,11', '① 博物館カタログは95品目（加工品50）', JSON.stringify(mi.cats));

  // ===== ② 建設（拡張43：建設予定地は廃止。建設パネルから建てる） =====
  await pg.evaluate(() => document.querySelector('#buildHud').click()); await pg.waitForTimeout(300);
  ok(await pg.locator('#buildPanel').isVisible(), '② 建設パネルが開く');
  await pg.evaluate(() => document.querySelector('#brow_coop button').click()); await pg.waitForTimeout(300);
  await pg.evaluate(() => { const H = window.__clockseed, home = H.reloc.home().coop; H.reloc.place(home.tx, home.ty); }); await pg.waitForTimeout(300);
  let s = await save();
  ok(!!s.buildings.coop && (await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')).gold)) === 4400, '② 建設開始で −600G', s.gold);
  s.buildings.coop.builtAt = 1; s.buildings.coop.startedAt = 0; await setSave(s);
  await pg.goto(url); await pg.waitForTimeout(700);

  // ===== ③ 生産 =====
  await openFac('coop');
  ok(await pg.locator('#facJob_egg').isVisible() && await pg.locator('#facJob_chicken').isVisible(), '③ 卵と鶏肉のボタンがある');
  await pg.evaluate(() => document.querySelector('#facJob_egg').click()); await pg.waitForTimeout(250);
  s = await save();
  ok((s.buildings.coop.jobs || []).length === 1, '③ 卵の生産が始まった（Lv1は同時1件）', (s.buildings.coop.jobs || []).length);
  await pg.evaluate(() => document.querySelector('#facClose').click()); await pg.waitForTimeout(150);
  await fastForwardJob('coop', 'egg');
  await collectFirst('coop');
  ok((await storage('egg')) === 3, '③ 卵が3個できた', await storage('egg'));
  await openFac('coop');
  await pg.evaluate(() => document.querySelector('#facJob_chicken').click()); await pg.waitForTimeout(250);
  await pg.evaluate(() => document.querySelector('#facClose').click()); await pg.waitForTimeout(150);
  await fastForwardJob('coop', 'chicken');
  await collectFirst('coop');
  ok((await storage('chicken')) === 2, '③ 鶏肉が2個できた', await storage('chicken'));

  // ===== ④ レストランの2品 =====
  s = await save(); s.townExp = 2160; s.storage.rice = 1; s.storage.flour = 1; await setSave(s);   // 町Lv7（米の解放）
  await pg.goto(url); await pg.waitForTimeout(700);
  await openFac('restaurant');
  ok(await pg.locator('#facJob_oyakodon').isVisible() && await pg.locator('#facJob_karaage').isVisible(), '④ 親子丼とからあげのボタンがある');
  await pg.evaluate(() => document.querySelector('#facJob_oyakodon').click()); await pg.waitForTimeout(250);
  s = await save();
  ok((s.buildings.restaurant.jobs || []).length === 1 && s.storage.chicken === 1 && s.storage.egg === 2 && s.storage.rice === 0, '④ 親子丼の調理が始まり、材料（鶏肉・卵・米）を消費した', JSON.stringify({ c: s.storage.chicken, e: s.storage.egg, r: s.storage.rice }));
  await pg.evaluate(() => document.querySelector('#facClose').click()); await pg.waitForTimeout(150);
  await fastForwardJob('restaurant', 'oyakodon');
  await collectFirst('restaurant');
  ok((await storage('oyakodon')) === 1, '④ 親子丼ができた', await storage('oyakodon'));
  await openFac('restaurant');
  await pg.evaluate(() => document.querySelector('#facJob_karaage').click()); await pg.waitForTimeout(250);
  await pg.evaluate(() => document.querySelector('#facClose').click()); await pg.waitForTimeout(150);
  await fastForwardJob('restaurant', 'karaage');
  await collectFirst('restaurant');
  ok((await storage('karaage')) === 1, '④ からあげができた', await storage('karaage'));

  ok(errs.length === 0, 'JSエラーなし', errs[0] || '');
  console.log(fail ? '=== ext30 不合格 ' + fail + '件 ===' : '=== ext30 全て合格 ===');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
