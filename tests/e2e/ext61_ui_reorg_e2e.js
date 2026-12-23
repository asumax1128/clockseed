// Ver. 1.64「UI再編（規模B）」の通しテスト（Ver. 1.64 実装指示）
//  ① 「つくる」：ボタンでサブバー（下の帯）が開閉。中身は 建設・道づくり・橋・柵・引越し（id は現行のまま）。それぞれのモード・パネルに入れる
//  ② 上の帯から図鑑・交換掲示板の常時ボタンが消え、「メニュー」から開ける（出来事の履歴もメニューへ）
//  ③ つぎの目標バー（出来事の行を共用）：チュートリアル中はカナタのおねがい → 塔のつぎの段階でいちばん近い条件 → 住人の「！」
//     新しい出来事は数秒だけ出して自動で目標に戻る。行のタップで塔の進み具合パネル
//  ④ ドリルは1タップ、住人の家の「！」、ガチャの光る案内（チュートリアル手順5）は従来どおり
//  ⑤ 塔のチップ「塔 k/5」の段階数がセーブと一致
//  ⑥ 版 Ver. 1.64・セーブ v26・GAME_ID はちょうど1回・JS エラー 0
//  検品用の画像（コミットしない）：screenshots/268_ui164_pc.png・269_ui164_make.png・270_ui164_menu.png・271_ui164_phone.png
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0', O = '/home/user/clockseed/screenshots/';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  async function boot(save, w = 1180, h = 820, url = URL) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    if (save) await ctx.addInitScript(v => { if (!sessionStorage.getItem('__boot')) { sessionStorage.setItem('__boot', '1'); localStorage.clear(); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(save));
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(url);
    await pg.waitForFunction(() => { try { return !!(window.__clockseed && window.__clockseed.goal); } catch (e) { return false; } }, null, { timeout: 20000 });
    await pg.waitForTimeout(600);
    await pg.evaluate(() => { const t = document.getElementById('titleScreen'); if (t && getComputedStyle(t).display !== 'none') { const c = document.getElementById('titleContinue'); if (c) c.click(); } });
    await pg.waitForTimeout(400);
    return pg;
  }
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => f.split('.').reduce((o, p) => o[p], window.__clockseed)(...a), [f, a]);
  const disp = (pg, id) => pg.evaluate(id => { const e = document.getElementById(id); return e ? getComputedStyle(e).display : null; }, id);
  const vis = (pg, sel) => pg.isVisible(sel);
  let FRESH; { const pg = await boot(null); FRESH = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save'))); await pg.context().close(); }
  const town = (exp = 999999) => { const s = JSON.parse(JSON.stringify(FRESH)); s.seed = 2; s.tutorial.done = true; s.tutorial.step = 10; s.seenAt = Date.now(); s.townExp = exp; s.gold = 5000;
    s.guide = { met: true, opening: true, seen: 10, build: 2, r01: false };
    for (const k of ['mill', 'kitchen', 'bakery', 'ranch', 'dairy']) s.buildings[k] = { startedAt: 0, builtAt: 1, jobs: [], lv: 1 }; return s; };
  // 出来事の表示が終わって目標に戻るまで待つ
  const settle = async pg => { for (let k = 0; k < 40; k++) { const g = await H(pg, 'goal'); if (g.mode === 'goal' || !g.text) return g; await pg.waitForTimeout(250); } return H(pg, 'goal'); };

  // ---------- ⑥ 版・セーブ・ビーコン ----------
  const html = fs.readFileSync('/home/user/clockseed/index.html', 'utf8');
  {
    const pg = await boot(null);
    ok((await pg.textContent('.tver')).trim() === 'Ver. 1.70', '⑥ タイトルの版が Ver. 1.67', await pg.textContent('.tver'));
    ok((await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')).saveVersion)) === 26, '⑥ セーブは v26 のまま');
    ok(html.split("var GAME_ID='clockseed';").length - 1 === 1, '⑥ 集計ビーコン（GAME_ID）がちょうど1回');
    await pg.context().close();
  }

  // ---------- ① 「つくる」のサブバー ----------
  {
    const pg = await boot(town());
    const eh = pg.locator('#editHud');
    ok(await eh.isVisible() && (await eh.innerText()).trim() === 'つくる' && await eh.isEnabled() && (await eh.getAttribute('aria-pressed')) === 'false', '① 上の帯に「つくる」ボタン（id は editHud のまま）');
    ok(!(await vis(pg, '#buildHud')) && !(await vis(pg, '#roadHud')) && (await disp(pg, 'editBar')) === 'none', '① 閉じているときは 建設・道づくり などは出ない');
    const inSub = await pg.evaluate(() => ['buildHud', 'roadHud', 'bridgeHud', 'fenceHud', 'moveHud'].map(id => !!document.getElementById(id).closest('#subHud')));
    ok(inSub.every(x => !x), '① 建設・道づくり・橋・柵・引越しは上の帯に常時は置かない', inSub);
    await eh.click(); await pg.waitForTimeout(250);
    const bar = await pg.evaluate(() => { const e = document.getElementById('editBar'), r = e.getBoundingClientRect(), w = document.getElementById('world').getBoundingClientRect();
      return { disp: getComputedStyle(e).display, inBot: !!e.closest('#botBand'), ids: [...e.querySelectorAll('button')].map(b => b.id), top: r.top, worldBottom: w.bottom, h: innerHeight }; });
    ok(bar.disp === 'flex' && (await eh.getAttribute('aria-pressed')) === 'true' && (await H(pg, 'editBar')).open, '① タップでサブバーが開く（aria-pressed）');
    ok(JSON.stringify(bar.ids) === JSON.stringify(['buildHud', 'roadHud', 'bridgeHud', 'fenceHud', 'moveHud']), '① 中身は 建設・道づくり・橋・柵・引越し の順', bar.ids);
    ok(bar.inBot && bar.top >= bar.worldBottom - 2, '① サブバーは画面の下部（下の帯・町の下）に横並び', bar);
    await pg.screenshot({ path: O + '269_ui164_make.png' });
    // それぞれのモード・パネルへ
    const modes = [['buildHud', () => disp(pg, 'buildPanel'), 'flex', async () => { await pg.click('#buildClose'); }],
      ['roadHud', () => disp(pg, 'roadBar'), 'flex', async () => { await pg.click('#roadHud'); }],
      ['bridgeHud', () => disp(pg, 'bridgeBar'), 'flex', async () => { await pg.click('#bridgeHud'); }],
      ['fenceHud', () => disp(pg, 'fenceBar'), 'flex', async () => { await pg.click('#fenceHud'); }],
      ['moveHud', () => disp(pg, 'moveBar'), 'flex', async () => { await pg.click('#moveExit'); }]];
    for (const [id, get, want, exit] of modes) {
      if ((await disp(pg, 'editBar')) !== 'flex') { await eh.click(); await pg.waitForTimeout(200); }
      await pg.click('#' + id); await pg.waitForTimeout(300);
      const d = await get();
      ok(d === want, '① 「つくる」→ ' + id + ' でモード（パネル）に入れる', d);
      if (id !== 'buildHud') { if ((await disp(pg, 'editBar')) !== 'flex') { await eh.click(); await pg.waitForTimeout(200); } }
      await exit(); await pg.waitForTimeout(250);
      ok((await get()) === 'none', '①   ' + id + ' のモードを終われる');
    }
    if ((await disp(pg, 'editBar')) === 'flex') await eh.click();
    await pg.waitForTimeout(200);
    ok((await disp(pg, 'editBar')) === 'none' && (await eh.getAttribute('aria-pressed')) === 'false', '① もう一度のタップで閉じる');

    // ---------- ② メニュー（図鑑・交換掲示板・出来事の履歴） ----------
    const top = await pg.evaluate(() => ({ dexInSub: !!document.getElementById('dexHud').closest('#subHud'), tradeInSub: !!document.getElementById('tradeHud').closest('#subHud'),
      dexInMenu: !!document.getElementById('dexHud').closest('#menuPanel'), tradeInMenu: !!document.getElementById('tradeHud').closest('#menuPanel') }));
    ok(!top.dexInSub && !top.tradeInSub && !(await vis(pg, '#dexHud')) && !(await vis(pg, '#tradeHud')), '② 上の帯から図鑑・交換掲示板の常時ボタンが消えた', top);
    ok(top.dexInMenu && top.tradeInMenu && await vis(pg, '#menuHud'), '② 図鑑・交換掲示板は「メニュー」の中（id は dexHud・tradeHud のまま）');
    await pg.click('#menuHud'); await pg.waitForTimeout(200);
    ok((await disp(pg, 'menuPanel')) === 'flex' && await vis(pg, '#dexHud') && await vis(pg, '#tradeHud') && await vis(pg, '#logHistBtn'), '② 「メニュー」で図鑑・交換掲示板・出来事の履歴が出る');
    await pg.screenshot({ path: O + '270_ui164_menu.png' });
    await pg.click('#dexHud'); await pg.waitForTimeout(250);
    ok((await disp(pg, 'dexPanel')) === 'flex' && (await disp(pg, 'menuPanel')) === 'none', '② メニュー → 図鑑が開く（メニューは閉じる）');
    await pg.click('#dexClose'); await pg.waitForTimeout(150);
    await pg.click('#menuHud'); await pg.waitForTimeout(150); await pg.click('#tradeHud'); await pg.waitForTimeout(250);
    ok((await disp(pg, 'tradePanel')) === 'flex' && (await disp(pg, 'menuPanel')) === 'none', '② メニュー → 交換掲示板が開く');
    await pg.click('#tradeClose'); await pg.waitForTimeout(150);
    await pg.click('#menuHud'); await pg.waitForTimeout(150); await pg.click('#logHistBtn'); await pg.waitForTimeout(250);
    ok((await disp(pg, 'logPanel')) === 'flex', '② メニュー → 出来事の履歴が開く（行のタップの代わりの導線）');
    await pg.click('#logClose'); await pg.waitForTimeout(150);

    // ---------- ③ 目標バー：塔の条件・出来事の切り替えと自動復帰・タップで塔のパネル ----------
    let g = await settle(pg);
    const tw = await H(pg, 'quests.tower'), P = tw.panel;
    ok(/^あと.+、塔が段階\dにすすむよ！$|^時計塔を段階\dに直せるよ|^あと町Lvを|^博物館を建てて、.*バンドル.*寄贈しよう/.test(g.text) && g.shown === g.text && g.mode === 'goal', '③ チュートリアル後は塔のつぎの段階の条件を出す「' + g.shown + '」');
    if (P.next) { const S = P.next.short, k = P.next.k;
      const c = [['bundles', S.bundles, P.next.bundles], ['residents', S.residents, P.next.residents], ['lv', S.lv, P.next.lv]].filter(x => x[1] > 0).sort((a, b) => a[1] / Math.max(1, a[2]) - b[1] / Math.max(1, b[2]))[0];
      const want = P.next.met ? '時計塔を段階' + k + 'に直せるよ！ タップして見てみて' : c[0] === 'bundles' ? '博物館を建てて、あと' + c[1] + 'バンドル寄贈しよう' : c[0] === 'residents' ? 'あと住人' + c[1] + '人を幸せにしたら、塔が段階' + k + 'にすすむよ！' : 'あと町Lvを' + c[1] + 'つ上げたら、塔が段階' + k + 'にすすむよ！';   // Ver. 1.66：カナタの声
      ok(g.text === want || (c && c[0] === 'bundles' && g.text === '博物館を建てて、バンドルをあと' + c[1] + 'つ寄贈しよう！ 塔が段階' + k + 'にすすむよ'), '③ いちばん近い条件（足りない割合がいちばん小さいもの）', g.text, want); }
    await H(pg, 'logNote', 'テストの出来事'); await pg.waitForTimeout(150);
    let g2 = await H(pg, 'goal');
    ok(g2.shown === 'テストの出来事' && g2.mode === 'event' && await H(pg, 'logLine') === 'テストの出来事', '③ 新しい出来事は行に出る（目標から切り替わる）');
    await pg.waitForTimeout(1000); g2 = await H(pg, 'goal');
    ok(g2.shown === 'テストの出来事', '③ 出来事はしばらく出たまま（1.1秒後。Ver. 1.66：表示は2秒）');
    await pg.waitForTimeout(1500); g2 = await H(pg, 'goal');
    ok(g2.shown === g.text && g2.mode === 'goal', '③ 約2秒で自動で目標に戻る（Ver. 1.66：4秒 → 2秒）', g2.shown);
    await pg.click('#logLine'); await pg.waitForTimeout(250);
    ok((await disp(pg, 'towerPanel')) === 'flex', '③ 行のタップで塔の進み具合パネル');
    await pg.evaluate(() => { document.getElementById('towerPanel').style.display = 'none'; });

    // ---------- ④ ドリルは1タップ・住人の家の「！」 ----------
    await pg.click('#drillHud'); await pg.waitForTimeout(250);
    ok((await disp(pg, 'drillPanel')) === 'flex', '④ ドリルは上の帯から1タップで開く');
    await pg.evaluate(() => { const c = document.querySelector('#drillPanel .panelhd button'); if (c) c.click(); }); await pg.waitForTimeout(150);
    const marks = await pg.evaluate(() => { const Q = window.__clockseed.quests, s = JSON.parse(localStorage.getItem('clockseed.save')); return (s.quests.order || []).map(r => Q.mark(r)); });
    ok(marks.includes('new') && await vis(pg, '#questHud'), '④ 住人の家の上の「！」とおねがい帳は従来どおり', marks);
    ok(await vis(pg, '#gachaHud') && !!(await pg.evaluate(() => document.getElementById('gachaHud').closest('#subHud'))), '④ ガチャは上の帯に常時');
    await pg.click('#gachaHud'); await pg.waitForTimeout(250);
    ok((await disp(pg, 'gachaPanel')) === 'flex', '④ ガチャは1タップで開く');
    await pg.evaluate(() => { const c = document.querySelector('#gachaPanel .panelhd button'); if (c) c.click(); });
    await pg.waitForTimeout(150);
    await pg.screenshot({ path: O + '268_ui164_pc.png' });
    await pg.context().close();
  }

  // ---------- ⑤ 塔のチップ（段階数がセーブと一致）・③ 塔が終わったら住人の「！」 ----------
  {
    const s = town(); s.museum = s.museum || { donated: {}, bundles: {} }; s.museum.bundles = Object.fromEntries(['field', 'river', 'craft', 'specialty', 'mountain', 'variants'].map(k => [k, true]));
    const pg = await boot(s);
    await pg.evaluate(() => { const C = window.__clockseed.quests; C.houses().forEach(h => { if (h.rid) C.setEp(h.rid, 3); }); C.bump('fish', 0); }); await pg.waitForTimeout(200);
    const chip = async () => { await pg.waitForTimeout(250); return pg.evaluate(() => ({ txt: document.getElementById('towerHud').innerText.replace(/\s+/g, ' ').trim(), num: document.getElementById('towerHudNum').textContent,
      vis: getComputedStyle(document.getElementById('towerHud')).display !== 'none', sv: JSON.parse(localStorage.getItem('clockseed.save')).quests.tower || 0 })); };
    for (let k = 0; k <= 4; k++) {
      if (k) await pg.evaluate(() => window.__clockseed.quests.towerRepair());
      const c = await chip();
      ok(c.vis && c.num === c.sv + '/5' && c.sv === k && /^塔 \d\/5/.test(c.txt), '⑤ 塔のチップ「' + c.txt + '」がセーブの段階（' + c.sv + '）と一致');
      if (k === 2) { const g = await settle(pg); ok(/段階3/.test(g.text || ''), '③ 段階2 のあとは段階3 の目標「' + g.text + '」'); }
    }
    await pg.evaluate(() => { const C = window.__clockseed.quests.ceremony; C.open('debug'); C.toEnd(); }); await pg.waitForTimeout(400);
    await pg.evaluate(() => { const c = document.getElementById('ceremony'); if (c && c.style.display === 'flex') { const C = window.__clockseed.quests.ceremony; C.skip && C.skip(); } });
    const c5 = await chip();
    ok(c5.sv === 5 && c5.num === '5/5', '⑤ 式典のあとはチップ「' + c5.txt + '」・セーブ 5', c5);
    const g = await settle(pg), marks = await pg.evaluate(() => { const Q = window.__clockseed.quests, s = JSON.parse(localStorage.getItem('clockseed.save')); return (s.quests.order || []).map(r => Q.mark(r)); });
    ok(marks.includes('new') ? /が、なにか話したそうにしてるよ（家の上の「！」）$/.test(g.text || '') : g.text === null, '③ 塔が終わったら住人の「！」（なければ出来事の行にもどる）「' + g.text + '」', marks.filter(Boolean).length);
    await pg.context().close();
  }

  // ---------- ③ チュートリアル中はカナタのおねがい（塔より先）・手順7は「つくる」→「建設」へ案内 ----------
  {
    const s = town(10); s.townExp = 400; s.tutorial.done = false; s.tutorial.step = 7; s.guide = { met: true, opening: true, seen: 7, build: 0, r01: false };
    delete s.buildings.mill;
    const pg = await boot(s); const g = await settle(pg);
    ok(g.text === '製粉所を建ててみよう！' && g.shown === g.text, '③ チュートリアル中はカナタのおねがいを出す（Ver. 1.66：カナタの声）「' + g.shown + '」');
    const t1 = await H(pg, 'tutorial');
    ok(t1.dom === '#editHud' && await pg.locator('#editHud').isEnabled() && await pg.evaluate(() => document.getElementById('editHud').classList.contains('tut-hl')), '③ 製粉所の案内はまず「つくる」を光らせる', t1.dom);
    await pg.click('#editHud'); await pg.waitForTimeout(400);
    const t2 = await H(pg, 'tutorial');
    ok(t2.dom === '#buildHud' && await pg.locator('#buildHud').isEnabled() && !(await pg.locator('#roadHud').isEnabled()), '③ 開くと「建設」へ案内（道づくりなどはチュートリアル中は押せない）', t2.dom);
    await pg.click('#buildHud'); await pg.waitForTimeout(300);
    ok((await disp(pg, 'buildPanel')) === 'flex' && (await H(pg, 'tutorial')).dom === '#brow_mill', '③ 「建設」から製粉所の行へ（従来どおり）');
    await pg.context().close();
  }
  {   // 手順5：ガチャの光る案内は上の帯のガチャボタン（従来どおり）
    const s = town(10); s.townExp = 60; s.tutorial.done = false; s.tutorial.step = 5; s.guide = { met: true, opening: true, seen: 5, build: 0, r01: false };
    const pg = await boot(s); await pg.waitForTimeout(500);
    const t = await H(pg, 'tutorial'), hl = await pg.evaluate(() => document.getElementById('gachaHud').classList.contains('tut-hl'));
    ok(t.dom === '#gachaHud' && hl, '④ ガチャの光る案内（チュートリアル手順5）は従来どおり', t.dom);
    const g = await settle(pg); ok(/^ガチャを引いてみよう！$/.test(g.text || ''), '③ 手順5の目標「' + g.text + '」');
    await pg.context().close();
  }

  // ---------- スマホ縦の見た目（検品用） ----------
  {
    const pg = await boot(town(), 390, 844);
    await pg.click('#editHud'); await pg.waitForTimeout(300);
    const r = await pg.evaluate(() => { const e = document.getElementById('editBar').getBoundingClientRect(); return { l: e.left, r: e.right, vw: innerWidth }; });
    ok(r.l >= 0 && r.r <= r.vw + 1, '① スマホ縦でもサブバーは画面に収まる', r);
    await pg.screenshot({ path: O + '271_ui164_phone.png' });
    await pg.context().close();
  }

  ok(errs.length === 0, '⑥ JS エラー 0', errs.slice(0, 5));
  await b.close();
  console.log(fail ? '\n不合格 ' + fail + ' 件' : '\nすべて合格');
  process.exit(fail ? 1 : 0);
})();
