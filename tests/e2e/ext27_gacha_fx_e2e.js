// 拡張27「ガチャ演出の修正」の通しテスト
//  ① Ver. 1.42
//  ② 集合フェーズ：全員が歩ききる前に、時間で勝手に進まない（4秒ルールの廃止）。全員そろえば wait へ進む
//  ③ 10連の2個目以降（pop）も空から落ちる分だけ時間がかかる（カードまで約1.05秒）
//  ④ 「スキップ」ボタン：10連で表示され、押すと一気に結果一覧へ。単発では出ない
const { chromium } = require('playwright');
const UI164 = (pg, id) => pg.evaluate(id => { const e = document.getElementById(id); if (!e || e.offsetParent) return; const bar = e.closest('#editBar'), menu = e.closest('#menuPanel'); if (bar && bar.style.display !== 'flex') document.getElementById('editHud').click(); if (menu && menu.style.display !== 'flex') document.getElementById('menuHud').click(); }, id);   // Ver. 1.64：建設・道・橋・柵・引越しは「つくる」の中、図鑑・交換掲示板は「メニュー」の中。押す前に入れ物を開く
(async () => {
  const b = await chromium.launch();
  const url = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  async function boot() {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(url); await pg.waitForTimeout(400);
    const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
    s.tutorial.done = true; s.tutorial.step = 10; s.gold = 99999; s.townExp = 870;
    s.drill.shards = 5000; s.gacha.firstUsed = true; s.gacha.total = 5;
    await pg.evaluate((sv) => { localStorage.setItem('clockseed.save', sv); }, JSON.stringify(s));
    await pg.goto(url); await pg.waitForTimeout(600);
    if (await pg.locator('#titleScreen').isVisible()) { await pg.evaluate(() => document.getElementById('titleContinue').click()); await pg.waitForTimeout(500); }
    return [ctx, pg];
  }
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const tapC = async pg => { await pg.mouse.click(590, 410); await pg.waitForTimeout(120); };
  const waitPhase = async (pg, want, timeout = 14000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) { const i = await H(pg, 'gachaFx'); if (i.phase === want) return i; await pg.waitForTimeout(150); }
    return await H(pg, 'gachaFx');
  };

  let [ctx, pg] = await boot();
  ok(await pg.locator('.tver').innerText() === 'Ver. 1.64', '① タイトルは Ver. 1.44');
  await pg.evaluate(() => document.getElementById('gachaHud').click()); await pg.waitForTimeout(200);

  // ===== ② 集合は時間で進まない =====
  await pg.evaluate(() => { window.__mr = Math.random; Math.random = () => 0.99; });   // UR・14人を固定（ext8と同じ手法）
  await pg.evaluate(() => { [...document.querySelectorAll('#gachaBody .gbtns button')].find(x => x.textContent.includes('1回引く')).click(); });
  await pg.evaluate(() => { Math.random = window.__mr; });
  await pg.waitForTimeout(300);
  let info = await H(pg, 'gachaFx');
  ok(info.active && info.phase === 'gather' && info.signs.n === 14, '② UR・14人で集合が始まる', info.phase, info.signs && info.signs.n);
  await pg.waitForTimeout(4300);   // 旧仕様なら4秒で強制的に wait へ進んでいた
  info = await H(pg, 'gachaFx');
  ok(info.phase === 'gather', '② 4秒を過ぎても、集まりきるまでは gather のまま（勝手にワープしない）', info.phase, 't=' + info.t.toFixed(1));
  info = await waitPhase(pg, 'wait');
  ok(info.phase === 'wait', '② 全員が歩ききると wait へ進む', info.phase);
  await tapC(pg);   // wait → drop
  info = await waitPhase(pg, 'card');
  ok(info.phase === 'card' && info.carded, '② 落下→バースト→カードまで進む');
  await tapC(pg); await pg.waitForTimeout(250);
  info = await H(pg, 'gachaFx');
  ok(!info.active, '② 単発はカードのタップで閉じる');

  // ===== ③ 10連：2個目も空から落ちる =====
  await pg.evaluate(() => { const bs = [...document.querySelectorAll('#gachaBody .dacts button')]; const t = bs.find(x => x.textContent.includes('もう10連')) || [...document.querySelectorAll('#gachaBody .gbtns button')].find(x => x.textContent.includes('10連')); t.click(); });
  await pg.waitForTimeout(300);
  info = await H(pg, 'gachaFx');
  ok(info.active && info.n === 10, '③ 10連の演出が始まる');
  ok(await pg.locator('#gachaAll').isVisible() && (await pg.locator('#gachaAll').innerText()) === 'スキップ', '④ 10連では「スキップ」ボタンが出る');
  await tapC(pg);   // gather → wait
  await tapC(pg);   // wait → drop
  info = await waitPhase(pg, 'card');
  ok(info.phase === 'card' && info.i === 0, '③ 1個目のカードが出る');
  await tapC(pg);   // card → pop（2個目）
  await pg.waitForTimeout(120);
  info = await H(pg, 'gachaFx');
  ok(info.phase === 'pop' && info.i === 1, '③ 2個目は pop（落下演出）に入る', info.phase);
  const t0 = Date.now();
  info = await waitPhase(pg, 'card', 5000);
  const dur = (Date.now() - t0) / 1000;
  ok(info.phase === 'card' && dur >= 0.75, '③ 2個目も落ちてからカードになる（pop の長さ ' + dur.toFixed(2) + '秒／旧仕様は約0.68秒）', dur.toFixed(2));
  // ===== ④ スキップで一気に一覧へ =====
  await pg.evaluate(() => document.getElementById('gachaAll').click()); await pg.waitForTimeout(250);
  info = await H(pg, 'gachaFx');
  ok(!info.active && await pg.locator('#gachaBody .ggrid .gcard').count() === 10, '④ スキップで結果一覧（10枚）が一気に出る');
  await ctx.close();

  // ===== ⑤ テストモード即完成：鉱山があっても止まらない・建物が建つ・掘れる・上限も外れる =====
  {
    [ctx, pg] = await boot();
    const errBase = errs.length;
    pg.on('dialog', async d => { await d.accept('1125'); });
    // 鉱山は町Lv6で開くので、町経験値を上げて読み直す（boot は Lv5 の町）
    await pg.evaluate(() => { const s = JSON.parse(localStorage.getItem('clockseed.save')); s.townExp = 1550; localStorage.setItem('clockseed.save', JSON.stringify(s)); });
    await pg.goto(url); await pg.waitForTimeout(600);
    if (await pg.locator('#titleScreen').isVisible()) { await pg.evaluate(() => document.getElementById('titleContinue').click()); await pg.waitForTimeout(500); }
    await pg.evaluate(() => { const v = document.querySelector('.tver'); for (let i = 0; i < 5; i++) v.click(); });
    await pg.waitForTimeout(400);
    await pg.locator('#devHud').click(); await pg.waitForTimeout(250);
    await pg.locator('#devInstantBtn').click(); await pg.waitForTimeout(250);
    ok(await H(pg, 'devInstant'), '⑤ 即完成をONにできる');
    await pg.locator('#devClose').click(); await pg.waitForTimeout(200);
    // 建物：粉ひき所の建設がすぐ終わる
    await UI164(pg,'buildHud').then(()=>pg.locator('#buildHud').click()); await pg.waitForTimeout(300);
    await pg.evaluate(() => document.querySelector('#brow_mill button').click()); await pg.waitForTimeout(300);
    await pg.evaluate(() => { const H = window.__clockseed, home = H.reloc.home().mill; H.reloc.place(home.tx, home.ty); }); await pg.waitForTimeout(800);
    let sv = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
    ok(sv.buildings.mill && sv.buildings.mill.builtAt <= Date.now() + 1000, '⑤ 即完成ONで建物がすぐ建つ', sv.buildings.mill && sv.buildings.mill.builtAt - Date.now());
    await pg.evaluate(() => { document.getElementById('facPanel').style.display = 'none'; });
    // 鉱山：掘るとすぐ終わる（旧バグ：例外で画面ループが止まっていた）
    await pg.evaluate(() => { const F = window.__clockseed.mtn().foot; window.__clockseed.camSet(F.x, F.y - 20, 1.6); }); await pg.waitForTimeout(250);   // Ver. 1.47：鉱山は岩山の麓
    const mc = await pg.evaluate(() => window.__clockseed.mineCenter());
    await pg.mouse.click(mc.x, mc.y); await pg.waitForTimeout(500);
    await pg.locator('#mineCell_0').click(); await pg.waitForTimeout(800);
    let mine = await H(pg, 'mine');
    ok(mine.floors[mine.cur][0].s === 2, '⑤ 即完成ONで掘削がすぐ終わる', JSON.stringify(mine.floors[mine.cur][0]));
    // 1日上限：digs を上限超えにしておいても、テスト中は掘れる
    await pg.evaluate(() => { document.getElementById('minePanel').style.display = 'none'; });
    sv = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
    sv.mine.digs = 99;
    await pg.evaluate((x) => { localStorage.setItem('clockseed.save', x); }, JSON.stringify(sv));
    await pg.goto(url); await pg.waitForTimeout(700);
    if (await pg.locator('#titleScreen').isVisible()) { await pg.evaluate(() => document.getElementById('titleContinue').click()); await pg.waitForTimeout(400); }
    await pg.evaluate(() => { const v = document.querySelector('.tver'); for (let i = 0; i < 5; i++) v.click(); });
    await pg.waitForTimeout(400);
    await pg.locator('#devHud').click(); await pg.waitForTimeout(250);
    await pg.locator('#devInstantBtn').click(); await pg.waitForTimeout(250);
    await pg.locator('#devClose').click(); await pg.waitForTimeout(200);
    await pg.evaluate(() => { const F = window.__clockseed.mtn().foot; window.__clockseed.camSet(F.x, F.y - 20, 1.6); }); await pg.waitForTimeout(250);   // Ver. 1.47：鉱山は岩山の麓
    const mc2 = await pg.evaluate(() => window.__clockseed.mineCenter());
    await pg.mouse.click(mc2.x, mc2.y); await pg.waitForTimeout(500);
    const idx = await pg.evaluate(() => { const M = window.__clockseed.mine(); return M.floors[M.cur].findIndex(c => c.s === 0); });
    await pg.locator('#mineCell_' + idx).click(); await pg.waitForTimeout(800);
    mine = await H(pg, 'mine');
    ok(mine.floors[mine.cur][idx].s === 2, '⑤ テスト中は1日の掘削上限を超えて掘れる', 'digs表示=' + mine.digs);
    ok(errs.length === errBase, '⑤ 画面ループが止まる例外が出ていない', errs.slice(errBase).join(' | '));
    await ctx.close();
  }

  // ===== ⑥ 博物館（スマホ）：ボタンがカードの中に収まり、行が重ならない =====
  {
    const ctx2 = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const pg2 = await ctx2.newPage(); pg2.on('pageerror', e => errs.push(e.message));
    await pg2.goto(url); await pg2.waitForTimeout(400);
    const s6 = await pg2.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
    s6.tutorial.done = true; s6.tutorial.step = 10; s6.gold = 99999; s6.townExp = 1550;
    s6.buildings.museum = { startedAt: 0, builtAt: 1, jobs: [], lv: 1 };   // 拡張42：博物館は建設式なので建てた状態にする
    s6.storage = { wheat: 3, carrot: 2, potato: 1, tomato: 1, corn: 1, strawberry: 1, pumpkin: 1, grape: 1 };
    await pg2.evaluate((x) => { localStorage.setItem('clockseed.save', x); }, JSON.stringify(s6));
    await pg2.goto(url); await pg2.waitForTimeout(600);
    if (await pg2.locator('#titleScreen').isVisible()) { await pg2.evaluate(() => document.getElementById('titleContinue').click()); await pg2.waitForTimeout(400); }
    await pg2.evaluate(() => window.__clockseed.camSet(409, -32, 1.6)); await pg2.waitForTimeout(250);   /* 拡張34：博物館の移設先 */
    const mc = await pg2.evaluate(() => window.__clockseed.museumCenter());
    await pg2.mouse.click(mc.x, mc.y); await pg2.waitForTimeout(600);
    const rows = await pg2.evaluate(() => [...document.querySelectorAll('#museumBody .mchip')].slice(0, 8).map(chip => {
      const r = chip.getBoundingClientRect(), btn = chip.querySelector('button'), br = btn ? btn.getBoundingClientRect() : null;
      return { t: r.top, b: r.bottom, btnT: br && br.top, btnB: br && br.bottom };
    }));
    ok(rows.length === 8 && rows.every(r => !r.btnT || (r.btnT >= r.t - 1 && r.btnB <= r.b + 1)), '⑥ 寄贈ボタンがカードの中に収まる', JSON.stringify(rows[0]));
    ok(rows[4].t >= rows[0].b - 1, '⑥ 次の行のカードと重ならない', Math.round(rows[4].t) + '>=' + Math.round(rows[0].b));
    await ctx2.close();
  }
  ok(errs.length === 0, 'JSエラーなし', errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fail === 0 ? '=== ext27 全て合格 ===' : '=== ext27 不合格 ' + fail + '件 ===');
  process.exit(fail ? 1 : 0);
})();
