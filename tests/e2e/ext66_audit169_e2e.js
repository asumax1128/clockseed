// Ver. 1.69「監査フォローアップ第1弾」の通しテスト（Ver. 1.69 指示書）
//  ① 目標バー・塔のパネルに「束」が出ない。バンドルが足りないとき、場所（博物館）と行動（建てる・寄贈する・受け取る）が出る
//  ② 案内文の位置：「つくる」「ガチャ」は上の帯にあり、文も「上の」
//  ③ 塔の不足が住人の話だけ → 話せる住人の名前。ほかの不足もある → 従来の文。チュートリアル中はカナタのおねがいが先
//  ④ アユは夕（16〜19時）も釣れる候補に入る。朝・昼は従来どおり、夜と秋・冬は出ない
//  ⑤ 版・セーブ v26・ビーコン・JS エラー 0
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [], html = fs.readFileSync('/home/user/clockseed/index.html', 'utf8');
  const PC = { viewport: { width: 1180, height: 820 } }, SP = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  async function boot(save, o = PC) {
    const ctx = await b.newContext(o);
    await ctx.addInitScript(s => { if (!sessionStorage.getItem('__b')) { sessionStorage.setItem('__b', '1'); localStorage.clear(); localStorage.setItem('clockseed.seedwish', '2'); if (s) localStorage.setItem('clockseed.save', s); } }, save ? JSON.stringify(save) : '');
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(URL); await pg.waitForFunction(() => { try { return !!window.__clockseed.goal; } catch (e) { return false; } }, null, { timeout: 20000 });
    await pg.waitForTimeout(500); return pg;
  }
  // 出来事の表示が終わって、行に出ている文が目標と同じになるまで待つ
  const goal = async pg => { await pg.waitForFunction(() => { const g = window.__clockseed.goal(); return !g.text || (g.mode === 'goal' && g.shown === g.text); }, null, { timeout: 15000 });
    return pg.evaluate(() => { const e = document.getElementById('logText'); return { text: window.__clockseed.goal().text, shown: e.textContent, cut: e.scrollWidth > e.clientWidth }; }); };
  const Q = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed.quests[f](...a), [f, a]);
  let FRESH, LVX; { const pg = await boot(null); FRESH = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save'))); LVX = await pg.evaluate(() => [0, 1, 5, 6, 9].map(l => l && window.__clockseed.expNeed(l)));
    ok((await pg.textContent('.tver')).trim() === 'Ver. 1.70', '⑤ タイトルの版が Ver. 1.70'); ok(FRESH.saveVersion === 26, '⑤ セーブは v26 のまま'); ok(html.split("var GAME_ID='clockseed';").length === 2, '⑤ 集計ビーコン（GAME_ID）がちょうど1回'); await pg.context().close(); }
  const built = () => ({ startedAt: 0, builtAt: 1, jobs: [], lv: 1 });
  const town = (exp, bundles = [], f) => { const s = JSON.parse(JSON.stringify(FRESH)); s.tutorial.done = true; s.tutorial.step = 10; s.seenAt = Date.now(); s.townExp = exp; s.gold = 5000; s.guide = { met: true, opening: true, seen: 10, build: 2, r01: false };
    for (const k of ['mill', 'kitchen', 'bakery', 'ranch', 'dairy', 'museum']) s.buildings[k] = built(); s.museum.bundles = Object.fromEntries(bundles.map(k => [k, true])); if (f) f(s); return s; };
  const L6 = LVX[3], L9 = LVX[4];

  // ---------- ① バンドルが足りないとき ----------
  for (const [tag, o] of [['1180幅', PC], ['390幅', SP]]) {
    let pg = await boot(town(L6, []), o), g = await goal(pg);
    ok(/博物館に/.test(g.shown) && /バンドル/.test(g.shown) && /寄贈/.test(g.shown) && /あと1/.test(g.shown) && /塔が段階1/.test(g.shown) && !/束/.test(g.shown), '① [' + tag + '] 博物館あり：場所・行動・残り・段階「' + g.shown + '」');
    ok(!g.cut, '① [' + tag + '] 文が途中で切れない');
    await pg.click('#logLine'); await pg.waitForTimeout(250); const t = await pg.innerText('#towerBody');
    ok(!/束/.test(t) && /0 \/ 6 バンドル/.test(t) && /バンドル1つ/.test(t), '① [' + tag + '] 塔のパネルも「バンドル」', (t.match(/つぎの段階[^\n]*/) || [''])[0]);
    ok(await pg.evaluate(() => [...document.querySelectorAll('#towerBody .twbar em,#towerBody .twbar span')].every(e => e.scrollWidth <= e.clientWidth + 1)), '① [' + tag + '] パネルの数字が枠からはみ出さない');
    await pg.context().close();
    pg = await boot(town(L6, [], s => { s.buildings.museum = null; }), o); g = await goal(pg);
    ok(/博物館を建てて/.test(g.shown) && /バンドル/.test(g.shown) && /寄贈/.test(g.shown) && !/束/.test(g.shown) && !g.cut, '① [' + tag + '] 博物館が未建設：まず建てることが分かる「' + g.shown + '」'); await pg.context().close();
  }
  { let pg = await boot(town(L6, [], s => { s.buildings.museum = { startedAt: Date.now(), builtAt: Date.now() + 5e6, jobs: [], lv: 1 }; })), g = await goal(pg);
    ok(/^博物館ができたら/.test(g.shown) && /寄贈/.test(g.shown) && !g.cut, '① 博物館を建設中「' + g.shown + '」'); await pg.context().close();
    pg = await boot(town(L6, [], s => { for (const k of ['wheat', 'carrot', 'potato', 'tomato', 'corn']) s.museum.donated[k] = true; })); g = await goal(pg);
    ok(/博物館/.test(g.shown) && /ごほうびをもらおう/.test(g.shown) && !g.cut, '① 寄贈ずみで受け取り前：受け取ることを案内「' + g.shown + '」');
    await pg.context().close(); }
  { const left = html.split('\n').filter(l => l.length < 5000).map(l => l.replace(/(^|\s)\/\/.*$/, '')).filter(l => /束/.test(l.replace(/約束/g, '')) && !/\/\/.*束/.test(l));
    ok(left.length === 0, '① 画面に出る文に「束」（約束をのぞく）が残っていない', left.map(l => l.trim().slice(0, 60))); }

  // ---------- ② 「つくる」「ガチャ」の位置 ----------
  ok(!/下の「つくる」/.test(html) && !/上のメニューの「ガチャ」/.test(html), '② 「下の『つくる』」「上のメニューの『ガチャ』」が無い');
  for (const [tag, o] of [['1180幅', PC], ['390幅', SP]]) {
    const pg = await boot(town(LVX[1] + 60, [], s => { s.tutorial.done = false; s.tutorial.step = 7; s.townExp = 60; s.buildings.mill = null; s.buildings.museum = null; s.guide = { met: true, opening: true, seen: 7, build: 0, r01: false }; }), o);
    const r = await pg.evaluate(() => { const y = id => { const r = document.getElementById(id).getBoundingClientRect(); return r.top + r.height / 2; }, v = window.__clockseed.viewport(); return { e: y('editHud'), g: y('gachaHud'), top: v.top, tut: document.getElementById('tutText').textContent, goal: window.__clockseed.goal().text }; });
    ok(r.e < r.top && r.g < r.top && /上の「つくる」→「建設」/.test(r.tut), '② [' + tag + '] 案内「上の『つくる』」と実際の位置（町より上の帯）が合う', JSON.stringify(r));
    ok(r.goal === '製粉所を建ててみよう！', '③ [' + tag + '] チュートリアル中はカナタのおねがいが先', r.goal);
    await pg.context().close();
  }

  // ---------- ③ 足りないのが住人の話だけ ----------
  const NAME = await (async () => { const pg = await boot(null); const n = await pg.evaluate(() => Object.fromEntries(Object.entries(window.__clockseed.quests.data()).map(([k, v]) => [k, v.name]))); await pg.context().close(); return n; })();
  const inGoal = t => Object.keys(NAME).filter(r => t.includes(NAME[r]));
  const marks = pg => pg.evaluate(() => { const q = window.__clockseed.quests; return Object.fromEntries(q.state().quests.order.map(r => [r, { m: q.mark(r), ep: q.state().quests.res[r].ep }])); });
  for (const [tag, o] of [['1180幅', PC], ['390幅', SP]]) {
    const pg = await boot(town(L6, ['field']), o); let g = await goal(pg), M = await marks(pg), T = await Q(pg, 'tower'), S = T.panel.next.short;
    ok(!S.lv && !S.bundles && S.residents === 1, '③ [' + tag + '] 前提：不足は住人だけ', JSON.stringify(S));
    let who = inGoal(g.shown), can = Object.keys(M).filter(r => M[r].m === 'new' && M[r].ep < 3);
    ok(/^あと1人と話そう/.test(g.shown) && who.length >= 1 && who.length <= 3 && who.every(r => can.includes(r)), '③ [' + tag + '] 話せる住人の名前が出る「' + g.shown + '」', '話せる人 ' + can.length);
    const rest = (g.shown.match(/ほか(\d+)人/) || [0, 0])[1];
    ok(+rest + who.length === can.length && !g.cut, '③ [' + tag + '] 名前＋「ほか○人」が話せる人数と一致・途中で切れない', who.length + '+' + rest);
    // 3件引き受けると、新しい話は受けられない → おねがいの途中の人
    const act = can.filter(r => r).slice(0, 3); for (const r of act) await Q(pg, 'accept', r);
    M = await marks(pg); g = await goal(pg); who = inGoal(g.shown);
    ok(who.length >= 1 && who.every(r => ['wait', 'ready'].includes(M[r].m) || M[r].m === 'letter'), '③ [' + tag + '] 3件引き受け中：いま受けられない人は出さない「' + g.shown + '」', JSON.stringify(act.map(r => [r, M[r].m])));
    ok(!g.cut, '③ [' + tag + '] 引き受け中の文も切れない');
    await pg.context().close();
  }
  { // 話せる人がいない（全員1話目を今日終えた）→ 従来の文。サブクエの「！」（3話目まで終えた人）は塔に数えないので名前を出さない
    const pg = await boot(town(L9, ['field', 'craft'])); await goal(pg);
    await pg.evaluate(() => { const q = window.__clockseed.quests; q.state().quests.order.forEach((r, i) => q.setEp(r, i < 1 ? 3 : 1, i < 1 ? '2020-01-01' : q.day())); }); await Q(pg, 'towerRepair'); await pg.waitForTimeout(300);
    const g = await goal(pg), M = await marks(pg), T = await Q(pg, 'tower'), S = T.panel.next.short, done = Object.keys(M).find(r => M[r].ep >= 3);
    ok(!S.lv && !S.bundles && S.residents === 2 && M[done].m === 'new', '③ 前提：不足は住人だけ・話せるのはサブクエの人だけ', JSON.stringify(S));
    ok(g.shown === 'あと住人2人を幸せにしたら、塔が段階2にすすむよ！', '③ 話せる人がいなければ従来の文（サブクエの人は出さない）', g.shown);
    await Q(pg, 'advanceDay', 1); await pg.waitForTimeout(300); const g2 = await goal(pg), w2 = inGoal(g2.shown), M2 = await marks(pg);
    ok(/^あと2人と話そう|と話そう（あと2人）$/.test(g2.shown) && w2.length && w2.every(r => M2[r].ep < 3 && M2[r].m === 'new') && !w2.includes(done), '③ 翌日になると、つづきを話せる人の名前が出る', g2.shown);
    await pg.context().close(); }
  { // 物資（バンドル）だけ・町Lvもふくむ不足 → 従来の表示
    let pg = await boot(town(L6, [])); await goal(pg); await pg.evaluate(() => { const q = window.__clockseed.quests; q.setEp(q.state().quests.order[0], 3, '2020-01-01'); }); await pg.waitForTimeout(300);
    let g = await goal(pg), S = (await Q(pg, 'tower')).panel.next.short;
    ok(!S.residents && !S.lv && S.bundles === 1 && /博物館/.test(g.shown) && !inGoal(g.shown).length, '③ 不足がバンドルだけ：従来どおりバンドルの表示（名前は出ない）', g.shown); await pg.context().close();
    pg = await boot(town(LVX[2], ['field'])); g = await goal(pg); S = (await Q(pg, 'tower')).panel.next.short;
    ok(S.lv === 1 && S.residents === 1 && g.shown === 'あと町Lvを1つ上げたら、塔が段階1にすすむよ！', '③ 町Lvも足りない：従来の表示（いちばん近い条件）', g.shown); await pg.context().close(); }

  // ---------- ④ アユの時間帯 ----------
  { const pg = await boot(null);
    const R = await pg.evaluate(() => { const C = window.__clockseed, out = {}, t0 = Date.now(); for (let d = 0; d < 35; d++) for (let h = 0; h < 24; h++) { const x = new Date(t0 + d * 864e5); x.setHours(h, 30, 0, 0); const c = C.fishCond(x.getTime()); for (let i = 0; i < 3; i++) { const k = c.season + c.band; (out[k] = out[k] || { h: [], y: 0, n: 0 }); if (!out[k].h.includes(h)) out[k].h.push(h); out[k].n++; if (C.fishCand(i, x.getTime()).includes('ayu')) out[k].y++; } } return { out, t: C.constants().FISH_TABLE.ayu }; });
    const all = (se, ba) => { const r = R.out[se + ba]; return r.n > 0 && r.y === r.n; }, none = (se, ba) => R.out[se + ba].n > 0 && R.out[se + ba].y === 0;
    ok(['春', '夏'].every(s => all(s, '夕') && R.out[s + '夕'].h.sort().join() === '16,17,18'), '④ 春・夏の夕（16・17・18時台）に、3つの釣り場すべてでアユが候補に入る');
    ok(['春', '夏'].every(s => all(s, '朝') && all(s, '昼')), '④ 朝・昼も従来どおり入る');
    ok(['春', '夏', '秋', '冬'].every(s => none(s, '夜')) && ['秋', '冬'].every(s => ['朝', '昼', '夕'].every(x => none(s, x))), '④ 夜と、秋・冬は従来どおり入らない');
    ok(R.t.w === 25.3 && R.t.bands.join() === '朝,昼,夕' && R.t.seasons.join() === '春,夏', '④ 重み 25.3・季節（春・夏）は変えない', JSON.stringify(R.t)); await pg.context().close(); }

  ok(errs.length === 0, '⑤ JS エラー 0', errs.slice(0, 5));
  await b.close(); console.log(fail ? '\n不合格 ' + fail + ' 件' : '\nすべて合格'); process.exit(fail ? 1 : 0);
})();
