// Ver. 1.53「オープニングムービー＋案内役チュートリアル」の通しテスト（Ver. 1.53 実装プロンプト §5）
//  ① 版（Ver. 1.53・セーブ v26 のまま）・集計ビーコンがちょうど1回
//  ② 「はじめから」でオープニングが始まる → 文字の札 → スキップで町へ（出会いの場面）→ タイトルから見直せる（セーブは変わらない）
//  ③ 案内役が現れ、主人公のうしろをついて歩く
//  ④ チュートリアルのおねがいで、植える・収穫するまで進められる
//  ⑤ Lv2・施設なしの町に建設のおねがいが出て、製粉所を建てられる／「あとで」の後は再読み込みでも出ない／先に自分で建てたら取り消し
//  ⑥ 畑づくりは「仮置き → 確定」
//  ⑦ 植えた木が再読み込みなしで出て、育てば切れる
//  ⑧ 見学モードでは案内役のおねがいが出ない
//  ⑨ JS エラー 0
const { chromium } = require('playwright');
const UI164 = (pg, id) => pg.evaluate(id => { const e = document.getElementById(id); if (!e || e.offsetParent) return; const bar = e.closest('#editBar'), menu = e.closest('#menuPanel'); if (bar && bar.style.display !== 'flex') document.getElementById('editHud').click(); if (menu && menu.style.display !== 'flex') document.getElementById('menuHud').click(); }, id);   // Ver. 1.64：建設・道・橋・柵・引越しは「つくる」の中、図鑑・交換掲示板は「メニュー」の中。押す前に入れ物を開く
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const BASE = 'file:///home/user/clockseed/index.html?debug=1';
  const URL = BASE + '&intro=0&guide=1';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  async function boot(url, mutate, wish = '1') {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    await ctx.addInitScript(w => { if (!sessionStorage.getItem('__w')) { sessionStorage.setItem('__w', '1'); localStorage.setItem('clockseed.seedwish', w); } }, wish);
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(url); await pg.waitForTimeout(700);
    if (mutate) {
      const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
      mutate(s);
      await ctx.addInitScript(v => { if (sessionStorage.getItem('__mut') !== '1') { sessionStorage.setItem('__mut', '1'); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(s));
      await pg.goto(url); await pg.waitForTimeout(900);
    }
    return pg;
  }
  const save = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const carry = async (pg, url, fn) => { const s = await save(pg); fn(s); await pg.evaluate(v => { sessionStorage.setItem('__mut', '1'); localStorage.setItem('clockseed.save', JSON.stringify(v)); }, s); await pg.goto(url); await pg.waitForTimeout(900); };
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const G = pg => H(pg, 'guide');
  const waitTalk = async (pg, id, ms = 3000) => { for (let k = 0; k < ms / 100; k++) { const g = await G(pg); if (g.talk && (!id || g.talk.id === id)) return g; await pg.waitForTimeout(100); } return G(pg); };
  const C = await (async () => { const pg = await boot(URL); const c = await H(pg, 'constants'); await pg.context().close(); return c; })();
  const LV = C.TOWN_LV_EXP;

  // ===== ① 版・セーブ・ビーコン =====
  {
    const html = fs.readFileSync('/home/user/clockseed/index.html', 'utf8');
    ok((html.match(/var GAME_ID='clockseed';/g) || []).length === 1, '① 集計ビーコン（GAME_ID）がちょうど1回');
    ok(html.includes('<div class="tver">Ver. 1.68</div>'), '① タイトルの版が Ver. 1.57（Ver. 1.57 で更新）');
    const pg = await boot(URL);
    const s = await save(pg);
    ok(s.saveVersion === 26, '① セーブは v26 のまま', s.saveVersion);
    ok(s.guide && s.guide.met === false && s.guide.build === 0, '① 新しい欄 guide（初期値）', JSON.stringify(s.guide));
    const g = await G(pg);
    ok(g.name === 'カナタ' && g.story === true, '① 案内役の名前は定数1か所（カナタ）', g.name);
    await pg.context().close();
    // guide の無い旧セーブ（v26）は初期値で読める
    const pg2 = await boot(URL, s => { delete s.guide; s.tutorial.done = true; s.tutorial.step = 10; s.townExp = LV[2]; });
    const g2 = await waitTalk(pg2, 'meet');
    ok(g2.st.met === false && g2.talk && g2.talk.id === 'meet' && g2.talk.lines.some(l => l[1].includes('鐘の音')), '① guide の無い既存の町は、読み込みで出会いの場面（孫が迎えに来る）', JSON.stringify(g2.talk && g2.talk.lines[1]));
    await H(pg2, 'guideToEnd'); await pg2.locator('#gMeet').click(); await pg2.waitForTimeout(200);
    ok((await save(pg2)).guide.met === true, '① 出会いの後は met=true で保存');
    await pg2.goto(URL); await pg2.waitForTimeout(1200);
    { const gg = await G(pg2); ok(!gg.talk, '① 再読み込みで出会いはもう出ない', gg.talk && gg.talk.id, gg.talk && gg.talk.i); }
    await pg2.context().close();
  }

  // ===== ② オープニング =====
  {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(BASE); await pg.evaluate(() => localStorage.clear()); await pg.goto(BASE); await pg.waitForTimeout(700);
    const O = (m, ...a) => pg.evaluate(([m, a]) => window.__clockseed.opening[m](...a), [m, a]);
    ok(await pg.locator('.tver').innerText() === 'Ver. 1.68' && await pg.locator('#titleOpening').isVisible(), '② タイトル：Ver. 1.57・「オープニング」ボタン');
    await pg.locator('#titleNew').click({ force: true }); await pg.waitForTimeout(400);
    let o = await O('info');
    ok(o.on && o.why === 'new' && await pg.locator('#opening').isVisible(), '② 「はじめから」でオープニングが始まる', JSON.stringify(o.log));
    ok(o.len >= 60 && o.len <= 120 && o.scenes.length === 6 && o.cards.length === 4, '② 長さ1〜2分・6場面・文字の札4枚', o.len);
    ok(!(await G(pg)).talk, '② オープニングの間は会話を出さない');
    await O('speed', 0.0001); await O('seek', 3); await pg.waitForTimeout(150);
    o = await O('info'); ok(!o.textShown, '② 前半（絵だけ）は文字が出ない');
    await O('seek', 50); await pg.waitForTimeout(1000);
    o = await O('info'); ok(o.textShown && o.text === o.cards[0], '② 後半に文字の札', o.text.replace(/\n/g, ' '));
    await pg.locator('#opSkip').click(); await pg.waitForTimeout(300);
    o = await O('info');
    ok(!o.on && !(await pg.locator('#opening').isVisible()) && o.log.some(l => l.did === 'end' && l.how === 'skip'), '② スキップで町へ');
    const g = await waitTalk(pg, 'meet');
    ok(g.talk && g.talk.id === 'meet' && g.st.opening === true, '② スキップ後は案内役との出会い', JSON.stringify(g.st));
    await H(pg, 'guideToEnd'); await pg.locator('#gMeet').click();
    const g1 = await waitTalk(pg, 'req1');
    ok(g1.talk && g1.talk.id === 'req1' && g1.talk.btns[0] === 'まかせて', '② 出会いの後に最初のおねがい（畑）', g1.talk && g1.talk.title);
    await H(pg, 'guideToEnd'); await pg.locator('#gAccept').click();   // Ver. 1.59：おねがいはタップ送り（最後まで送ってから「まかせて」） await pg.waitForTimeout(200);
    const s0 = await save(pg);
    // タイトルから見直せる（セーブは変えない）
    await pg.goto(BASE); await pg.waitForTimeout(700);
    ok(await pg.locator('#titleScreen').isVisible() && await pg.locator('#titleOpening').isVisible(), '② 再読み込み：タイトルに「オープニング」');
    await pg.locator('#titleOpening').click(); await pg.waitForTimeout(300);
    o = await O('info'); ok(o.on && o.why === 'replay', '② タイトルから見直せる');
    await O('seek', 81.9); await pg.waitForTimeout(600);
    o = await O('info'); ok(!o.on && o.log.some(l => l.how === 'end'), '② 最後まで見ると自動で閉じる');
    ok(await pg.locator('#titleScreen').isVisible(), '② 見直しの後はタイトルに戻る');
    const s1 = await save(pg);
    ok(JSON.stringify(s1.guide) === JSON.stringify(s0.guide) && JSON.stringify(s1.tutorial) === JSON.stringify(s0.tutorial), '② 見直しでセーブは変わらない');
    await ctx.close();
  }

  // ===== ③ 案内役がついて歩く ＋ ④ 植える・収穫する =====
  {
    const pg = await boot(URL);
    await waitTalk(pg, 'meet'); await H(pg, 'guideToEnd'); await pg.locator('#gMeet').click();
    await waitTalk(pg, 'req1'); await H(pg, 'guideToEnd'); await pg.locator('#gAccept').click();   // Ver. 1.59：おねがいはタップ送り（最後まで送ってから「まかせて」） await pg.waitForTimeout(300);
    let m = await H(pg, 'guideMap');
    ok(m.on && Math.abs(m.dist - m.gap) < 2, '③ 案内役が町に現れる（町長のそば）', m.dist.toFixed(1));
    await pg.evaluate(() => { const m = window.__clockseed.guideMap(); window.__clockseed.heroGo(m.hero.x + 140, m.hero.y + 30); });
    const both = await pg.waitForFunction(() => { const m = window.__clockseed.guideMap(); return m.hero.moving && m.buddy.moving; }, null, { timeout: 2500, polling: 50 }).then(() => true, () => false);   // 負荷が高いとフレームがとびとびになるので、待ち時間を決め打ちにしない
    m = await H(pg, 'guideMap');
    ok(both, '③ 町長が歩くと案内役も歩く', JSON.stringify({ hero: m.hero, buddy: m.buddy }));
    await pg.waitForTimeout(3500);
    m = await H(pg, 'guideMap');
    ok(!m.hero.moving && Math.abs(m.dist - m.gap) < 1.5 && m.buddy.x < m.hero.x, '③ 止まると案内役は町長のうしろ（右へ歩いたので左側）', JSON.stringify({ d: m.dist.toFixed(1), hx: m.hero.x.toFixed(0), bx: m.buddy.x.toFixed(0) }));
    // 画面のタップでも歩く
    const before = m.hero;
    await pg.mouse.click(m.heroScr.x - 200, m.heroScr.y - 10); await pg.waitForTimeout(400);
    m = await H(pg, 'guideMap'); ok(m.hero.tx < before.x - 20, '③ 町のタップで町長がそこへ歩く');
    // ④ おねがい1：小麦を植える
    let g = await G(pg);
    ok(g.bar.shown && g.bar.face && g.bar.step.startsWith('おねがい 1/') && g.bar.text.includes('小麦'), '④ 帯は案内役の吹き出し（顔・おねがい番号）', g.bar.step + '｜' + g.bar.text);
    await pg.locator('#palette [data-crop="wheat"]').click(); await pg.waitForTimeout(150);
    let tu = await H(pg, 'tutorial'); ok(tu.world, '④ 畑の場所を指している');
    await pg.mouse.click(tu.world.x, tu.world.y + 20); await pg.waitForTimeout(600);
    let s = await save(pg);
    ok(s.plots.some(p => p && p.crop === 'wheat') && s.tutorial.step === 2, '④ 植えるとおねがい1が終わる', s.tutorial.step);
    g = await waitTalk(pg, 'req2');
    ok(g.talk && g.talk.id === 'req2' && g.talk.lines[0][1] === g.reqs[1].done[0] && g.talk.lines.some(l => l[1].includes('ドリル5問')), '④ お礼のことば → つぎのおねがい（ドリル）', g.talk && g.talk.lines[0][1]);
    await H(pg, 'guideToEnd'); await pg.locator('#gAccept').click();   // Ver. 1.59：おねがいはタップ送り（最後まで送ってから「まかせて」） await pg.waitForTimeout(150);
    // ドリル・時短の手順は既存のチュートリアルの検品（stage6）で通すので、ここでは「時短が終わって実った」状態にして収穫を確かめる
    const wi = s.plots.findIndex(p => p && p.crop === 'wheat');
    await carry(pg, URL, s => { s.tutorial.step = 3; s.tutorial.sets = 1; s.plots[wi].readyAt = Date.now() - 1000; s.plots[wi].plantedAt = Date.now() - 200000; });
    g = await waitTalk(pg, 'req4');
    ok(g.talk && g.talk.id === 'req4' && g.talk.lines.some(l => l[1].includes('収穫')), '④ 実ったら「収穫して納品」のおねがい', g.talk && g.talk.title);
    await H(pg, 'guideToEnd'); await pg.locator('#gAccept').click();   // Ver. 1.59：おねがいはタップ送り（最後まで送ってから「まかせて」） await pg.waitForTimeout(200);
    tu = await H(pg, 'tutorial');
    ok(tu.step === 4 && tu.text.includes('収穫'), '④ 帯：育った小麦をタップして収穫', tu.text);
    const pc = await H(pg, 'plotCenter', wi); await pg.mouse.click(pc.x, pc.y); await pg.waitForTimeout(500);
    s = await save(pg);
    ok((s.storage.wheat || 0) >= 3 && !s.plots[wi], '④ 収穫できた（小麦が倉庫に）', s.storage.wheat);
    tu = await H(pg, 'tutorial'); ok(tu.text.includes('納品'), '④ つぎは納品の案内', tu.text);
    await pg.context().close();
  }

  // ===== ⑤ Lv2の建設のおねがい =====
  const lv2 = (gold, extra) => s => { s.tutorial.done = true; s.tutorial.step = 10; s.townExp = LV[1]; s.gold = gold; s.guide = { met: true, opening: true, seen: 10, build: 0, r01: false }; s.buildings = {}; if (extra) extra(s); };
  {
    const pg = await boot(URL, lv2(60));
    await pg.waitForTimeout(800);
    ok(!(await G(pg)).talk && (await save(pg)).guide.build === 0, '⑤ 100G 払えないうちは出ない（待つ）');
    await pg.evaluate(() => window.__clockseed.pend.setGold(160));
    const g = await waitTalk(pg, 'mill');
    ok(g.talk && g.talk.id === 'mill' && g.talk.btns.join('/') === 'まかせて/あとで' && g.talk.lines.some(l => l[1].includes('製粉所')), '⑤ お金が増えたら判定し直して、建設のおねがい', g.talk && g.talk.title);
    await H(pg, 'guideToEnd'); await pg.locator('#gAccept').click(); await pg.waitForTimeout(400);
    let gg = await G(pg);
    ok(gg.st.build === 1 && gg.bar.shown && gg.bar.text.includes('建設') && gg.bar.skip === 'あとで', '⑤ 「まかせて」→ 帯で手順を案内（建設を開く）', gg.bar.text);
    await UI164(pg,'buildHud').then(()=>pg.locator('#buildHud').click()); await pg.waitForTimeout(300);
    gg = await G(pg); ok(gg.bar.text.includes('場所を選ぶ'), '⑤ 建設パネル → 製粉所の「場所を選ぶ」', gg.bar.text);
    await pg.locator('#brow_mill button').first().click(); await pg.waitForTimeout(300);
    gg = await G(pg); ok(gg.bar.text.includes('タップ'), '⑤ 場所えらび → 建てる場所をタップ', gg.bar.text);
    await pg.evaluate(() => { const H = window.__clockseed, home = H.reloc.home().mill; H.reloc.place(home.tx, home.ty); }); await pg.waitForTimeout(300);
    const s = await save(pg);
    ok(!!s.buildings.mill, '⑤ 製粉所を建てられた');
    const gd = await waitTalk(pg, 'mill-done');
    ok(gd.talk && gd.talk.id === 'mill-done' && gd.st.build === 2, '⑤ 建てるとお礼（おねがい完了）');
    await H(pg, 'guideToEnd'); await pg.locator('#gOk').click(); await pg.waitForTimeout(200);
    ok((await save(pg)).guide.build === 2 && !(await G(pg)).bar.shown, '⑤ 完了は保存され、帯は消える');
    await pg.context().close();
  }
  {
    const pg = await boot(URL, lv2(500));
    const g = await waitTalk(pg, 'mill');
    ok(g.talk && g.talk.id === 'mill', '⑤ Lv2以上・施設なしの既存の町は読み込みで判定');
    await H(pg, 'guideToEnd'); await pg.locator('#gLater').click(); await pg.waitForTimeout(300);
    ok((await save(pg)).guide.build === 3, '⑤ 「あとで」は記録される（build=3）');
    await pg.goto(URL); await pg.waitForTimeout(1600);
    { const g2 = await G(pg), s2 = await save(pg); ok(!g2.talk && !g2.bar.shown && s2.guide.build === 3, '⑤ 「あとで」の後は再読み込みでも出ない', JSON.stringify({ talk: g2.talk && g2.talk.id, bar: g2.bar.shown, build: s2.guide.build, lv: s2.townExp })); }
    await pg.context().close();
  }
  {
    const pg = await boot(URL, lv2(500, s => { s.buildings.mill = { startedAt: 1, builtAt: 2, lv: 1, jobs: [] }; }));
    await pg.waitForTimeout(1000);
    const g = await G(pg);
    ok(!g.talk && g.st.build === 4, '⑤ 先に自分で施設を建てていたら、おねがいは取り消し（build=4）', g.st.build);
    await pg.context().close();
  }

  // ===== ⑥ 畑づくりは「仮置き → 確定」 =====
  {
    const pg = await boot(URL, s => { s.tutorial.done = true; s.tutorial.step = 10; s.townExp = LV[1]; s.gold = 999; s.guide = { met: true, opening: true, seen: 10, build: 2, r01: false }; });
    const R = (m, ...a) => pg.evaluate(([m, a]) => window.__clockseed.reloc[m](...a), [m, a]);
    ok(await R('enterPlot'), '⑥ 畑づくりの場所えらびに入る');
    const g0 = (await save(pg)).gold;
    const tile = await pg.evaluate(() => { const R = window.__clockseed.reloc, p = R.plotBuild(); for (let ty = 0; ty < 30; ty++) for (let tx = 0; tx < 40; tx++) if (R.why('plot', p, tx, ty) === '') return { tx, ty }; return null; });
    ok(!!tile, '⑥ 置けるマスがある', JSON.stringify(tile));
    ok(await R('place', tile.tx, tile.ty) === 'pending', '⑥ タップでは仮置き');
    ok((await save(pg)).gold === g0 && await pg.locator('#movePlotOk').isVisible() && (await pg.locator('#moveBarTip').innerText()).includes('ここに作る'), '⑥ 仮置きではまだ払わず、「ここに作る」で確定の案内');
    await pg.locator('#movePlotOk').click(); await pg.waitForTimeout(200);
    const s = await save(pg);
    ok(s.gold === g0 - 100 && s.plotWip && Object.keys(s.plotWip).length === 1, '⑥ 「ここに作る」で確定（100G・工事が始まる）', s.gold);
    // 畑の引越しの案内（引越しの帯・畑のパネル）。Ver. 1.67：確定のあとも次の畑の配置が続くので、いったん終えてから引越しモードに入る
    await R('set', false); await pg.waitForTimeout(100);
    await R('set', true); await pg.waitForTimeout(150);
    ok((await pg.locator('#moveBarTip').innerText()).includes('畑も動かせます'), '⑥ 引越しの帯に「畑も動かせます（10G）」', (await pg.locator('#moveBarTip').innerText()).slice(0, 30));
    await R('set', false); await pg.waitForTimeout(150);
    const pi = s.plots.findIndex((p, i) => !p && s.plotBuilt[i]);
    const pc = await H(pg, 'plotCenter', pi); await pg.mouse.click(pc.x, pc.y); await pg.waitForTimeout(250);
    ok(await pg.locator('#popupMove').isVisible() && (await pg.locator('#popupMoveWrap').innerText()).includes('10G'), '⑥ 畑のパネルに「この畑を動かす（10G）」');
    await pg.locator('#popupMove').click(); await pg.waitForTimeout(200);
    ok(await R('mode') && (await pg.locator('#moveBarTip').innerText()).includes('持ち上げ中'), '⑥ そのまま畑を持ち上げられる');
    await pg.context().close();
  }

  // ===== ⑦ 植えた木がすぐ出る・育てば切れる =====
  {
    const pg = await boot(URL, s => { s.tutorial.done = true; s.tutorial.step = 10; s.townExp = LV[2]; s.gold = 9999; s.guide = { met: true, opening: true, seen: 10, build: 2, r01: false }; }, '2');
    const at = await pg.evaluate(() => { const F = window.__clockseed.forest; for (const [tx, ty] of [[6, 0], [8, 0], [10, 0], [12, 0], [6, 2], [14, 2], [4, 4], [16, 4]]) if (F.plant('toak', tx, ty) === 'planted') return [tx, ty]; return null; });
    ok(!!at, '⑦ 植樹できる', JSON.stringify(at));
    const tid = (await save(pg)).trees[0].id;
    let st = await H(pg, 'forest').catch(() => null);
    st = await pg.evaluate(() => window.__clockseed.forest.treeStatics());
    ok(st.some(o => o.planted && o.planted.id === tid), '⑦ 植えた直後から画面の木に入っている（再読み込みなし）');
    ok(await pg.evaluate(id => window.__clockseed.forest.age(id, 5 * 86400000), tid) === 2, '⑦ 育つと成木');
    const mine = (await pg.evaluate(() => window.__clockseed.forest.treeStatics())).find(o => o.planted && o.planted.id === tid);
    ok(await pg.evaluate(o => window.__clockseed.forest.cut({ t: 'tree', o }), mine) === true, '⑦ 再読み込みなしで、そのまま伐採できる');
    ok(!(await pg.evaluate(() => window.__clockseed.forest.treeStatics())).some(o => o.planted && o.planted.id === tid) && (await save(pg)).trees.length === 0, '⑦ 切った木は消える（1.48 の直しと同じ）');
    await pg.context().close();
  }

  // ===== ⑧ 見学モードでは出さない =====
  {
    const pg = await boot(URL, s => { s.tutorial.done = true; s.tutorial.step = 10; s.townExp = LV[15]; s.gold = 0; s.buildings = {}; s.guide = { met: true, opening: true, seen: 10, build: 0, r01: false }; });
    await UI164(pg,'tradeHud').then(()=>pg.locator('#tradeHud').click()); await pg.waitForTimeout(150);
    await pg.locator('#townIssue').click(); await pg.waitForTimeout(100);
    const code = await pg.locator('#townCode').inputValue();
    await pg.locator('#visitInput').fill(code); await pg.locator('#visitGo').click(); await pg.waitForTimeout(400);
    ok(await pg.locator('#visitBar').isVisible(), '⑧ 見学中');
    await pg.evaluate(() => window.__clockseed.pend.setGold(5000)); await pg.waitForTimeout(1200);
    const g = await G(pg);
    ok(!g.talk && !g.bar.shown && (await H(pg, 'guideBuildCheck')) === null && !(await H(pg, 'guideMap')).on, '⑧ 見学中はおねがいも案内役の姿も出ない');
    await pg.locator('#visitEnd').click(); await pg.waitForTimeout(300);
    await pg.context().close();
  }

  // ===== ⑨ JS エラー =====
  ok(errs.length === 0, '⑨ JS エラーなし', errs.slice(0, 3).join(' | '));
  console.log(fail ? '=== ' + fail + ' FAIL ===' : '=== ext52 全て合格 ===');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
