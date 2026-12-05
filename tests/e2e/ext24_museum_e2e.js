// 拡張24「博物館（町の図鑑・バンドル）」の通しテスト
//  ① Ver. 1.41／カタログ89品目（作物27・加工品45・素材6・魚11）
//  ② Lv5では開かず、Lv6で開く
//  ③ 寄贈で在庫−1・登録され、川の幸バンドルで500G
//  ④ 畑の恵みでカケラ20、加工の匠でチケット1枚
//  ⑤ 特産品バンドルで限定飾り「博物館のトロフィー」（魅力+6）
//  ⑥ 変種バンドルで限定レシピ「フルコース」が解放され、作って受け取れる
//  ⑦ ヌシ（金のコイ）は釣った記録で自動登録
//  ⑧ museum の無い古いセーブでも起動する
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const url = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
  const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
  const save = () => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const setSave = sv => pg.evaluate(v => localStorage.setItem('clockseed.save', v), JSON.stringify(sv));
  const info = () => pg.evaluate(() => window.__clockseed.museumInfo());
  const openMuseum = async () => {
    await pg.evaluate(() => window.__clockseed.camSet(409, -30, 2.2)); await pg.waitForTimeout(200);
    const c = await pg.evaluate(() => window.__clockseed.museumCenter());
    await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(400);
  };
  const donate = async k => { await pg.locator('#museumDonate_' + k).click(); await pg.waitForTimeout(150); };

  await pg.goto(url); await pg.waitForTimeout(400);
  let s = await save();
  s.tutorial.done = true; s.tutorial.step = 10; s.gold = 9000; s.townExp = 600;   // Lv5
  s.storage = Object.assign({}, s.storage, { wheat: 2, carrot: 1, potato: 1, tomato: 1, corn: 1, funa: 1, koi: 1, ayu: 1, namazu: 1, unagi: 1, flour: 1, bread: 1, cheese: 1, sjam: 1, pizza: 1, jamset: 1, breadset: 1, lunchset: 1, cakeset: 1 });
  for (let i = 1; i <= 8; i++) s.storage['v_sd0' + i] = 1;
  s.drill.shards = 0; s.drill.tickets = 0;
  await setSave(s);
  await pg.goto(url); await pg.waitForTimeout(600);

  ok(await pg.locator('.tver').innerText() === 'Ver. 1.46', '① タイトルは Ver. 1.41');
  const inf0 = await info();
  ok(inf0.total === 95 && inf0.cats.join() === '27,50,7,11', '① カタログは95品目（作物27・加工品50・素材7・魚11）', JSON.stringify(inf0.cats));
  ok(inf0.bundles.length === 6 && inf0.donated === 0 && !inf0.recipeOpen, '① バンドル6つ・登録0・フルコース未解放');

  // ===== ② Lv5では開かない =====
  await openMuseum();
  ok(await pg.locator('#museumPanel').isHidden(), '② Lv5では博物館は開かない');
  s = await save(); s.townExp = 1100; s.buildings.museum = { startedAt: 0, builtAt: 1, jobs: [], lv: 1 }; await setSave(s);   // Lv6・拡張42：博物館は建設式なので建てた状態にする
  await pg.goto(url); await pg.waitForTimeout(600);
  await openMuseum();
  ok(await pg.locator('#museumPanel').isVisible(), '② Lv6で博物館が開く');

  // ===== ③ 寄贈と川の幸 =====
  await donate('wheat');
  s = await save();
  ok(s.storage.wheat === 1 && s.museum.donated.wheat === true, '③ 寄贈で小麦の在庫−1・登録済み');
  ok((await info()).donated === 1, '③ 登録数1');
  for (const k of ['funa', 'koi', 'ayu', 'namazu', 'unagi']) await donate(k);
  ok(await pg.locator('#museumClaim_river').isVisible(), '③ 川の幸がそろって受け取りボタンが出る');
  const g0 = (await save()).gold;
  await pg.locator('#museumClaim_river').click(); await pg.waitForTimeout(200);
  s = await save();
  ok(s.gold === g0 + 500 && s.museum.bundles.river === true, '③ 川の幸で +500G・受け取り済み', s.gold - g0);

  // ===== ④ 畑の恵み（カケラ）・加工の匠（チケット） =====
  for (const k of ['carrot', 'potato', 'tomato', 'corn']) await donate(k);
  await pg.locator('#museumClaim_field').click(); await pg.waitForTimeout(200);
  s = await save();
  ok(s.drill.shards === 20 && s.museum.bundles.field === true, '④ 畑の恵みでカケラ20', s.drill.shards);
  for (const k of ['flour', 'bread', 'cheese', 'sjam', 'pizza']) await donate(k);
  await pg.locator('#museumClaim_craft').click(); await pg.waitForTimeout(200);
  s = await save();
  ok(s.drill.tickets === 1 && s.museum.bundles.craft === true, '④ 加工の匠で即完了チケット1枚', s.drill.tickets);

  // ===== ⑤ 特産品 → トロフィー =====
  const charm0 = await pg.evaluate(() => window.__clockseed.decorInfo().charm);
  for (const k of ['jamset', 'breadset', 'lunchset', 'cakeset']) await donate(k);
  await pg.locator('#museumClaim_specialty').click(); await pg.waitForTimeout(300);
  s = await save();
  ok(s.gacha.items.trophy === 1 && s.museum.bundles.specialty === true, '⑤ 特産品でトロフィーを所持');
  const charm1 = await pg.evaluate(() => window.__clockseed.decorInfo().charm);
  ok(charm1 === charm0 + 6, '⑤ 町の魅力が +6', charm0, '→', charm1);

  // ===== ⑥ 変種 → フルコース =====
  for (let i = 1; i <= 8; i++) await donate('v_sd0' + i);
  ok((await info()).bundles.find(x => x.id === 'variants').done, '⑥ 変種8種でバンドル完成');
  // 解放前：レストランのパネルに「博物館のバンドルで解放」が出て、開始ボタンは無い
  s = await save();
  s.buildings.restaurant = { startedAt: 1000, builtAt: 2000, lv: 1, jobs: [] };
  s.storage.lunchset = 1; s.storage.cakeset = 1;
  await setSave(s);
  await pg.goto(url); await pg.waitForTimeout(600);   // 仕込んだ建物を読み直す
  await pg.evaluate(() => window.__clockseed.camSet(368, 144, 2)); await pg.waitForTimeout(200);
  const rp2 = await pg.evaluate(() => window.__clockseed.reloc.facScreen('restaurant'));
  await pg.mouse.click(rp2.x, rp2.y); await pg.waitForTimeout(400);
  ok(await pg.locator('#facPanel').isVisible(), '⑥ レストランのパネルが開く');
  ok((await pg.locator('#facBody').innerText()).includes('博物館のバンドルで解放'), '⑥ 解放前はフルコースが博物館ロック表示');
  ok(await pg.locator('#facJob_fullcourse').count() === 0, '⑥ 解放前は開始ボタンが無い');
  await pg.evaluate(() => { document.querySelector('#facPanel').style.display = 'none'; });
  await openMuseum();
  await pg.locator('#museumClaim_variants').click(); await pg.waitForTimeout(200);
  ok((await info()).recipeOpen, '⑥ バンドル受け取りでフルコース解放');
  await pg.locator('#museumClose').click(); await pg.waitForTimeout(200);
  await pg.evaluate(() => window.__clockseed.camSet(368, 144, 2)); await pg.waitForTimeout(200);
  const rp3 = await pg.evaluate(() => window.__clockseed.reloc.facScreen('restaurant'));
  await pg.mouse.click(rp3.x, rp3.y); await pg.waitForTimeout(400);
  ok(await pg.locator('#facJob_fullcourse').count() === 1, '⑥ 解放後は開始ボタンが出る');
  await pg.locator('#facJob_fullcourse').click(); await pg.waitForTimeout(300);
  s = await save();
  ok(s.buildings.restaurant.jobs.length === 1 && s.buildings.restaurant.jobs[0].recipe === 'fullcourse', '⑥ フルコースの加工が始まる');
  s.buildings.restaurant.jobs[0].readyAt = Date.now() - 1000;
  await setSave(s); await pg.goto(url); await pg.waitForTimeout(600);
  await pg.evaluate(() => window.__clockseed.camSet(368, 144, 2)); await pg.waitForTimeout(200);
  const rp5 = await pg.evaluate(() => window.__clockseed.reloc.facScreen('restaurant'));
  await pg.mouse.click(rp5.x, rp5.y); await pg.waitForTimeout(400);
  await pg.locator('#facCollect_0').click(); await pg.waitForTimeout(300);
  s = await save();
  ok((s.storage.fullcourse || 0) === 1, '⑥ フルコースを受け取って在庫に1つ', s.storage.fullcourse);

  // ===== ⑦ ヌシは自動登録 =====
  const d0 = (await info()).donated;
  s = await save(); s.fish.nushi = { goldkoi: { first: '2026-12-01', count: 1 } }; await setSave(s);
  await pg.goto(url); await pg.waitForTimeout(600);
  ok((await info()).donated === d0 + 1, '⑦ 金のコイの記録で自動登録（+1）', d0, '→', (await info()).donated);

  // ===== ⑧ museum の無いセーブ =====
  s = await save(); delete s.museum; await setSave(s);
  await pg.goto(url); await pg.waitForTimeout(600);
  const inf8 = await info();
  ok(inf8 && inf8.total === 95 && inf8.donated === 1, '⑧ museum 無しのセーブでも起動し、ヌシだけ登録済みになる', JSON.stringify(inf8 && inf8.donated));

  ok(errs.length === 0, 'JSエラーなし', errs.join(';'));
  console.log(fail === 0 ? '=== 全て合格 ===' : '=== 不合格 ' + fail + ' 件 ===');
  await b.close(); process.exit(fail ? 1 : 0);
})();
