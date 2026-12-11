// 拡張25「テストモード拡張」の通しテスト
//  ① Ver. 1.42
//  ② ゴールドをボタンで増減できる（+10,000／0／+1,000）
//  ③ 全アイテム+10／カケラ+100／チケット+5
//  ④ 即完成ON：育成中の畑と加工ジョブの完了時刻が「いま」に寄る
//  ⑤ 即完成はセッション限り（リロードでOFFに戻る）
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const url = 'file:///home/user/clockseed/index.html?debug=1';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  let pinAnswer = '1125';
  async function boot(mutate) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    pg.on('dialog', async d => { await d.accept(pinAnswer); });
    await pg.goto(url); await pg.waitForTimeout(400);
    const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
    s.tutorial.done = true; s.tutorial.step = 10; s.gold = 500; s.townExp = 870;
    s.guide = { met: true, opening: true, seen: 10, build: 2, r01: false };   // Ver. 1.53：案内役とはもう会った町（出会い・建設のおねがいの会話を出さない）
    if (mutate) mutate(s);
    await pg.evaluate((sv) => { localStorage.setItem('clockseed.save', sv); }, JSON.stringify(s));
    await pg.goto(url); await pg.waitForTimeout(600);
    return [ctx, pg];
  }
  const startGame = async pg => { if (await pg.locator('#titleScreen').isVisible()) { await pg.evaluate(() => document.getElementById('titleContinue').click()); await pg.waitForTimeout(500); } };
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const tapVer5 = async pg => { for (let i = 0; i < 5; i++) { await pg.locator('.tver').click(); await pg.waitForTimeout(60); } await pg.waitForTimeout(300); };
  const getSave = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));

  let [ctx, pg] = await boot();
  ok(await pg.locator('.tver').innerText() === 'Ver. 1.62', '① タイトルは Ver. 1.44');
  await tapVer5(pg);
  ok(await H(pg, 'devUnlocked'), '② 合言葉で解錠される');
  await startGame(pg);
  await pg.locator('#devHud').click(); await pg.waitForTimeout(250);
  ok(await pg.locator('#devPanel').isVisible(), '② テストパネルが開く');
  // ===== ② ゴールド =====
  await pg.locator('#devGold10k').click(); await pg.waitForTimeout(200);
  let s = await getSave(pg);
  ok(s.gold === 10500, '② +10,000で 500→10,500', s.gold);
  await pg.locator('#devGold0').click(); await pg.waitForTimeout(200);
  s = await getSave(pg);
  ok(s.gold === 0, '② 0にするで 0', s.gold);
  await pg.locator('#devGold1k').click(); await pg.waitForTimeout(200);
  s = await getSave(pg);
  ok(s.gold === 1000, '② +1,000で 1,000', s.gold);
  // ===== ③ アイテム・カケラ・チケット =====
  const sh0 = s.drill.shards, tk0 = s.drill.tickets, wh0 = s.storage.wheat || 0, st0 = s.storage.stone || 0;
  await pg.locator('#devItems10').click(); await pg.waitForTimeout(200);
  await pg.locator('#devShards100').click(); await pg.waitForTimeout(200);
  await pg.locator('#devTickets5').click(); await pg.waitForTimeout(200);
  s = await getSave(pg);
  ok(s.storage.wheat === wh0 + 10 && s.storage.stone === st0 + 10, '③ 全アイテム+10（小麦・石）', s.storage.wheat, s.storage.stone);
  ok(s.drill.shards === sh0 + 100, '③ カケラ+100', s.drill.shards);
  ok(s.drill.tickets === tk0 + 5, '③ チケット+5', s.drill.tickets);
  await pg.locator('#devClose').click(); await pg.waitForTimeout(150);
  await ctx.close();
  // ===== ④ 即完成 =====
  const future = Date.now() + 600000;
  [ctx, pg] = await boot(sv => {
    sv.plots[0] = { crop: 'wheat', plantedAt: Date.now() - 1000, readyAt: future };
    sv.buildings = sv.buildings || {};
    sv.buildings.mill = { startedAt: Date.now() - 900000, builtAt: Date.now() - 800000, lv: 1, jobs: [{ recipe: 'flour', startedAt: Date.now() - 1000, readyAt: future }] };
    sv.townExp = 870;
  });
  await tapVer5(pg);
  await startGame(pg);
  s = await getSave(pg);
  ok(s.plots[0] && s.plots[0].readyAt > Date.now() + 300000, '④ 即完成OFFでは畑はまだ育成中', s.plots[0] && s.plots[0].readyAt);
  await pg.locator('#devHud').click(); await pg.waitForTimeout(250);
  ok(!(await H(pg, 'devInstant')), '④ 最初は即完成OFF');
  await pg.locator('#devInstantBtn').click(); await pg.waitForTimeout(900);
  ok(await H(pg, 'devInstant'), '④ ボタンで即完成ON');
  s = await getSave(pg);
  ok(s.plots[0] && s.plots[0].readyAt <= Date.now(), '④ 畑の完了時刻が「いま」に寄った', s.plots[0] && s.plots[0].readyAt);
  ok(s.buildings.mill.jobs[0].readyAt <= Date.now(), '④ 加工ジョブの完了時刻が「いま」に寄った', s.buildings.mill.jobs[0].readyAt);
  // ===== ⑤ リロードでOFF =====
  await pg.goto(url); await pg.waitForTimeout(600);
  ok(!(await H(pg, 'devInstant')), '⑤ リロード後は即完成OFFに戻る');
  ok(errs.length === 0, 'JSエラーなし', errs.slice(0, 3).join(' | '));
  await ctx.close(); await b.close();
  console.log(fail === 0 ? '=== ext25 全て合格 ===' : '=== ext25 不合格 ' + fail + '件 ===');
  process.exit(fail ? 1 : 0);
})();
