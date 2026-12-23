// Ver. 1.65「フィードバック4件」の通しテスト（Ver. 1.65 実装指示）
//  ① 最初の会話（カナタ「あっ……もしかして、新しい町長さん？」）：開いた直後は1行だけ。タップで次の行へ、最後の行でボタン
//  ② キャラが障害物に重ならない：町長・カナタ・住人（鐘で集まる人）の足もとが 柵・看板・時計塔・家・施設 に入らない。
//     物をタップしたら、その手前（物のすぐ隣）まで行って止まる
//  ③ オープニングの BGM と効果音：場面ごとに曲が変わり（生成BGM）、場面の効果音が鳴る。BGM/SE オフを守る。スキップで町の曲へ
//  ④ ドリルの BGM と正解・不正解の効果音：ドリル・テンパズルではドリルの曲、FACTOR は今までの曲。正解と不正解で別の音
//     （FACTOR・テンパズルでも）。閉じると町の曲。時短 → ドリル → 時短 の流れも崩れない
//  ⑤ 版 Ver. 1.65・セーブ v26・GAME_ID はちょうど1回・JS エラー 0
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  async function boot(save, url = URL, w = 1180, h = 820) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    if (save) await ctx.addInitScript(v => { if (!sessionStorage.getItem('__boot')) { sessionStorage.setItem('__boot', '1'); localStorage.clear(); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(save));
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(url);
    await pg.waitForFunction(() => { try { return !!(window.__clockseed && window.__clockseed.goal); } catch (e) { return false; } }, null, { timeout: 20000 });
    await pg.waitForTimeout(600);
    return pg;
  }
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => f.split('.').reduce((o, p) => o[p], window.__clockseed)(...a), [f, a]);
  const snd = pg => H(pg, 'sound');
  const unlock = pg => pg.evaluate(() => document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  let FRESH; { const pg = await boot(null); FRESH = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save'))); await pg.context().close(); }
  const town = (exp = 999999, f) => { const s = JSON.parse(JSON.stringify(FRESH)); s.seed = 2; s.tutorial.done = true; s.tutorial.step = 10; s.seenAt = Date.now(); s.townExp = exp; s.gold = 5000;
    s.guide = { met: true, opening: true, seen: 10, build: 2, r01: false };
    for (const k of ['mill', 'kitchen', 'bakery']) s.buildings[k] = { startedAt: 0, builtAt: 1, jobs: [], lv: 1 }; if (f) f(s); return s; };

  // ---------- ⑤ 版・セーブ・ビーコン ----------
  const html = fs.readFileSync('/home/user/clockseed/index.html', 'utf8');
  {
    const pg = await boot(null);
    ok((await pg.textContent('.tver')).trim() === 'Ver. 1.70', '⑤ タイトルの版が Ver. 1.67', await pg.textContent('.tver'));
    ok((await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')).saveVersion)) === 26, '⑤ セーブは v26 のまま');
    ok(html.split("var GAME_ID='clockseed';").length - 1 === 1, '⑤ 集計ビーコン（GAME_ID）がちょうど1回');
    await pg.context().close();
  }

  // ---------- ① 最初の会話はタップ送り ----------
  {
    const GURL = URL + '&guide=1';
    const tp = await boot(null, GURL);
    await tp.evaluate(() => localStorage.clear()); await tp.goto(GURL); await tp.waitForTimeout(800);
    const G = () => H(tp, 'guide');
    let g; for (let k = 0; k < 40; k++) { g = await G(); if (g.talk && g.talk.id === 'meet') break; await tp.waitForTimeout(100); }
    ok(g.talk && g.talk.id === 'meet', '① 最初の会話（meet）が出る');
    const L = g.talk.lines, n = L.length;
    ok(n >= 4 && L.some(l => /もしかして、新しい町長さん/.test(l[1])), '① 台詞は ' + n + ' 行（「もしかして、新しい町長さん？」を含む）');
    const shownNow = () => tp.$$eval('#guideBody .qtalk p, #guideBody .gnar', es => es.map(e => e.textContent));
    let sh = await shownNow();
    ok(g.talk.tap && g.talk.i === 0 && sh.length === 1 && sh[0] === L[0][1], '① 開いた直後は1行だけ（画面の台詞も1つ）', JSON.stringify(sh));
    ok(!g.talk.hasBtns && !(await tp.locator('#gMeet').isVisible().catch(() => false)), '① 最後の行まではボタンを出さない');
    const seen = [sh[0]]; let taps = 0;
    while (!(await G()).talk.hasBtns && taps < 10) { await tp.locator('#gTap').click(); await tp.waitForTimeout(260); taps++; g = await G(); sh = await shownNow(); seen.push(sh[0]);
      if (taps === 1) ok(g.talk.i === 1 && sh.length === 1 && sh[0] === L[1][1], '① タップで次の行（2行目）へ', sh[0]); }
    ok(taps === n - 1 && JSON.stringify(seen) === JSON.stringify(L.map(l => l[1])), '① ' + (n - 1) + '回のタップで全部の行を順番どおりに出した');
    ok(await tp.locator('#gMeet').isVisible(), '① 最後の行でボタンが出る');
    await tp.locator('#gMeet').click(); await tp.waitForTimeout(300);
    for (let k = 0; k < 40; k++) { g = await G(); if (g.talk && g.talk.id === 'req1') break; await tp.waitForTimeout(100); }
    ok(g.talk && g.talk.id === 'req1' && g.talk.tap && g.talk.i === 0, '① そのあとの おねがい1 もタップ送りのまま');
    await tp.context().close();
  }

  // ---------- ② 障害物に重ならない ----------
  {
    const GURL = URL + '&guide=1';
    const pg = await boot(town(4100), GURL);
    const KINDS = ['fence', 'board', 'tower', 'house', 'fac'];
    const sol = (await H(pg, 'nav.solids')).filter(r => KINDS.includes(r.k));
    const kinds = [...new Set(sol.map(r => r.k))];
    ok(KINDS.every(k => kinds.includes(k)), '② 障害物の一覧に 柵・看板・時計塔・家・施設 がある', kinds.join(','));
    const IN = 2;   // 足もとが四角の縁に 2px までかかるのは許す（物の絵には余白がある）
    const hitAt = (x, y) => sol.filter(r => x > r.x + IN && x < r.x + r.w - IN && y > r.y + IN && y < r.y + r.h - IN).map(r => r.k);
    const rectD = (r, x, y) => Math.hypot(Math.max(r.x - x, 0, x - (r.x + r.w)), Math.max(r.y - y, 0, y - (r.y + r.h)));
    const waitStop = async () => { let p = null; for (let k = 0; k < 60; k++) { await pg.waitForTimeout(200); const m = await H(pg, 'guideMap'); if (p && Math.hypot(m.hero.x - p.x, m.hero.y - p.y) < .1 && !m.hero.moving) return m; p = m.hero; } return H(pg, 'guideMap'); };
    const m0 = await H(pg, 'guideMap');
    ok(m0.on && !hitAt(m0.hero.x, m0.hero.y).length && !hitAt(m0.buddy.x, m0.buddy.y).length, '② 最初の位置で町長もカナタも物に重ならない', JSON.stringify([m0.hero.x, m0.hero.y, m0.buddy.x, m0.buddy.y].map(Math.round)));
    await H(pg, 'nav.clearLog');
    const pick = k => sol.filter(r => r.k === k).sort((a, c) => rectD(a, m0.hero.x, m0.hero.y) - rectD(c, m0.hero.x, m0.hero.y))[0];
    const targets = [['fence', pick('fence')], ['tower', pick('tower')], ['house', pick('house')], ['board', pick('board')], ['fac', pick('fac')]];
    for (const [k, r] of targets) {
      if (!r) { ok(false, '② ' + k + ' が見つからない'); continue; }
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      await H(pg, 'heroGo', cx, cy);
      const m = await waitStop();
      const d = rectD(r, m.hero.x, m.hero.y), h = hitAt(m.hero.x, m.hero.y);
      ok(!h.length && d <= 12, '② ' + k + ' をタップ → 重ならずに手前で止まる（物まで ' + d.toFixed(1) + 'px）', h.join(','), Math.round(m.hero.x), Math.round(m.hero.y));
      ok(!hitAt(m.buddy.x, m.buddy.y).length, '② ' + k + '：ついてくるカナタも重ならない', Math.round(m.buddy.x), Math.round(m.buddy.y));
    }
    const log = await H(pg, 'nav.log');
    let hb = 0, bb = 0; const why = new Set();
    for (const [hx, hy, bx, by] of log) { const a = hitAt(hx, hy), c = hitAt(bx, by); if (a.length) { hb++; a.forEach(x => why.add('町長:' + x)); } if (c.length) { bb++; c.forEach(x => why.add('カナタ:' + x)); } }
    ok(log.length > 100 && hb === 0 && bb === 0, '② 歩いているあいだ（' + log.length + ' 回の記録）町長もカナタも物に重ならない', hb, bb, [...why].join(','));
    // 住人：鐘で広場に集まる
    await H(pg, 'ringBell'); await pg.waitForTimeout(6500);
    const wl = (await H(pg, 'walkLog')).filter(e => /^folk/.test(String(e.id)));
    const fh = wl.filter(e => hitAt(e.x, e.y).length);
    ok(wl.length > 50 && fh.length === 0, '② 鐘で集まる住人（' + wl.length + ' 回の記録）も物に重ならない', fh.slice(0, 3).map(e => e.id + '@' + Math.round(e.x) + ',' + Math.round(e.y) + ':' + hitAt(e.x, e.y)).join(' '));
    await pg.context().close();
  }

  // ---------- ③ オープニングの音 ----------
  {
    const pg = await boot(town(), URL + '&guide=1');
    await unlock(pg); await pg.waitForTimeout(300);
    let s = await snd(pg);
    ok(s.bgmTrack === 'town' && s.bgm && s.gen === 'town', '③ はじめは町の曲（file:// では生成BGM）', s.bgmTrack, s.gen);
    await H(pg, 'opening.start', 'test'); await pg.waitForTimeout(1500);
    s = await snd(pg);
    ok(s.bgmTrack === 'op' && s.gen === 'lively' && s.bgmLog.some(e => e.sc === 'lively'), '③ オープニングが始まると曲が変わる（にぎわう町：lively）', s.bgmTrack, s.gen);
    ok(s.log.some(e => e.name === 'bell' && e.played), '③ にぎわう町：鐘（bell）');
    const STEPS = [[14.3, '嵐', 'storm', 'wind'], [18.1, '嵐', 'storm', 'thud'], [26.7, '塔が止まる', 'stop', 'whoosh'], [27.3, '塔が止まる', 'stop', 'clockstop'],
      [35.1, '人が去る', 'leave', 'steps'], [48.6, '文字の札', 'night', 'card'], [68.3, '到着', 'dawn', 'dawn'], [69.3, '到着', 'dawn', 'steps'], [76.1, '到着', 'dawn', 'pop']];
    for (const [t, scene, music, se] of STEPS) {
      const n0 = (await snd(pg)).log.length;
      await H(pg, 'opening.seek', t); await pg.waitForTimeout(450);
      s = await snd(pg);
      const nw = s.log.slice(Math.max(0, s.log.length - (s.log.length - n0) - 2));
      ok(s.gen === music && nw.some(e => e.name === se && e.played), '③ ' + t + '秒（' + scene + '）：曲 ' + music + '・効果音 ' + se, s.gen, JSON.stringify(nw.map(e => e.name)));
    }
    const oi = await H(pg, 'opening.info');
    ok(oi.log.filter(e => e.did === 'scene').map(e => e.music).join(',') === 'storm,stop,leave,night,dawn', '③ 場面の切り替えの記録（嵐→塔が止まる→人が去る→文字の札→到着）', oi.log.filter(e => e.did === 'scene').map(e => e.scene).join('→'));
    // スキップ
    await pg.locator('#opSkip').click(); await pg.waitForTimeout(400);
    s = await snd(pg);
    ok(!(await H(pg, 'opening.info')).on && s.bgmTrack === 'town' && s.gen === 'town' && s.trackLog[s.trackLog.length - 1].track === 'town', '③ スキップすると町の曲に戻る', s.bgmTrack, s.gen);
    const n1 = s.log.length; await pg.waitForTimeout(1500);
    ok((await snd(pg)).log.length === n1, '③ スキップのあとはオープニングの効果音が鳴らない');
    // 最後まで見たときも町の曲へ
    await H(pg, 'opening.start', 'test'); await pg.waitForTimeout(300); await H(pg, 'opening.seek', 81.6); await pg.waitForTimeout(900);
    s = await snd(pg);
    ok(!(await H(pg, 'opening.info')).on && s.bgmTrack === 'town' && s.gen === 'town', '③ 最後まで見たときも町の曲に戻る', s.gen);
    // BGM オフ・効果音オフを守る
    await pg.evaluate(() => document.getElementById('bgmBtn').click()); await pg.waitForTimeout(300);
    await H(pg, 'opening.start', 'test'); await pg.waitForTimeout(400);
    s = await snd(pg);
    ok(!s.settings.bgm && !s.bgm && s.gen === null, '③ BGM オフのときはオープニングでも曲を鳴らさない', s.bgm, s.gen);
    await H(pg, 'opening.seek', 14.3); await pg.waitForTimeout(400);
    ok((await snd(pg)).log.some(e => e.name === 'wind' && e.played), '③ BGM オフでも効果音は鳴る');
    await pg.evaluate(() => document.getElementById('seBtn').click()); await pg.waitForTimeout(200);
    await H(pg, 'opening.seek', 27.3); await pg.waitForTimeout(400);
    s = await snd(pg); const cs = s.log.filter(e => e.name === 'clockstop');
    ok(cs.length && !cs[cs.length - 1].played && !s.bgm, '③ 効果音オフのときは効果音も鳴らさない');
    await pg.locator('#opSkip').click(); await pg.waitForTimeout(300);
    s = await snd(pg); ok(s.bgmTrack === 'town' && !s.bgm, '③ BGM オフのままスキップ → 町の曲の「希望」だけ戻り、鳴らない');
    await pg.context().close();
  }

  // ---------- ④ ドリルの音 ----------
  {
    const T0 = Date.now();
    const pg = await boot(town(999999, s => { s.drill.stock = 0; s.drill.tickets = 0; s.plots[0] = { crop: 'carrot', plantedAt: T0 - 60000, readyAt: T0 + 3 * 3600000 }; }));
    await unlock(pg); await pg.waitForTimeout(300);
    const openDrillPanel = async () => { const c = await H(pg, 'towerCenter'); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(300); };
    await openDrillPanel();
    let s = await snd(pg);
    ok(await pg.locator('#drillPanel').isVisible() && s.bgmTrack === 'drill' && s.gen === 'drill', '④ ドリルを開くとドリルの曲に切り替わる', s.bgmTrack, s.gen);
    await pg.waitForTimeout(500);
    ok((await snd(pg)).bgmLog.filter(e => e.sc === 'drill').length > 5, '④ ドリルの曲（生成BGM）の音が鳴っている');
    await pg.locator('.lvbtn[data-lv="A"]').click(); await pg.waitForTimeout(150);
    await pg.locator('#drillStartBtn').click(); await pg.waitForTimeout(300);
    let i = await H(pg, 'drillAnswerIndex'); await pg.locator('#drillBody .choice').nth(i).click(); await pg.waitForTimeout(200);
    s = await snd(pg); ok(s.log[s.log.length - 1 - (s.log[s.log.length - 1].name === 'correct' ? 0 : 1)].name === 'correct' && s.log.some(e => e.name === 'correct' && e.played), '④ ドリルの正解：correct');
    await pg.waitForTimeout(1000);
    i = await H(pg, 'drillAnswerIndex'); await pg.locator('#drillBody .choice').nth(i === 0 ? 1 : 0).click(); await pg.waitForTimeout(200);
    s = await snd(pg); ok(s.log.slice(-2).some(e => e.name === 'wrong' && e.played), '④ ドリルの不正解：wrong（正解とは別の音）', JSON.stringify(s.log.slice(-2).map(e => e.name)));
    ok((await snd(pg)).bgmTrack === 'drill', '④ 問題を解いているあいだもドリルの曲');
    await pg.locator('#drillClose').click(); await pg.waitForTimeout(400);
    s = await snd(pg); ok(!(await pg.locator('#drillPanel').isVisible()) && s.bgmTrack === 'town' && s.gen === 'town', '④ ドリルを閉じると町の曲に戻る', s.bgmTrack, s.gen);
    // FACTOR
    await openDrillPanel(); await pg.locator('[data-sp="FXF"]').click(); await pg.waitForTimeout(300);
    s = await snd(pg); ok(s.bgmTrack === 'fx', '④ FACTOR では今までどおり FACTOR の曲', s.bgmTrack);
    await pg.locator('#fxfStart').click();
    await pg.waitForFunction(() => { const f = window.__clockseed.fxf(); return f && f.stage === 'play' && f.pairs && f.pairs.length; }, null, { timeout: 15000 });
    const center = async id => { const r = await pg.locator('#fxfGrid .fxf-tile[data-tile-id="' + id + '"]').boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
    const drag = async (a, c) => { const A = await center(a), C = await center(c); await pg.mouse.move(A.x, A.y); await pg.mouse.down(); await pg.mouse.move((A.x + C.x) / 2, (A.y + C.y) / 2, { steps: 6 }); await pg.mouse.move(C.x, C.y, { steps: 6 }); await pg.mouse.up(); await pg.waitForTimeout(350); };
    let f = await H(pg, 'fxf');
    const ids = await pg.$$eval('#fxfGrid .fxf-tile[data-tile-id]', es => es.map(e => e.dataset.tileId));
    const isPair = (a, c) => f.pairs.some(([x, y]) => (x === a && y === c) || (x === c && y === a));
    let bad = null; for (const a of ids) { for (const c of ids) if (a !== c && !isPair(a, c)) { bad = [a, c]; break; } if (bad) break; }
    if (bad) { await drag(bad[0], bad[1]); s = await snd(pg); ok(s.log.slice(-2).some(e => e.name === 'wrong' && e.played), '④ FACTOR のまちがい：wrong', JSON.stringify(s.log.slice(-2).map(e => e.name))); }
    else ok(false, '④ FACTOR：まちがいの組が見つからない');
    await pg.waitForTimeout(900);
    f = await H(pg, 'fxf'); if (f.pairs && f.pairs.length) { await drag(f.pairs[0][0], f.pairs[0][1]); s = await snd(pg); ok(s.log.slice(-2).some(e => e.name === 'fxkira' && e.played), '④ FACTOR の正解：fxkira（不正解とは別の音）'); }
    await pg.locator('#fxfClose').click(); await pg.waitForTimeout(400);
    s = await snd(pg); ok(await pg.locator('#drillPanel').isVisible() && s.bgmTrack === 'drill', '④ FACTOR を閉じるとドリルのメニューとドリルの曲', s.bgmTrack);
    // テンパズル
    function plan(digits, example) {
      const toks = example.replace(/−/g, '-').match(/\d+|[-+×÷()]/g); let p = 0;
      const expr = () => { let a = term(); while (toks[p] === '+' || toks[p] === '-') { const o = toks[p++]; a = [o, a, term()]; } return a; };
      const term = () => { let a = fac(); while (toks[p] === '×' || toks[p] === '÷') { const o = toks[p++] === '×' ? '*' : '/'; a = [o, a, fac()]; } return a; };
      const fac = () => { const t = toks[p++]; if (t === '(') { const a = expr(); p++; return a; } return ['n', +t]; };
      const tree = expr(); const cards = digits.map(d => ({ d, used: false })); const acts = [];
      const red = nd => { if (nd[0] === 'n') { const c = cards.find(c => c.d === nd[1] && !c.used); c.used = true; return c; } const a = red(nd[1]), bb = red(nd[2]); const i = cards.indexOf(a), j = cards.indexOf(bb); acts.push([i, nd[0], j]); const nc = { d: null, used: true }; cards[i] = nc; cards.splice(j, 1); return nc; };
      red(tree); return acts; }
    await pg.locator('[data-sp="TP"]').click(); await pg.waitForTimeout(200);
    s = await snd(pg); ok(await pg.locator('#tpPanel').isVisible() && s.bgmTrack === 'drill', '④ テンパズルもドリルの曲', s.bgmTrack);
    await pg.locator('#tpGo').click(); await pg.waitForTimeout(200);
    const t = await H(pg, 'tp');
    for (const [a, op, c] of plan(t.digits, t.example)) { await pg.locator('#tpCards .tp-card').nth(a).click(); await pg.locator('.tp-op[data-op="' + op + '"]').click(); await pg.locator('#tpCards .tp-card').nth(c).click(); await pg.waitForTimeout(60); }
    await pg.waitForTimeout(200);
    s = await snd(pg); ok((await H(pg, 'tp')).done === 'solved' && s.log.slice(-3).some(e => e.name === 'correct' && e.played), '④ テンパズルの正解：correct', (await H(pg, 'tp')).done);
    await pg.locator('#tpNext').click(); await pg.waitForTimeout(200);
    await pg.locator('#tpGive').click(); await pg.waitForTimeout(200);
    s = await snd(pg); ok(s.log.slice(-2).some(e => e.name === 'wrong' && e.played), '④ テンパズルのギブアップ：wrong');
    await pg.locator('#tpClose').click(); await pg.waitForTimeout(300);
    await pg.locator('#drillClose').click(); await pg.waitForTimeout(400);
    s = await snd(pg); ok(s.bgmTrack === 'town' && s.gen === 'town', '④ テンパズル → ドリル → 閉じる で町の曲', s.bgmTrack);
    // 時短 → ドリル → 時短（Ver. 1.52 の流れ）
    const c = await H(pg, 'plotCenter', 0); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(300);
    ok(await pg.locator('#growPanel').isVisible(), '④ 育成中の畑 → 時短パネル');
    await pg.locator('#growPanel button', { hasText: '−10分' }).click(); await pg.waitForTimeout(200);
    await pg.locator('#sgDrill').click(); await pg.waitForTimeout(400);
    s = await snd(pg); ok(await pg.locator('#drillPanel').isVisible() && await pg.locator('#drillBackNote').isVisible() && s.bgmTrack === 'drill', '④ 時短の「ドリルへ」でドリルとドリルの曲', s.bgmTrack);
    await pg.locator('#drillClose').click(); await pg.waitForTimeout(400);
    s = await snd(pg); ok(await pg.locator('#growPanel').isVisible() && s.bgmTrack === 'town' && s.gen === 'town', '④ 閉じると時短パネルに戻り、町の曲', s.bgmTrack);
    await pg.context().close();
  }

  ok(errs.length === 0, '⑤ JS エラー 0件', errs.slice(0, 3));
  console.log(fail ? '\n=> 不合格 ' + fail + '件' : '\n=> 全て合格');
  await b.close(); process.exit(fail ? 1 : 0);
})();
