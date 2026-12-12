// Ver. 1.49「住人クエスト P1（エンジン）＋P2（パイロット：R01 ハルじい・R11 ソラ）」の通しテスト（設計書 docs/design_quest_goal.md §8）
//  ① 版（Ver. 1.49・セーブ v26・新しいセーブの quests）
//  ② v25 のセーブ → quests を空で作り、今いる家に越してきた順で住人を割り当てる（原本の退避も）
//  ③ チュートリアル中は「！」もおねがい帳も出ない
//  ④ 見学モードでは何も出ない（仮の町に quests を作らない）
//  ⑤ R01 ハルじい：お届け → なぞなぞ品 → 体験（ドリル）。報酬は1回だけ・翌日ルール・2回タップ
//  ⑥ R11 ソラ：体験（実際の釣り上げ）→ 手紙のリレー（ハルじいの家で完了）→ 見せて（博物館の川の魚3種）
//  ⑦ セーブ・読み込みの往復で同じ
//  ⑧ 同時に3件まで（4件目は「いっぱい」）・おねがい帳から「やめる」
//  ⑨ houseCut のある seed（22軒・23軒）でも割り当てがずれない
//  ⑩ 家の引越しの後も同じ人が同じ家にいる
//  ⑪ 読み込み時の修正（sanitize）と塔の段階の判定（TOWER_STAGES）
//  ⑫ JS エラー 0
const { chromium } = require('playwright');
const UI164 = (pg, id) => pg.evaluate(id => { const e = document.getElementById(id); if (!e || e.offsetParent) return; const bar = e.closest('#editBar'), menu = e.closest('#menuPanel'); if (bar && bar.style.display !== 'flex') document.getElementById('editHud').click(); if (menu && menu.style.display !== 'flex') document.getElementById('menuHud').click(); }, id);   // Ver. 1.64：建設・道・橋・柵・引越しは「つくる」の中、図鑑・交換掲示板は「メニュー」の中。押す前に入れ物を開く
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  async function boot(wish, mutate) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    if (wish) await ctx.addInitScript(w => { localStorage.setItem('clockseed.seedwish', w); }, wish);
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(URL); await pg.waitForTimeout(650);
    if (mutate) {
      const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
      mutate(s);
      await ctx.addInitScript(v => { if (sessionStorage.getItem('__mut') !== '1') { sessionStorage.setItem('__mut', '1'); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(s));   // 離脱時の自動保存に上書きされないよう、次の読み込みの最初に入れる
      await pg.goto(URL); await pg.waitForTimeout(650);
    }
    return pg;
  }
  const save = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const Q = (pg, m, ...a) => pg.evaluate(([m, a]) => window.__clockseed.quests[m](...a), [m, a]);
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const built = () => ({ startedAt: 1000, builtAt: 1000, jobs: [], lv: 1 });
  const town = (exp, extra) => s => { s.tutorial.done = true; s.tutorial.step = 10; s.gold = 99999; s.townExp = exp; s.buildings.mill = built(); s.buildings.kitchen = built(); if (extra) extra(s); };
  const exp = async pg => (await save(pg)).townExp;
  const tap = async (pg, hid) => { const r = await Q(pg, 'tapHouse', hid); await pg.waitForTimeout(80); return r; };
  const body = pg => pg.locator('#questBody').innerText();

  // ===== ① 版 =====
  {
    const pg = await boot('1');
    ok((await pg.locator('#titleScreen .tver').innerText()) === 'Ver. 1.64', '① タイトルは Ver. 1.57');
    const s = await save(pg);
    ok(s.saveVersion === 26 && s.quests && Array.isArray(s.quests.order) && s.quests.tower === 0 && s.quests.ceremony === 0 && s.quests.stats.fish === 0 && s.quests.stats.drill === 0, '① セーブ v26・quests の形', s.saveVersion);
    ok(JSON.stringify(s.qdecor) === '{}' && Array.isArray(s.qrecipe) && s.qrecipe.length === 0, '① qdecor・qrecipe は空');
    ok(s.quests.order.length === 0, '① 町Lv1 では家がないので住人もいない', s.quests.order.length);
    await pg.context().close();
  }

  // ===== ② v25 のセーブを読み込む =====
  {
    const pg = await boot('1', s => { town(6060)(s); s.saveVersion = 25; delete s.quests; delete s.qdecor; delete s.qrecipe; });
    const st = await Q(pg, 'state'), hs = await Q(pg, 'houses');
    ok(st.quests && hs.length === 24 && st.quests.order.length === 24, '② quests を作り、今いる家24軒の住人を割り当てる', hs.length, st.quests && st.quests.order.length);
    ok(hs.every((h, i) => h.rid === 'R' + String(i + 1).padStart(2, '0')), '② 越してきた順（家のLv→最初の町→区画）に R01〜R24', hs.map(h => h.hid + ':' + h.rid).join(' '));
    ok(hs[0].hid === 'h0' && hs[0].rid === 'R01' && hs.find(h => h.rid === 'R11').hid === 'd0-0', '② R01＝h0（最初の家）・R11＝d0-0（新しい区画の最初の家）');
    ok(Object.values(st.quests.res).every(r => r.ep === 0 && r.act === 0 && r.day === ''), '② 全員1話目から');
    const s = await save(pg);
    ok(s.saveVersion === 26 && s.quests.order.length === 24, '② 保存し直すと v26', s.saveVersion);
    ok(await pg.evaluate(() => !!localStorage.getItem('clockseed.save.v25.backup')), '② v25 の原本を退避している');
    await pg.context().close();
  }

  // ===== ③ チュートリアル中 =====
  {
    const pg = await boot('1', s => { town(6060)(s); s.tutorial.done = false; s.tutorial.step = 3; });
    ok(!(await Q(pg, 'on')) && (await Q(pg, 'mark', 'R01')) === null && (await Q(pg, 'mark', 'R11')) === null, '③ チュートリアル中は「！」が出ない');
    ok(!(await pg.locator('#questHud').isVisible()), '③ おねがい帳のボタンも出ない');
    ok((await Q(pg, 'tapHouse', 'h0')).ok === false && (await Q(pg, 'accept', 'R01')) === 'no', '③ 家をタップしても話は始まらず、引き受けもできない');
    await pg.context().close();
  }

  // ===== ④ 見学モード =====
  {
    const pg = await boot('1', town(7470));
    ok((await Q(pg, 'mark', 'R01')) === 'new' && await pg.locator('#questHud').isVisible(), '④ 自分の町では R01 に「！」・おねがい帳のボタンが出る');
    await UI164(pg,'tradeHud').then(()=>pg.locator('#tradeHud').click()); await pg.waitForTimeout(150);
    await pg.locator('#townIssue').click(); await pg.waitForTimeout(100);
    const code = await pg.locator('#townCode').inputValue();
    await pg.locator('#visitInput').fill(code); await pg.locator('#visitGo').click(); await pg.waitForTimeout(400);
    const st = await Q(pg, 'state');
    ok(await pg.locator('#visitBar').isVisible() && !(await Q(pg, 'on')) && st.quests === null, '④ 見学中：quests なし（仮の町に作らない）', JSON.stringify(st.quests));
    ok((await Q(pg, 'mark', 'R01')) === null && !(await pg.locator('#questHud').isVisible()) && (await Q(pg, 'tapHouse', 'h0')).ok === false, '④ 見学中は「！」もおねがい帳も出ず、家のタップで話は始まらない');
    await pg.locator('#visitEnd').click(); await pg.waitForTimeout(300);
    ok((await Q(pg, 'mark', 'R01')) === 'new' && (await save(pg)).quests.order.length === 24, '④ 見学を終えると元どおり（自分のセーブも変わらない）');
    await pg.context().close();
  }

  // ===== ⑤⑥⑦ パイロット2人 =====
  {
    const pg = await boot('1', town(6060, s => {
      s.storage.flour = 3; s.storage.carrot = 1; s.storage.wheat = 2;
      s.buildings.museum = built(); s.museum.donated = { funa: true, koi: true, ayu: true };
      s.fish.spots[0] = { at: 1, res: 'funa' };                       // 実際の釣り上げで体験型を数える
    }));
    // ⑤ R01 1話目：お届け
    ok((await Q(pg, 'mark', 'R01')) === 'new' && (await Q(pg, 'gate', 'R01')), '⑤ R01：最初は「！」');
    let r = await tap(pg, 'h0');
    ok(r.ok && r.shown === 'flex' && r.text.includes('小麦粉を3つ') && r.text.includes('はじめまして（1/3）'), '⑤ 家をタップすると台詞パネル（設計書の台詞）', r.text.slice(0, 60));
    await pg.locator('#qAccept').click(); await pg.waitForTimeout(80);
    ok((await Q(pg, 'active')) === 1 && (await pg.locator('#questHudNum').innerText()) === '1/3', '⑤ 引き受けると、おねがい帳 1/3');
    ok((await Q(pg, 'mark', 'R01')) === 'ready', '⑤ 小麦粉が3つあるので「♪」');
    let e0 = await exp(pg), s0 = await save(pg);
    r = await tap(pg, 'h0');
    ok(await pg.locator('#qGive').isVisible() && (await exp(pg)) === e0, '⑤ お届け型はタップだけでは終わらず［わたす］が出る');
    await pg.locator('#qGive').click(); await pg.waitForTimeout(80);
    let s = await save(pg);
    ok(s.townExp === e0 + 10 && s.drill.shards === s0.drill.shards + 10 && s.storage.flour === 0, '⑤ わたす：町経験値+10・カケラ+10・小麦粉−3', s.townExp - e0, s.drill.shards - s0.drill.shards, s.storage.flour);
    ok((await body(pg)).includes('むかしとおなじ'), '⑤ 締めの一言');
    ok((await Q(pg, 'complete', 'R01')) === null && (await exp(pg)) === e0 + 10, '⑤ もう一度終えようとしても何も増えない');
    ok(s.quests.res.R01.ep === 1 && s.quests.res.R01.act === 0 && s.quests.res.R01.day === await Q(pg, 'day'), '⑤ ep=1・day＝今日');
    ok((await Q(pg, 'mark', 'R01')) === null && !(await Q(pg, 'gate', 'R01')), '⑤ 同じ日は次の話が出ない（翌日ルール）');
    await Q(pg, 'advanceDay', 1);
    ok((await Q(pg, 'mark', 'R01')) === 'new', '⑤ 翌日になると2話目の「！」');
    // ⑤ R01 2話目：なぞなぞ品
    ok((await Q(pg, 'accept', 'R01')) === 'ok' && (await Q(pg, 'mark', 'R01')) === 'ready', '⑤ なぞなぞは引き受けると話しかけられる（♪）');
    r = await tap(pg, 'h0');
    ok(r.text.includes('うさぎの大好物') && await pg.locator('[data-qans="wheat"]').isVisible() && await pg.locator('[data-qans="carrot"]').isVisible(), '⑤ 倉庫の品から答えをえらべる');
    e0 = await exp(pg);
    await pg.locator('[data-qans="wheat"]').click(); await pg.waitForTimeout(80);
    s = await save(pg);
    ok((await body(pg)).includes('ちがうのう') && s.quests.res.R01.ep === 1 && s.storage.wheat === 2 && s.townExp === e0, '⑤ まちがえても品は減らず、話も進まない');
    await pg.locator('[data-qans="carrot"]').click(); await pg.waitForTimeout(80);
    s = await save(pg);
    ok(s.quests.res.R01.ep === 2 && s.townExp === e0 + 15 && s.qdecor.qd01 === 1 && s.storage.carrot === 1, '⑤ 正解：町経験値+15・飾り qd01・にんじんは減らない', s.townExp - e0, s.qdecor.qd01, s.storage.carrot);
    ok((await body(pg)).includes('ねじをまいたもんじゃ'), '⑤ 正解の台詞');
    await Q(pg, 'advanceDay', 1);
    // ⑤ R01 3話目：体験（ドリル1セット）
    ok((await Q(pg, 'accept', 'R01')) === 'ok' && (await Q(pg, 'mark', 'R01')) === 'wait', '⑤ 3話目を引き受けると「…」');
    await Q(pg, 'bump', 'drill', 1);
    ok((await Q(pg, 'mark', 'R01')) === 'ready', '⑤ ドリルを1セット終えると「♪」');
    e0 = await exp(pg);
    r = await tap(pg, 'h0'); const r2 = await tap(pg, 'h0');
    s = await save(pg);
    ok(s.townExp === e0 + 25 && s.trade.stock.sd02 === 2 && s.quests.res.R01.ep === 3, '⑤ 「♪」の家を続けて2回タップしても、町経験値+25・ほしにんじんのストック×2 は1回だけ', s.townExp - e0, s.trade.stock.sd02);
    ok(r.text.includes('洞窟の奥') && r2.text.includes('見守って'), '⑤ 1回目は締めの台詞（洞窟の伝承）、2回目はもう話がない', r2.text.slice(0, 40));
    ok((await Q(pg, 'mark', 'R01')) === null && (await Q(pg, 'accept', 'R01')) === 'no', '⑤ 3話を終えると記号は出ない');

    // ⑥ R11 1話目：体験（実際の釣り上げ）
    ok((await Q(pg, 'mark', 'R11')) === 'new', '⑥ R11：「！」');
    ok((await Q(pg, 'accept', 'R11')) === 'ok' && (await Q(pg, 'mark', 'R11')) === 'wait', '⑥ 引き受けると「…」');
    const f0 = await Q(pg, 'stat', 'fish');
    if (await pg.locator('#questPanel').isVisible()) await pg.locator('#questClose').click();
    const fa = (await H(pg, 'terrain')).fishAnch[1];
    await H(pg, 'camSet', fa.cx, fa.top - 14, 2); await pg.waitForTimeout(300);
    const fc = await H(pg, 'fishCenter'); await pg.mouse.click(fc.x, fc.y); await pg.waitForTimeout(350);
    await pg.locator('#fishGet_0').click(); await pg.waitForTimeout(200);
    if (await pg.locator('#catchFx').count()) await pg.locator('#catchFx').click();   // Ver. 1.52：釣果の演出を閉じる
    await pg.locator('#fishClose').click().catch(() => {});
    ok((await Q(pg, 'stat', 'fish')) === f0 + 1 && (await Q(pg, 'mark', 'R11')) === 'ready', '⑥ 釣り上げるとカウンタ+1 で「♪」（魚の種類は問わない）', f0);
    e0 = await exp(pg);
    r = await tap(pg, 'd0-0'); await tap(pg, 'd0-0');
    s = await save(pg);
    ok(s.townExp === e0 + 10 && r.text.includes('この町が好きになりそう') && s.quests.res.R11.ep === 1, '⑥ 1話目：町経験値+10（2回タップでも1回）', s.townExp - e0);
    await Q(pg, 'advanceDay', 1);
    // ⑥ R11 2話目：手紙のリレー
    ok((await Q(pg, 'accept', 'R11')) === 'ok' && (await Q(pg, 'mark', 'R01')) === 'letter' && (await Q(pg, 'mark', 'R11')) === 'wait', '⑥ 手紙を引き受けると、届け先のハルじいの家に「✉」');
    e0 = await exp(pg);
    r = await tap(pg, 'h0'); await tap(pg, 'h0');
    s = await save(pg);
    ok(r.text.includes('ほう、ソラから') && s.quests.res.R11.ep === 2 && s.townExp === e0 + 15 && s.qdecor.qd01 === 2, '⑥ ハルじいの家をタップすると、ハルじいの台詞でソラの話が終わる（+15・qd01 2個目・1回だけ）', s.townExp - e0, s.qdecor.qd01);
    await Q(pg, 'advanceDay', 1);
    // ⑥ R11 3話目：見せて（博物館の川の魚3種）
    ok((await Q(pg, 'accept', 'R11')) === 'ok' && (await Q(pg, 'mark', 'R11')) === 'ready', '⑥ 川の魚3種が寄贈済みなので、引き受けるとすぐ「♪」');
    e0 = await exp(pg);
    r = await tap(pg, 'd0-0');
    s = await save(pg);
    ok(s.townExp === e0 + 25 && s.trade.stock.sd15 === 2 && s.quests.res.R11.ep === 3 && r.text.includes('川の魚がはねる'), '⑥ 3話目：町経験値+25・ゆきトマトのストック×2', s.townExp - e0, s.trade.stock.sd15);
    ok(s.townExp === 6060 + 100, '⑥ 2人の6話で町経験値は合計 +100（10/15/25 の固定値・倍率なし）', s.townExp - 6060);
    const tw = await Q(pg, 'tower');
    ok(tw.counts.done === 2 && tw.counts.total === 24 && tw.reach === 0, '⑪ 塔の判定：住人2人・束0 → 段階0', JSON.stringify(tw.counts), tw.reach);

    // ⑦ 往復
    const before = JSON.stringify(await Q(pg, 'state'));
    await pg.goto(URL); await pg.waitForTimeout(650);
    const after = JSON.stringify(await Q(pg, 'state'));
    ok(before === after, '⑦ セーブ・読み込みの往復で quests・飾り・ストックが同じ');
    await pg.context().close();
  }

  // ===== ⑧ 同時に3件まで =====
  {
    const pg = await boot('1', town(6060, s => { s.storage.flour = 9; s.buildings.ranch = built(); s.buildings.sawmill = built(); }));   // Ver. 1.50：R03 は牛乳（牧場）・R04 は木材（製材所）を使う
    // Ver. 1.50：R02〜R04 にも本番の話が入ったので、R01 の話を写す必要はない（本番の1話目で引き受ける）
    ok((await Q(pg, 'accept', 'R01')) === 'ok' && (await Q(pg, 'accept', 'R02')) === 'ok' && (await Q(pg, 'accept', 'R03')) === 'ok', '⑧ 3件まで引き受けられる');
    ok((await Q(pg, 'accept', 'R04')) === 'full' && (await Q(pg, 'active')) === 3, '⑧ 4件目は引き受けられない');
    const h4 = (await Q(pg, 'houses')).find(h => h.rid === 'R04').hid;
    await tap(pg, h4); await pg.locator('#qAccept').click(); await pg.waitForTimeout(80);
    ok((await body(pg)).includes('おねがい帳がいっぱい') && (await Q(pg, 'active')) === 3, '⑧ 家のパネルでも「おねがい帳がいっぱいです」と出るだけ');
    await pg.locator('#questClose').click();
    await pg.locator('#questHud').click(); await pg.waitForTimeout(100);
    ok(await pg.locator('#qlogPanel').isVisible() && (await pg.locator('#qlogBody .qlog').count()) === 3, '⑧ おねがい帳に3件');
    await pg.locator('[data-qquit="R01"]').click(); await pg.waitForTimeout(80);
    ok((await Q(pg, 'active')) === 2 && (await Q(pg, 'mark', 'R01')) === 'new' && (await save(pg)).quests.res.R01.ep === 0, '⑧ やめる：罰なしで「！」に戻る');
    ok((await Q(pg, 'accept', 'R04')) === 'ok', '⑧ 1件やめれば、また引き受けられる');
    await pg.locator('#qlogClose').click();
    await pg.context().close();
  }

  // ===== ⑨ houseCut のある seed =====
  for (const [wish, n] of [['2', 22], ['17', 23]]) {
    const pg = await boot(wish, town(6060));
    const hs = await Q(pg, 'houses'), cut = (await H(pg, 'terrain')).houseCut;
    ok(hs.length === n && hs.length + cut.length === 24, '⑨ seed ' + wish + '：家 ' + n + '軒（欠け ' + cut.join(',') + '）', hs.length);
    ok(hs.every((h, i) => h.rid === 'R' + String(i + 1).padStart(2, '0')) && !hs.some(h => cut.includes(h.hid)), '⑨ seed ' + wish + '：欠けた家を飛ばして R01〜R' + n + ' を順に割り当てる');
    ok(hs.find(h => h.rid === 'R01').hid === 'h0' && hs.find(h => h.rid === 'R11').hid === 'd0-0', '⑨ seed ' + wish + '：R01＝h0・R11＝d0-0 は変わらない');
    await pg.context().close();
  }

  // ===== ⑩ 家の引越しの後も同じ人 =====
  {
    const pg = await boot('1', town(6060));
    const before = await Q(pg, 'houses'), h0 = before.find(h => h.hid === 'h0');
    await pg.evaluate(() => window.__clockseed.reloc.set(true)).catch(() => {});
    const R = (m, ...a) => pg.evaluate(([m, a]) => window.__clockseed.reloc[m](...a), [m, a]);
    await R('set', false).catch(() => {});
    // 家をタップ → 住人の話のパネル →「家のこと（引越し）」→ 引っ越す → 置く
    const o = (await R('houses')).find(q => q.id === 'h0');
    await H(pg, 'camSet', o.fx, o.fy - 8, 1.6); await pg.waitForTimeout(150);
    let c = await R('objScreen', 'h0'); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(150);
    ok(await pg.locator('#questPanel').isVisible() && await pg.locator('#qHouse').isVisible(), '⑩ 家をタップすると住人の話。「家のこと（引越し）」から家のパネルへ行ける');
    await pg.locator('#qHouse').click(); await pg.waitForTimeout(100);
    await pg.locator('#objMoveBtn').click(); await pg.waitForTimeout(150);
    const okTiles = await R('ok', 'house', 'h0');
    const dest = okTiles.map(t => t.split(',').map(Number)).find(([x, y]) => Math.abs(x - h0.tx) + Math.abs(y - h0.ty) > 6) || okTiles[0].split(',').map(Number);
    await H(pg, 'camSet', dest[0] * 16 + 8, dest[1] * 16 + 8, 1.6); await pg.waitForTimeout(150);
    c = await R('tileScreen', dest[0], dest[1]); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(200);
    const s = await save(pg);
    ok(s.housePos && s.housePos.h0, '⑩ h0 を引越しした', JSON.stringify(s.housePos && s.housePos.h0));
    await pg.goto(URL); await pg.waitForTimeout(650);
    const after = await Q(pg, 'houses'), a0 = after.find(h => h.hid === 'h0');
    ok(a0.rid === 'R01' && (a0.tx !== h0.tx || a0.ty !== h0.ty) && after.every((h, i) => h.rid === before[i].rid), '⑩ 引越し・再読込の後も R01 は h0（全員の割り当ても同じ）', h0.tx + ',' + h0.ty, '→', a0.tx + ',' + a0.ty);
    ok((await Q(pg, 'mark', 'R01')) === 'new', '⑩ 引越し先の家の上に「！」');
    await pg.context().close();
  }

  // ===== ⑪ 読み込み時の修正と塔の判定 =====
  {
    const pg = await boot('1', town(1550, s => {   // Lv6
      s.museum.bundles = { field: true };
      s.quests = { order: ['R01', 'R01', 'R99', 'R02'], res: { R01: { hid: 'h0', ep: 9, act: 1, base: { drill: -3 }, day: 'x' }, R02: { hid: 'h1', ep: 1, act: 1, base: {}, day: '2026-01-01' }, R99: { hid: 'h5' } },
                   tower: 7, ceremony: 1, stats: { fish: -1, drill: 2.5, harvest: { wheat: 3, zzz: 4 }, craft: 'x' } };
    }));
    const st = (await Q(pg, 'state')).quests;
    ok(st.order[0] === 'R01' && st.order[1] === 'R02' && !st.res.R99, '⑪ 重複・知らない住人IDは捨てる', st.order.slice(0, 3).join(','));
    ok(st.res.R01.ep === 3 && st.res.R01.act === 0 && st.res.R01.day === '', '⑪ ep は 0..3、3話を終えた人は引き受け中にならない、日付は形式を確かめる');
    ok(st.res.R02.act === 1 && st.res.R02.ep === 1, '⑪ 話のデータがある住人の引き受け中はそのまま（Ver. 1.50：24人全員に話が入ったので「データのない住人」は作れない）', st.res.R02.act);
    ok(st.stats.fish === 0 && st.stats.drill === 0 && st.stats.harvest.wheat === 3 && !('zzz' in st.stats.harvest), '⑪ カウンタは0以上の整数・知らない品目は捨てる');
    ok(st.tower === 1 && st.ceremony === 0, '⑪ tower は3本柱で届く段階（Lv6・1束・1人＝段階1）より大きくしない・式典は段階5の前に立たない', st.tower, st.ceremony);
    const tw = await Q(pg, 'tower');
    ok(tw.reach === 1 && tw.stages.length === 5 && tw.stages.map(x => x.lv).join() === '6,9,12,14,15' && tw.stages.map(x => x.bundles).join() === '1,2,3,5,6' && tw.stages.map(x => x.residents).join() === '1,3,7,14,all', '⑪ TOWER_STAGES の表（設計書 §1-2。Ver. 1.51 で段階4・5 の町Lv を 14・15 に）と段階1の判定', tw.reach);
    await pg.context().close();
  }

  ok(errs.length === 0, '⑫ JS エラー 0', errs.slice(0, 3));
  await b.close();
  console.log(fail ? '=== FAIL ' + fail + ' ===' : '=== ALL PASS ===');
  process.exit(fail ? 1 : 0);
})();
