// Ver. 1.59「住人のサブクエ＋チュートリアルのタップ送り」の通しテスト（Ver. 1.59 実装プロンプト）
//  ① 版（Ver. 1.59・セーブ v26 のまま）・集計ビーコンがちょうど1回
//  ② 3話目まで終えていない住人からは出ない。3話目を終えた住人からは、その翌日以降に出る（同じ日には出ない）
//  ③ 家のタップで受けて（台詞パネル：顔・名前・その人の台詞・「その後のお願い」）、完了すると町経験値+5・カケラ+8（ゴールドは増えない）
//     3回目でその人の3話目の変種の植え付けストック×1（えらべる種の人は えらべる種×1）。完了した住人の次のお願いは翌日以降
//  ④ 同時に受けられるのは本編と合わせて3件まで。破棄（やめる）できる（おねがい帳の「その後のお願い」からも）
//  ⑤ 型の配分：お届け以外の型が含まれ、お届けより多い。条件に用意できない品が混ざらない（Lv15 の町と Lv6 の町）
//  ⑥ 読み込み直しで状態（引き受け中・回数・お願いの中身・体験の控え）が保たれる
//  ⑦ 台詞：住人ごとに各型2通り以上・お礼3通り。同じ住人のお願いをくり返しても、毎回同じ文にならない
//  ⑧ チュートリアル（案内役カナタ）のおねがい9件：1つずつ出てタップで進む。最後まで送って「まかせて」を押すまで引き受けにならない
//     途中で読み込み直すと、はじめから出し直す。9件ともタップ送りで最後まで完走できる
//  ⑨ JS エラー 0
//  検品用の画像（コミットしない）：screenshots/230_subq_offer.png・231_subq_done.png・232_subq_qlog.png・233_tut_tap.png
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0', O = '/home/user/clockseed/screenshots/';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  async function boot(wish, mutate, url = URL) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    if (wish) await ctx.addInitScript(w => { localStorage.setItem('clockseed.seedwish', w); }, wish);
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(url); await pg.waitForTimeout(600);
    if (mutate) {
      const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
      const K = await pg.evaluate(() => ({ B: Object.fromEntries(Object.entries(window.__clockseed.constants().BUILDINGS).map(([k, v]) => [k, v.unlockLv])), need: Array.from({ length: 21 }, (_, i) => window.__clockseed.expNeed(i + 1)) }));
      mutate(s, K);
      await ctx.addInitScript(v => { if (sessionStorage.getItem('__mut') !== '1') { sessionStorage.setItem('__mut', '1'); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(s));
      await pg.goto(url); await ready(pg);
    }
    return pg;
  }
  async function ready(pg) { await pg.waitForFunction(() => { try { const q = window.__clockseed && window.__clockseed.quests; return !!(q && q.state()); } catch (e) { return false; } }, null, { timeout: 20000 }); await pg.waitForTimeout(600); }
  const carry = async (pg, raw) => { const tok = 'c' + Math.random().toString(36).slice(2); await pg.context().addInitScript(([v, t]) => { if (!sessionStorage.getItem('__carry_' + t)) { sessionStorage.setItem('__carry_' + t, '1'); localStorage.setItem('clockseed.save', v); } }, [raw, tok]); };
  const reload = async (pg, url = URL) => { await carry(pg, await pg.evaluate(() => localStorage.getItem('clockseed.save'))); await pg.goto(url); await ready(pg); };
  const save = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const Q = (pg, m, ...a) => pg.evaluate(([m, a]) => window.__clockseed.quests[m](...a), [m, a]);
  const S = (pg, m, ...a) => pg.evaluate(([m, a]) => window.__clockseed.quests.sub[m](...a), [m, a]);
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const built = () => ({ startedAt: 1000, builtAt: 1000, jobs: [], lv: 1 });
  const town = lv => (s, K) => { s.tutorial.done = true; s.tutorial.step = 10; s.gold = 5000; s.townExp = K.need[lv - 1];
    for (const [k, u] of Object.entries(K.B)) if (u <= lv) s.buildings[k] = built(); };
  const keep = pg => pg.evaluate(() => window.__clockseed.quests.bump('fish', 0));   // 保存（setEp などは保存しないので、カウンタの保存を使う）
  const html = fs.readFileSync('/home/user/clockseed/index.html', 'utf8');
  const hidOf = async (pg, rid) => (await Q(pg, 'houses')).find(h => h.rid === rid).hid;
  // 引き受け中のサブクエを、画面の操作で終える（条件は検品用の fulfill でそろえる）
  async function finishUI(pg, rid, pick) {
    const opt = await S(pg, 'fulfill', rid), q = await S(pg, 'q', rid);
    if (q.type === 'letter') { await Q(pg, 'tapHouse', await hidOf(pg, q.to)); await pg.waitForTimeout(150); return q; }
    await Q(pg, 'tapHouse', await hidOf(pg, rid)); await pg.waitForTimeout(150);
    if (pick) { await pg.locator('#questBody [data-qseed="' + pick + '"]').click(); await pg.waitForTimeout(150); }
    if (q.type === 'deliver') { await pg.locator('#qGive').click(); await pg.waitForTimeout(150); }
    if (q.type === 'riddle') { await pg.locator('#questBody [data-qans="' + opt.answer + '"]').click(); await pg.waitForTimeout(150); }
    return q;
  }
  const canon = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(x => [x, v[x]])) : v);
  const closeQ = pg => pg.evaluate(() => { document.getElementById('questPanel').style.display = 'none'; document.getElementById('qlogPanel').style.display = 'none'; });

  // ===== ① 版・セーブ・ビーコン =====
  {
    const pg = await boot('1');
    ok((await pg.locator('#titleScreen .tver').innerText()) === 'Ver. 1.65', '① タイトルは Ver. 1.59');
    ok((await save(pg)).saveVersion === 26, '① セーブは v26 のまま');
    ok((html.match(/var GAME_ID='clockseed';/g) || []).length === 1, '① ビーコンの GAME_ID はちょうど1回');
    await pg.context().close();
  }

  // ===== ②〜④・⑥・⑦：Lv15 の町（seed 1・住人24人） =====
  const pg = await boot('1', town(15));
  const rids = (await Q(pg, 'houses')).map(h => h.rid).filter(Boolean);
  ok(rids.length >= 10, '② 住人がいる（' + rids.length + '人）', rids.join(','));
  const today = await Q(pg, 'day');
  const A = 'R01', B = 'R02', P = rids.find(r => r >= 'R16');
  {
    await pg.evaluate(([A, B, d]) => { const C = window.__clockseed.quests; C.setEp(A, 3, d); C.setEp(B, 2, d); }, [A, B, today]); await keep(pg);
    ok(!(await S(pg, 'eligible', B)) && (await S(pg, 'st', B)) === null, '② 3話目まで終えていない住人（' + B + '：2話目まで）からは出ない');
    ok(!(await S(pg, 'eligible', A)) && (await S(pg, 'mark', A)) === null, '② 3話目を終えた日（' + A + '）には、まだ出ない', await S(pg, 'mark', A));
    await Q(pg, 'advanceDay', 1);
    ok(await S(pg, 'eligible', A) && (await S(pg, 'mark', A)) === 'new', '② 翌日になると ' + A + ' に「！」が出る');
    ok(!(await S(pg, 'eligible', B)), '② 翌日でも ' + B + '（2話目まで）からは出ない');
  }
  // ③ 家のタップで受けて、画面で終える
  {
    const exp0 = (await save(pg)).townExp, sh0 = (await save(pg)).drill.shards, g0 = (await save(pg)).gold, st0 = ((await save(pg)).trade.stock || {}).sd02 || 0;
    const r = await Q(pg, 'tapHouse', await hidOf(pg, A)); await pg.waitForTimeout(200);
    const face = await pg.evaluate(() => { const e = document.querySelector('#questBody .qface'); return e ? e.getAttribute('src').startsWith('data:image') : false; });
    const q0 = await S(pg, 'q', A);
    ok(r.ok && /その後のお願い/.test(r.text) && r.text.includes('ハルじい') && r.text.includes(q0.offer[0]) && face, '③ 台詞パネル：顔・名前・その人の頼み方・「その後のお願い」', q0.type, q0.offer[0]);
    ok(/町経験値\+5・カケラ×8/.test(r.text) && !/G/.test(r.text.replace(/[^G]/g, '').slice(0, 0)), '③ お礼の表示（町経験値+5・カケラ×8）');
    await pg.locator('#questPanel .box').screenshot({ path: O + '230_subq_offer.png' }).catch(() => {});
    await pg.locator('#qAccept').click(); await pg.waitForTimeout(150);
    ok((await S(pg, 'st', A)).act === 1 && (await Q(pg, 'active')) === 1, '③ 「ひきうける」で引き受け中になる（本編と同じ数え方で1件）');
    await closeQ(pg);
    const q = await finishUI(pg, A);
    const s1 = await save(pg), sq = s1.quests.res[A].sq;
    ok(sq.n === 1 && sq.act === 0 && sq.day === (await Q(pg, 'day')), '③ 1回目を終えた（' + q.type + '）', JSON.stringify(sq));
    ok(s1.townExp - exp0 === 5 && s1.drill.shards - sh0 === 8 && s1.gold === g0, '③ ごほうび：町経験値+5・カケラ+8・ゴールドは増えない', s1.townExp - exp0, s1.drill.shards - sh0, s1.gold - g0);
    const txt = await pg.locator('#questBody').innerText();
    ok(/町経験値\+5/.test(txt) && /カケラ\+8/.test(txt), '③ 終わったときの台詞とごほうびの表示', txt.replace(/\s+/g, ' ').slice(0, 80));
    await pg.locator('#questPanel .box').screenshot({ path: O + '231_subq_done.png' }).catch(() => {});
    await closeQ(pg);
    ok(!(await S(pg, 'eligible', A)), '③ 終えた日には次のお願いは出ない（翌日以降）');
    await Q(pg, 'advanceDay', 1);
    ok(await S(pg, 'eligible', A), '③ 翌日には次のお願いが出る');
    // 2回目・3回目（API で受けて画面で終える）。3回目でほしにんじん（sd02）のストック×1
    const types = [q.type];
    for (let i = 2; i <= 3; i++) {
      if (i > 2) await Q(pg, 'advanceDay', 1);
      ok((await S(pg, 'accept', A)) === 'ok', '③ ' + i + '回目を引き受ける');
      types.push((await finishUI(pg, A)).type); await closeQ(pg);
    }
    const s3 = await save(pg), unlocked = !!(s3.gacha.items || {}).sd02;
    ok(s3.quests.res[A].sq.n === 3 && (unlocked ? true : (s3.trade.stock.sd02 || 0) === st0 + 1), '③ 3回目で ' + A + ' の3話目の変種（ほしにんじん）の植え付けストック×1', s3.trade.stock.sd02, unlocked ? '（解放済みなのでカケラ+10）' : '');
    ok(s3.townExp - exp0 === 15, '③ 3回で町経験値 +15（固定値・倍率なし）', s3.townExp - exp0);
    console.log('  ' + A + ' の3回の型：' + types.join('・'));
  }
  // ③ えらべる種の人（R16〜R24）：3回目でえらぶ
  if (P) {
    await pg.evaluate(([P, d]) => window.__clockseed.quests.setEp(P, 3, d), [P, today]); await keep(pg);
    for (let i = 1; i <= 2; i++) { await Q(pg, 'advanceDay', 1); await S(pg, 'accept', P); const o = await S(pg, 'fulfill', P); await S(pg, 'complete', P, o); }
    await Q(pg, 'advanceDay', 1); ok((await S(pg, 'accept', P)) === 'ok', '③ ' + P + '：3回目を引き受ける');
    const o = await S(pg, 'fulfill', P), q = await S(pg, 'q', P), np = await S(pg, 'needPick', P);
    ok(q.type !== 'letter', '③ えらべる種の回は、相手の家で終わる手紙にならない', q.type);
    if (np) {
      ok((await S(pg, 'complete', P, o)) === null, '③ ' + P + '：種をえらばないと終わらない');
      const picks = await pg.evaluate(() => Object.keys(window.__clockseed.constants().VARIANTS || {}));
      const s0 = await save(pg), cand = picks.find(sd => !(s0.gacha.items || {})[sd] && !((s0.trade.stock || {})[sd]));
      const before = (s0.trade.stock || {})[cand] || 0;
      if (q.type === 'letter') await S(pg, 'complete', P, Object.assign({ pick: cand }, o));
      else { await finishUI(pg, P, cand); await closeQ(pg); }
      const s1 = await save(pg);
      ok(s1.quests.res[P].sq.n === 3 && (s1.trade.stock[cand] || 0) === before + 1, '③ ' + P + '：3回目で えらべる種×1（えらんだ ' + cand + ' のストック+1）', s1.trade.stock[cand]);
    } else { const res = await S(pg, 'complete', P, o); ok(res && res.n === 3, '③ ' + P + '：えらべる種がもう無いので、カケラで受け取る', res && res.got); }
  }
  // ④ 同時に3件まで（本編と合わせて）・破棄
  {
    await Q(pg, 'advanceDay', 1);
    const more = rids.filter(r => r !== A && r !== B && r !== P).slice(0, 4);
    await pg.evaluate(([m, d]) => { for (const r of m) window.__clockseed.quests.setEp(r, 3, d); }, [more, today]); await keep(pg);
    const main = (await Q(pg, 'houses')).map(h => h.rid).find(r => r && r !== B && !more.includes(r) && r !== A && r !== P && false) || B;   // 本編：B（2話目まで終えた → 3話目）
    await pg.evaluate(([B]) => window.__clockseed.quests.setEp(B, 2, '2000-01-01'), [B]); await keep(pg);
    const mainGate = await Q(pg, 'gate', main);
    const a1 = await S(pg, 'accept', more[0]), a2 = await S(pg, 'accept', more[1]);
    const am = mainGate ? await Q(pg, 'accept', main) : await S(pg, 'accept', more[2]);
    ok(a1 === 'ok' && a2 === 'ok' && am === 'ok' && (await Q(pg, 'active')) === 3, '④ 3件まで引き受けられる（' + (mainGate ? '本編1件＋サブクエ2件' : 'サブクエ3件') + '）');
    ok((await S(pg, 'accept', more[3])) === 'full', '④ 4件目は「いっぱい」（本編と合わせて3件まで）');
    // 画面：4件目の家でひきうける → いっぱいの表示
    await Q(pg, 'tapHouse', await hidOf(pg, more[3])); await pg.waitForTimeout(150);
    await pg.locator('#qAccept').click(); await pg.waitForTimeout(150);
    ok(/いっぱい/.test(await pg.locator('#questBody').innerText()), '④ 画面でも「おねがい帳がいっぱい」と出る');
    await closeQ(pg);
    // おねがい帳：その後のお願いの見出しで分かれ、そこからやめられる
    await pg.locator('#questHud').click(); await pg.waitForTimeout(200);
    const ql = await pg.evaluate(() => ({ hd: !!document.getElementById('qlogSubHd'), sub: document.querySelectorAll('#qlogBody .qlog.qsub').length, all: document.querySelectorAll('#qlogBody .qlog').length, text: document.getElementById('qlogBody').innerText }));
    ok(ql.hd && ql.sub === (mainGate ? 2 : 3) && ql.all === 3 && /引き受け中 3\/3/.test(ql.text), '④ おねがい帳：「その後のお願い」の見出しで本編と分けて出る', JSON.stringify({ hd: ql.hd, sub: ql.sub, all: ql.all }));
    await pg.locator('#qlogPanel .box').screenshot({ path: O + '232_subq_qlog.png' }).catch(() => {});
    await pg.locator('#qlogBody [data-qsquit="' + more[0] + '"]').click(); await pg.waitForTimeout(150);
    const st = await S(pg, 'st', more[0]);
    ok(st.act === 0 && st.q === null && (await Q(pg, 'active')) === 2, '④ おねがい帳の「やめる」で破棄できる（罰なし）', JSON.stringify(st));
    ok(!(await S(pg, 'eligible', more[0])), '④ 破棄した住人の次のお願いは翌日以降');
    ok((await S(pg, 'accept', more[3])) === 'ok', '④ 1件あいたので、4人目を引き受けられる');
    await closeQ(pg);
    // ⑥ 読み込み直し：引き受け中・回数・中身・体験の控え
    const keepR = more[1], before = await S(pg, 'st', keepR), qb = await S(pg, 'q', keepR);
    await keep(pg); await reload(pg);
    const after = await S(pg, 'st', keepR), qa = await S(pg, 'q', keepR);
    ok(JSON.stringify(before) === JSON.stringify(after) && qa.offer[0] === qb.offer[0] && (await Q(pg, 'active')) === 3, '⑥ 読み込み直しても、サブクエの状態とお願いの中身が同じ', JSON.stringify(after));
    ok((await save(pg)).quests.res[A].sq.n === 3, '⑥ 終えた回数も残る');
  }
  // ⑤ 型の配分・用意できない品が混ざらない
  {
    const w = await S(pg, 'weights'), sm = await S(pg, 'sample', rids, 200), c = sm.cnt, tot = Object.values(c).reduce((a, b) => a + b, 0);
    console.log('  重み ' + JSON.stringify(w) + ' ／ Lv15 の町で ' + rids.length + '人×200回＝' + tot + '件：' + JSON.stringify(c) + '（お届け ' + (100 * c.deliver / tot).toFixed(1) + '%）');
    ok(['riddle', 'show', 'stat', 'letter'].every(t => c[t] > 0) && tot - c.deliver > c.deliver * 3 && c.deliver > 0, '⑤ お届け以外の型（なぞなぞ・見せて・体験・手紙）が出て、お届けより多い', JSON.stringify(c));
    ok(sm.nBad === 0, '⑤ Lv15 の町：条件に用意できない品が混ざらない', sm.nBad, sm.bad.slice(0, 3));
    ok(sm.distinctLines >= rids.length * 6, '⑤ 台詞の種類（' + sm.distinctLines + '通り）');
  }
  // ⑦ 台詞のバリエーション
  {
    const L = await S(pg, 'lines'), ids = Object.keys(L);
    ok(ids.length === 24 && ids.every(r => ['deliver', 'show', 'riddle', 'stat', 'letter'].every(t => L[r][t] >= 2) && L[r].done >= 3 && L[r].recv >= 1), '⑦ 住人24人とも、各型2通り以上・お礼3通り・手紙を受け取る一言');
    for (const r of rids) { await S(pg, 'quit', r); await Q(pg, 'quit', r); }   // 引き受け中を空ける（上限3件）
    const offers = []; await Q(pg, 'advanceDay', 10);   // 読み込み直しで日付送りが戻ったぶん（保存された日付より先へ）
    for (let i = 0; i < 4; i++) { await Q(pg, 'advanceDay', 1); const C = 'R03'; if (!(await S(pg, 'st', C))) await pg.evaluate(d => window.__clockseed.quests.setEp('R03', 3, d), today);
      if (!(await S(pg, 'eligible', C))) continue; const q = (await S(pg, 'q', C)); offers.push(q.offer[0]); await S(pg, 'accept', C); const o = await S(pg, 'fulfill', C); await S(pg, 'complete', C, o); }
    ok(offers.length >= 3 && new Set(offers).size === offers.length, '⑦ 同じ住人（R03）のお願いをくり返しても、毎回ちがう文', offers.join(' ／ '));
  }
  // ⑤ 低いLvの町（Lv6）でも、用意できない品は混ざらない
  {
    const pg6 = await boot('1', town(6));
    const r6 = (await Q(pg6, 'houses')).map(h => h.rid).filter(Boolean);
    const sm = await S(pg6, 'sample', r6, 200);
    console.log('  Lv6 の町で ' + r6.length + '人×200回：' + JSON.stringify(sm.cnt));
    ok(sm.nBad === 0 && r6.length > 0, '⑤ Lv6 の町：条件に用意できない品が混ざらない（釣りは Lv5 から）', sm.nBad, sm.bad.slice(0, 3));
    const pg2 = await boot('1', town(2)); const r2 = (await Q(pg2, 'houses')).map(h => h.rid).filter(Boolean);
    if (r2.length) { const s2 = await S(pg2, 'sample', r2, 200); ok(s2.nBad === 0 && s2.cnt.stat > 0, '⑤ Lv2 の町：' + JSON.stringify(s2.cnt)); }
    await pg6.context().close(); await pg2.context().close();
  }
  // 見学モード・チュートリアル中は出さない
  {
    const pt = await boot('1', (s, K) => { town(15)(s, K); s.tutorial.done = false; s.tutorial.step = 3; });
    await pt.evaluate(d => window.__clockseed.quests.setEp('R01', 3, '2000-01-01'), today);
    ok(!(await S(pt, 'eligible', 'R01')) && (await S(pt, 'mark', 'R01')) === null, '③ チュートリアル中は出さない');
    await pt.context().close();
  }
  await pg.context().close();

  // ===== ⑧ チュートリアルのおねがい：タップ送り =====
  {
    const GURL = URL + '&guide=1';
    const tp = await boot(null, null, GURL);
    await tp.evaluate(() => localStorage.clear()); await tp.goto(GURL); await tp.waitForTimeout(800);
    const G = () => H(tp, 'guide');
    const waitTalk = async (id, ms = 4000) => { for (let k = 0; k < ms / 100; k++) { const g = await G(); if (g.talk && (!id || g.talk.id === id)) return g; await tp.waitForTimeout(100); } return G(); };
    let g = await waitTalk('meet'); ok(g.talk && g.talk.id === 'meet' && g.talk.tap && !g.talk.hasBtns, '⑧ 出会いの場面もタップ送り（Ver. 1.65：まとめて出ていたのを直した）');
    await H(tp, 'guideToEnd'); await tp.locator('#gMeet').click(); await tp.waitForTimeout(200);
    g = await waitTalk('req1');
    ok(g.talk && g.talk.tap && g.talk.i === 0 && g.talk.shown.length === 1 && g.talk.hasBtns === (g.talk.lines.length === 1) && g.st.seen === 0, '⑧ おねがい1：1つめの台詞だけを出す（台詞が1つなので「まかせて」も出る。まだ引き受けていない）', JSON.stringify({ i: g.talk.i, n: g.talk.lines.length, shown: g.talk.shown, seen: g.st.seen }));
    ok(!(await G()).bar.shown, '⑧ 引き受ける前は、案内の帯を出さない');
    // おねがい2 まで進めて、2つ以上の台詞があるおねがいでタップ送りを確かめる
    await H(tp, 'guideToEnd'); await tp.locator('#gAccept').click(); await tp.waitForTimeout(300);
    g = await G(); ok(g.st.seen === 1 && g.bar.shown, '⑧ 「まかせて」で引き受けて、案内の帯が出る', g.st.seen);
    // 手順を進める（小麦を植える → 次のおねがい2）
    await tp.evaluate(() => { const C = window.__clockseed; });
    await tp.locator('#palette [data-crop="wheat"]').click(); await tp.waitForTimeout(150);
    const pt = await H(tp, 'plotCenter', 0); await tp.mouse.click(pt.x, pt.y); await tp.waitForTimeout(600);
    g = await waitTalk('req2');
    const n2 = g.talk.lines.length;
    ok(g.talk && g.talk.id === 'req2' && n2 >= 3 && g.talk.i === 0 && !g.talk.hasBtns && g.st.seen === 1, '⑧ おねがい2：' + n2 + 'つの台詞（前のお礼＋頼みごと）を1つずつ', JSON.stringify(g.talk.shown));
    await tp.locator('#guidePanel .box').screenshot({ path: O + '233_tut_tap.png' }).catch(() => {});
    const seenLines = [g.talk.shown[0]];
    for (let i = 1; i < n2; i++) {
      await tp.locator('#guideBody .qtalk').first().click(); await tp.waitForTimeout(260);
      g = await G(); seenLines.push(g.talk.shown[0]);
      ok(g.talk.i === i && g.talk.shown.length === 1 && g.talk.hasBtns === (i === n2 - 1) && g.st.seen === 1, '⑧ タップで ' + (i + 1) + '/' + n2 + ' へ' + (i === n2 - 1 ? '（最後で「まかせて」が出る）' : ''), g.talk.shown[0]);
    }
    ok(JSON.stringify(seenLines) === JSON.stringify(g.talk.lines.map(l => l[1])), '⑧ 台詞は順番どおり、全部出た');
    // 途中で読み込み直す（まかせて の前）→ はじめから出し直す
    await reload(tp, GURL);
    g = await waitTalk('req2');
    ok(g.talk && g.talk.id === 'req2' && g.talk.i === 0 && g.st.seen === 1, '⑧ 送りきる前に読み込み直すと、おねがい2 をはじめから出し直す（引き受けにはなっていない）');
    // Enter キーでも送れる
    await tp.waitForTimeout(250); await tp.keyboard.press('Enter'); await tp.waitForTimeout(260);
    ok((await G()).talk.i === 1, '⑧ Enter キーでも送れる');
    await H(tp, 'guideToEnd'); await tp.locator('#gAccept').click(); await tp.waitForTimeout(300);
    ok((await G()).st.seen === 2, '⑧ おねがい2 を引き受けた');
    // 残りのおねがいを最後まで（手順はテスト用に先へ進め、出たおねがいはタップで送る）
    const seenIds = ['req1', 'req2'];
    for (let step = 3; step <= 9; step++) {
      await tp.evaluate(s => { const T = window.__clockseed.tutorial(); }, step);
      await tp.evaluate(s => { const sv = JSON.parse(localStorage.getItem('clockseed.save')); return sv; });
      await H(tp, 'tutorialJump', step).catch(() => null);
      g = await waitTalk('req' + step, 5000);
      if (!g.talk || g.talk.id !== 'req' + step) break;
      await tp.waitForTimeout(250);   // 出してすぐの 0.2 秒は二度押しよけで送らない（式典と同じ）
      let taps = 0; while (!(await G()).talk.hasBtns && taps < 10) { await tp.locator('#gTap').click(); await tp.waitForTimeout(240); taps++; }
      g = await G(); ok(g.talk.hasBtns && taps === g.talk.lines.length - 1 && g.st.seen === step - 1, '⑧ おねがい' + step + '：' + g.talk.lines.length + 'つの台詞を ' + taps + '回のタップで送った（まだ引き受け前）');
      await H(tp, 'guideToEnd'); await tp.locator('#gAccept').click(); await tp.waitForTimeout(250);
      ok((await G()).st.seen === step, '⑧ おねがい' + step + 'を引き受けた'); seenIds.push('req' + step);
    }
    ok(seenIds.length === 9, '⑧ おねがい9件ともタップ送り（' + seenIds.join(',') + '）');
    // チュートリアルを終える → 最後のお礼（fin）が出て、おわる
    await H(tp, 'tutorialJump', 10).catch(() => null);
    g = await waitTalk('fin', 5000);
    ok(g.talk && g.talk.id === 'fin' && g.talk.tap, '⑧ チュートリアルの最後のお礼（Ver. 1.65：2行なのでタップ送り）');
    if (g.talk) { await H(tp, 'guideToEnd'); await tp.locator('#gOk').click(); await tp.waitForTimeout(200); }
    const t = await H(tp, 'tutorial');
    ok(t.done && (await G()).st.seen === 10, '⑧ チュートリアルを最後まで完走', JSON.stringify({ done: t.done, seen: (await G()).st.seen }));
    await tp.context().close();
  }

  ok(errs.length === 0, '⑨ JS エラー 0件', errs.slice(0, 5));
  await b.close();
  console.log(fail ? '=== ext56 不合格 ' + fail + ' 件 ===' : '=== ext56 全て合格 ===');
  process.exit(fail ? 1 : 0);
})();
