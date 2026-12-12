// 拡張42「地形seed化の土台」の通しテスト
//  ① Ver. 1.41／新しい町はセーブv24（seed・terrainV=1）
//  ② seed が同じなら地形（川・家の位置・森の濃さ）は再現し、違えば変わる
//  ③ 川（Ver1.44）：畑の列（x 2〜26）は行21±1、全体は行18〜24で蛇行。釣り看板は北岸に追従
//  ④ 家は24軒。施設・畑の定位置・博物館の敷地と重ならない。Lv15で24軒すべて見える
//  ⑤ 森：seed の町は木が20本以上（legacy は9本・位置も従来通り）
//  ⑥ 旧セーブ（v22・Lv8）は seed 20261127 の新しい地形（terrainV=3）で移行し、博物館は建っているものとして引き継ぐ
//  ⑦ 博物館は建設式：未建設では開かず、建設すると開く。建設は「建設」パネルの行から
//  ⑧ タイトルの seed 入力で、その seed の町が始まる。既存の町はタイトルに seed が出る
//  ⑨ JS エラー 0
const { chromium } = require('playwright');
const UI164 = (pg, id) => pg.evaluate(id => { const e = document.getElementById(id); if (!e || e.offsetParent) return; const bar = e.closest('#editBar'), menu = e.closest('#menuPanel'); if (bar && bar.style.display !== 'flex') document.getElementById('editHud').click(); if (menu && menu.style.display !== 'flex') document.getElementById('menuHud').click(); }, id);   // Ver. 1.64：建設・道・橋・柵・引越しは「つくる」の中、図鑑・交換掲示板は「メニュー」の中。押す前に入れ物を開く
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  async function boot(wish, mutate) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    if (wish) await ctx.addInitScript(w => { localStorage.setItem('clockseed.seedwish', w); }, wish);
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(URL); await pg.waitForTimeout(650);
    if (mutate) {
      const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
      mutate(s);
      await ctx.addInitScript(v => { if (sessionStorage.getItem('__mut') !== '1') { sessionStorage.setItem('__mut', '1'); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(s));   // 離脱時の自動保存に上書きされないよう、次の読み込みの最初に入れる
      await pg.goto(URL); await pg.waitForTimeout(650);
    }
    return pg;
  }
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const terrainOf = pg => pg.evaluate(() => {
    const t = window.__clockseed.terrain(), rows = [];
    for (let x = -34; x <= 42; x++) rows.push(t.riverRowAt(x));
    return { seed: t.seed, terrainV: t.terrainV, forestF: t.forestF, rows, housePos: t.housePos, fishTop: t.fishTop };
  });

  // ===== ① 新しい町は v23 =====
  {
    const pg = await boot('2');
    ok(await pg.locator('.tver').innerText() === 'Ver. 1.64', '① タイトルは Ver. 1.41');
    const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
    ok(s.saveVersion === 26 && s.seed === 2 && s.terrainV === 3, '① セーブv25・seed=2・terrainV=3（Ver. 1.47：全面地形）', s.saveVersion, s.seed, s.terrainV);
    await pg.context().close();
  }

  // ===== ② 再現性 =====
  let tA, tB, tC;
  { const pg = await boot('2'); tA = await terrainOf(pg); await pg.context().close(); }
  { const pg = await boot('2'); tB = await terrainOf(pg); await pg.context().close(); }
  { const pg = await boot('777'); tC = await terrainOf(pg); await pg.context().close(); }
  ok(JSON.stringify(tA.rows) === JSON.stringify(tB.rows) && JSON.stringify(tA.housePos) === JSON.stringify(tB.housePos) && tA.forestF === tB.forestF, '② 同じ seed は地形が再現する');
  ok(JSON.stringify(tA.housePos) !== JSON.stringify(tC.housePos) || JSON.stringify(tA.rows) !== JSON.stringify(tC.rows), '② 違う seed は地形が変わる');

  // ===== ③ 川 =====
  {
    ok(tA.rows.slice(2 + 34, 26 + 34 + 1).every(r => r >= 20 && r <= 22), '③ 畑の列（x 2〜26）の川は行21±1（Ver1.44）', tA.rows.slice(36, 61).join(''));
    ok(tA.rows.every(r => r >= 18 && r <= 24), '③ 川は行18〜24の範囲（Ver1.44：基準21±3）');
    ok(new Set(tA.rows).size >= 2, '③ どこかで蛇行する（seed 2）', [...new Set(tA.rows)].join(','));
    ok(JSON.stringify(tA.fishTop) === JSON.stringify([5, 14, 23].map(x => tA.rows[x + 34] * 16)), '③ 釣り看板は川の北岸に追従する', JSON.stringify(tA.fishTop));
    const pg = await boot('2', s => { s.townExp = 2770; s.tutorial.done = true; });
    const mi = await H(pg, 'mapInfo');
    ok(mi.riverPlots.length >= 1 && mi.riverPlots.every(i => i >= 14 && i <= 23), '③ 川沿いの畑は南の列の畑（川が±1動くぶん数は変わりうる）', JSON.stringify(mi.riverPlots));
    await pg.context().close();
  }

  // ===== ④ 家24軒・重なりなし =====
  {
    const pg = await boot('2', s => { s.townExp = 6060; s.tutorial.done = true; });
    const mi = await H(pg, 'mapInfo');
    const cut = (await H(pg, 'terrain')).houseCut;   // Ver. 1.47：地形で置けない家は減らす（seed 2 は東の岩山で d3・d5 の各1軒）
    ok(mi.houses === 24 - cut.length, '④ Lv15で家は24軒 − 地形で減らした' + cut.length + '軒（' + cut.join('・') + '）', mi.houses);
    const chk = await pg.evaluate(() => {
      const Hk = window.__clockseed, tiles = Hk.reloc.tiles(), houses = Hk.reloc.houses();
      const bad = [];
      for (const h of houses) for (const k of Object.keys(tiles)) { const f = tiles[k]; if (h.tx < f.tx + 2 && f.tx < h.tx + 2 && h.ty < f.ty + 2 && f.ty < h.ty + 2) bad.push(h.id + '×' + k); }
      for (let i = 0; i < houses.length; i++) for (let j = i + 1; j < houses.length; j++) { const a = houses[i], c = houses[j]; if (a.tx < c.tx + 2 && c.tx < a.tx + 2 && a.ty < c.ty + 2 && c.ty < a.ty + 2) bad.push(a.id + '×' + c.id); }
      return bad;
    });
    ok(chk.length === 0, '④ 家が施設・他の家と重ならない', chk.slice(0, 3).join(','));
    await pg.context().close();
  }

  // ===== ⑤ 森 =====
  {
    const pg = await boot('2');
    const trees = await pg.evaluate(() => window.__clockseed.reloc.trees());
    ok(trees.length >= 20, '⑤ seed の町は木が20本以上', trees.length);
    await pg.context().close();
  }

  // ===== ⑥ 旧セーブ移行 =====
  {
    const pg = await boot(null, s => { s.saveVersion = 22; delete s.seed; delete s.terrainV; s.townExp = 2770; s.tutorial.done = true; s.buildings.museum = null; });
    const t = await terrainOf(pg);
    ok(t.seed === 20261127 && t.terrainV === 3, '⑥ 旧セーブは seed=20261127 の新しい地形で作り直す（Ver. 1.47：terrainV=3）', t.seed, t.terrainV);
    const s2 = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
    ok(s2.saveVersion === 26 && s2.buildings.museum && s2.buildings.museum.builtAt === 1, '⑥ 移行で v25 になり、博物館は建設済みで引き継ぐ');
    const trees = await pg.evaluate(() => window.__clockseed.reloc.trees());
    ok(trees.length >= 20, '⑥ 木も新しい地形の森（Ver. 1.47：従来の9本の配置は廃止）', trees.length);
    const mi = await H(pg, 'mapInfo');
    ok(mi.houses === 10, '⑥ Lv8の家は10軒（今まで通り）', mi.houses);
    await pg.context().close();
  }

  // ===== ⑦ 博物館は建設式 =====
  {
    const pg = await boot('2', s => { s.townExp = 1550; s.tutorial.done = true; s.gold = 9000; s.storage.wood = 10; });   // 拡張43：博物館は木材×5も要る
    const openMuseum = async () => {
      await pg.evaluate(() => window.__clockseed.camSet(400, -30, 2.2)); await pg.waitForTimeout(200);
      const c = await pg.evaluate(() => window.__clockseed.museumCenter());
      await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(400);
    };
    await openMuseum();
    ok(await pg.locator('#museumPanel').isHidden(), '⑦ 未建設では博物館は開かない');
    if (await pg.locator('#facPanel').isVisible()) { await pg.locator('#facClose').click(); await pg.waitForTimeout(200); }   // 未建設タップは施設パネル（建設案内）が開くので閉じる
    // 建設パネルから建てる
    await UI164(pg,'buildHud').then(()=>pg.locator('#buildHud').click()); await pg.waitForTimeout(300);
    ok(await pg.locator('#brow_museum').count() === 1, '⑦ 建設パネルに博物館の行がある');
    await pg.locator('#brow_museum .act').first().click(); await pg.waitForTimeout(300);   // 場所を選ぶ
    const tile = await pg.evaluate(() => window.__clockseed.reloc.tile('museum'));
    // 定位置の近くで置けるマスを探す（プレイヤーと同じく、置けないマスは避ける）
    const spot = await pg.evaluate(([hx, hy]) => {
      for (let r = 0; r <= 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (window.__clockseed.reloc.why('fac', 'museum', hx + dx, hy + dy) === '') return [hx + dx, hy + dy];
      }
      return null;
    }, [tile.tx, tile.ty]);
    ok(!!spot, '⑦ 博物館の定位置の近くに置けるマスがある', JSON.stringify(spot));
    await pg.evaluate(([x, y]) => window.__clockseed.reloc.place(x, y), spot);
    await pg.waitForTimeout(300);
    let s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
    ok(!!(s.buildings.museum && s.buildings.museum.startedAt), '⑦ 博物館の建設が始まる');
    s.buildings.museum.builtAt = 1; s.buildings.museum.startedAt = 0;
    await pg.context().addInitScript(v => { if (sessionStorage.getItem('__mut2') !== '1') { sessionStorage.setItem('__mut2', '1'); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(s));
    await pg.goto(URL); await pg.waitForTimeout(650);
    await openMuseum();
    ok(await pg.locator('#museumPanel').isVisible(), '⑦ 建設すると博物館が開く');
    await pg.context().close();
  }

  // ===== ⑧ タイトルの seed 入力 =====
  {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message));
    await pg.goto('file:///home/user/clockseed/index.html?debug=1');   // タイトルあり
    await pg.waitForTimeout(700);
    await pg.locator('#titleSeed').fill('777');
    await pg.locator('#titleNew').click();
    await pg.waitForTimeout(1200);
    const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
    ok(s.seed === 777 && s.terrainV === 3, '⑧ 入力した seed の町が始まる', s.seed);
    await ctx.close();
    // 既存の町：タイトルに seed が出る
    const pg2 = await boot('2');
    await pg2.evaluate(() => { });   // boot は intro=0 なのでタイトルは出ない。別コンテキストで確認
    await pg2.context().close();
    const ctx2 = await b.newContext({ viewport: { width: 1180, height: 820 } });
    await ctx2.addInitScript(() => { localStorage.setItem('clockseed.seedwish', '4242'); });
    const pg3 = await ctx2.newPage();
    pg3.on('pageerror', e => errs.push(e.message));
    await pg3.goto('file:///home/user/clockseed/index.html?debug=1&intro=0');   // まず町を作る（seedwish が消費されて seed=4242 のセーブになる）
    await pg3.waitForTimeout(700);
    await pg3.goto('file:///home/user/clockseed/index.html?debug=1');
    await pg3.waitForTimeout(700);
    ok((await pg3.locator('#titleSeedNow').innerText()).includes('4242'), '⑧ タイトルに この町のseed が出る', await pg3.locator('#titleSeedNow').innerText());
    await ctx2.close();
  }

  ok(errs.length === 0, '⑨ JS エラー 0', errs.slice(0, 3).join(' | '));
  console.log(fail === 0 ? '=== 拡張42：全て合格 ===' : '=== 拡張42：' + fail + '件 不合格 ===');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
