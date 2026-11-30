// タイトル画面「はじめから／つづきから」分割の通しテスト
//  ① セーブなし：ボタンは「はじめから」だけ。押すとそのまま始まり、チュートリアルになる
//  ② セーブあり：「つづきから」と「はじめから」の両方が出る。「つづきから」でセーブのまま始まる
//  ③ セーブありで「はじめから」：確認が出る。「やめる」では何も消えずタイトルに戻る。
//     「消して始める」でセーブ（予備のバックアップ含む）が消え、読み直しの直後はタイトルを出さずに新規で始まる
//  ④ 背景タップでも「つづきから」で始まる（従来の操作の互換）
//  ⑤ JS エラー 0
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const FILE = 'file:///home/user/clockseed/index.html', URL = FILE + '?debug=1', O = '/home/user/clockseed/screenshots/';
  const log = (...a) => console.log(...a); let fail = 0; const ok = (c, msg, ...x) => { log((c ? '合格 ' : '不合格 ') + msg, ...x); if (!c) fail++; };
  const errs = [];
  async function boot(w, h, save, { url = URL, backup = false } = {}) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    if (save !== undefined) await ctx.addInitScript(([s, bk]) => { if (!sessionStorage.getItem('__booted')) { sessionStorage.setItem('__booted', '1'); localStorage.clear(); if (s) localStorage.setItem('clockseed.save', s); if (bk) localStorage.setItem('clockseed.save.v18.backup', s); } }, [save ? JSON.stringify(save) : '', backup]);
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(url); await pg.waitForTimeout(700); return pg;
  }
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const S9 = pg => H(pg, 'stage9');
  const st = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const keys = pg => pg.evaluate(() => Object.keys(localStorage).filter(k => k.indexOf('clockseed') === 0).sort());
  let FRESH; { const pg = await boot(1180, 820, null, { url: URL + '&intro=0' }); FRESH = await st(pg); await pg.context().close(); }

  // ===== ① セーブなし =====
  {
    const pg = await boot(1180, 820, null);
    const t = await pg.evaluate(() => ({ shown: document.getElementById('titleScreen').style.display !== 'none', cont: document.getElementById('titleContinue').style.display !== 'none', newT: document.getElementById('titleNew').textContent, reset: document.getElementById('resetConfirm').style.display === 'flex' }));
    ok(t.shown && !t.cont && t.newT === 'はじめから' && !t.reset, '[セーブなし] ボタンは「はじめから」だけ・確認は出ていない');
    await pg.locator('#titleNew').click(); await pg.waitForTimeout(250);
    const s9 = await S9(pg), tu = await H(pg, 'tutorial');
    ok(!s9.titleUp && s9.titleLog[0].how === 'new' && !tu.done && tu.step === 1, '[セーブなし] 「はじめから」で始まり、チュートリアル手順1');
    await pg.context().close();
  }

  // ===== ② セーブあり：つづきから =====
  {
    const base = JSON.parse(JSON.stringify(FRESH)); base.gold = 4321; base.tutorial = { done: true, step: 99 };
    const pg = await boot(1180, 820, base);
    const t = await pg.evaluate(() => ({ cont: document.getElementById('titleContinue').style.display !== 'none', contT: document.getElementById('titleContinue').textContent, newT: document.getElementById('titleNew').textContent }));
    ok(t.cont && t.contT === 'つづきから' && t.newT === 'はじめから', '[セーブあり] 「つづきから」「はじめから」の両方が出る');
    await pg.locator('#titleContinue').click(); await pg.waitForTimeout(250);
    const s9 = await S9(pg), g = await st(pg);
    ok(!s9.titleUp && s9.titleLog[0].how === 'continue' && g.gold === 4321, '[セーブあり] 「つづきから」でセーブのまま始まる（ゴールド ' + g.gold + '）');
    await pg.context().close();
  }

  // ===== ③ セーブあり：はじめから → 確認 → やめる／消して始める =====
  {
    const base = JSON.parse(JSON.stringify(FRESH)); base.gold = 4321; base.tutorial = { done: true, step: 99 };
    const pg = await boot(1180, 820, base, { backup: true });
    await pg.locator('#titleNew').click(); await pg.waitForTimeout(200);
    let s9 = await S9(pg); let g = await st(pg);
    ok(s9.resetOpen && s9.titleUp && g.gold === 4321, '[確認] 「はじめから」で確認が出て、まだ何も消えていない');
    await pg.locator('#resetNo').click(); await pg.waitForTimeout(150);
    s9 = await S9(pg); g = await st(pg);
    ok(!s9.resetOpen && s9.titleUp && g.gold === 4321, '[確認] 「やめる」でタイトルに戻り、セーブはそのまま');
    await pg.locator('#titleNew').click(); await pg.waitForTimeout(200);
    await pg.locator('#resetYes').click(); await pg.waitForTimeout(1200);   // 読み直し＋自動で始まるのを待つ
    s9 = await S9(pg); g = await st(pg); const ks = await keys(pg);
    ok(!s9.titleUp && !s9.titleShown && s9.titleLog[0] && s9.titleLog[0].how === 'new-after-reset', '[リセット] 読み直しの直後はタイトルを出さずに始まる');
    ok(g && g.gold === FRESH.gold && g.townExp === FRESH.townExp && !g.tutorial.done, '[リセット] セーブは新規の状態（ゴールド ' + (g && g.gold) + '・チュートリアル未完了）');
    ok(!ks.some(k => k.includes('backup')), '[リセット] 予備のバックアップも消えている', ks.join(','));
    await pg.screenshot({ path: O + '190_title_reset_fresh.png' });
    await pg.context().close();
  }

  // ===== ④ 背景タップ＝つづきから =====
  {
    const base = JSON.parse(JSON.stringify(FRESH)); base.gold = 777; base.tutorial = { done: true, step: 99 };
    const pg = await boot(1180, 820, base);
    await pg.locator('#titleScreen').click({ position: { x: 30, y: 200 } }); await pg.waitForTimeout(250);
    const s9 = await S9(pg), g = await st(pg);
    ok(!s9.titleUp && s9.titleLog[0].how === 'continue' && g.gold === 777, '[背景タップ] 「つづきから」で始まる（ゴールド ' + g.gold + '）');
    await pg.context().close();
  }

  ok(errs.length === 0, 'JS エラー 0 件', errs.slice(0, 3).join(' / '));
  log(fail ? ('=== 不合格 ' + fail + ' 件 ===') : '=== 全て合格 ===');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
