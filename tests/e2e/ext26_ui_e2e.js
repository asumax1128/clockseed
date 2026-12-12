// 拡張26「UI統合」の通しテスト
//  ① Ver. 1.42
//  ② PCでも作物パレットは1行（横スクロール、2行にならない）
//  ③ 道・柵・引越しは「編集」ボタン1つに統合（バーから各モードへ入れる）
//  ④ スマホの縮小下限は「縦が全て入る倍率」：最小時は縦パンできず、横パンだけできる
//  ⑤ PCの縮小下限は従来どおり（縦横どちらも入る倍率）
const { chromium } = require('playwright');
const UI164 = (pg, id) => pg.evaluate(id => { const e = document.getElementById(id); if (!e || e.offsetParent) return; const bar = e.closest('#editBar'), menu = e.closest('#menuPanel'); if (bar && bar.style.display !== 'flex') document.getElementById('editHud').click(); if (menu && menu.style.display !== 'flex') document.getElementById('menuHud').click(); }, id);   // Ver. 1.64：建設・道・橋・柵・引越しは「つくる」の中、図鑑・交換掲示板は「メニュー」の中。押す前に入れ物を開く
(async () => {
  const b = await chromium.launch();
  const url = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  async function boot(vp, exp) {
    const ctx = await b.newContext({ viewport: vp, hasTouch: !!vp.touch });
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(url); await pg.waitForTimeout(400);
    const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
    s.tutorial.done = true; s.tutorial.step = 10; s.gold = 99999; s.townExp = exp;
    await pg.evaluate((sv) => { localStorage.setItem('clockseed.save', sv); }, JSON.stringify(s));
    await pg.goto(url); await pg.waitForTimeout(600);
    return [ctx, pg];
  }
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);

  // ===== PC =====
  let [ctx, pg] = await boot({ width: 1180, height: 820 }, 2770);   // Lv8
  ok(await pg.locator('.tver').innerText() === 'Ver. 1.64', '① タイトルは Ver. 1.44');
  if (await pg.locator('#titleScreen').isVisible()) { await pg.evaluate(() => document.getElementById('titleContinue').click()); await pg.waitForTimeout(500); }
  // ② パレット1行
  const pal = await pg.evaluate(() => {
    const p = document.getElementById('palette'), cs = getComputedStyle(p);
    const tops = [...p.querySelectorAll('[data-crop]')].map(el => el.offsetTop);
    return { wrap: cs.flexWrap, ox: cs.overflowX, tops, sw: p.scrollWidth, cw: p.clientWidth, band: document.getElementById('botBand').getBoundingClientRect().height };
  });
  ok(pal.wrap === 'nowrap' && pal.ox === 'auto', '② パレットは nowrap＋横スクロール', pal.wrap, pal.ox);
  ok(pal.tops.length >= 11 && pal.tops.every(t => Math.abs(t - pal.tops[0]) <= 2), '② 作物ボタンは全て同じ段（1行）', pal.tops.length + '個');
  ok(pal.band <= 72, '② 下の帯は1行ぶんの高さに収まる', Math.round(pal.band) + 'px');
  // ③ 編集統合
  ok(await pg.locator('#editHud').isVisible(), '③ 「編集」ボタンが見える');
  ok(await pg.locator('#editBar').isHidden() && await pg.locator('#roadHud').isHidden(), '③ 最初は編集バーも「道づくり」も見えない');
  await pg.locator('#editHud').click(); await pg.waitForTimeout(200);
  ok(await pg.locator('#editBar').isVisible() && await pg.locator('#roadHud').isVisible() && await pg.locator('#fenceHud').isVisible() && await pg.locator('#moveHud').isVisible(), '③ 編集バーに道・柵・引越しが並ぶ');
  await UI164(pg,'roadHud').then(()=>pg.locator('#roadHud').click()); await pg.waitForTimeout(250);
  ok(await pg.evaluate(() => window.__clockseed.road.mode()) && !(await H(pg, 'editBar')).open, '③ 道づくりに入ると編集バーは閉じる');
  await pg.locator('#roadExit').click(); await pg.waitForTimeout(200);
  await pg.locator('#editHud').click(); await pg.waitForTimeout(150);
  await UI164(pg,'fenceHud').then(()=>pg.locator('#fenceHud').click()); await pg.waitForTimeout(250);
  ok(await pg.evaluate(() => window.__clockseed.fmode.mode()), '③ 編集バーから柵モードに入れる');
  await pg.locator('#fenceExit').click(); await pg.waitForTimeout(200);
  await pg.locator('#editHud').click(); await pg.waitForTimeout(150);
  await UI164(pg,'moveHud').then(()=>pg.locator('#moveHud').click()); await pg.waitForTimeout(250);
  ok(await pg.evaluate(() => window.__clockseed.reloc.mode()), '③ 編集バーから引越しモードに入れる');
  await pg.locator('#moveExit').click(); await pg.waitForTimeout(200);
  // ⑤ PCの縮小下限は全体フィット
  const e3 = await H(pg, 'ext3');
  const fitW = e3.view.w / ((e3.boundsTiles.x1 - e3.boundsTiles.x0) * 16 * e3.base);
  const fitH = e3.view.h / ((e3.boundsTiles.y1 - e3.boundsTiles.y0) * 16 * e3.base);
  ok(Math.abs(e3.zoomMin - Math.min(fitW, fitH)) < 0.005, '⑤ PCの下限は縦横フィットの小さい方', e3.zoomMin.toFixed(3), Math.min(fitW, fitH).toFixed(3));
  await ctx.close();

  // ===== スマホ（縦） =====
  [ctx, pg] = await boot({ width: 390, height: 844, touch: true }, 870);   // Lv5：範囲 32×30タイル
  if (await pg.locator('#titleScreen').isVisible()) { await pg.evaluate(() => document.getElementById('titleContinue').click()); await pg.waitForTimeout(500); }
  const p3 = await H(pg, 'ext3');
  const pFitW = p3.view.w / ((p3.boundsTiles.x1 - p3.boundsTiles.x0) * 16 * p3.base);
  const pFitH = p3.view.h / ((p3.boundsTiles.y1 - p3.boundsTiles.y0) * 16 * p3.base);
  ok(Math.abs(p3.zoomMin - pFitH) < 0.005 && pFitH > pFitW, '④ スマホの下限は縦フィットの倍率（横フィットより大きい）', p3.zoomMin.toFixed(3), 'fitH ' + pFitH.toFixed(3), 'fitW ' + pFitW.toFixed(3));
  // 最小ズームにして、縦ドラッグで動かず・横ドラッグで動くことを見る
  await pg.evaluate((z) => window.__clockseed.lookAt(8 * 16, 9 * 16, z), p3.zoomMin);
  await pg.waitForTimeout(400);
  const vp = await H(pg, 'viewport');
  const c0 = await H(pg, 'towerCenter');
  const cx = 195, cy = vp.top + vp.h / 2;
  await pg.mouse.move(c0.x, c0.y); await pg.mouse.down(); await pg.mouse.move(c0.x, c0.y - 110, { steps: 8 }); await pg.mouse.up(); await pg.waitForTimeout(300);
  const c1 = await H(pg, 'towerCenter');
  ok(Math.abs(c1.y - c0.y) <= 2, '④ 最小時は縦にドラッグしても町は動かない', Math.round(c0.y) + '→' + Math.round(c1.y));
  await pg.mouse.move(c0.x, c0.y); await pg.mouse.down(); await pg.mouse.move(c0.x - 110, c0.y, { steps: 8 }); await pg.mouse.up(); await pg.waitForTimeout(300);
  const c2 = await H(pg, 'towerCenter');
  ok(Math.abs(c2.x - c0.x) > 40, '④ 最小時でも横にはパンできる', Math.round(c0.x) + '→' + Math.round(c2.x));
  ok(errs.length === 0, 'JSエラーなし', errs.slice(0, 3).join(' | '));
  await ctx.close(); await b.close();
  console.log(fail === 0 ? '=== ext26 全て合格 ===' : '=== ext26 不合格 ' + fail + '件 ===');
  process.exit(fail ? 1 : 0);
})();
