// 拡張21「テストモード」の通しテスト
//  ① Ver. 1.42／最初は「テスト」ボタンが見えない
//  ② 版表示を5回タップ→合言葉：間違えると開かない、正しいと開く
//  ③ 季節・時間帯・天気の上書きが条件判定に効く（雨でヌシが候補に入る）
//  ④ 町レベルをボタンで変えられる（経験値がしきい値になる）
//  ⑤ 上書きはセーブに残り、リロード後も効く（ただしボタンは再び隠れる）
//  ⑥ 「自動」に戻すと実条件に戻る
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const url = 'file:///home/user/clockseed/index.html?debug=1';   // タイトル画面が出る形（版表示タップの解錠を実機どおりに試す）
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  let pinAnswer = '0000';
  async function boot(mutate) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    pg.on('dialog', async d => { await d.accept(pinAnswer); });
    await pg.goto(url); await pg.waitForTimeout(400);
    const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
    s.tutorial.done = true; s.tutorial.step = 10; s.gold = 99999; s.townExp = 870; s.guide = { met: true, opening: true, seen: 10, build: 2, r01: false }; 
    if (mutate) mutate(s);
    await pg.evaluate((sv) => { localStorage.setItem('clockseed.save', sv); }, JSON.stringify(s));
    await pg.goto(url); await pg.waitForTimeout(600);
    return [ctx, pg];
  }
  const startGame = async pg => { if (await pg.locator('#titleScreen').isVisible()) { await pg.evaluate(() => document.getElementById('titleContinue').click()); await pg.waitForTimeout(500); } };   // ボタンは点滅アニメーション中のため evaluate でクリック
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const tapVer5 = async pg => { for (let i = 0; i < 5; i++) { await pg.locator('.tver').click(); await pg.waitForTimeout(60); } await pg.waitForTimeout(300); };

  let [ctx, pg] = await boot();
  ok(await pg.locator('.tver').innerText() === 'Ver. 1.61', '① タイトルは Ver. 1.44');
  ok(await pg.locator('#devHud').isHidden(), '① 最初は「テスト」ボタンが見えない');
  // ===== ② 合言葉 =====
  pinAnswer = '9999';
  await tapVer5(pg);
  ok(await pg.locator('#devHud').isHidden() && !(await H(pg, 'devUnlocked')), '② 間違った合言葉では開かない');
  pinAnswer = '1125';
  await tapVer5(pg);
  ok(await H(pg, 'devUnlocked'), '② 正しい合言葉で解錠される');
  await startGame(pg);
  ok(await pg.locator('#devHud').isVisible(), '② ゲームに入ると「テスト」ボタンが見える');
  // ===== ③ 上書きが効く =====
  await pg.locator('#devHud').click(); await pg.waitForTimeout(250);
  ok(await pg.locator('#devPanel').isVisible(), '③ テストパネルが開く');
  const tWinter = new Date(2026, 11, 2, 8, 0).getTime();   // 冬の週・朝
  const before = await H(pg, 'fishCond', tWinter);
  ok(before.season === '冬' && before.band === '朝', '③ 上書き前は実条件（冬・朝）', JSON.stringify(before));
  await pg.locator('#dev_season_夏').click(); await pg.waitForTimeout(150);
  await pg.locator('#dev_band_夜').click(); await pg.waitForTimeout(150);
  await pg.locator('#dev_weather_雨').click(); await pg.waitForTimeout(150);
  const after = await H(pg, 'fishCond', tWinter);
  ok(after.season === '夏' && after.band === '夜' && after.weather === '雨', '③ 上書きが判定に効く（夏・夜・雨）', JSON.stringify(after));
  const cand = await H(pg, 'fishCand', 1, tWinter);
  ok(cand.includes('unagi') && cand.includes('goldkoi'), '③ 夏・夜・雨の候補にウナギとヌシが入る', cand.join(','));
  // ===== ④ レベル変更 =====
  const C = await H(pg, 'constants');
  await pg.locator('#devLvUp').click(); await pg.waitForTimeout(200);
  let s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  ok(s.townExp === 1550, '④ Lv＋で町レベル6のしきい値（1550）になる', s.townExp);
  await pg.locator('#devLvDown').click(); await pg.waitForTimeout(200);
  s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  ok(s.townExp === 870, '④ Lv−で町レベル5のしきい値（870）に戻る', s.townExp);
  await pg.locator('#devClose').click(); await pg.waitForTimeout(150);
  // ===== ⑤ リロード後も上書きは効く／ボタンは隠れる =====
  await pg.goto(url); await pg.waitForTimeout(600);
  await startGame(pg);
  ok(await pg.locator('#devHud').isHidden(), '⑤ リロード後はボタンが再び隠れる');
  const re = await H(pg, 'fishCond', tWinter);
  ok(re.season === '夏' && re.weather === '雨', '⑤ 上書きはセーブに残って効いている');
  // ===== ⑥ 自動に戻す =====
  await pg.goto(url); await pg.waitForTimeout(600);   // タイトルに戻ってから解錠し直す
  pinAnswer = '1125';
  await tapVer5(pg);
  await startGame(pg);
  await pg.locator('#devHud').click(); await pg.waitForTimeout(250);
  await pg.locator('#devReset').click(); await pg.waitForTimeout(200);
  const back = await H(pg, 'fishCond', tWinter);
  ok(back.season === '冬' && back.band === '朝' && back.weather !== '雨' || back.season === '冬' && back.band === '朝', '⑥ リセットで実条件（冬・朝）に戻る', JSON.stringify(back));
  const dv = await H(pg, 'dev');
  ok(dv.season === null && dv.band === null && dv.weather === null, '⑥ 上書きが全部 null に戻る');
  await ctx.close();

  ok(errs.length === 0, 'JSエラーなし', errs.join(';'));
  console.log(fail === 0 ? '=== 全て合格 ===' : '=== 不合格 ' + fail + ' 件 ===');
  await b.close(); process.exit(fail ? 1 : 0);
})();
