// 拡張41「畑の自由配置」の通しテスト
//  ① 建設パネルに畑の行があり、残り区画数が分かる
//  ② 場所を選ぶ→好きな草地に置く→100Gで工事開始（位置は plotPos に記録）
//  ③ 工事が終われば、その場所の畑に植えられる
//  ④ 更地の予定地は無い：未建設の畑の元の位置をタップしても何も起きず、別の畑をそこに作れる
//  ⑤ キャンセルでは払わない／お金が足りないとボタンが押せない／上限まで作ると行が変わる
//  ⑥ Lv2の解放紹介にだけ「どこにでも作れます」の説明が付く
//  ⑦ チュートリアル手順9の詰まり再現（全畑が他作物で満杯・製粉所完成・121G）→畑づくりへ案内され、最後まで進める
const { chromium } = require('playwright');
const UI164 = (pg, id) => pg.evaluate(id => { const e = document.getElementById(id); if (!e || e.offsetParent) return; const bar = e.closest('#editBar'), menu = e.closest('#menuPanel'); if (bar && bar.style.display !== 'flex') document.getElementById('editHud').click(); if (menu && menu.style.display !== 'flex') document.getElementById('menuHud').click(); }, id);   // Ver. 1.64：建設・道・橋・柵・引越しは「つくる」の中、図鑑・交換掲示板は「メニュー」の中。押す前に入れ物を開く
(async () => {
  const b = await chromium.launch();
  const url = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const R = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed.reloc[f](...a), [f, a]);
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
  // 置けるマスを探す（元の位置から離れた場所）
  const findTile = async (pg, id) => pg.evaluate(([id]) => {
    const home = window.__clockseed.reloc.plotHome(id);
    for (let y = 0; y < 18; y++) for (let x = 0; x < 24; x++) {
      if (Math.abs(x - home[0]) < 4 && Math.abs(y - home[1]) < 4) continue;
      if (window.__clockseed.reloc.why('plot', id, x, y) === '') return { tx: x, ty: y };
    }
    return null;
  }, [id]);

  // ===== ①②③④⑤ 建設パネルから自由配置 =====
  {
    let [ctx, pg] = await bootFresh();
    await setSave(pg, s => { s.townExp = 40; s.gold = 1000; s.tutorial.done = true; s.tutorial.step = 10; });
    await reload(pg);
    ok((await H(pg, 'plotCap')) === 9, '① Lv2で上限は9区画');
    await UI164(pg,'buildHud').then(()=>pg.locator('#buildHud').click()); await pg.waitForTimeout(350);
    ok(await pg.locator('#brow_plot').isVisible(), '① 建設パネルに畑の行がある');
    ok((await pg.locator('#brow_plot').innerText()).includes('あと3区画作れます'), '① 残り3区画と表示される');
    ok((await pg.locator('#buildList .brow').count()) === 20, '① 行は畑＋植樹＋施設14で20行', await pg.locator('#buildList .brow').count());   // 拡張43：製材所と植樹の行が増えた
    // 場所を選ぶ
    const g0 = (await save(pg)).gold;
    await pg.locator('#buildPlotBtn').click(); await pg.waitForTimeout(400);
    ok(await R(pg, 'mode'), '② 場所選びモードに入る');
    ok((await R(pg, 'plotBuild')) === 6, '② 対象は6番の畑', await R(pg, 'plotBuild'));
    const tile = await findTile(pg, 6);
    ok(!!tile, '② 置けるマスが見つかる', JSON.stringify(tile));
    // Ver. 1.53：畑づくりも「仮置き → 確定」。タップでは仮置きだけ（お金はまだ払わない）→「ここに作る」で確定
    ok((await R(pg, 'place', tile.tx, tile.ty)) === 'pending', '② 好きな場所に仮置きできる');
    ok((await save(pg)).gold === g0 && JSON.stringify(await R(pg, 'plotPend')) === JSON.stringify({ tx: tile.tx, ty: tile.ty }) && await pg.locator('#movePlotOk').isVisible(), '② 仮置きではまだ払わず「ここに作る」が出る');
    await pg.locator('#movePlotOk').click(); await pg.waitForTimeout(120);
    let sv = await save(pg);
    ok(sv.gold === g0 - 100, '② 置いた時に100G払う', sv.gold);
    ok(sv.plotWip && sv.plotWip[6], '② 工事が始まる');
    ok(sv.plotPos && sv.plotPos[6] && sv.plotPos[6].tx === tile.tx && sv.plotPos[6].ty === tile.ty, '② 選んだ位置が記録される', JSON.stringify(sv.plotPos && sv.plotPos[6]));
    ok(await R(pg, 'mode') && (await R(pg, 'plotBuild')) !== 6 && (await R(pg, 'plotBuild')) !== null, '② 置いたら、次の未建設の畑の配置へ続く（Ver. 1.67：続けて作れる）', await R(pg, 'plotBuild'));
    await pg.locator('#moveCancel').click(); await pg.waitForTimeout(120);
    ok(!(await R(pg, 'mode')), '② 「やめる」でモードを抜ける');
    // 工事を終える
    await setSave(pg, s => { s.plotWip[6].readyAt = Date.now() - 1000; });
    await reload(pg);
    ok(await H(pg, 'plotBuiltAt', 6), '③ 工事が終わると畑になる');
    ok(JSON.stringify(await R(pg, 'plotTile', 6)) === JSON.stringify([tile.tx, tile.ty]), '③ 畑は選んだ場所にある', JSON.stringify(await R(pg, 'plotTile', 6)));
    await pg.locator('#palette [data-crop="wheat"]').click(); await pg.waitForTimeout(150);
    await clickPlot(pg, 6);
    sv = await save(pg);
    ok(sv.plots[6] && sv.plots[6].crop === 'wheat', '③ 作った畑に植えられる');
    // ④ 更地は無い：7・8番は場所を持たず、8番の元の位置に7番を作れる
    await clickPlot(pg, 8);
    ok(!(await pg.locator('#plotBuildPanel').isVisible()), '④ 未建設の畑の元の位置をタップしてもパネルは開かない');
    ok(!(await save(pg)).plotWip[8], '④ タップでは工事は始まらない');
    await UI164(pg,'buildHud').then(()=>pg.locator('#buildHud').click()); await pg.waitForTimeout(300);
    await pg.locator('#buildPlotBtn').click(); await pg.waitForTimeout(300);
    ok((await R(pg, 'plotBuild')) === 7, '④ 次の対象は7番');
    const home8 = await R(pg, 'plotHome', 8);
    ok((await R(pg, 'place', home8[0], home8[1])) === 'pending' && (await R(pg, 'plotOk')) === true, '④ 別の畑の元の位置にも作れる（予定地は塞がない）');
    sv = await save(pg);
    ok(sv.plotWip && sv.plotWip[7] && sv.plotPos[7].tx === home8[0] && sv.plotPos[7].ty === home8[1], '④ 7番が8番の元の位置で工事中');
    // ⑤ キャンセルと上限
    await UI164(pg,'buildHud').then(()=>pg.locator('#buildHud').click()); await pg.waitForTimeout(300);
    const gBefore = (await save(pg)).gold;
    await pg.locator('#buildPlotBtn').click(); await pg.waitForTimeout(300);
    ok((await R(pg, 'plotBuild')) === 8, '⑤ 次の対象は8番');
    await R(pg, 'cancel'); await pg.waitForTimeout(200);
    sv = await save(pg);
    ok(sv.gold === gBefore && !sv.plotWip[8], '⑤ キャンセルでは払わず、工事も始まらない');
    await setSave(pg, s => { s.plotWip[7].readyAt = Date.now() - 1000; s.plotBuilt[8] = true; });
    await reload(pg);
    await UI164(pg,'buildHud').then(()=>pg.locator('#buildHud').click()); await pg.waitForTimeout(300);
    ok((await pg.locator('#brow_plot').innerText()).includes('上限まで作ってあります'), '⑤ 上限まで作ると行が変わる');
    ok((await pg.locator('#buildPlotBtn').count()) === 0, '⑤ 上限ではボタンが無い');
    await pg.locator('#buildClose').click(); await pg.waitForTimeout(150);
    await ctx.close();
  }

  // ===== ⑤b お金が足りない =====
  {
    let [ctx, pg] = await bootFresh();
    await setSave(pg, s => { s.townExp = 40; s.gold = 50; s.tutorial.done = true; s.tutorial.step = 10; });
    await reload(pg);
    await UI164(pg,'buildHud').then(()=>pg.locator('#buildHud').click()); await pg.waitForTimeout(300);
    const btn = pg.locator('#buildPlotBtn');
    ok((await btn.innerText()).includes('あと50G 必要'), '⑤b お金が足りないと不足額が出る', await btn.innerText());
    ok(await btn.isDisabled(), '⑤b ボタンは押せない');
    await ctx.close();
  }

  // ===== ⑥ Lv2の解放紹介 =====
  {
    let [ctx, pg] = await bootFresh();
    const rows2 = await H(pg, 'levelUnlocks', 2);
    const pr2 = rows2.find(r => r.kind === '畑');
    ok(pr2 && pr2.desc && pr2.desc.includes('どこにでも作れます'), '⑥ Lv2の畑の説明に「どこにでも作れます」がある', pr2 && pr2.desc);
    const rows3 = await H(pg, 'levelUnlocks', 3);
    const pr3 = rows3.find(r => r.kind === '畑');
    ok(pr3 && !pr3.desc, '⑥ Lv3の畑の行には説明は付かない（Lv2だけ）');
    await ctx.close();
  }

  // ===== ⑦ チュートリアル手順9の詰まり再現 =====
  {
    let [ctx, pg] = await bootFresh();
    await setSave(pg, s => {
      const past = Date.now() - 60000, future = Date.now() + 3600000;
      s.townExp = 40; s.gold = 121; s.tutorial.done = false; s.tutorial.step = 9;
      s.buildings.mill = { builtAt: past, jobs: [] };
      for (let i = 0; i < 6; i++) s.plots[i] = { crop: 'carrot', plantedAt: past, readyAt: future };
      s.storage.wheat = 0; s.storage.flour = 0;
    });
    await reload(pg);
    await pg.locator('#palette [data-crop="wheat"]').click(); await pg.waitForTimeout(700);
    ok((await pg.locator('#tutText').innerText()).includes('畑がいっぱい'), '⑦ 満杯では畑づくりへ案内が変わる', await pg.locator('#tutText').innerText());
    ok(!(await pg.locator('#buildHud').isDisabled()), '⑦ 案内の間は建設ボタンが押せる');
    await UI164(pg,'buildHud').then(()=>pg.locator('#buildHud').click()); await pg.waitForTimeout(350);
    ok(await pg.locator('#buildPlotBtn').isVisible(), '⑦ 建設パネルが開いて畑のボタンがある');
    await pg.locator('#buildPlotBtn').click(); await pg.waitForTimeout(400);
    ok((await R(pg, 'plotBuild')) === 6, '⑦ チュートリアル中でも場所選びに入れる');
    const tile = await findTile(pg, 6);
    ok((await R(pg, 'place', tile.tx, tile.ty)) === 'pending' && (await R(pg, 'plotOk')) === true, '⑦ 場所を決められる（仮置き → 確定）');
    let sv = await save(pg);
    ok(sv.gold === 21 && sv.plotWip && sv.plotWip[6], '⑦ 100G払って工事開始（残り21G）', sv.gold);
    await setSave(pg, s => { s.plotWip[6].readyAt = Date.now() - 1000; });
    await reload(pg);
    ok(await H(pg, 'plotBuiltAt', 6), '⑦ 畑が完成する');
    await pg.locator('#palette [data-crop="wheat"]').click(); await pg.waitForTimeout(150);
    await clickPlot(pg, 6);
    sv = await save(pg);
    ok(sv.plots[6] && sv.plots[6].crop === 'wheat', '⑦ 新しい畑に小麦を植えられる（詰まり解消）');
    ok(!(await pg.locator('#tutText').innerText()).includes('畑がいっぱい'), '⑦ 案内は次の段階へ進む');
    await ctx.close();
  }

  ok(errs.length === 0, 'JSエラーなし', errs[0] || '');
  console.log(fail ? '=== ext41 不合格 ' + fail + '件 ===' : '=== ext41 全て合格 ===');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
