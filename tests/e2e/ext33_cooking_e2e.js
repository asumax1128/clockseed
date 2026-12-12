// Ver. 1.41「料理」の通しテスト
//  ① データ（レシピ45・野菜スープ/オムレツ・博物館89品目・食べられる料理の一覧）
//  ② 食べる（バフ加算・特上品も可・上限9・全バフ満タンは 'full'）
//  ③ 倉庫パネルの「食べる」ボタンとバフ表示（パネル内＋上部バンド）
//  ④ 収穫バフ（+1個・消費）
//  ⑤ 加工バフ（開始した加工の時間 −25%・消費）
//  ⑥ 釣りバフ（レア魚の重み・強い方から消費）
//  ⑦ ガチャバフ（SR以上率50%の抽選・天井確定では消費しない）
//  ⑧ 注文バフ（フルコース：納品の町経験値 +30%・消費）
//  ⑨ キッチンで実際に作る（野菜スープ→オムレツ）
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
  const buffs = async () => (await save()).buffs;
  const openFac = async k => { for (let i = 0; i < 6 && await pg.locator('#zoomOut').isEnabled(); i++) { await pg.locator('#zoomOut').click(); await pg.waitForTimeout(80); } await pg.waitForTimeout(400); const c = await H('facCenter', k); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(350); };

  await pg.goto(url); await pg.waitForTimeout(500);
  const s0 = await save();
  s0.tutorial.done = true; s0.tutorial.step = 10; s0.gold = 5000; s0.townExp = 870; s0.seed = 2;   // 町Lv5／拡張43：横向きの川に固定（釣り場の位置が安定する）
  await setSave(s0);
  await pg.goto(url); await pg.waitForTimeout(600);

  // ===== ① データ =====
  ok(await pg.locator('.tver').innerText() === 'Ver. 1.63', '① タイトルは Ver. 1.41');
  const C = await H('constants');
  ok(Object.keys(C.RECIPES).filter(k => !C.RECIPES[k].home).length === 50 && Object.keys(C.RECIPES).length === 54, '① レシピは50品（拡張43で+5）＋家庭のレシピ4品（Ver. 1.50）', Object.keys(C.RECIPES).length);
  ok(C.RECIPES.soup.building === 'kitchen' && C.RECIPES.soup.unlockLv === 3 && C.RECIPES.soup.ms === 600000 && C.RECIPES.soup.product.price === 180 && JSON.stringify(C.RECIPES.soup.inputs) === JSON.stringify({ carrot: 1, tomato: 1, potato: 1 }), '① 野菜スープ：キッチンLv3・にんじん+トマト+じゃがいも・10分・180G');
  ok(C.RECIPES.omelette.building === 'kitchen' && C.RECIPES.omelette.unlockLv === 5 && C.RECIPES.omelette.ms === 600000 && C.RECIPES.omelette.product.price === 200 && JSON.stringify(C.RECIPES.omelette.inputs) === JSON.stringify({ egg: 1, milk: 1 }), '① オムレツ：キッチンLv5・卵+牛乳・10分・200G');
  const mi = await H('museumInfo');
  ok(mi.total === 95 && mi.cats.join() === '27,50,7,11', '① 博物館カタログは95品目（加工品50）', JSON.stringify(mi.cats));
  const eat = async k => !!(await pg.evaluate(kk => window.__clockseed.meal.eatable(kk), k));
  for (const k of ['soup', 'omelette', 'shioyaki', 'kanroni', 'meuniere', 'gcake', 'fullcourse', 'pr_soup']) ok(await eat(k), '① 食べられる：' + k);
  ok(!(await eat('wheat')) && !(await eat('flour')), '① 小麦・小麦粉は食べられない');

  // ===== ② 食べる（フック経由） =====
  let s = await save();
  s.storage.soup = 3; s.storage.pr_soup = 1; s.storage.fullcourse = 1; s.storage.wheat = 5;
  await setSave(s); await pg.goto(url); await pg.waitForTimeout(500);
  const eatVia = k => pg.evaluate(kk => window.__clockseed.meal.eat(kk), k);
  let r = await eatVia('soup');
  ok(r && r.buff === 'harvest' && (await buffs()).harvest === 3 && (await storage('soup')) === 2, '② 野菜スープを食べると収穫バフ+3回', JSON.stringify(await buffs()));
  r = await eatVia('pr_soup');
  ok(r && (await buffs()).harvest === 6 && (await storage('pr_soup')) === 0, '② 特上スープも食べられる（+3回）');
  ok((await eatVia('wheat')) === null && (await storage('wheat')) === 5, '② 小麦は食べられない（消費もしない）');
  s = await save(); s.buffs.harvest = 8; s.storage.soup = 1; await setSave(s); await pg.goto(url); await pg.waitForTimeout(400);
  r = await eatVia('soup');
  ok(r && (await buffs()).harvest === 9, '② バフは上限9で止まる');
  s = await save(); for (const t of ['harvest', 'proc', 'fish', 'fish2', 'gacha', 'order']) s.buffs[t] = 9; s.storage.fullcourse = 1; await setSave(s); await pg.goto(url); await pg.waitForTimeout(400);
  r = await eatVia('fullcourse');
  ok(r === 'full' && (await storage('fullcourse')) === 1, '② 全バフ満タンなら食べずに full');
  s = await save(); for (const t of ['harvest', 'proc', 'fish', 'fish2', 'gacha', 'order']) s.buffs[t] = 0; await setSave(s); await pg.goto(url); await pg.waitForTimeout(400);
  r = await eatVia('fullcourse');
  const bf = await buffs();
  ok(r && r.buff === 'all' && bf.harvest === 3 && bf.proc === 3 && bf.fish === 3 && bf.fish2 === 3 && bf.gacha === 3 && bf.order === 3 && (await storage('fullcourse')) === 0, '② フルコースで全バフ+3回', JSON.stringify(bf));

  // ===== ③ 倉庫UI =====
  s = await save(); for (const t of ['harvest', 'proc', 'fish', 'fish2', 'gacha', 'order']) s.buffs[t] = 0; s.storage.soup = 1; s.storage.omelette = 1; await setSave(s); await pg.goto(url); await pg.waitForTimeout(500);
  await pg.locator('#warehouse').click(); await pg.waitForTimeout(350);
  ok(await pg.locator('#warehousePanel').isVisible(), '③ 倉庫パネルが開く');
  ok(await pg.locator('.eatBtn[data-key="soup"]').count() === 1 && await pg.locator('.eatBtn[data-key="omelette"]').count() === 1, '③ 料理に「食べる」ボタンがある');
  ok(await pg.locator('#mealBuffRow').count() === 0, '③ バフが無ければバフ行は出ない');
  await pg.locator('.eatBtn[data-key="soup"]').click(); await pg.waitForTimeout(300);
  ok((await buffs()).harvest === 3 && await pg.locator('#mealBuffRow').count() === 1, '③ 食べてバフ行が出る');
  ok(await pg.locator('#buffLine').isVisible() && (await pg.locator('#buffLine').innerText()).includes('収穫+1'), '③ 上部バンドにもバフ表示', await pg.locator('#buffLine').innerText());
  await pg.locator('#warehouseClose').click(); await pg.waitForTimeout(200);

  // ===== ④ 収穫バフ =====
  s = await save(); s.plots[0] = { crop: 'wheat', plantedAt: 0, readyAt: 1 }; s.storage.wheat = 0; await setSave(s); await pg.goto(url); await pg.waitForTimeout(600);
  const pc = await H('plotCenter', 0); await pg.mouse.click(pc.x, pc.y); await pg.waitForTimeout(400);
  ok((await storage('wheat')) === 4 && (await buffs()).harvest === 2, '④ スープのバフで収穫3+1=4個・バフ消費', (await storage('wheat')), JSON.stringify(await buffs()));

  // ===== ⑤ 加工バフ =====
  s = await save(); s.buffs.harvest = 0; s.buffs.proc = 1; s.storage.wheat = 5;
  s.buildings.mill = { startedAt: 1000, builtAt: 1000, jobs: [], lv: 1 };
  await setSave(s); await pg.goto(url); await pg.waitForTimeout(600);
  const msFull = await pg.evaluate(() => window.__clockseed.jobMs('mill', 'flour'));
  await openFac('mill');
  ok(await pg.locator('#facJob_flour').isVisible(), '⑤ 小麦粉のボタンがある');
  await pg.evaluate(() => document.querySelector('#facJob_flour').click()); await pg.waitForTimeout(300);
  s = await save(); const job = (s.buildings.mill.jobs || [])[0];
  ok(job && (job.readyAt - job.startedAt) === Math.ceil(msFull * 0.75) && (await buffs()).proc === 0, '⑤ 加工時間が−25%になりバフ消費', job ? (job.readyAt - job.startedAt) + '/' + msFull : 'no job');
  await pg.evaluate(() => document.querySelector('#facClose').click()); await pg.waitForTimeout(150);

  // ===== ⑥ 釣りバフ =====
  s = await save(); s.dev = { season: '夏', band: '夜', weather: '晴れ' }; await setSave(s); await pg.goto(url); await pg.waitForTimeout(500);
  const roll = mult => pg.evaluate(([i, m]) => { const out = {}; for (let n = 0; n < 1500; n++) { const k = window.__clockseed.fishRoll(i, m); out[k] = (out[k] || 0) + 1; } return out; }, [0, mult]);
  const base = await roll(1), boosted = await roll(1.5);
  ok((base.unagi || 0) > 50 && (boosted.unagi || 0) > (base.unagi || 0) + 30, '⑥ レア魚（ウナギ）の重みが上がる', JSON.stringify({ base: base.unagi, boosted: boosted.unagi }));
  s = await save(); s.buffs.fish = 1; s.buffs.fish2 = 1; s.fish = { spots: [null, null, null], nushi: {} }; await setSave(s); await pg.goto(url); await pg.waitForTimeout(500);
  await pg.evaluate(() => window.__clockseed.camSet(264, 300, 2)); await pg.waitForTimeout(300);
  const fc = await H('fishCenter'); await pg.mouse.click(fc.x, fc.y); await pg.waitForTimeout(400);
  ok(await pg.locator('#fishPanel').isVisible(), '⑥ 釣りパネルが開く');
  await pg.locator('#fishSet_0').click(); await pg.waitForTimeout(250);
  s = await save();
  ok(s.buffs.fish2 === 0 && s.buffs.fish === 1 && !!s.fish.spots[0], '⑥ 仕掛けると強い方（ムニエル分）から消費', JSON.stringify(s.buffs));
  s.fish.spots[0] = null; await setSave(s); await pg.goto(url); await pg.waitForTimeout(500);
  await pg.evaluate(() => window.__clockseed.camSet(264, 300, 2)); await pg.waitForTimeout(300);
  const fc2 = await H('fishCenter'); await pg.mouse.click(fc2.x, fc2.y); await pg.waitForTimeout(400);
  await pg.locator('#fishSet_0').click(); await pg.waitForTimeout(250);
  s = await save();
  ok(s.buffs.fish === 0 && !!s.fish.spots[0], '⑥ 次は弱い方を消費');
  await pg.evaluate(() => { const el = document.querySelector('#fishClose'); if (el) el.click(); }); await pg.waitForTimeout(150);

  // ===== ⑦ ガチャバフ =====
  const srShare = await pg.evaluate(() => { const GA = window.ClockseedGacha; let a = 123456789; const rng = () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; }; let sr = 0; for (let i = 0; i < 4000; i++) { const r = GA.drawRarity(rng, null, GA.BOOST_RATES); if (r === 'SR' || r === 'UR') sr++; } return sr / 4000; });
  ok(srShare > 0.44 && srShare < 0.56, '⑦ BOOST_RATES のSR以上率は約50%', srShare);
  s = await save(); s.drill.shards = 100; s.gacha.firstUsed = true; s.gacha.pity = { r: 0, sr: 0, ur: 0 }; s.buffs.gacha = 1; await setSave(s); await pg.goto(url); await pg.waitForTimeout(600);
  await pg.locator('#gachaHud').click(); await pg.waitForTimeout(400);
  await pg.evaluate(() => { [...document.querySelectorAll('#gachaBody .gbtns button')].find(x => x.textContent.includes('1回引く')).click(); });
  for (let i = 0; i < 40; i++) { await pg.waitForTimeout(400); const inf = await pg.evaluate(() => window.__clockseed.gachaFx()); if (!inf.active && await pg.evaluate(() => !!document.querySelector('#gachaBody .gcard'))) break; }
  ok((await buffs()).gacha === 0, '⑦ 通常の引きでバフを1回消費', JSON.stringify(await buffs()));
  s = await save(); s.gacha.pity = { r: 0, sr: 24, ur: 0 }; s.buffs.gacha = 1; await setSave(s); await pg.goto(url); await pg.waitForTimeout(600);
  await pg.locator('#gachaHud').click(); await pg.waitForTimeout(400);
  await pg.evaluate(() => { [...document.querySelectorAll('#gachaBody .gbtns button')].find(x => x.textContent.includes('1回引く')).click(); });
  for (let i = 0; i < 40; i++) { await pg.waitForTimeout(400); const inf = await pg.evaluate(() => window.__clockseed.gachaFx()); if (!inf.active && await pg.evaluate(() => !!document.querySelector('#gachaBody .gcard'))) break; }
  const lg = await H('lastGacha');
  ok((await buffs()).gacha === 1 && lg[0] && (lg[0].rarity === 'SR' || lg[0].rarity === 'UR'), '⑦ 天井確定の引きではバフを消費しない', JSON.stringify(lg[0] || {}));

  // ===== ⑧ 注文バフ =====
  // 注文はロード時に範囲外だと振り直されるので、今ある正規の1件目をそのまま使う（必要数を倉庫に用意する）
  s = await save(); s.buffs.order = 1; s.buffs.gacha = 0; s.townExp = 870; s.gacha.items = {};   // 魅力を0に戻して経験値を決定的にする
  const o0 = s.orders[0]; s.storage[o0.crop] = o0.qty;
  await setSave(s); await pg.goto(url); await pg.waitForTimeout(600);
  const bc = await H('boardCenter'); await pg.mouse.click(bc.x, bc.y); await pg.waitForTimeout(400);
  ok(await pg.locator('#ordersPanel').isVisible(), '⑧ 注文パネルが開く');
  const shownExp = await pg.evaluate(() => { const m = document.querySelector('#orderList').innerText.match(/町経験値 \+(\d+)/); return m ? +m[1] : 0; });
  ok(shownExp > 0, '⑧ 注文の町経験値表示を読めた', shownExp);
  await pg.evaluate(() => { const bs = [...document.querySelectorAll('#orderList button')].filter(x => x.textContent.includes('納品') && !x.disabled); bs[0].click(); });
  await pg.waitForTimeout(350);
  s = await save();
  ok(s.townExp === 870 + Math.ceil(shownExp * 1.3) && s.buffs.order === 0, '⑧ 納品の町経験値が+30%（切り上げ）・バフ消費', s.townExp + ' (表示+' + shownExp + ')');
  await pg.evaluate(() => { const el = document.querySelector('#ordersClose'); if (el) el.click(); }); await pg.waitForTimeout(150);

  // ===== ⑨ 実際に作る =====
  s = await save(); s.storage.carrot = 2; s.storage.tomato = 2; s.storage.potato = 2; s.storage.egg = 2; s.storage.milk = 2;
  if (!s.buildings.kitchen) s.buildings.kitchen = { startedAt: 1000, builtAt: 1000, jobs: [], lv: 1 }; else s.buildings.kitchen.jobs = [];
  await setSave(s); await pg.goto(url); await pg.waitForTimeout(600);
  await openFac('kitchen');
  ok(await pg.locator('#facJob_soup').isVisible() && await pg.locator('#facJob_omelette').isVisible(), '⑨ 野菜スープとオムレツのボタンがある');
  await pg.evaluate(() => document.querySelector('#facJob_soup').click()); await pg.waitForTimeout(300);
  s = await save();
  ok((s.buildings.kitchen.jobs || []).length === 1 && (await storage('carrot')) === 1, '⑨ 野菜スープの生産開始・材料消費');
  s.buildings.kitchen.jobs[0].readyAt = 1; s.buildings.kitchen.jobs[0].startedAt = 0; await setSave(s); await pg.goto(url); await pg.waitForTimeout(600);
  await openFac('kitchen');
  await pg.evaluate(() => document.querySelector('#facCollect_0').click()); await pg.waitForTimeout(300);
  ok((await storage('soup')) >= 1, '⑨ 野菜スープを受け取った', await storage('soup'));
  await pg.evaluate(() => document.querySelector('#facJob_omelette').click()); await pg.waitForTimeout(300);
  s = await save();
  ok((s.buildings.kitchen.jobs || []).some(j => j.recipe === 'omelette') && (await storage('egg')) === 1 && (await storage('milk')) === 1, '⑨ オムレツの生産開始・卵と牛乳を消費');
  await pg.evaluate(() => document.querySelector('#facClose').click()); await pg.waitForTimeout(150);

  ok(errs.length === 0, 'JSエラーなし', errs.slice(0, 3).join(' | '));
  console.log(fail === 0 ? '=== ext33 全て合格 ===' : '=== ext33 不合格 ' + fail + ' 件 ===');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
