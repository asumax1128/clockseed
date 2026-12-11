// 拡張16「道の種類」の通しテスト
//  ① タイトル Ver. 1.42／道バーに種類ボタン3つ（Lv8では全て有効）
//  ② 土の道：10G・保存は [x,y]・タイルは DIRT(3)
//  ③ 石の道：30G・保存は [x,y,1]・タイルは STONE(2)
//  ④ 道路：50G・保存は [x,y,2]・タイルは ASPHALT(12)
//  ⑤ 貼り替え：違う種類で自分の道をタップ → 差額だけ払う（土→石 20G）。安い種類へは無料
//  ⑥ 取り除き：同じ種類を選んでタップ → 今までどおり除去（返金なし）
//  ⑦ 解放Lv：Lv5では石・道路ボタンが無効。無理に選んでも敷けない（locked）
//  ⑧ 読み込み：[x,y]／[x,y,1]／[x,y,2] がそのまま復元され、タイルも種類どおり
const { chromium } = require('playwright');
(async () => {
const okPend=async pg=>{for(const id of ['roadOk','fenceOk','plantOk','moveOk'])if(await pg.isVisible('#'+id)){await pg.click('#'+id);await pg.waitForTimeout(120);}};   // Ver. 1.46：なぞり設置は仮置き → 帯の確定ボタンで適用
  const b = await chromium.launch();
  const url = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  const R = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed.road[f](...a), [f, a]);
  const st = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  async function boot(mutate) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    const pg0 = await ctx.newPage(); await pg0.goto(url); await pg0.waitForTimeout(400);
    const s = await pg0.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
    s.tutorial.done = true; s.tutorial.step = 10; s.gold = 10000; s.townExp = 7470;   // Ver. 1.52：道路は Lv16 から
    if (mutate) mutate(s);
    await pg0.evaluate((sv) => { localStorage.setItem('clockseed.save', sv); }, JSON.stringify(s));
    await pg0.goto(url); await pg0.waitForTimeout(600);
    pg0.on('pageerror', e => errs.push(e.message));
    return [ctx, pg0];
  }
  async function okTiles(pg, n) {
    const keys = await R(pg, 'ok'); const out = [];
    for (const k of keys) {
      const [x, y] = k.split(',').map(Number);
      const c = await R(pg, 'tileScreen', x, y);
      if (c.x > 30 && c.x < 1150 && c.y > 200 && c.y < 700) { out.push([x, y, c]); if (out.length >= n) break; }
    }
    return out;
  }
  const tap = async (pg, c) => { await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(90); await okPend(pg); };

  // ===== Lv8：全種類 =====
  let [ctx, pg] = await boot(null);
  ok(await pg.locator('.tver').innerText() === 'Ver. 1.61', '① タイトルは Ver. 1.44');
  await R(pg, 'set', true); await pg.waitForTimeout(150);
  const btns = await pg.locator('#roadTypes .rtype').count();
  const dis = await pg.evaluate(() => [...document.querySelectorAll('#roadTypes .rtype')].map(b => b.disabled));
  ok(btns === 3 && dis.every(d => !d), '① 種類ボタン3つ・Lv16では全て有効（Ver. 1.52：道路は Lv16）', JSON.stringify(dis));
  const tiles = await okTiles(pg, 3);
  ok(tiles.length === 3, '敷けるマスが3つ以上ある', tiles.length);
  const [d, s1, a] = tiles;
  await tap(pg, d[2]);
  let roads = await R(pg, 'roads'), gold = (await st(pg)).gold;
  ok(roads.some(r => r[0] === d[0] && r[1] === d[1] && r.length === 2) && gold === 9990 && (await R(pg, 'tile', d[0], d[1])) === 3, '② 土の道：[x,y]・−10G・タイルDIRT', JSON.stringify(roads), gold);
  await R(pg, 'setType', 1);
  await tap(pg, s1[2]);
  roads = await R(pg, 'roads'); gold = (await st(pg)).gold;
  ok(roads.some(r => r[0] === s1[0] && r[1] === s1[1] && r[2] === 1) && gold === 9960 && (await R(pg, 'tile', s1[0], s1[1])) === 2, '③ 石の道：[x,y,1]・−30G・タイルSTONE', gold);
  await R(pg, 'setType', 2);
  await tap(pg, a[2]);
  roads = await R(pg, 'roads'); gold = (await st(pg)).gold;
  ok(roads.some(r => r[0] === a[0] && r[1] === a[1] && r[2] === 2) && gold === 9910 && (await R(pg, 'tile', a[0], a[1])) === 12, '④ 道路：[x,y,2]・−50G・タイルASPHALT', gold);
  await R(pg, 'setType', 1);
  await tap(pg, d[2]);
  roads = await R(pg, 'roads'); gold = (await st(pg)).gold;
  const log1 = await R(pg, 'log');
  ok(roads.some(r => r[0] === d[0] && r[1] === d[1] && r[2] === 1) && gold === 9890 && log1.some(e => e.did === 'retyped'), '⑤ 貼り替え 土→石：差額 −20G', gold);
  await R(pg, 'setType', 0);
  await tap(pg, a[2]);
  roads = await R(pg, 'roads'); gold = (await st(pg)).gold;
  ok(roads.some(r => r[0] === a[0] && r[1] === a[1] && r.length === 2) && gold === 9890, '⑤ 貼り替え 道路→土：無料', gold);
  await tap(pg, a[2]);
  roads = await R(pg, 'roads'); gold = (await st(pg)).gold;
  ok(!roads.some(r => r[0] === a[0] && r[1] === a[1]) && gold === 9890, '⑥ 同じ種類でタップ → 取り除き（返金なし）', gold);
  await ctx.close();

  // ===== Lv5：解放前 =====
  [ctx, pg] = await boot(s => { s.townExp = 870; });
  await R(pg, 'set', true); await pg.waitForTimeout(150);
  const dis5 = await pg.evaluate(() => [...document.querySelectorAll('#roadTypes .rtype')].map(x => x.disabled));
  ok(dis5[0] === false && dis5[1] === true && dis5[2] === true, '⑦ Lv5では石・道路ボタンが無効', JSON.stringify(dis5));
  const t5 = await okTiles(pg, 1);
  await R(pg, 'setType', 2);
  await tap(pg, t5[0][2]);
  roads = await R(pg, 'roads'); gold = (await st(pg)).gold;
  const log5 = await R(pg, 'log');
  ok(roads.length === 0 && gold === 10000 && log5.some(e => e.did === 'refused' && e.why === 'locked'), '⑦ 未解放の種類は敷けない（locked）', JSON.stringify(log5.slice(-2)));
  await ctx.close();

  // ===== 読み込みの復元 =====
  [ctx, pg] = await boot(s => { s.roads = [[2, 9], [3, 9, 1], [4, 9, 2]]; });
  roads = await R(pg, 'roads');
  const tt = [await R(pg, 'tile', 2, 9), await R(pg, 'tile', 3, 9), await R(pg, 'tile', 4, 9)];
  ok(roads.length === 3 && tt[0] === 3 && tt[1] === 2 && tt[2] === 12, '⑧ 保存の種類が復元されタイルも一致', JSON.stringify(roads), JSON.stringify(tt));
  await ctx.close();

  ok(errs.length === 0, 'JSエラーなし', errs.join(';'));
  console.log(fail === 0 ? '=== 全て合格 ===' : '=== 不合格 ' + fail + ' 件 ===');
  await b.close(); process.exit(fail ? 1 : 0);
})();
