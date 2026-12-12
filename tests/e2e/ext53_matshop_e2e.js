// Ver. 1.54「素材ショップ（ゴールドの使い道の拡張）」の通しテスト（Ver. 1.54 実装プロンプト §4）
//  ① 版（Ver. 1.54・セーブ v26 のまま）・集計ビーコンがちょうど1回・file:// では送らない（ガード）
//  ② 倉庫パネルの「素材を買う」で、ゴールドを払って素材を買うと倉庫に入る。買った木材で博物館が建つ
//  ③ 買った宝石は寄贈できない。自力で掘った宝石は寄贈でき、山の幸の束に数えられる
//  ④ 使うときは買った分から先に使う（自作の数が残る）
//  ⑤ 買った素材で注文（丸太）を納品できる
//  ⑥ ゴールド不足では買えない・町Lvが足りない素材は買えない・古いセーブは在庫を全部自作とみなす
//  ⑦ JS エラー 0
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [], beacons = [];
  async function boot(mutate) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    await ctx.addInitScript(() => { if (!sessionStorage.getItem('__w')) { sessionStorage.setItem('__w', '1'); localStorage.setItem('clockseed.seedwish', '2'); } });   // 町の地形を固定（博物館の決まった場所が空いている seed）
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    pg.on('request', r => { if (/script\.google\.com/.test(r.url())) beacons.push(r.url()); });
    await pg.goto(URL); await pg.waitForTimeout(600);
    if (mutate) {
      const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
      mutate(s);
      await ctx.addInitScript(v => { if (sessionStorage.getItem('__mut') !== '1') { sessionStorage.setItem('__mut', '1'); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(s));
      await pg.goto(URL); await pg.waitForTimeout(800);
    }
    return pg;
  }
  const save = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const carry = async (pg, fn) => { const s = await save(pg); fn(s); await pg.evaluate(v => { sessionStorage.setItem('__mut', '1'); localStorage.setItem('clockseed.save', JSON.stringify(v)); }, s); await pg.goto(URL); await pg.waitForTimeout(800); };
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const MS = pg => pg.evaluate(() => window.__clockseed.matShop.info());
  const C = await (async () => { const pg = await boot(); const c = await H(pg, 'constants'); await pg.context().close(); return c; })();
  const LV = C.TOWN_LV_EXP;
  const built = () => ({ startedAt: 0, builtAt: 1, jobs: [], lv: 1 });
  const lv6 = (gold, more) => s => { s.tutorial.done = true; s.tutorial.step = 10; s.townExp = LV[5]; s.gold = gold; for (const k of ['log', 'wood', 'stone', 'copper_ore', 'iron_ore', 'silver_ore', 'gold_ore', 'gem']) s.storage[k] = 0; if (more) more(s); };

  // ===== ① 版・セーブ・ビーコン =====
  {
    const html = fs.readFileSync('/home/user/clockseed/index.html', 'utf8');
    const pg = await boot(lv6(0));
    ok(await pg.locator('.tver').innerText() === 'Ver. 1.64', '① タイトルは Ver. 1.57');
    ok((await save(pg)).saveVersion === 26, '① セーブは v26 のまま');
    ok(html.split("var GAME_ID='clockseed';").length === 2, '① ビーコンの GAME_ID はちょうど1回');
    ok(/\(function\(\)\{try\{\nif\(location\.protocol==='file:'\|\|location\.hostname==='localhost'\|\|location\.hostname==='127\.0\.0\.1'\)return;\nvar GAME_ID='clockseed';/.test(html), '① ビーコンの先頭に file:// と localhost のガード');
    await pg.goto(URL + '&x=1'); await pg.waitForTimeout(500);
    ok(beacons.length === 0, '① file:// で読み込んでもビーコンは送られない', beacons.length);
    await pg.context().close();
  }

  // ===== ② 買うと倉庫に入り、建設に使える =====
  {
    const pg = await boot(lv6(99999));
    const m0 = await MS(pg);
    ok(JSON.stringify(m0.keys) === JSON.stringify(['log', 'wood', 'stone', 'copper_ore', 'iron_ore', 'silver_ore', 'gold_ore', 'gem']), '② 売るもの：丸太・木材・石・銅鉱石・鉄鉱石・銀鉱石・金鉱石・宝石');
    ok(m0.keys.every(k => m0.open[k]), '② 町Lv6では8品目とも買える');
    await pg.locator('#warehouse').click(); await pg.waitForTimeout(200);
    ok(await pg.locator('#matShopOpen').isVisible(), '② 倉庫パネルに「素材を買う」');
    await pg.locator('#matShopOpen').click(); await pg.waitForTimeout(200);
    ok(await pg.locator('#matShopPanel').isVisible() && await pg.locator('#matShopList .wrow').count() === 8, '② 素材ショップが開き、8品目が並ぶ');
    const p = m0.prices.wood;
    await pg.locator('#matBuy_wood_5').click(); await pg.waitForTimeout(200);
    let s = await save(pg);
    ok(s.storage.wood === 5 && s.gold === 99999 - p * 5 && s.made.wood === 0, '② 木材×5を買う：倉庫に5個・' + (p * 5) + 'G 減る・自作は0', s.storage.wood, s.gold, s.made.wood);
    ok((await pg.locator('#matRow_wood').innerText()).includes('買った分 5'), '② 行に「買った分」が出る');
    await pg.locator('#matShopClose').click();
    const pr = await pg.evaluate(() => { const H = window.__clockseed, home = H.reloc.home().museum; const e = H.reloc.enterBuild('museum'); return [e, H.reloc.place(home.tx, home.ty), H.reloc.why && H.reloc.why(home.tx, home.ty)]; });
    await pg.waitForTimeout(300);
    s = await save(pg);
    ok(!!s.buildings.museum && s.storage.wood === 0 && s.made.wood === 0 && s.gold === 99999 - p * 5 - C.BUILDINGS.museum.cost, '② 買った木材×5で博物館が建つ', s.storage.wood, s.gold, JSON.stringify(pr));
    await pg.context().close();
  }

  // ===== ③ 宝石：買った物は寄贈できない／掘った物は寄贈できて山の幸に数える =====
  {
    const pg = await boot(lv6(99999, s => { s.buildings.museum = built(); }));
    const r = await pg.evaluate(() => window.__clockseed.matShop.buy('gem', 1));
    let s = await save(pg);
    ok(r && s.storage.gem === 1 && s.made.gem === 0 && s.gold === 99999 - (await MS(pg)).prices.gem, '③ 宝石を買う（' + (r && r.gold) + 'G）', s.gold);
    const openMuseum = async () => { await H(pg, 'camSet', 409, -30, 2.2); await pg.waitForTimeout(200); const c = await H(pg, 'museumCenter'); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(400); };
    await openMuseum();
    const chip = await pg.locator('#museumBody .mchip', { hasText: '買った物は寄贈できません' }).count();
    ok(await pg.locator('#museumPanel').isVisible() && await pg.locator('#museumDonate_gem').count() === 0 && chip === 1, '③ 買った宝石しかないとき：寄贈ボタンは出ず「買った物は寄贈できません」');
    ok(await pg.evaluate(() => window.__clockseed.matShop.donate('gem')) === false && !(await save(pg)).museum.donated.gem, '③ 買った宝石は寄贈できない（関数でも拒否）');
    await pg.locator('#museumClose').click();
    // 鉱山で宝石を掘り当てる（掘り終わったマスを開けると倉庫へ）
    await carry(pg, s => { s.mine = { deepest: 1, cur: 1, day: '', digs: 0, floors: { 1: [{ r: 'gem', s: 1, at: Date.now() - 1000 }, { r: 'stairs', s: 0, at: 0 }, { r: 'empty', s: 0, at: 0 }, { r: 'empty', s: 0, at: 0 }, { r: 'empty', s: 0, at: 0 }, { r: 'empty', s: 0, at: 0 }, { r: 'empty', s: 0, at: 0 }, { r: 'empty', s: 0, at: 0 }, { r: 'empty', s: 0, at: 0 }] } }; });
    const F = (await H(pg, 'mtn')).foot; await H(pg, 'camSet', F.x, F.y - 20, 2); await pg.waitForTimeout(300);
    const mc = await H(pg, 'mineCenter'); await pg.mouse.click(mc.x, mc.y); await pg.waitForTimeout(400);
    s = await save(pg);
    ok(s.storage.gem === 2 && s.made.gem === 1, '③ 掘った宝石は自作に数える（在庫2・自作1）', s.storage.gem, s.made.gem);
    await pg.keyboard.press('Escape'); await pg.evaluate(() => { for (const e of document.querySelectorAll('.overlay')) e.style.display = 'none'; });
    await openMuseum();
    ok(await pg.locator('#museumDonate_gem').isVisible(), '③ 掘った宝石があれば寄贈ボタンが出る');
    await pg.locator('#museumDonate_gem').click(); await pg.waitForTimeout(200);
    s = await save(pg);
    const mtn = (await H(pg, 'museumInfo')).bundles.find(x => x.id === 'mountain');
    ok(s.museum.donated.gem === true && s.storage.gem === 1 && s.made.gem === 0, '③ 掘った宝石を寄贈（残りは買った1個）', s.storage.gem, s.made.gem);
    ok(mtn && mtn.got === 1, '③ 山の幸の束に数えられる（1 / 6）', mtn && mtn.got);
    await pg.context().close();
  }

  // ===== ④ 使うときは買った分から先 =====
  {
    const pg = await boot(lv6(99999, s => { s.storage.stone = 3; delete s.made; }));   // made の無いセーブ → 在庫は全部自作
    let m = await MS(pg);
    ok(m.have.stone === 3 && m.made.stone === 3, '④ made の無いセーブは在庫を全部自作とみなす（3 / 3）');
    await pg.evaluate(() => window.__clockseed.matShop.buy('stone', 2));
    m = await MS(pg); ok(m.have.stone === 5 && m.made.stone === 3, '④ 石を2個買う → 在庫5・自作3');
    await pg.locator('#warehouse').click(); await pg.waitForTimeout(200);
    const row = pg.locator('#warehouseList .wrow', { hasText: '石' }).first();
    await row.locator('button', { hasText: '1個売る' }).click(); await pg.waitForTimeout(100);
    await row.locator('button', { hasText: '1個売る' }).click(); await pg.waitForTimeout(100);
    m = await MS(pg); ok(m.have.stone === 3 && m.made.stone === 3, '④ 2個使っても自作3は残る（買った分から先に使う）', JSON.stringify([m.have.stone, m.made.stone]));
    await row.locator('button', { hasText: '1個売る' }).click(); await pg.waitForTimeout(100);
    m = await MS(pg); ok(m.have.stone === 2 && m.made.stone === 2, '④ 買った分が尽きたら自作が減る（2 / 2）');
    await pg.goto(URL); await pg.waitForTimeout(700);
    m = await MS(pg); ok(m.have.stone === 2 && m.made.stone === 2 && (await save(pg)).made.stone === 2, '④ 自作の数はセーブに残る（再読み込みしても 2 / 2）');
    await pg.context().close();
  }

  // ===== ⑤ 買った素材で注文を納品 =====
  {
    const pg = await boot(lv6(99999, s => { s.orders[0] = { crop: 'log', qty: 2 }; }));
    await pg.evaluate(() => window.__clockseed.matShop.buy('log', 2));
    const g0 = (await save(pg)).gold;
    const bc = await H(pg, 'boardCenter'); await pg.mouse.click(bc.x, bc.y); await pg.waitForTimeout(300);
    const btn = pg.locator('#orderList .orow[data-i="0"] button.act');
    ok(await btn.isEnabled(), '⑤ 買った丸太×2で丸太の注文が納品できる状態');
    await btn.click(); await pg.waitForTimeout(250);
    const s = await save(pg), got = s.gold - g0;
    ok(s.storage.log === 0 && got > 0, '⑤ 納品できた（+' + got + 'G）', s.storage.log);
    ok(got < 2 * (await MS(pg)).prices.log, '⑤ 買値の合計（' + 2 * (await MS(pg)).prices.log + 'G）より代金が少ない＝買って納めると損', got);
    await pg.context().close();
  }

  // ===== ⑥ 買えないとき =====
  {
    const pg = await boot(lv6(0));
    const m = await MS(pg);
    await pg.locator('#warehouse').click(); await pg.waitForTimeout(200); await pg.locator('#matShopOpen').click(); await pg.waitForTimeout(200);
    ok(await pg.locator('#matBuy_stone_1').isDisabled() && await pg.evaluate(() => window.__clockseed.matShop.buy('stone', 1)) === false, '⑥ ゴールド不足（0G）では買えない');
    const s = await save(pg); ok(s.gold === 0 && s.storage.stone === 0, '⑥ お金も在庫も変わらない');
    await pg.context().close();
    const pg2 = await boot(s => { s.tutorial.done = true; s.tutorial.step = 10; s.townExp = LV[2]; s.gold = 99999; });   // 町Lv3
    const m2 = await MS(pg2);
    ok(m2.open.log && m2.open.wood && !m2.open.gem && await pg2.evaluate(() => window.__clockseed.matShop.buy('gem', 1)) === false, '⑥ 町Lv3：丸太・木材は買える／鉱石・宝石は町Lv6まで買えない');
    await pg2.locator('#warehouse').click(); await pg2.waitForTimeout(200);
    ok(await pg2.locator('#matShopOpen').isVisible(), '⑥ 町Lv' + m2.lv + 'から入口が出る');
    await pg2.context().close();
    const pg3 = await boot(s => { s.tutorial.done = true; s.tutorial.step = 10; s.townExp = 0; s.gold = 99999; });   // 町Lv1
    await pg3.locator('#warehouse').click(); await pg3.waitForTimeout(200);
    ok(await pg3.locator('#matShopOpen').isHidden(), '⑥ 町Lv1では入口は出ない');
    await pg3.context().close();
  }

  ok(errs.length === 0, '⑦ JS エラー 0件', errs.slice(0, 5));
  console.log(fail ? '=== ext53 不合格 ' + fail + '件 ===' : '=== ext53 全て合格 ===');
  await b.close(); process.exit(fail ? 1 : 0);
})();
