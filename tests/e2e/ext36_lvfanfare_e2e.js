// 拡張36 レベルアップ演出の強化：① パネル表示から約3秒はタップ・キーで閉じられない（演出中表示）
//  ② 終われば「タップで閉じる」に戻って閉じられる ③ 作物・施設・レシピの行に詳しい説明が付く
//  ④ 直近のレベルアップがセーブされ、図鑑の「見直す」から演出なしで読み返せる ⑤ チュートリアル中は今までどおりすぐ閉じられる
const { chromium } = require('playwright');
const UI164 = (pg, id) => pg.evaluate(id => { const e = document.getElementById(id); if (!e || e.offsetParent) return; const bar = e.closest('#editBar'), menu = e.closest('#menuPanel'); if (bar && bar.style.display !== 'flex') document.getElementById('editHud').click(); if (menu && menu.style.display !== 'flex') document.getElementById('menuHud').click(); }, id);   // Ver. 1.64：建設・道・橋・柵・引越しは「つくる」の中、図鑑・交換掲示板は「メニュー」の中。押す前に入れ物を開く
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => { const P = f.split('.'); let o = window.__clockseed; for (let i = 0; i < P.length - 1; i++) o = o[P[i]]; return o[P[P.length - 1]](...a); }, [f, a]);
  const clone = x => JSON.parse(JSON.stringify(x));
  const LV = [0, 40, 180, 520, 870];
  async function boot(save) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    if (save !== undefined) await ctx.addInitScript(s => { if (!sessionStorage.getItem('__booted')) { sessionStorage.setItem('__booted', '1'); localStorage.clear(); if (s) localStorage.setItem('clockseed.save', s); } }, save ? JSON.stringify(save) : '');
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(URL); await pg.waitForTimeout(700);
    return pg;
  }
  let FRESH; { const pg = await boot(null); FRESH = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save'))); await pg.context().close(); }
  function saveAt(lv, done) { const s = clone(FRESH); s.townExp = LV[lv - 1]; s.guide = { met: true, opening: true, seen: 10, build: 2, r01: false };  if (done) { s.tutorial.done = true; s.tutorial.step = 10; } return s; }
  const rows = pg => pg.$$eval('#lvList li', L => L.map(li => ({ ck: li.querySelector('.ck').textContent, name: li.querySelector('.cwrap span').textContent, desc: (li.querySelector('.cdesc') || {}).textContent || null })));
  const ctap = pg => pg.evaluate(() => document.querySelector('#lvPanel .ctap').textContent);

  // ===== ①② 演出中は閉じられない → 終われば閉じられる =====
  {
    const pg = await boot(saveAt(1, true));
    await pg.locator('#titleScreen').click({ position: { x: 30, y: 200 } }); await pg.waitForTimeout(200);
    await H(pg, 'gainExp', 40);
    await pg.waitForFunction(() => window.__clockseed.stage9().lvOpen, null, { timeout: 9000 }).catch(() => {});
    const s9 = await H(pg, 'stage9');
    ok(s9.lvOpen && s9.lvPanel.fanfare === true && s9.lvFanfareMs > 1000, '① 演出中フラグが立ち、残り時間が返る', JSON.stringify({ fanfare: s9.lvPanel && s9.lvPanel.fanfare, ms: s9.lvFanfareMs }));
    ok((await ctap(pg)) === '♪ お祝いの演出中 ♪', '① 演出中は「♪ お祝いの演出中 ♪」と出る', await ctap(pg));
    await pg.locator('#lvPanel').click({ position: { x: 10, y: 10 } }); await pg.waitForTimeout(200);
    ok((await H(pg, 'stage9')).lvOpen, '① 演出中のタップでは閉じない');
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(150);
    ok((await H(pg, 'stage9')).lvOpen, '① 演出中はキーでも閉じない');
    await pg.waitForFunction(() => window.__clockseed.stage9().lvFanfareMs <= 0, null, { timeout: 8000 }).catch(() => {});
    await pg.waitForFunction(() => document.querySelector('#lvPanel .ctap').textContent === 'タップで閉じる', null, { timeout: 8000 }).catch(() => {});
    ok((await ctap(pg)) === 'タップで閉じる', '② 演出が終わると「タップで閉じる」に戻る', await ctap(pg));
    await pg.locator('#lvPanel').click({ position: { x: 10, y: 10 } }); await pg.waitForTimeout(200);
    ok(!(await H(pg, 'stage9')).lvOpen, '② 演出のあとはタップで閉じられる');
    await pg.context().close();
  }

  // ===== ③ 詳しい説明 =====
  {
    const pg = await boot(saveAt(1, true));
    await pg.locator('#titleScreen').click({ position: { x: 30, y: 200 } }); await pg.waitForTimeout(200);
    await H(pg, 'gainExp', 40);   // Lv2：じゃがいも・製粉所・キッチン
    await pg.waitForFunction(() => window.__clockseed.stage9().lvOpen, null, { timeout: 9000 }).catch(() => {});
    const rs = await rows(pg);
    const pot = rs.find(r => r.name === 'じゃがいも'), mill = rs.find(r => r.name === '製粉所');
    ok(!!pot && pot.desc === '6分で育ち、1区画で2個とれます（1個30G）。加工ではポテトフライ・野菜スープの材料になります', '③ 作物の行に育ち方と使い道', JSON.stringify(pot));
    ok(!!mill && mill.desc === '小麦粉が作れます。進化すると加工が速くなり、同時に作れる数が増えます', '③ 施設の行に作れる物と進化の話', JSON.stringify(mill));
    await pg.context().close();
    const pg3 = await boot(saveAt(2, true));
    await pg3.locator('#titleScreen').click({ position: { x: 30, y: 200 } }); await pg3.waitForTimeout(200);
    await H(pg3, 'gainExp', 140);   // Lv3：野菜スープ（レシピ行）
    await pg3.waitForFunction(() => window.__clockseed.stage9().lvOpen, null, { timeout: 9000 }).catch(() => {});
    const rs3 = await rows(pg3);
    const soup = rs3.find(r => r.name === '野菜スープ');
    ok(!!soup && soup.desc === '材料はにんじん×1＋トマト×1＋じゃがいも×1。1個180Gで、町の注文にも出ます', '③ レシピの行に材料と値段', JSON.stringify(soup));
    await pg3.context().close();
  }

  // ===== ④ 見直し =====
  {
    const pg = await boot(saveAt(1, true));
    await pg.locator('#titleScreen').click({ position: { x: 30, y: 200 } }); await pg.waitForTimeout(200);
    await H(pg, 'gainExp', 40);
    await pg.waitForFunction(() => window.__clockseed.stage9().lvOpen, null, { timeout: 9000 }).catch(() => {});
    const note = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')).lvNote);
    ok(!!note && note.lv === 2 && note.from === 1, '④ 直近のレベルアップがセーブに残る', JSON.stringify(note));
    await pg.context().close();
    const pg2 = await boot(saveAt(2, true));   // lvNote は引き継がれないので、もう一度作る
    await pg2.evaluate(n => { const s = JSON.parse(localStorage.getItem('clockseed.save')); s.lvNote = n; localStorage.setItem('clockseed.save', JSON.stringify(s)); }, note);
    await pg2.reload(); await pg2.waitForTimeout(700);
    await pg2.locator('#titleScreen').click({ position: { x: 30, y: 200 } }); await pg2.waitForTimeout(200);
    await UI164(pg2,'dexHud').then(()=>pg2.locator('#dexHud').click()); await pg2.locator('#dexLvReview').waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});   // 直し回：重いときに 300ms では間に合わないことがある
    ok(await pg2.locator('#dexLvReview').isVisible(), '④ 図鑑に「直近のレベルアップを見直す」ボタンが出る');
    await pg2.locator('#dexLvReview').click(); await pg2.waitForTimeout(300);
    const s9 = await H(pg2, 'stage9');
    ok(s9.lvOpen && s9.lvPanel.lv === 2 && s9.lvPanel.fanfare === false, '④ 見直しは演出なしで開く', JSON.stringify(s9.lvPanel && { lv: s9.lvPanel.lv, fanfare: s9.lvPanel.fanfare }));
    await pg2.locator('#lvPanel').click({ position: { x: 10, y: 10 } }); await pg2.waitForTimeout(200);
    ok(!(await H(pg2, 'stage9')).lvOpen, '④ 見直しはすぐ閉じられる');
    await pg2.context().close();
  }

  // ===== ⑤ チュートリアル中はすぐ閉じられる =====
  {
    const pg = await boot(saveAt(1, false));
    await pg.locator('#titleScreen').click({ position: { x: 30, y: 200 } }); await pg.waitForTimeout(200);
    await H(pg, 'gainExp', 40);
    await pg.waitForFunction(() => window.__clockseed.stage9().lvOpen, null, { timeout: 9000 }).catch(() => {});
    const s9 = await H(pg, 'stage9');
    ok(s9.lvOpen && s9.lvPanel.fanfare === false, '⑤ チュートリアル中は演出ロックなし', JSON.stringify(s9.lvPanel && s9.lvPanel.fanfare));
    await pg.locator('#lvPanel').click({ position: { x: 10, y: 10 } }); await pg.waitForTimeout(200);
    ok(!(await H(pg, 'stage9')).lvOpen, '⑤ チュートリアル中はすぐ閉じられる');
    await pg.context().close();
  }

  ok(errs.length === 0, 'JSエラーなし', errs.slice(0, 3).join(' | '));
  console.log(fail ? '=> 不合格 ' + fail + '件' : '=> 全て合格');
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
