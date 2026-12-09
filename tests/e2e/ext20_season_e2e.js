// 拡張20「季節の週替わり化」のテスト（福山の決定：月曜0時に 冬→春→夏→秋、全プレイヤー共通）
//  ① 境界：2026-11-30（月）の週＝冬、その前日（日曜）は秋、翌週から春・夏・秋・冬と巡って戻る
//  ② 遠い未来でも4週周期が崩れない
//  ③ 釣りパネルに「今週の季節」と表示される／Ver. 1.42
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const url = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
  const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(url); await pg.waitForTimeout(400);
  const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  s.tutorial.done = true; s.tutorial.step = 10; s.gold = 99999; s.townExp = 870;
  await pg.evaluate((sv) => { localStorage.setItem('clockseed.save', sv); }, JSON.stringify(s));
  await pg.goto(url); await pg.waitForTimeout(600);
  const H = (f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const seasonAt = (y, m, d, h = 12) => H('fishCond', new Date(y, m, d, h, 0).getTime()).then(c => c.season);

  ok(await pg.locator('.tver').innerText() === 'Ver. 1.57', '③ タイトルは Ver. 1.44');
  ok(await seasonAt(2026, 10, 29, 23) === '秋', '① 11月29日（日）は秋（前の週）', await seasonAt(2026, 10, 29, 23));
  ok(await seasonAt(2026, 10, 30, 0) === '冬', '① 11月30日（月）0時から冬');
  ok(await seasonAt(2026, 11, 6, 23) === '冬', '① 12月6日（日）いっぱいは冬');
  ok(await seasonAt(2026, 11, 7) === '春', '① 12月7日（月）から春');
  ok(await seasonAt(2026, 11, 14) === '夏', '① 12月14日（月）から夏');
  ok(await seasonAt(2026, 11, 21) === '秋', '① 12月21日（月）から秋');
  ok(await seasonAt(2026, 11, 28) === '冬', '① 12月28日（月）から冬に戻る（4週周期）');
  ok(await seasonAt(2027, 10, 29) === '冬', '② 1年後（52週後）も同じ週は冬', await seasonAt(2027, 10, 29));
  ok(await seasonAt(2027, 0, 4) === '春', '② 年をまたいでも周期は続く（1/4の週＝春）', await seasonAt(2027, 0, 4));

  const fa = await pg.evaluate(() => window.__clockseed.terrain().fishAnch[1]);   // Ver1.44：釣り看板は川に追従するので、看板の位置にカメラを合わせる
  await H('camSet', fa.cx, fa.top - 16, 2); await pg.waitForTimeout(300);
  const fc = await H('fishCenter'); await pg.mouse.click(fc.x, fc.y); await pg.waitForTimeout(350);
  const txt = await pg.locator('#fishBody').innerText();
  ok(txt.includes('今週の季節：') && txt.includes('月曜に変わります'), '③ 釣りパネルに「今週の季節」が表示される');
  ok(errs.length === 0, 'JSエラーなし', errs.join(';'));
  console.log(fail === 0 ? '=== 全て合格 ===' : '=== 不合格 ' + fail + ' 件 ===');
  await b.close(); process.exit(fail ? 1 : 0);
})();
