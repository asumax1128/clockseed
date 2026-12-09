// 拡張19（フェーズ3）「釣り」の通しテスト
//  ① Ver. 1.41／魚10種・魚料理3品のデータ／魚も魚料理も注文に出ない
//  ② 条件（季節・時間帯）の判定と、スポットごとの候補
//  ③ 町Lv4では開かない／Lv5で開く
//  ④ 竿を仕掛ける（10分・結果は仕掛けた時点で決まる）→引き上げて倉庫へ
//  ⑤ ヌシは倉庫に入らず記録される
//  ⑥ キッチンで魚の塩焼きを作って受け取れる
//  ⑦ 古いセーブ（fish 無し）でも初期状態で開ける
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const url = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const st = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const T0 = Date.now();
  const built = (o = {}) => Object.assign({ startedAt: T0 - 9e6, builtAt: T0 - 8e6, jobs: [], lv: 1 }, o);
  async function boot(mutate) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(url); await pg.waitForTimeout(400);
    const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
    s.tutorial.done = true; s.tutorial.step = 10; s.gold = 99999; s.seed = 2;   // 拡張43：横向きの川に固定（釣り場の位置が安定する）
    if (mutate) mutate(s);
    await pg.evaluate((sv) => { localStorage.setItem('clockseed.save', sv); }, JSON.stringify(s));
    await pg.goto(url); await pg.waitForTimeout(600);
    return [ctx, pg];
  }
  const openFish = async pg => { await H(pg, 'camSet', 264, 300, 2); await pg.waitForTimeout(300); const c = await H(pg, 'fishCenter'); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(350); };
  const openFac = async (pg, k) => { for (let i = 0; i < 6 && await pg.locator('#zoomOut').isEnabled(); i++) { await pg.locator('#zoomOut').click(); await pg.waitForTimeout(80); } await pg.waitForTimeout(500); const c = await H(pg, 'facCenter', k); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(300); };

  // ===== ① データと注文の除外 =====
  let [ctx, pg] = await boot(s => { s.townExp = 1550; s.buildings.kitchen = built(); });
  ok(await pg.locator('.tver').innerText() === 'Ver. 1.56', '① タイトルは Ver. 1.41');
  const C = await H(pg, 'constants');
  ok(['shioyaki', 'kanroni', 'meuniere'].every(k => C.RECIPES[k] && C.RECIPES[k].building === 'kitchen'), '① 魚料理3品はキッチンのレシピ');
  ok(['dojou', 'oikawa', 'funa', 'wakasagi', 'koi', 'ayu', 'namazu', 'bass', 'nijimasu', 'unagi'].every(k => C.ITEMS[k] && C.ITEMS[k].price > 0), '① 魚10種が単価つきで登録されている');
  ok(await pg.evaluate(() => ['ayu', 'unagi', 'shioyaki', 'meuniere'].every(k => window.__clockseed.avail(k) === false)), '① 魚も魚料理も注文に出ない');
  // ===== ② 条件と候補（冬の朝で固定） =====
  const tWinter = new Date(2026, 11, 2, 8, 0).getTime();   // 拡張20：季節は週替わり。2026-11-30の週＝冬
  const cond = await H(pg, 'fishCond', tWinter);
  ok(cond.season === '冬' && cond.band === '朝', '② 12月2日8時は 冬（11/30の週）・朝', JSON.stringify(cond));
  const cand0 = await H(pg, 'fishCand', 0, tWinter), cand2 = await H(pg, 'fishCand', 2, tWinter);
  ok(cand0.includes('wakasagi') && cand0.includes('dojou') && !cand0.includes('ayu') && !cand0.includes('unagi'), '② 冬の朝の候補（ワカサギ○・アユ×・ウナギ×）', cand0.join(','));
  ok(!cand2.includes('nijimasu') && !cand0.includes('bass'), '② スポット限定（ニジマスは西だけ・バスは東だけ）');
  const tNight = new Date(2026, 11, 16, 22, 0).getTime();   // 12月14日の週＝夏
  const candN = await H(pg, 'fishCand', 1, tNight);
  ok(candN.includes('unagi') && candN.includes('namazu') && !candN.includes('oikawa'), '② 夏（12/14の週）の夜の候補（ウナギ・ナマズ○・オイカワ×）', candN.join(','));
  await ctx.close();

  // ===== ③ 解放レベル =====
  [ctx, pg] = await boot(s => { s.townExp = 520; });   // 町Lv4（川なし）
  await openFish(pg);
  ok(await pg.locator('#fishPanel').isHidden(), '③ 町Lv4では釣りパネルは開かない');
  await ctx.close();
  [ctx, pg] = await boot(s => { s.townExp = 870; });   // 町Lv5
  await openFish(pg);
  ok(await pg.locator('#fishPanel').isVisible() && (await pg.locator('#fishBody').innerText()).includes('今日の天気'), '③ 町Lv5で釣りが開く（条件の表示つき）');
  ok((await pg.locator('#fishBody .frow').count()) === 3, '③ スポットは3つ');
  // ===== ④ 仕掛ける→引き上げる =====
  const before = Date.now();
  await pg.locator('#fishSet_1').click(); await pg.waitForTimeout(200);
  let s = await st(pg);
  const sp = s.fish.spots[1];
  ok(sp && sp.at >= before + 9 * 60 * 1000 && sp.at <= Date.now() + 10 * 60 * 1000 && typeof sp.res === 'string', '④ 仕掛けると10分タイマーと結果が保存される（Ver. 1.52：30分→10分）');
  ok((await pg.locator('#fishSet_1').count()) === 0, '④ 仕掛け中は二重に仕掛けられない');
  await pg.evaluate(() => { const sv = JSON.parse(localStorage.getItem('clockseed.save')); sv.fish.spots[1].at = Date.now() - 1000; sv.fish.spots[1].res = 'koi'; localStorage.setItem('clockseed.save', JSON.stringify(sv)); });
  await pg.goto(url); await pg.waitForTimeout(600);
  await openFish(pg);
  const koiBefore = (await st(pg)).storage.koi || 0;
  await pg.locator('#fishGet_1').click(); await pg.waitForTimeout(200);
  s = await st(pg);
  ok((s.storage.koi || 0) === koiBefore + 1 && s.fish.spots[1] === null, '④ 引き上げるとコイが倉庫に入り、スポットが空く');
  ok((await pg.locator('#fishBody').innerText()).includes('コイ が釣れました'), '④ 釣果の知らせが出る');
  await ctx.close();

  // ===== ⑤ ヌシは記録制 =====
  [ctx, pg] = await boot(s => { s.townExp = 870; s.fish = { spots: [{ at: T0 - 1000, res: 'goldkoi' }, null, null], nushi: {} }; });
  await openFish(pg);
  await pg.locator('#fishGet_0').click(); await pg.waitForTimeout(200);
  s = await st(pg);
  const F = await H(pg, 'fish');
  ok(F.nushi.goldkoi && F.nushi.goldkoi.count === 1 && typeof F.nushi.goldkoi.first === 'string', '⑤ ヌシが記録される（回数と初回の日付）');
  ok(!s.storage.goldkoi, '⑤ ヌシは倉庫に入らない');
  ok((await pg.locator('#fishBody').innerText()).includes('ヌシ'), '⑤ ヌシの知らせが出る');
  await ctx.close();

  // ===== ⑥ キッチンで魚料理 =====
  [ctx, pg] = await boot(s => { s.townExp = 1550; s.buildings.kitchen = built(); s.storage.ayu = 1; });
  await openFac(pg, 'kitchen');
  ok((await pg.locator('#facJob_shioyaki').count()) === 1, '⑥ キッチンに魚の塩焼きの開始ボタンがある');
  await pg.locator('#facJob_shioyaki').click(); await pg.waitForTimeout(200);
  s = await st(pg);
  ok(s.buildings.kitchen.jobs.length === 1 && s.storage.ayu === 0, '⑥ アユ×1を消費して開始できた');
  await pg.evaluate(() => { const sv = JSON.parse(localStorage.getItem('clockseed.save')); sv.buildings.kitchen.jobs[0].readyAt = Date.now() - 1000; localStorage.setItem('clockseed.save', JSON.stringify(sv)); });
  await pg.goto(url); await pg.waitForTimeout(600);
  await openFac(pg, 'kitchen');
  await pg.locator('#facCollect_0').click(); await pg.waitForTimeout(200);
  s = await st(pg);
  ok(s.storage.shioyaki === 1, '⑥ 受け取ると魚の塩焼き×1が倉庫に入る');
  await ctx.close();

  // ===== ⑦ 古いセーブ（fish 無し） =====
  [ctx, pg] = await boot(s => { s.townExp = 870; delete s.fish; });
  await openFish(pg);
  const F2 = await H(pg, 'fish');
  ok(F2 && Array.isArray(F2.spots) && F2.spots.length === 3 && (await pg.locator('#fishBody .frow').count()) === 3, '⑦ fish の無いセーブでも初期状態で開ける');
  await ctx.close();

  ok(errs.length === 0, 'JSエラーなし', errs.join(';'));
  console.log(fail === 0 ? '=== 全て合格 ===' : '=== 不合格 ' + fail + ' 件 ===');
  await b.close(); process.exit(fail ? 1 : 0);
})();
