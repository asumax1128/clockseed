// 拡張22「レベルアップ時チュートリアル」の通しテスト
//  ① Ver. 1.41
//  ② Lv3：特殊ドリルの行に「時計塔のドリルから遊べます」の説明が付く
//  ③ Lv5：釣りの行（看板タップ・10分）が出る
//  ④ Lv6：採掘の行と「石の道」の行が出る
//  ⑤ Lv16：交換掲示板の説明と「道路」の行が出る（Ver. 1.52 で Lv8 から移動）
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const clone = x => JSON.parse(JSON.stringify(x));
  const LV = [0, 40, 180, 520, 870, 1550, 2160, 2770, 3410, 4100, 4540, 4910, 5250, 5630, 6060, 7470];   // Ver. 1.52 の閾値
  const BK = ['mill', 'kitchen', 'bakery', 'ranch', 'dairy', 'jam', 'restaurant', 'cake'];
  async function boot(save) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    if (save !== undefined) await ctx.addInitScript(s => { if (!sessionStorage.getItem('__booted')) { sessionStorage.setItem('__booted', '1'); localStorage.clear(); if (s) localStorage.setItem('clockseed.save', s); } }, save ? JSON.stringify(save) : '');
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(URL); await pg.waitForTimeout(700);
    return pg;
  }
  let FRESH; { const pg = await boot(null); FRESH = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save'))); await pg.context().close(); }
  function save(lv, exp) { const s = clone(FRESH), T = Date.now(); s.guide = { met: true, opening: true, seen: 10, build: 2, r01: false }; s.tutorial.done = true; s.tutorial.step = 10; s.townExp = exp; s.seenAt = T; for (const k of BK) s.buildings[k] = lv >= 3 ? { startedAt: T - 9e6, builtAt: T - 8e6, job: null, lv: 1 } : null; return s; }
  async function levelUpTo(lv) {
    const pg = await boot(save(lv - 1, LV[lv - 1] - 5));
    await pg.locator('#titleScreen').click({ position: { x: 30, y: 200 } }); await pg.waitForTimeout(200);
    await H(pg, 'gainExp', 5);
    await pg.waitForFunction(() => window.__clockseed.stage9().lvOpen, null, { timeout: 9000 }).catch(() => {});
    await pg.waitForTimeout(400);
    const rows = await pg.$$eval('#lvList li', L => L.map(li => ({ ck: li.querySelector('.ck').textContent, name: li.querySelector('.cwrap span').textContent, desc: (li.querySelector('.cdesc') || {}).textContent || null })));
    return [pg, rows];
  }

  { const pg = await boot(null); ok(await pg.locator('.tver').innerText() === 'Ver. 1.64', '① タイトルは Ver. 1.41'); await pg.context().close(); }

  let [pg, rows] = await levelUpTo(3);
  let sp = rows.find(r => r.ck === '特殊ドリル');
  ok(!!sp && sp.name === 'FACTOR×FACTOR' && sp.desc === '時計塔のドリルから遊べます', '② Lv3 特殊ドリルにやり方の説明', JSON.stringify(sp));
  await pg.context().close();

  [pg, rows] = await levelUpTo(5);
  let fi = rows.find(r => r.ck === '釣り');
  ok(!!fi && fi.desc === '川辺の看板をタップ。竿を仕掛けて10分で引き上げられます', '③ Lv5 釣りの行と説明', JSON.stringify(fi));
  await pg.context().close();

  [pg, rows] = await levelUpTo(6);
  let mi = rows.find(r => r.ck === '採掘'), rd = rows.find(r => r.ck === '道');
  ok(!!mi && mi.desc === '岩山の麓の鉱山をタップ。岩盤を掘ると鉱石が手に入ります', '④ Lv6 採掘の行と説明', JSON.stringify(mi));
  ok(!!rd && rd.name === '石の道' && rd.desc === '「道づくり」で選べます', '④ Lv6 石の道の行', JSON.stringify(rd));
  await pg.screenshot({ path: '/home/user/clockseed/screenshots/ext22_lv6_panel.png' });
  await pg.context().close();

  [pg, rows] = await levelUpTo(16);
  let tr = rows.find(r => r.ck === '交換掲示板'), rd8 = rows.find(r => r.ck === '道');
  ok(!!tr && tr.desc === '上の「メニュー」の「交換掲示板」から開けます', '⑤ Lv16 交換掲示板に開き方の説明', JSON.stringify(tr));
  ok(!!rd8 && rd8.name === '道路', '⑤ Lv16 道路の行', JSON.stringify(rd8));
  await pg.context().close();

  ok(errs.length === 0, 'JSエラーなし', errs.join(';'));
  console.log(fail === 0 ? '=== 全て合格 ===' : '=== 不合格 ' + fail + ' 件 ===');
  await b.close(); process.exit(fail ? 1 : 0);
})();
