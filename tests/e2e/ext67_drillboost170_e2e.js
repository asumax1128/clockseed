// Ver. 1.70「ドリルのごほうび（監査⑦）」の通しテスト（Ver. 1.70 指示書）
//  5問セットを終えると、「翌日待ち」だけが理由で待っている住人が1人、その日のうちに話せるようになる（1日1回）
//  ① 発動：いちばん先に並ぶ1人だけ・家の「！」・カナタの知らせ（目標バーの行と履歴）・保存。4問目までは動かない
//  ② 同じ日の2セット目では2人目は出ない。ごほうびの人が話を終えても、同じ日に3話目へは進めない。日が変わるとまた使える
//  ③ ほかの条件（町Lv・博物館など）が足りない住人は対象外。対象がいないセットでは使わず、あとで対象が現れたセットで動く
//  ④ チュートリアル中・お手伝いドリル・特殊ドリル（1問ごとの報酬）では動かない
//  ⑤ 追加項目のないセーブ・こわれた値でも読めて「未使用」・保存した印は読み直しても残る
//  ⑥ 版・セーブ v26・ビーコン・JS エラー 0
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [], html = fs.readFileSync('/home/user/clockseed/index.html', 'utf8');
  // 読み直しの確認は reload ではなく、保存した中身で新しいページを開く（初期化が2回動いてセーブが戻るのを避ける）
  async function boot(save, o = { viewport: { width: 1180, height: 820 } }) {
    const ctx = await b.newContext(o);
    await ctx.addInitScript(s => { if (!sessionStorage.getItem('__b')) { sessionStorage.setItem('__b', '1'); localStorage.clear(); localStorage.setItem('clockseed.seedwish', '2'); if (s) localStorage.setItem('clockseed.save', s); } }, save ? JSON.stringify(save) : '');
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(URL); await pg.waitForFunction(() => { try { return !!window.__clockseed.goal; } catch (e) { return false; } }, null, { timeout: 20000 });
    await pg.waitForTimeout(500); return pg;
  }
  const Q = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed.quests[f](...a), [f, a]);
  const raw = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const news = pg => pg.evaluate(() => window.__clockseed.log().map(e => e.text).filter(t => /ドリル.*ごほうび/.test(t)));
  const mark = (pg, r) => Q(pg, 'mark', r);
  // ドリルを画面から n 問とく（既定は1セット）。結果の画面まで進めて、出た知らせとその瞬間の目標バーを返す
  async function drill(pg, n = 5) {
    const n0 = (await news(pg)).length;
    await pg.evaluate(() => document.getElementById('drillHud').click()); await pg.locator('#drillStartBtn').click();
    for (let k = 0; k < n; k++) { await pg.waitForSelector('#drillBody .choice:not([disabled])', { timeout: 8000 }); const i = await pg.evaluate(() => window.__clockseed.drillAnswerIndex());
      if (k === 4) await pg.evaluate(() => { window.__bar = null; const t = setInterval(() => { const l = window.__clockseed.log(), e = l[l.length - 1]; if (e && /ドリル.*ごほうび/.test(e.text)) { const g = window.__clockseed.goal(); window.__bar = window.__bar || { shown: g.shown, mode: g.mode, text: e.text }; } if (document.querySelector('.dres')) clearInterval(t); }, 10); });
      await pg.locator('#drillBody .choice').nth(i).click();
      await pg.waitForFunction(k => { const s = window.__clockseed.drillSetInfo(); return s && s.i > k; }, k, { timeout: 8000 }); }
    if (n >= 5) await pg.waitForSelector('.dres', { timeout: 8000 });
    await pg.waitForTimeout(100); const bar = await pg.evaluate(() => { const g = window.__clockseed.goal(); return window.__bar || { shown: g.shown, mode: g.mode }; });
    await pg.locator('#drillClose').click(); await pg.waitForTimeout(80);
    return { news: (await news(pg)).slice(n0), bar };
  }
  let FRESH, C; { const pg = await boot(null); FRESH = await raw(pg); C = await pg.evaluate(() => ({ b: Object.keys(window.__clockseed.constants().BUILDINGS), x9: window.__clockseed.expNeed(9) }));
    ok((await pg.textContent('.tver')).trim() === 'Ver. 1.70', '⑥ タイトルの版が Ver. 1.70'); ok(FRESH.saveVersion === 26, '⑥ セーブは v26 のまま'); ok(html.split("var GAME_ID='clockseed';").length === 2, '⑥ 集計ビーコン（GAME_ID）がちょうど1回'); await pg.context().close(); }
  const town = (exp = 999999, f) => { const s = JSON.parse(JSON.stringify(FRESH)); s.tutorial.done = true; s.tutorial.step = 10; s.seenAt = Date.now(); s.townExp = exp; s.gold = 5000; s.guide = { met: true, opening: true, seen: 10, build: 2, r01: true };
    for (const k of C.b) s.buildings[k] = { startedAt: 0, builtAt: 1, jobs: [], lv: 1 }; if (f) f(s); return s; };
  // いまの町で「翌日待ち」だけが理由になる住人（ep 1 にして、昨日終えたことにすると通る人）を並び順で
  const waiters = pg => pg.evaluate(() => { const q = window.__clockseed.quests, d = q.day(), out = []; for (const r of q.state().quests.order) { q.setEp(r, 1, '2020-01-01'); if (q.gate(r)) out.push(r); q.setEp(r, 0); } return out; });
  const set = (pg, o) => pg.evaluate(o => { const q = window.__clockseed.quests; for (const [r, ep, d] of o) q.setEp(r, ep, d === 'today' ? q.day() : d); }, o);

  // ---------- ①② ----------
  const A = async () => {
    const pg = await boot(town()); const W = await waiters(pg), order = (await Q(pg, 'state')).quests.order, D = await Q(pg, 'data');
    const rid = W.find(r => D[r].eps[1].type === 'riddle'), second = W.filter(r => r !== rid && order.indexOf(r) > order.indexOf(rid))[0];   // なぞなぞの人：品を1つ渡せば話を終えられる
    ok(rid && second, '① 前提：「翌日待ち」にできる住人が2人いる', rid, second);
    await set(pg, [[second, 1, 'today'], [rid, 1, 'today']]);
    ok(await mark(pg, rid) === null && await mark(pg, second) === null && !(await Q(pg, 'gate', rid)), '① 前提：どちらも今日は話せない（記号なし）');
    let r = await drill(pg, 4); ok(!r.news.length && await mark(pg, rid) === null, '① 4問でやめると動かない（セットを終えたときだけ）');
    r = await drill(pg); const nm = D[rid].name;
    ok(await Q(pg, 'gate', rid) && await mark(pg, rid) === 'new', '① 1セット終えると questGate が通り「！」になる', nm);
    ok(await mark(pg, second) === null, '① 2人待っていても、並び順で先の1人だけ', D[second].name);
    ok(r.news.length === 1 && r.news[0].includes(nm) && /ごほうび/.test(r.news[0]) && /話せる/.test(r.news[0]), '① カナタの知らせが履歴に1件', r.news);
    ok(r.bar.mode === 'event' && r.bar.shown === r.news[0], '① 知らせは目標バーの行にも出る', JSON.stringify(r.bar));
    let s = await raw(pg), day = await Q(pg, 'day'); ok(s.quests.boost === day && s.quests.res[rid].early === day && !('early' in s.quests.res[second]), '① 使った日と、住人の印が日付で保存される', s.quests.boost);
    { const p2 = await boot(s); ok(await mark(p2, rid) === 'new' && await mark(p2, second) === null, '⑤ 読み直しても、その日の「！」は残る'); const r2 = await drill(p2); ok(!r2.news.length && await mark(p2, second) === null, '⑤ 読み直したあとも、同じ日は2回目が出ない'); await p2.context().close(); }
    r = await drill(pg); ok(!r.news.length && await mark(pg, second) === null, '② 同じ日の2セット目では2人目は話せるようにならない');
    await Q(pg, 'accept', rid); await Q(pg, 'store', { [D[rid].eps[1].answer]: 1 }); const c = await Q(pg, 'complete', rid, { answer: D[rid].eps[1].answer });
    s = await raw(pg); ok(c && s.quests.res[rid].ep === 2 && !('early' in s.quests.res[rid]) && !(await Q(pg, 'gate', rid)), '② ごほうびの話を終えると印は消え、同じ日に3話目へは進めない');
    r = await drill(pg); ok(!r.news.length && !(await Q(pg, 'gate', rid)), '② そのあとのセットでも進まない');
    await Q(pg, 'advanceDay', 1); await set(pg, [[rid, 1, 'today'], [second, 0, '']]); ok(!(await Q(pg, 'gate', rid)), '② 翌日：また「翌日待ち」の人がいる');
    r = await drill(pg); ok(r.news.length === 1 && await mark(pg, rid) === 'new', '② 日が変わると、また1回使える', r.news);
    await Q(pg, 'advanceDay', 1); ok(await mark(pg, rid) === 'new' && (await raw(pg)).quests.res[rid].early < await Q(pg, 'day'), '② 印が残ったまま翌日になっても、通常の条件で「！」のまま');
    await set(pg, [[rid, 1, 'today']]); ok(!(await Q(pg, 'gate', rid)), '② 古い印は次の日にはきかない'); await pg.context().close();
  };
  // ---------- ③ ほかの条件・対象がいないとき ----------
  const B = async () => {
    let pg = await boot(town(C.x9)); let hs = (await Q(pg, 'houses')).filter(h => h.rid && h.lv === 9); const lo = hs[0].rid, all = (await Q(pg, 'state')).quests.order;
    await set(pg, all.map(r => [r, 0, ''])); await set(pg, [[lo, 1, 'today']]);
    let r = await drill(pg), s = await raw(pg); ok(!r.news.length && await mark(pg, lo) === null && !(s.quests.boost), '③ 町Lvが足りない住人（家Lv9・町Lv9の2話目）は対象外。その日の分も使わない', JSON.stringify(s.quests.boost));
    await Q(pg, 'advanceDay', 1); ok(await mark(pg, lo) === null, '③ その住人は翌日でも話せない（町Lvの条件が理由）');
    const W = await waiters(pg); await set(pg, [[lo, 1, 'today'], [W[0], 1, 'today']]); r = await drill(pg);
    ok(r.news.length === 1 && await mark(pg, W[0]) === 'new' && await mark(pg, lo) === null, '③ 対象がいなかったあと、対象が現れたセットで動く（Lv不足の人は飛ばす）', r.news); await pg.context().close();
    // 同じ日のうちに対象が現れる・req（博物館）が足りない住人・引き受け中の住人
    pg = await boot(town(999999, s => { s.buildings.museum = null; })); const D = await Q(pg, 'data'), ord = (await Q(pg, 'state')).quests.order;
    const mus = ord.find(r => D[r].eps[1].museum || D[r].eps[1].donated), ep = mus ? 1 : 2, m2 = mus || ord.find(r => D[r].eps[2].museum || D[r].eps[2].donated), W2 = (await waiters(pg)).filter(r => r !== m2);
    await set(pg, [[m2, ep, 'today'], [W2[0], 1, '2020-01-01']]); await Q(pg, 'accept', W2[0]);
    r = await drill(pg); s = await raw(pg); ok(!r.news.length && !s.quests.boost && s.quests.res[W2[0]].act === 1 && !(await Q(pg, 'gate', m2)), '③ 博物館がない・引き受け中の住人は対象外、使った記録もつかない', D[m2].name, D[W2[0]].name);
    await set(pg, [[W2[1], 1, 'today']]); r = await drill(pg); ok(r.news.length === 1 && await mark(pg, W2[1]) === 'new', '③ 同じ日でも、対象が現れた最初のセットで動く', r.news); await pg.context().close();
  };
  // ---------- ④ チュートリアル・お手伝い・特殊 ----------
  const E = async () => {
    let pg = await boot(town()); const W = await waiters(pg); await set(pg, [[W[0], 1, 'today']]); const day = await Q(pg, 'day');
    const none = async () => { const z = await raw(pg); return !(await news(pg)).length && !z.quests.boost && !z.quests.res[W[0]].early && await mark(pg, W[0]) === null; };
    // FACTOR×FACTOR を15問クリアまで（正しい組のタイルを重ねる）
    { await pg.evaluate(() => document.getElementById('drillHud').click()); await pg.locator('[data-sp="FXF"]').click(); await pg.locator('#fxfStart').click(); const fx = () => pg.evaluate(() => window.__clockseed.fxf());
      for (let k = 0, n = 0; k < 60; k++) { await pg.waitForFunction(n => { const f = window.__clockseed.fxf(); return f.stage === 'result' || (f.phase === 'playing' && f.pairs && f.pairs.length && f.earned.n >= n); }, n, { timeout: 4000 });
        const f = await fx(); if (f.stage === 'result' || f.cleared) break; const c = await pg.evaluate(p => p.map(id => window.__clockseed.fxfTileCenter(id)), f.pairs[0]); if (!c[0] || !c[1]) { await pg.waitForTimeout(100); continue; }
        await pg.mouse.move(c[0].x, c[0].y); await pg.mouse.down(); await pg.mouse.move(c[1].x, c[1].y, { steps: 3 }); await pg.mouse.up(); n = f.earned.n; await pg.waitForTimeout(550); }
      const f = await fx(); ok(f.cleared && f.earned.ok >= 15 && await none(), '④ FACTOR×FACTOR を15問クリアしても動かない（通常ドリルのセット完了とは別の終わり方）', JSON.stringify(f.earned)); await pg.locator('#fxfClose').click(); }
    // テンパズルを1問正解（答えの一例のとおりにカードを合わせる）
    { await pg.locator('[data-sp="TP"]').click(); await pg.waitForTimeout(150); await pg.locator('#tpGo').click(); await pg.waitForTimeout(200); const t = await pg.evaluate(() => window.__clockseed.tp()), n0 = (await raw(pg)).drill.stats;
      const toks = t.example.replace(/−/g, '-').match(/\d+|[-+×÷()]/g); let p = 0;
      const fac = () => { const x = toks[p++]; if (x === '(') { const a = expr(); p++; return a; } return ['n', +x]; }, term = () => { let a = fac(); while (toks[p] === '×' || toks[p] === '÷') { const o = toks[p++] === '×' ? '*' : '/'; a = [o, a, fac()]; } return a; }, expr = () => { let a = term(); while (toks[p] === '+' || toks[p] === '-') { const o = toks[p++]; a = [o, a, term()]; } return a; };
      const cards = t.digits.map(d => ({ d })), acts = [], red = nd => { if (nd[0] === 'n') { const c = cards.find(c => c.d === nd[1] && !c.u); c.u = 1; return c; } const a = red(nd[1]), z = red(nd[2]), i = cards.indexOf(a), j = cards.indexOf(z); acts.push([i, nd[0], j]); const c = { u: 1 }; cards[i] = c; cards.splice(j, 1); return c; }; red(expr());
      for (const [i, op, j] of acts) { await pg.locator('#tpCards .tp-card').nth(i).click(); await pg.locator('.tp-op[data-op="' + op + '"]').click(); await pg.locator('#tpCards .tp-card').nth(j).click(); }
      const a = await raw(pg), sum = o => Object.values(o).reduce((x, r) => x + (r.ok || 0), 0); ok(sum(a.drill.stats) === sum(n0) + 1 && await none(), '④ テンパズルを1問正解しても動かない', t.example); await pg.locator('#tpClose').click(); await pg.locator('#drillClose').click(); }
    { const r = await drill(pg); ok(r.news.length === 1 && await mark(pg, W[0]) === 'new', '④ そのあと通常ドリルを1セット終えると動く（特殊ドリルでは使ったことにならない）', r.news); }
    ok(html.split('drillBoost()').length === 3 && /questStat\('drill'\); drillBoost\(\); save\(\);/.test(html), '④ ごほうびの入口は、通常ドリルのセット完了の1か所だけ（特殊ドリルの支払いからは呼ばない）');
    const s = await raw(pg); await pg.context().close(); s.quests.boost = ''; delete s.quests.res[W[0]].early;
    { const t = JSON.parse(JSON.stringify(s)); t.quests.res[W[0]].ep = 1; t.quests.res[W[0]].day = day; t.quests.res[W[0]].act = 0; t.tutorial.done = false; t.tutorial.step = 8; t.guide.seen = 8;
      const p = await boot(t); const r = await drill(p), z = await raw(p); ok(!r.news.length && !z.quests.boost && !z.quests.res[W[0]].early, '④ チュートリアル中は動かない'); await p.context().close(); }
    const fr = await boot(town(999999, s => { s.trade.uid = 'FRND01'; })); const code = await fr.evaluate(() => window.__clockseed.help().myTown); await fr.context().close();
    { const t = JSON.parse(JSON.stringify(s)); Object.assign(t.quests.res[W[0]], { ep: 1, day, act: 0 }); const p = await boot(t);
      await p.evaluate(() => document.getElementById('tradeHud').click()); await p.waitForTimeout(200); await p.locator('#visitInput').fill(code); await p.locator('#visitGo').click(); await p.waitForSelector('#visitHelp', { state: 'visible' });
      const r = await drill(p); const n = (await p.evaluate(() => window.__clockseed.help())).cur.n; await p.locator('#visitEnd').click(); await p.waitForTimeout(400); const z = await raw(p);
      ok(n === 5 && !r.news.length && !z.quests.boost && !z.quests.res[W[0]].early && await mark(p, W[0]) === null, '④ お手伝いドリルを1セット終えても、自分の町の話は進まない', n + '問');
      await p.evaluate(() => { document.getElementById('tradePanel').style.display = 'none'; }); const r2 = await drill(p); ok(r2.news.length === 1 && await mark(p, W[0]) === 'new', '④ もどって自分の町でセットを終えると動く', r2.news); await p.context().close(); }
  };
  // ---------- ⑤ 追加項目のないセーブ・こわれた値 ----------
  const F = async () => {
    let pg = await boot(town()); const W = await waiters(pg); await set(pg, [[W[0], 1, 'today']]); await Q(pg, 'bump', 'fish', 0); const s = await raw(pg); await pg.context().close();
    const old = JSON.parse(JSON.stringify(s)); delete old.quests.boost; for (const r of Object.values(old.quests.res)) delete r.early;
    pg = await boot(old); let st = (await Q(pg, 'state')).quests; ok(st.boost === '' && !('early' in st.res[W[0]]) && st.res[W[0]].ep === 1 && st.order.length === s.quests.order.length && await mark(pg, W[0]) === null, '⑤ 追加項目のないセーブ：未使用・未発動として読める（話の進みはそのまま）');
    const r = await drill(pg); ok(r.news.length === 1 && await mark(pg, W[0]) === 'new', '⑤ そのセーブでもごほうびが動く', r.news); await pg.context().close();
    const bad = JSON.parse(JSON.stringify(s)); bad.quests.boost = { x: 1 }; bad.quests.res[W[0]].early = 12345; bad.quests.res[W[1]].early = 'zzz'; pg = await boot(bad); st = (await Q(pg, 'state')).quests;
    ok(st.boost === '' && !('early' in st.res[W[0]]) && !('early' in st.res[W[1]]), '⑤ こわれた値は捨てて未使用にする'); await pg.context().close();
  };
  await Promise.all([A(), B(), E(), F()]);
  { const pg = await boot(town(), { viewport: { width: 360, height: 740 } }); const nm = Object.values(await Q(pg, 'data')).map(d => d.name).sort((x, y) => y.length - x.length)[0];
    await pg.evaluate(t => window.__clockseed.logNote(t), 'ドリルのごほうびだよ！ ' + nm + 'と話せるよ'); await pg.waitForTimeout(300);
    const w = await pg.evaluate(() => { const e = document.getElementById('logText'); return { t: e.textContent, sw: e.scrollWidth, cw: e.clientWidth }; });
    ok(w.t.includes(nm) && w.sw <= w.cw, '① スマホ幅（360px）でも、いちばん長い名前の知らせが切れない', JSON.stringify(w)); await pg.context().close(); }
  ok(errs.length === 0, '⑥ JS エラー 0', errs.slice(0, 5));
  await b.close(); console.log(fail ? '\n不合格 ' + fail + ' 件' : '\nすべて合格'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
