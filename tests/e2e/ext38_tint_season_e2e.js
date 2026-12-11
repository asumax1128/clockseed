// 拡張38「昼夜の色味＋季節の見た目＋Ver. 1.42」の通しテスト
//  ① Ver. 1.42 ② 色味：昼はゼロ・夜は (18,28,86,0.34)・境目は補間（17:52:30 で中間値）
//  ③ 季節（週替わり）：seasonEn が 冬→春→夏→秋 の週で切り替わる／地面の最頻色が季節で変わる（冬は雪色）
//  ④ 川：冬は氷色 (195,220,238)、夏は水色 (94,167,214)
//  ⑤ 雪：冬の雨の日は snowing=true、釣り判定の天気は「雨」のまま／冬の晴れは snowing=false
//  ⑥ 飾りの季節（decorInfo.season）は実カレンダーではなく週替わり（2026-04-15 は週替わりで秋）
//  ⑦ 冬絵スプライト（house0_win・mill_win・oak_spring/autumn/winter・pine_winter）が生成されている
//  ⑧ 画面：冬と夏・夜と昼でスクリーンショットが変わる
const { chromium } = require('playwright');
const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
const OUT = '/home/user/clockseed/screenshots/';
const fails = [];
const ok = (c, m, x) => { if (c) console.log('  合格 ' + m); else { fails.push(m); console.log('  不合格 ' + m + (x !== undefined ? ' :: ' + JSON.stringify(x) : '')); } };
async function bootAt(b, when, mutate) {
  let ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
  let pg = await ctx.newPage(); await pg.goto(URL); await pg.waitForTimeout(600);
  const FRESH = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save'))); await ctx.close();
  const s = FRESH; mutate && mutate(s);
  ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
  await ctx.addInitScript(v => { if (!sessionStorage.getItem('__booted')) { sessionStorage.setItem('__booted', '1'); localStorage.clear(); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(s));
  pg = await ctx.newPage();
  await pg.clock.setFixedTime(new Date(when).getTime());
  await pg.goto(URL); await pg.waitForTimeout(900);
  await pg.evaluate(() => { const t = document.getElementById('titleScreen'); if (t && getComputedStyle(t).display !== 'none') { const c = document.getElementById('titleContinue'); if (c) c.click(); } });
  await pg.waitForTimeout(300);
  return [ctx, pg];
}
const H = (pg, k, ...a) => pg.evaluate(([k, a]) => { const H = window.__clockseed; return k.split('.').reduce((o, p) => o[p], H)(...a); }, [k, a]);
const town = s => { s.seed = 2; s.tutorial.done = true; s.tutorial.step = 10; s.seenAt = Date.now(); s.townExp = 1550; s.gold = 5000;
  for (const k of ['mill', 'kitchen', 'bakery', 'ranch', 'dairy']) s.buildings[k] = { startedAt: 0, builtAt: 1, jobs: [], lv: 1 }; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

(async () => {
  const b = await chromium.launch();
  // ①② 夏の昼と夜（色味）
  {
    const [ctx, pg] = await bootAt(b, '2026-12-14T12:00:00', town);
    ok((await pg.locator('#titleScreen .tver').innerText()) === 'Ver. 1.63' || (await pg.locator('.tver').first().innerText()) === 'Ver. 1.63', '[タイトル] Ver. 1.44 と出る');
    const noon = await H(pg, 'tint');
    ok(near(noon[3], 0, 0.01), '[色味] 昼は色味ゼロ', noon);
    await pg.screenshot({ path: OUT + 'ext38_summer_noon.png' });
    await ctx.close();
  }
  {
    const [ctx, pg] = await bootAt(b, '2026-12-14T23:00:00', town);
    const night = await H(pg, 'tint');
    ok(near(night[0], 18, 2) && near(night[1], 28, 2) && near(night[2], 86, 2) && near(night[3], 0.34, 0.01), '[色味] 夜は (18,28,86,0.34)', night);
    await pg.screenshot({ path: OUT + 'ext38_summer_night.png' });
    await ctx.close();
  }
  {
    const [ctx, pg] = await bootAt(b, '2026-12-14T17:52:30', town);
    const mid = await H(pg, 'tint');
    ok(near(mid[3], 0.205, 0.02) && near(mid[0], 202, 6), '[色味] 夕→夜の境目は補間される（中間値）', mid);
    const morning = await H(pg, 'tint', new Date('2026-12-14T07:00:00').getTime());
    ok(near(morning[3], 0.04, 0.015) && near(morning[0], 102, 8), '[色味] 朝7時は金の名残り', morning);
    await ctx.close();
  }
  // ③④ 季節と地面・川
  // Ver. 1.63：地面は草地テクスチャ（docs/terrain.json）。期待値は各季節の草地テクスチャの平均色（夏＝テクスチャそのまま、春・秋＝夏との差を足す、冬＝雪色 #edf1f2）
  const expectMode = { winter: [237, 241, 242], spring: [117, 156, 68], summer: [108, 149, 62], autumn: [153, 128, 64] };
  for (const [dt, en] of [['2026-11-30T12:00:00', 'winter'], ['2026-12-07T12:00:00', 'spring'], ['2026-12-14T12:00:00', 'summer'], ['2026-12-21T12:00:00', 'autumn']]) {
    const [ctx, pg] = await bootAt(b, dt, town);
    ok((await H(pg, 'seasonEn')) === en, '[季節] ' + dt.slice(0, 10) + ' は ' + en, await H(pg, 'seasonEn'));
    const mode = await H(pg, 'groundMode');
    const top = mode[0][0], exp = expectMode[en];
    ok(near(top[0], exp[0], 6) && near(top[1], exp[1], 6) && near(top[2], exp[2], 6), '[地面] ' + en + ' の最頻色は季節の草色', { top, exp });
    const ryv = await pg.evaluate(() => window.__clockseed.terrain().riverRowAt(6)); const river = await H(pg, 'groundPx', 100, ryv * 16 + 8);   // Ver1.44：川の行は seed で±1動く
    if (en === 'winter') ok(near(river[0], 195, 25) && near(river[1], 220, 20) && near(river[2], 238, 15), '[川] 冬は氷色', river);
    if (en === 'summer') ok(near(river[0], 69, 25) && near(river[1], 135, 20) && near(river[2], 183, 15), '[川] 夏は水色', river);   // Ver. 1.63：水面テクスチャの平均色 (69,135,183)
    if (en === 'winter') await pg.screenshot({ path: OUT + 'ext38_winter_noon.png' });
    if (en === 'spring') await pg.screenshot({ path: OUT + 'ext38_spring_noon.png' });
    if (en === 'autumn') await pg.screenshot({ path: OUT + 'ext38_autumn_noon.png' });
    await ctx.close();
  }
  // ⑤ 雪の日
  {
    const [ctx, pg] = await bootAt(b, '2027-01-28T12:00:00', town);
    ok((await H(pg, 'snowing')) === true, '[雪] 冬の雨の日は雪が降る');
    const fc = await H(pg, 'fishCond');
    ok(fc.weather === '雨' && fc.season === '冬', '[雪] 釣り判定の天気は「雨」のまま（条件を変えない）', fc);
    await pg.waitForTimeout(600);
    await pg.screenshot({ path: OUT + 'ext38_snowing.png' });
    await ctx.close();
  }
  {
    const [ctx, pg] = await bootAt(b, '2026-11-30T12:00:00', town);
    ok((await H(pg, 'snowing')) === false, '[雪] 冬でも晴れの日は降らない');
    await ctx.close();
  }
  // ⑥⑦ 飾りの季節は週替わり／冬絵スプライト
  {
    const [ctx, pg] = await bootAt(b, '2026-04-15T12:00:00', town);
    const di = await H(pg, 'decorInfo');
    ok(di.season === 'autumn', '[飾り] 2026-04-15（実月は春）でも週替わりの秋になる', di.season);
    const sizes = await H(pg, 'spriteSizes');
    for (const k of ['house0_win', 'house1_win', 'house2_win', 'mill_win', 'kitchen_win', 'museum_win', 'mine_win', 'oak_spring', 'oak_autumn', 'oak_winter', 'pine_winter', 'bush_spring', 'bush_winter'])
      ok(!!sizes[k], '[冬絵] ' + k + ' が生成されている');
    await ctx.close();
  }
  console.log(fails.length ? '=== 不合格 ' + fails.length + '件 ===' : '=== 全て合格 ===');
  await b.close();
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
