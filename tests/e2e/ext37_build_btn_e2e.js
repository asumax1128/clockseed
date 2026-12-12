// 拡張37「建設ボタン」の通しテスト
//  ① Ver. 1.42／建設ボタンは編集の隣 ② パネルが開き畑＋施設14行＝15行（Lv1では全行「町Lv○で解放」・植樹の区切りはLv2から）
//  ③ Lv2＋所持金あり：「場所を選ぶ」→パネルが閉じて配置モード（未課金）→置くと建設開始
//  ④ 所持金不足：ボタンは「あと○G 必要」で無効 ⑤ 建設中は「建設中」・完成は「完成」
//  ⑥ ×ボタンと外側タップで閉じる ⑦ チュートリアル中は建設ボタンが無効
const { chromium } = require('playwright');
const UI164 = (pg, id) => pg.evaluate(id => { const e = document.getElementById(id); if (!e || e.offsetParent) return; const bar = e.closest('#editBar'), menu = e.closest('#menuPanel'); if (bar && bar.style.display !== 'flex') document.getElementById('editHud').click(); if (menu && menu.style.display !== 'flex') document.getElementById('menuHud').click(); }, id);   // Ver. 1.64：建設・道・橋・柵・引越しは「つくる」の中、図鑑・交換掲示板は「メニュー」の中。押す前に入れ物を開く
const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
const fails = [];
const ok = (c, m, x) => { if (c) console.log('  合格 ' + m); else { fails.push(m); console.log('  不合格 ' + m + (x !== undefined ? ' :: ' + JSON.stringify(x) : '')); } };
async function bootRaw(b, mutate, vp) {
  let ctx = await b.newContext({ viewport: vp || { width: 1180, height: 820 } });
  let pg = await ctx.newPage(); await pg.goto(URL); await pg.waitForTimeout(700);
  const FRESH = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save'))); await ctx.close();
  const s = FRESH; mutate && mutate(s);
  ctx = await b.newContext({ viewport: vp || { width: 1180, height: 820 } });
  await ctx.addInitScript(v => { if (!sessionStorage.getItem('__booted')) { sessionStorage.setItem('__booted', '1'); localStorage.clear(); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(s));
  pg = await ctx.newPage(); await pg.goto(URL); await pg.waitForTimeout(800);
  return [ctx, pg];
}
async function boot(b, mutate, vp) {
  const [ctx, pg] = await bootRaw(b, mutate, vp);
  await pg.evaluate(() => { const t = document.getElementById('titleScreen'); if (t && getComputedStyle(t).display !== 'none') { const c = document.getElementById('titleContinue'); if (c) c.click(); } });
  await pg.waitForTimeout(300);
  return [ctx, pg];
}
const H = (pg, k, ...a) => pg.evaluate(([k, a]) => { const H = window.__clockseed; return k.split('.').reduce((o, p) => o[p], H)(...a); }, [k, a]);
const save = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
const base = s => { s.tutorial.done = true; s.tutorial.step = 10; s.seenAt = Date.now(); };
const pickSpot = (okSet, home) => { const t = okSet.map(v => v.split(',').map(Number)).find(([x, y]) => Math.abs(x - home.tx) >= 5 || Math.abs(y - home.ty) >= 5); return t ? { tx: t[0], ty: t[1] } : null; };

(async () => {
  const b = await chromium.launch();
  // ①② Lv1：全行ロック表示
  {
    const [ctx, pg] = await boot(b, s => { base(s); });
    ok((await pg.locator('#titleScreen .tver').innerText()) === 'Ver. 1.64', '[タイトル] Ver. 1.44 と出る');
    const order = await pg.evaluate(() => [...document.getElementById('editBar').querySelectorAll('button')].map(e => e.id));
    ok(order[0] === 'buildHud', '[ボタン] 建設ボタンは「つくる」のサブバーの先頭（Ver. 1.64：上の帯の編集ボタンの隣から移設）', order);
    await UI164(pg,'buildHud').then(()=>pg.click('#buildHud')); await pg.waitForTimeout(300);
    ok(await pg.isVisible('#buildPanel'), '[パネル] 建設ボタンでパネルが開く');
    ok((await pg.locator('#buildList .brow').count()) === 15, '[パネル] Lv1では畑＋施設14行で15行ある（植樹の区切りはLv2から出る）');
    ok((await pg.locator('#buildList .brow:not(#brow_plot)').count()) === 14, '[パネル] Lv1では施設だけで14行ある');
    const txt = await pg.locator('#buildList').innerText();
    ok(txt.includes('製粉所') && txt.includes('町Lv2で解放') && txt.includes('ケーキ屋') && txt.includes('町Lv7で解放'), '[パネル] Lv1では未解放の表示', txt.slice(0, 120));
    ok((await pg.locator('#buildList button').count()) === 0, '[パネル] Lv1では建設ボタンなし');
    // ⑥ ×で閉じる
    await pg.click('#buildClose'); await pg.waitForTimeout(200);
    ok(!(await pg.isVisible('#buildPanel')), '[パネル] ×ボタンで閉じる');
    await ctx.close();
  }
  // ③④⑤ Lv2：場所を選ぶ→配置→建設開始／表示切替
  {
    const [ctx, pg] = await boot(b, s => { base(s); s.townExp = 40; s.gold = 500; });
    await UI164(pg,'buildHud').then(()=>pg.click('#buildHud')); await pg.waitForTimeout(300);
    ok((await pg.locator('#buildList .brow').count()) === 20, '[パネル] Lv2では畑＋植樹（区切り＋4行）＋施設14行で20行ある');
    ok((await pg.locator('#buildList .brow:not(#brow_plot)').count()) === 19, '[パネル] Lv2では畑以外で19行ある');
    ok((await pg.locator('#buildGold').innerText()).includes('500'), '[一覧] 所持金が表示される');
    ok(await pg.isVisible('#buildBtn_mill'), '[一覧] 製粉所に「場所を選ぶ」がある');
    ok(await pg.isVisible('#buildBtn_kitchen'), '[一覧] キッチンにも「場所を選ぶ」がある');
    ok((await pg.locator('#brow_bakery').innerText()).includes('町Lv3で解放'), '[一覧] パン屋はまだ解放前');
    await pg.click('#buildBtn_mill'); await pg.waitForTimeout(300);
    ok(!(await pg.isVisible('#buildPanel')), '[配置] 選ぶとパネルが閉じる');
    ok((await H(pg, 'reloc.mode')) === true && (await H(pg, 'reloc.build')) === 'mill', '[配置] 配置モードに入る（製粉所）');
    let sv = await save(pg);
    ok(sv.gold === 500 && !sv.buildings.mill, '[配置] 入っただけでは未課金・未建設');
    const home = (await H(pg, 'reloc.home')).mill;
    const spot = pickSpot(await H(pg, 'reloc.ok', 'fac', 'mill'), home);
    ok(!!spot, '[配置] 置ける場所が見つかる', { home, spot });
    const r = await H(pg, 'reloc.place', spot.tx, spot.ty);
    sv = await save(pg);
    ok(r === 'moved' && !!sv.buildings.mill && sv.gold === 400, '[配置] 置くと建設開始・建設費を払う', { r, gold: sv.gold });
    // 建設中の表示
    await UI164(pg,'buildHud').then(()=>pg.click('#buildHud')); await pg.waitForTimeout(300);
    ok((await pg.locator('#brow_mill').innerText()).includes('建設中'), '[一覧] 建設中は「建設中」と出る');
    // ⑥ 外側タップで閉じる
    await pg.click('#buildPanel', { position: { x: 4, y: 4 } }); await pg.waitForTimeout(200);
    ok(!(await pg.isVisible('#buildPanel')), '[パネル] 外側タップで閉じる');
    await ctx.close();
  }
  // ④ 所持金不足
  {
    const [ctx, pg] = await boot(b, s => { base(s); s.townExp = 40; s.gold = 50; });
    await UI164(pg,'buildHud').then(()=>pg.click('#buildHud')); await pg.waitForTimeout(300);
    const btn = pg.locator('#buildBtn_mill');
    ok((await btn.innerText()).includes('あと50G 必要'), '[不足] ボタンに不足額が出る');
    ok(await btn.isDisabled(), '[不足] ボタンは押せない');
    await ctx.close();
  }
  // ⑤ 完成の表示
  {
    const [ctx, pg] = await boot(b, s => { base(s); s.townExp = 40; s.gold = 500; s.buildings.mill = { startedAt: Date.now() - 7200000, builtAt: Date.now() - 3600000, jobs: [], lv: 1 }; });
    await UI164(pg,'buildHud').then(()=>pg.click('#buildHud')); await pg.waitForTimeout(300);
    ok((await pg.locator('#brow_mill').innerText()).includes('完成'), '[一覧] 完成した施設は「完成」と出る');
    ok((await pg.locator('#brow_mill button').count()) === 0, '[一覧] 完成した施設に建設ボタンはない');
    await ctx.close();
  }
  // ⑦ チュートリアル中は無効
  {
    const [ctx, pg] = await boot(b, s => { s.seenAt = Date.now(); });
    await pg.waitForTimeout(600);
    ok(await pg.locator('#buildHud').isDisabled(), '[制限] チュートリアル中は建設ボタンが無効');
    await ctx.close();
  }
  await b.close();
  if (fails.length) { console.log('=> 不合格 ' + fails.length + '件'); process.exit(1); }
  console.log('=> ext37 全て合格');
})().catch(e => { console.error(e); process.exit(2); });
