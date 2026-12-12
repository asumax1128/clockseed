// 拡張23「柵モード（なぞって一気に置く・片付ける）」の通しテスト
//  ① Ver. 1.41／「柵」ボタンとバー
//  ② なぞり設置：空き地のストロークでまとめて置ける（1マス10G）
//  ③ なぞり撤去：自分の柵のストロークでまとめて片付く（無料）
//  ④ ストロークの種類は最初の1マスで決まる（設置中に柵をなぞっても消えない）
//  ⑤ 実際のマウスなぞりでも置ける／道・引越しモードとは同時に入らない
//  ⑥ ゴールド不足では途中から置けない
const { chromium } = require('playwright');
const UI164 = (pg, id) => pg.evaluate(id => { const e = document.getElementById(id); if (!e || e.offsetParent) return; const bar = e.closest('#editBar'), menu = e.closest('#menuPanel'); if (bar && bar.style.display !== 'flex') document.getElementById('editHud').click(); if (menu && menu.style.display !== 'flex') document.getElementById('menuHud').click(); }, id);   // Ver. 1.64：建設・道・橋・柵・引越しは「つくる」の中、図鑑・交換掲示板は「メニュー」の中。押す前に入れ物を開く
(async () => {
const okPend=async pg=>{for(const id of ['roadOk','fenceOk','plantOk','moveOk'])if(await pg.isVisible('#'+id)){await pg.click('#'+id);await pg.waitForTimeout(120);}};   // Ver. 1.46：なぞり設置は仮置き → 帯の確定ボタンで適用
  const b = await chromium.launch();
  const url = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
  const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(url); await pg.waitForTimeout(400);
  const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  s.tutorial.done = true; s.tutorial.step = 10; s.gold = 5000; s.townExp = 180; s.fences = null; s.storage.wood = 100;   // Lv3（柵はレベルに合わせて作り直させる＝40枚の形）／拡張43：柵は木材で買う
  await pg.evaluate(sv => { localStorage.setItem('clockseed.save', sv); }, JSON.stringify(s));
  await pg.goto(url); await pg.waitForTimeout(600);
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const R = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed.reloc[f](...a), [f, a]);
  const FM = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed.fmode[f](...a), [f, a]);
  const gold = () => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')).gold);
  const wood = () => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')).storage.wood || 0);
  const nFences = async () => (await R(pg, 'fences')).length;

  ok(await pg.locator('.tver').innerText() === 'Ver. 1.64', '① タイトルは Ver. 1.41');
  ok(await pg.locator('#editHud').isVisible(), '① 「編集」ボタンが見える');
  await pg.locator('#editHud').click(); await pg.waitForTimeout(150);
  ok(await pg.locator('#fenceHud').isVisible(), '① 編集バーに「柵」ボタンが見える');
  const n0 = await nFences();
  ok(n0 === 40, '① Lv3の柵は40枚', n0);

  // 置ける空き地を3マス探す
  const free = await pg.evaluate(() => {
    const out = [];
    for (let y = 8; y <= 16 && out.length < 3; y++) for (let x = 22; x <= 30 && out.length < 3; x++)
      if (window.__clockseed.reloc.fenceWhy(x, y) === '') out.push([x, y]);
    return out;
  });
  ok(free.length === 3, '① 置ける空き地が3マスある', JSON.stringify(free));

  // ===== ② なぞり設置 =====
  await UI164(pg,'fenceHud').then(()=>pg.locator('#fenceHud').click()); await pg.waitForTimeout(250);
  ok(await FM(pg, 'mode') && await pg.locator('#fenceBar').isVisible(), '② 柵モードに入りバーが出る');
  await R(pg, 'clearFenceLog');
  await FM(pg, 'resetStroke');
  for (const [x, y] of free) await FM(pg, 'act', x, y);
  ok(await FM(pg, 'kind') === 'build', '② ストロークの種類は設置');
  ok(await nFences() === n0 + 3 && await wood() === 97 && await gold() === 5000, '② 3枚置けて 木材×3（ゴールドは減らない）', await nFences(), await wood(), await gold());
  let log = await R(pg, 'fenceLog');
  ok(log.filter(e => e.did === 'bought').length === 3, '② ログに bought×3');

  // ===== ③ なぞり撤去 =====
  await FM(pg, 'resetStroke');
  for (const [x, y] of free) await FM(pg, 'act', x, y);
  ok(await FM(pg, 'kind') === 'remove', '③ 柵から始めると撤去ストロークになる');
  ok(await nFences() === n0 && await wood() === 97 && await gold() === 5000, '③ 3枚片付いて木材は戻らない（無料・返金なし）', await nFences(), await wood(), await gold());
  log = await R(pg, 'fenceLog');
  ok(log.filter(e => e.did === 'removed').length === 3, '③ ログに removed×3');

  // ===== ④ 設置ストローク中に柵をなぞっても消えない =====
  await FM(pg, 'resetStroke');
  await FM(pg, 'act', free[0][0], free[0][1]);   // 空き地から開始＝設置ストローク
  const someFence = (await R(pg, 'fences'))[0];
  await FM(pg, 'act', someFence[0], someFence[1]);
  ok(await R(pg, 'fenceAt', someFence[0], someFence[1]), '④ 設置ストロークでは既存の柵は消えない');
  await FM(pg, 'resetStroke');
  await FM(pg, 'act', free[0][0], free[0][1]);   // ④で置いた1枚を撤去ストロークで片付ける（後片付け）
  ok(await nFences() === n0, '④ 後片付けで枚数が戻る');

  // ===== ⑤ 実際のマウスなぞり＋相互終了 =====
  const scr = (x, y) => pg.evaluate(([x, y]) => window.__clockseed.road.tileScreen(x, y), [x, y]);
  const p1 = await scr(free[0][0], free[0][1]), p2 = await scr(free[1][0], free[1][1]);
  await pg.mouse.move(p1.x, p1.y); await pg.mouse.down(); await pg.mouse.move(p2.x, p2.y, { steps: 6 }); await pg.mouse.up(); await pg.waitForTimeout(250); await okPend(pg);
  ok(await R(pg, 'fenceAt', free[0][0], free[0][1]) && await R(pg, 'fenceAt', free[1][0], free[1][1]), '⑤ マウスのなぞりで2枚置ける');
  await pg.locator('#editHud').click(); await pg.waitForTimeout(120);
  await UI164(pg,'roadHud').then(()=>pg.locator('#roadHud').click()); await pg.waitForTimeout(250);
  ok(!(await FM(pg, 'mode')) && await pg.evaluate(() => window.__clockseed.road.mode()), '⑤ 道づくりに入ると柵モードを抜ける');
  await pg.locator('#roadExit').click(); await pg.waitForTimeout(200);
  await pg.locator('#editHud').click(); await pg.waitForTimeout(120);
  await UI164(pg,'fenceHud').then(()=>pg.locator('#fenceHud').click()); await pg.waitForTimeout(200);
  await FM(pg, 'resetStroke');
  for (const [x, y] of [free[0], free[1]]) await FM(pg, 'act', x, y);   // ⑤で置いた2枚を片付ける
  ok(await nFences() === n0, '⑤ 後片付けで枚数が戻る');

  // ===== ⑥ ゴールド不足 =====
  await pg.evaluate(() => { const sv = JSON.parse(localStorage.getItem('clockseed.save')); sv.storage.wood = 1; localStorage.setItem('clockseed.save', JSON.stringify(sv)); });   // 拡張43：柵の不足は木材で見る
  await pg.goto(url); await pg.waitForTimeout(600);
  await pg.locator('#editHud').click(); await pg.waitForTimeout(120);
  await UI164(pg,'fenceHud').then(()=>pg.locator('#fenceHud').click()); await pg.waitForTimeout(250);
  await R(pg, 'clearFenceLog');
  await FM(pg, 'resetStroke');
  for (const [x, y] of free.slice(0, 2)) await FM(pg, 'act', x, y);
  ok(await nFences() === n0 + 1, '⑥ 木材×1では1枚だけ置ける', await nFences());
  log = await R(pg, 'fenceLog');
  ok(log.some(e => e.did === 'refused' && e.why === 'wood'), '⑥ 足りない分は wood で断られる');
  await pg.locator('#fenceExit').click(); await pg.waitForTimeout(200);
  ok(!(await FM(pg, 'mode')) && await pg.locator('#fenceBar').isHidden(), '⑥ 終わるボタンで柵モードを抜ける');

  ok(errs.length === 0, 'JSエラーなし', errs.join(';'));
  console.log(fail === 0 ? '=== 全て合格 ===' : '=== 不合格 ' + fail + ' 件 ===');
  await b.close(); process.exit(fail ? 1 : 0);
})();
