// 拡張35「施設の自由配置＋Ver. 1.42」の通しテスト（拡張43：建設予定地は廃止・建設パネルから建てる）
//  ① 建設開始ボタン→配置モード（未課金・パネルが閉じる） ② 好きな空き地に置くと建設開始（facPos記録・建設費を支払う）
//  ③ 置けない場所は理由つきで断られ、配置モードのまま ④ やめる→未課金でモード終了 ⑤ ホーム位置なら facPos に書かない
//  ⑥ 牧場は放牧地が追従する ⑦ 再読み込みしても場所と建設が残る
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
  // ①②⑦：製粉所を好きな場所に建てる（UIのボタンから）
  {
    const [ctx, pg] = await boot(b, s => { base(s); s.townExp = 40; s.gold = 500; });
    await UI164(pg,'buildHud').then(()=>pg.click('#buildHud')); await pg.waitForTimeout(300);
    ok(await pg.isVisible('#buildPanel'), '[UI] 建設パネルが開く');
    ok((await pg.locator('#brow_mill').innerText()).includes('場所を選ぶ'), '[UI] 建設パネルに製粉所の「場所を選ぶ」がある');
    await pg.evaluate(() => document.querySelector('#brow_mill button').click()); await pg.waitForTimeout(300);
    let sv = await save(pg);
    ok((await H(pg, 'reloc.mode')) === true && (await H(pg, 'reloc.build')) === 'mill', '[配置] 建設開始で配置モードに入る（対象は製粉所）');
    ok((await pg.evaluate(() => document.getElementById('facPanel').style.display)) !== 'flex', '[配置] 施設パネルは閉じる');
    ok(sv.gold === 500 && !sv.buildings.mill, '[配置] 入っただけでは未課金・未建設', { gold: sv.gold, mill: !!sv.buildings.mill });
    ok((await H(pg, 'reloc.info')).tip.includes('建設場所を決めます'), '[配置] バーの案内が建設用になる', (await H(pg, 'reloc.info')).tip);
    const home = (await H(pg, 'reloc.home')).mill;
    const spot = pickSpot(await H(pg, 'reloc.ok', 'fac', 'mill'), home);
    ok(!!spot, '[配置] ホームから離れた置ける場所が見つかる', { home, spot });
    const r = await H(pg, 'reloc.place', spot.tx, spot.ty);
    sv = await save(pg);
    ok(r === 'moved' && !!sv.buildings.mill, '[配置] 置くと建設が始まる', { r, mill: !!sv.buildings.mill });
    ok(sv.gold === 400, '[配置] 建設費100Gを置いた時に払う', sv.gold);
    ok(sv.facPos && sv.facPos.mill && sv.facPos.mill.tx === spot.tx && sv.facPos.mill.ty === spot.ty, '[配置] 場所が facPos に記録される', sv.facPos);
    const tile = await H(pg, 'reloc.tile', 'mill');
    ok(tile.tx === spot.tx && tile.ty === spot.ty, '[配置] 施設タイルが新しい場所に移る', tile);
    ok((await H(pg, 'reloc.mode')) === false && (await H(pg, 'reloc.build')) === null, '[配置] 置いたらモード終了');
    // ⑦ 再読み込み
    await pg.reload(); await pg.waitForTimeout(800);
    await pg.evaluate(() => { const t = document.getElementById('titleScreen'); if (t && getComputedStyle(t).display !== 'none') { const c = document.getElementById('titleContinue'); if (c) c.click(); } });
    await pg.waitForTimeout(300);
    const tile2 = await H(pg, 'reloc.tile', 'mill'); sv = await save(pg);
    ok(tile2.tx === spot.tx && tile2.ty === spot.ty && !!sv.buildings.mill, '[保存] 再読み込みしても場所と建設が残る', tile2);
    await ctx.close();
  }
  // ③④⑤：断られる・やめる・ホーム配置（Lv3、製粉所は建築済み）
  {
    const T = Date.now();
    const [ctx, pg] = await boot(b, s => { base(s); s.townExp = 180; s.gold = 5000; s.buildings.mill = { startedAt: T - 9e6, builtAt: T - 8e6, jobs: [], lv: 1 }; });
    ok(await H(pg, 'reloc.enterBuild', 'kitchen') === true, '[配置] キッチンの配置に入れる');
    const rBad = await H(pg, 'reloc.place', 0, 4);   // 広場の左上
    let sv = await save(pg);
    ok(rBad === 'refused' && !sv.buildings.kitchen && sv.gold === 5000, '[配置] 広場には置けず、未課金・未建設のまま', { rBad, gold: sv.gold });
    ok((await H(pg, 'reloc.build')) === 'kitchen' && (await H(pg, 'reloc.mode')) === true, '[配置] 断られても配置モードは続く');
    ok(await H(pg, 'reloc.cancel') === true, '[配置] 「やめる」で抜けられる');
    sv = await save(pg);
    ok((await H(pg, 'reloc.mode')) === false && (await H(pg, 'reloc.build')) === null && !sv.buildings.kitchen && sv.gold === 5000, '[配置] やめたら未課金・未建設でモード終了', { gold: sv.gold });
    // ⑤ ホーム位置に置く
    ok(await H(pg, 'reloc.enterBuild', 'bakery') === true, '[配置] パン屋の配置に入れる');
    const home = (await H(pg, 'reloc.home')).bakery;
    const rHome = await H(pg, 'reloc.place', home.tx, home.ty);
    sv = await save(pg);
    ok(rHome === 'moved' && !!sv.buildings.bakery && sv.gold === 4700, '[配置] ホーム位置でも建設開始（建設費300G）', { rHome, gold: sv.gold });
    ok(!sv.facPos || !sv.facPos.bakery, '[配置] ホーム位置なら facPos に書かない', sv.facPos);
    await ctx.close();
  }
  // ⑥：牧場の放牧地が追従する（Lv4）
  {
    const [ctx, pg] = await boot(b, s => { base(s); s.townExp = 520; s.gold = 5000; });
    const p0 = await H(pg, 'reloc.pasture');
    ok(await H(pg, 'reloc.enterBuild', 'ranch') === true, '[牧場] 牧場の配置に入れる');
    const home = (await H(pg, 'reloc.home')).ranch;
    const spot = pickSpot(await H(pg, 'reloc.ok', 'fac', 'ranch'), home);
    ok(!!spot, '[牧場] 置ける場所が見つかる', { home, spot });
    const r = await H(pg, 'reloc.place', spot.tx, spot.ty);
    const p1 = await H(pg, 'reloc.pasture');
    ok(r === 'moved' && p1.x0 - p0.x0 === (spot.tx - home.tx) * 16 && p1.y0 - p0.y0 === (spot.ty - home.ty) * 16, '[牧場] 放牧地が施設の移動ぶんだけ追従する', { p0, p1, spot, home });
    await ctx.close();
  }
  await b.close();
  console.log(fails.length ? '不合格 ' + fails.length + ' 件' : '全て合格');
  process.exit(fails.length ? 1 : 0);
})();

