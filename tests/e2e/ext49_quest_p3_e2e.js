// Ver. 1.50「住人クエスト P3（全員分＋qd飾り＋家庭のレシピ）」の通しテスト（設計書 docs/design_quest_goal.md §2・§8）
//  ① 版（Ver. 1.50・セーブ v26 のまま）
//  ② 24人分のデータ：型は5種・1人3話・報酬の表（2話目の qd／レシピ、3話目の変種）・顔絵24枚・3話目の時計塔の一言・洞窟の伏線
//     お届けは全体の3分の1以下・量は注文1件以下・変種の収穫物を渡させない・手紙の相手は先に越してくる住人（R16〜R24 を必須にしない）
//  ③ 話が開く時点（家のLv＋話数）の町で、全員・全話の「！」の前提がそろう（施設は解放Lvで建てた町）
//  ④ Lv18 の町で、全員・全話の questGate が開く（要件のせいで「！」が永久に出ない話がない）
//  ⑤ houseCut のある seed（21・22・23軒）でも割り当てがずれず、来ない住人の話は混ざらない
//  ⑥ qd の飾り：もらう → 飾りの倉庫 → 町に置ける。置いても、たくさん持っても魅力は増えない。読み込み後も置いたまま
//  ⑦ 家庭のレシピ：教わる前は施設に出ない → 教わると作れて売れる。注文・博物館のカタログ・レベルアップの案内には出ない
//  ⑧ 新しい型の通し：見せて（倉庫の品・減らない／寄贈数）・体験（作る）・手紙（R12 へ）・えらべる種
//  ⑨ セーブ・読み込みの往復で、qd・レシピ・全員の話の進み具合が保たれる
//  ⑩ JS エラー 0
const { chromium } = require('playwright');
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
    await pg.goto(URL); await pg.waitForTimeout(600);
    if (mutate) {
      const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
      const K = await pg.evaluate(() => ({ B: Object.fromEntries(Object.entries(window.__clockseed.constants().BUILDINGS).map(([k, v]) => [k, v.unlockLv])), need: Array.from({ length: 21 }, (_, i) => window.__clockseed.expNeed(i + 1)) }));
      mutate(s, K);
      await ctx.addInitScript(v => { if (sessionStorage.getItem('__mut') !== '1') { sessionStorage.setItem('__mut', '1'); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(s));
      await pg.goto(URL); await pg.waitForTimeout(650);
    }
    return pg;
  }
  const ready = async pg => { await pg.waitForFunction(() => { try { const q = window.__clockseed && window.__clockseed.quests; return !!(q && q.state() && q.state().quests); } catch (e) { return false; } }, null, { timeout: 20000 }); await pg.waitForTimeout(600); };
  // 読み直しの直前のセーブ文字列を、次のページの最初に書き戻す（並列で重い時、ナビゲーションの直前の localStorage の書き込みが新しいページに届かないことがあるため。ゲームが書いた文字列そのものを読ませる）
  const carry = async (pg, raw) => { const tok = 'c' + Math.random().toString(36).slice(2); await pg.context().addInitScript(([v, t]) => { if (!sessionStorage.getItem('__carry_' + t)) { sessionStorage.setItem('__carry_' + t, '1'); localStorage.setItem('clockseed.save', v); } }, [raw, tok]); };
  const reload = async pg => { await carry(pg, await pg.evaluate(() => localStorage.getItem('clockseed.save'))); await pg.goto(URL); await ready(pg); };
  const putSave = async (pg, s) => { await carry(pg, JSON.stringify(s)); await pg.goto(URL); await ready(pg); };
  const save = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const Q = (pg, m, ...a) => pg.evaluate(([m, a]) => window.__clockseed.quests[m](...a), [m, a]);
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const built = () => ({ startedAt: 1000, builtAt: 1000, jobs: [], lv: 1 });
  // 町Lv lv の町：チュートリアル済み・施設は解放Lvで建てた（博物館も）
  const town = (lv, extra) => (s, K) => { s.tutorial.done = true; s.tutorial.step = 10; s.gold = 999999; s.townExp = K.need[lv - 1];
    for (const [k, u] of Object.entries(K.B)) if (u <= lv) s.buildings[k] = built(); if (extra) extra(s, K); };
  const tap = async (pg, hid) => { const r = await Q(pg, 'tapHouse', hid); await pg.waitForTimeout(80); return r; };
  const hidOf = async (pg, rid) => (await Q(pg, 'houses')).find(h => h.rid === rid).hid;
  const RID = Array.from({ length: 24 }, (_, i) => 'R' + String(i + 1).padStart(2, '0'));

  // ===== ① 版 =====
  let D, HOUSELV = {};
  {
    const pg = await boot('1');
    ok((await pg.locator('#titleScreen .tver').innerText()) === 'Ver. 1.57', '① タイトルは Ver. 1.57');
    const s = await save(pg);
    ok(s.saveVersion === 26 && s.quests && JSON.stringify(s.qdecor) === '{}' && Array.isArray(s.qrecipe), '① セーブは v26 のまま（形式の変更なし）', s.saveVersion);
    D = await Q(pg, 'data');
    await pg.context().close();
  }

  // ===== ② 24人分のデータ =====
  {
    const pg = await boot('1', town(18));
    const C = await H(pg, 'constants'), sizes = await H(pg, 'spriteSizes');
    const ITEMQ = k => (C.RECIPES[Object.keys(C.RECIPES).find(r => C.RECIPES[r].product.key === k)] || {}).product ? C.RECIPES[Object.keys(C.RECIPES).find(r => C.RECIPES[r].product.key === k)].product.orderQty : C.CROPS[k] ? (C.CROPS[k].orderQty || [1, 9]) : null;
    for (const h of await Q(pg, 'houses')) HOUSELV[h.rid] = h.lv;
    ok(RID.every(r => D[r] && D[r].eps.length === 3), '② 住人 R01〜R24 の全員に3話ずつある（72話）', Object.keys(D).length);
    const types = new Set(RID.flatMap(r => D[r].eps.map(q => q.type)));
    ok([...types].every(t => ['deliver', 'riddle', 'show', 'stat', 'letter'].includes(t)) && types.size === 5, '② 型は5種（お届け・なぞなぞ品・見せて・町で体験・手紙のリレー）だけ。場所を条件にする型はない', [...types].join(','));
    const nDel = RID.flatMap(r => D[r].eps).filter(q => q.type === 'deliver').length;
    ok(nDel <= 24, '② お届け型は72話のうち3分の1以下（' + nDel + '話）');
    const cnt = t => RID.flatMap(r => D[r].eps).filter(q => q.type === t).length;
    console.log('   型の内訳：お届け' + cnt('deliver') + '・なぞなぞ' + cnt('riddle') + '・見せて' + cnt('show') + '・体験' + cnt('stat') + '・手紙' + cnt('letter'));
    const overQty = RID.flatMap(r => D[r].eps.filter(q => q.type === 'deliver').flatMap(q => Object.entries(q.need).filter(([k, n]) => !ITEMQ(k) || n > ITEMQ(k)[1]).map(([k, n]) => r + ':' + k + '×' + n)));
    ok(overQty.length === 0, '② お届けの量は、その品の注文1件の上限以下', overQty.join(' '));
    const variantUse = RID.flatMap(r => D[r].eps.flatMap(q => q.items.filter(k => k.startsWith('v_') || k.startsWith('pr_')).map(k => r + ':' + k)));
    ok(variantUse.length === 0, '② 変種の収穫物・特上品を渡させる／見せさせる話はない（寄贈と取り合わない）', variantUse.join(' '));
    const letters = RID.flatMap(r => D[r].eps.filter(q => q.type === 'letter').map(q => [r, q.to]));
    ok(letters.every(([r, to]) => to < r && to <= 'R15'), '② 手紙の相手は、差出人より先に越してくる R01〜R15（R16〜R24 を必須にしない）', letters.map(x => x.join('→')).join(' '));
    // 報酬の表（設計書 §2-4・§2-5）
    const EP2 = { R01: 'qd01', R02: 'qd02', R03: 'cornpotage', R04: 'qd03', R05: 'qd04', R06: 'qd05', R07: 'kpudding', R08: 'qd06', R09: 'qd07', R10: 'qd08', R11: 'qd01', R12: 'momodaifuku', R13: 'qd02', R14: 'qd03', R15: 'qd04',
                  R16: 'qd05', R17: 'qd06', R18: 'ringohoney', R19: 'qd07', R20: 'qd08', R21: 'qd05', R22: 'qd06', R23: 'qd07', R24: 'qd08' };
    const EP3 = { R01: 'sd02', R02: 'sd11', R03: 'sd03', R04: 'sd13', R05: 'sd04', R06: 'sd06', R07: 'sd07', R08: 'sd16', R09: 'sd14', R10: 'sd12', R11: 'sd15', R12: 'sd05', R13: 'sd08', R14: 'sd09', R15: 'sd10' };
    ok(RID.every(r => (D[r].ep2.decor || D[r].ep2.recipe) === EP2[r]), '② 2話目の報酬は表どおり（qd01〜qd08・家庭のレシピは R03・R07・R12・R18）', RID.filter(r => (D[r].ep2.decor || D[r].ep2.recipe) !== EP2[r]).join(' '));
    ok(RID.every(r => r <= 'R15' ? D[r].ep3.seed === EP3[r] && D[r].ep3.n === 2 : D[r].ep3.seed === 'pick' && D[r].ep3.n === 1), '② 3話目は R01〜R15 が決まった変種×2（sd02〜sd16 を1種ずつ）、R16〜R24 は「えらべる種」×1');
    ok(new Set(Object.values(EP3)).size === 15 && !Object.values(EP3).includes('sd01'), '② 変種15種（sd02〜sd16）を1種ずつ。sd01 は配らない');
    ok(RID.every(r => D[r].face === 'face_' + r && sizes['face_' + r] && sizes['face_' + r][0] === 128 && sizes['face_' + r][1] === 128), '② 顔絵は24人分（128×128：Ver. 1.57 の faces128。Ver. 1.55 の FF6 式）');
    const faces = await pg.evaluate(rids => rids.map(r => window.__clockseed.spriteURL('face_' + r)), RID);
    ok(new Set(faces).size === 24, '② 顔絵はみんなちがう絵');
    ok(RID.every(r => D[r].eps[2].lines.some(l => l.includes('時計塔') || l.includes('塔'))), '② 3話目で、必ず時計塔の思い出が語られる', RID.filter(r => !D[r].eps[2].lines.some(l => l.includes('塔'))).join(' '));
    const cave = RID.filter(r => D[r].eps[2].lines.some(l => l.includes('洞窟')));
    ok(cave.length >= 3, '② 何人かの3話目に、洞窟の奥の絵の伏線（' + cave.join('・') + '）');
    const titles = RID.every(r => D[r].eps.map(q => q.title).join() === 'はじめまして,なかよし,ありがとう');
    ok(titles, '② 話の題は「はじめまして・なかよし・ありがとう」');
    const longLine = RID.flatMap(r => D[r].eps.flatMap(q => q.lines.filter(l => l.length > 60).map(l => r + ':' + l)));
    ok(longLine.length === 0, '② 1つの吹き出しは短い（60字以内）', longLine.join(' / '));
    ok(JSON.stringify(D.R01.eps.map(q => q.type)) === '["deliver","riddle","stat"]' && JSON.stringify(D.R11.eps.map(q => q.type)) === '["stat","letter","show"]', '② パイロット2人（R01・R11）は 1.49 のまま');
    await pg.context().close();
  }

  // ===== ③ 話が開く時点の町で、前提がそろう =====
  {
    const miss = []; let n = 0;
    for (let L = 3; L <= 17; L++) {
      const pg = await boot('1', town(L));
      const hs = await Q(pg, 'houses');
      for (const h of hs) for (let e = 0; e < 3; e++) {
        if (h.lv + e !== L) continue;
        await Q(pg, 'setEp', h.rid, e); n++;
        const g = await Q(pg, 'gate', h.rid);
        if (!g) miss.push(h.rid + '-' + (e + 1) + '話@Lv' + L + '（' + D[h.rid].eps[e].items.join('・') + '）');
      }
      await pg.context().close();
    }
    ok(n === 72 && miss.length === 0, '③ 話が開く町Lv（1話目＝家のLv、2話目＝＋1、3話目＝＋2）で、全員・全話の「！」が出る（' + n + '話・施設は解放Lvで建てた町）', miss.join(' '));
  }

  // ===== ④ Lv18 の町で、全員・全話の questGate =====
  {
    const pg = await boot('1', town(18));
    const shut = [];
    for (const r of RID) for (let e = 0; e < 3; e++) { await Q(pg, 'setEp', r, e); if (!(await Q(pg, 'gate', r))) shut.push(r + '-' + (e + 1)); }
    ok(shut.length === 0, '④ Lv18 の町で、全員・全話（72話）の questGate が開く', shut.join(' '));
    // 要件の感度：施設をこわした町では、その品を使う話は開かない
    const pg2 = await boot('1', town(18, s => { delete s.buildings.orchard; }));
    await Q(pg2, 'setEp', 'R09', 2); await Q(pg2, 'setEp', 'R12', 0);
    ok(!(await Q(pg2, 'gate', 'R09')) && !(await Q(pg2, 'gate', 'R12')), '④ 感度：果樹園がない町では、りんご（R09-3話）・もも（R12-1話）の話は「！」が出ない');
    await pg.context().close(); await pg2.context().close();
  }

  // ===== ⑤ houseCut のある seed =====
  for (const [wish, n] of [['7', 21], ['2', 22], ['17', 23], ['1', 24]]) {
    const pg = await boot(wish, town(18));
    const hs = await Q(pg, 'houses'), st = await Q(pg, 'state');
    ok(hs.length === n && hs.every((h, i) => h.rid === RID[i]) && st.quests.order.length === n && st.quests.order.every((r, i) => r === RID[i]),
      '⑤ seed ' + wish + '：家 ' + n + '軒に R01〜R' + n + ' を越してきた順に割り当てる', hs.map(h => h.rid + ':' + h.lv).join(' '));
    const absent = RID.slice(n);
    ok(absent.every(r => !st.quests.res[r]) && (await Promise.all(absent.map(r => Q(pg, 'mark', r)))).every(m => m === null), '⑤ seed ' + wish + '：来ない住人（' + (absent.join('・') || 'なし') + '）の話は混ざらない');
    const shut = [];
    for (const r of RID.slice(0, n)) for (let e = 0; e < 3; e++) { await Q(pg, 'setEp', r, e); if (!(await Q(pg, 'gate', r))) shut.push(r + '-' + (e + 1)); }
    ok(shut.length === 0, '⑤ seed ' + wish + '：いる住人の全話が Lv18 で開く', shut.join(' '));
    await pg.context().close();
  }

  // ===== ⑥ qd の飾り =====
  {
    const pg = await boot('1', town(18, s => { s.storage.corn = 2; }));
    const charm0 = (await H(pg, 'decorInfo')).charm;
    await Q(pg, 'setEp', 'R02', 1);
    ok((await Q(pg, 'accept', 'R02')) === 'ok', '⑥ ミナの2話目（なぞなぞ）を引き受ける');
    const res = await Q(pg, 'complete', 'R02', { answer: 'corn' });
    const qd = await Q(pg, 'qd');
    ok(res && res.got.some(g => g.includes('町の絵のイーゼル')) && qd.own.qd02 === 1 && qd.stored.qd02 === 1 && qd.placed.qd02 === 0, '⑥ 飾り qd02「町の絵のイーゼル」をもらう → 飾りの倉庫に1個', res && res.got.join('・'));
    ok((await H(pg, 'decorInfo')).charm === charm0, '⑥ もらっても魅力は増えない（' + charm0 + '点のまま）');
    // おねがい帳 → 飾りの倉庫 → 置く
    await pg.evaluate(() => document.getElementById('questHud').click()); await pg.waitForTimeout(150);
    ok(await pg.locator('#qlogDecor').isVisible(), '⑥ おねがい帳から飾りの倉庫を開ける');
    await pg.locator('#qlogDecor').click(); await pg.waitForTimeout(150);
    ok(await pg.locator('#decorPlace_qd02').isVisible(), '⑥ 飾りの倉庫に「町の絵のイーゼル」の行と「置く」がある');
    await pg.locator('#decorPlace_qd02').click(); await pg.waitForTimeout(200);
    const okSet = await pg.evaluate(() => window.__clockseed.reloc.ok('decor', 'qd02', -1));
    const spot = okSet.map(k => k.split(',').map(Number)).sort((a, b) => Math.hypot(a[0] - 8, a[1] - 16) - Math.hypot(b[0] - 8, b[1] - 16))[0];
    const placed = spot ? await pg.evaluate(([x, y]) => window.__clockseed.reloc.place(x, y), spot) : null;
    const qd2 = await Q(pg, 'qd'), list = (await pg.evaluate(() => window.__clockseed.reloc.decor().list));
    ok(placed === 'moved' && qd2.placed.qd02 === 1 && qd2.stored.qd02 === 0 && list.some(d => d.id === 'qd02'), '⑥ 町に置ける（マス ' + (spot && spot.join(',')) + '・無料）', placed);
    ok((await H(pg, 'decorInfo')).charm === charm0, '⑥ 置いても魅力は増えない');
    await reload(pg);
    { const pq = (await Q(pg, 'qd')).placed.qd02, inList = (await pg.evaluate(() => window.__clockseed.reloc.decor().list)).some(d => d.id === 'qd02');
      ok(pq === 1 && inList, '⑥ 読み込み後も置いたまま', pq, inList); }
    await pg.screenshot({ path: 'screenshots/150_quest_qd_placed.png' });
    await pg.context().close();
    // たくさん持っても魅力は同じ
    const pg2 = await boot('1', town(18, s => { s.qdecor = { qd01: 3, qd02: 3, qd03: 3, qd04: 3, qd05: 3, qd06: 3, qd07: 3, qd08: 3 }; }));
    const qd3 = await Q(pg2, 'qd');
    ok(Object.entries(qd3.own).every(([k, v]) => v === (k === 'qd09' ? 0 : 3)) && Object.values(qd3.placed).every(v => v === 0) && (await H(pg2, 'decorInfo')).charm === charm0, '⑥ qd を8種×3個持っても魅力は同じ・自動では置かない（倉庫に入る。Ver. 1.56 の qd09 は 0 個）');
    const store = await pg2.evaluate(() => { document.getElementById('dexDecorStore') || document.getElementById('gachaHud').click(); return true; });
    await pg2.evaluate(() => { for (const b of document.querySelectorAll('.decorStoreOpen')) { b.click(); break; } }); await pg2.waitForTimeout(150);
    const rows = await pg2.evaluate(() => [...document.querySelectorAll('#decorStoreList .drow')].map(r => r.dataset.id).filter(id => /^qd/.test(id)));
    ok(rows.length === 8, '⑥ 飾りの倉庫に qd01〜qd08 の8行', rows.join(','));
    await pg2.context().close();
  }

  // ===== ⑦ 家庭のレシピ =====
  {
    const pg = await boot('1', town(18, s => { s.storage.corn = 4; s.storage.milk = 2; s.storage.soup = 0; s.storage.carrot = 3; s.storage.tomato = 3; s.storage.potato = 3; }));
    let H0 = await Q(pg, 'home');
    ok(H0.length === 4 && H0.every(h => !h.known && !h.inFac && !h.avail && !h.inCatalog), '⑦ 教わる前：4種とも施設に出ない・注文に出ない・カタログにない', JSON.stringify(H0.map(h => h.k)));
    const mi = await H(pg, 'museumInfo');
    ok(mi.total === 95 && mi.cats.join() === '27,50,7,11' && mi.bundles.length === 6, '⑦ 博物館のカタログは95点・6束のまま', mi.total, mi.cats.join());
    // トマおばさんの2話目（体験：野菜スープを作る）→ レシピ
    await Q(pg, 'setEp', 'R03', 1); await Q(pg, 'accept', 'R03');
    const openFac = async k => { await pg.evaluate(k => window.__clockseed.camSet(window.__clockseed.facPos(k).x, window.__clockseed.facPos(k).y, 2), k); await pg.waitForTimeout(200);
      for (let i = 0; i < 5; i++) { const c = await H(pg, 'facCenter', k); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(300); if (await pg.locator('#facClose').isVisible()) break; } };   // 重い時はタップが届かないことがあるので、パネルが開くまで押し直す
    await openFac('kitchen');
    ok(await pg.locator('#facJob_soup').isVisible() && !(await pg.locator('#facJob_cornpotage').count()), '⑦ キッチンにコーンポタージュの行はまだない');
    await pg.evaluate(() => document.querySelector('#facJob_soup').click()); await pg.waitForTimeout(200);
    await pg.evaluate(() => document.getElementById('facClose').click());
    { const s = await save(pg); s.buildings.kitchen.jobs.forEach(j => { j.readyAt = 2000; }); await putSave(pg, s); }
    await openFac('kitchen'); await pg.evaluate(() => document.querySelector('#facCollect_0').click()); await pg.waitForTimeout(200);
    await pg.evaluate(() => document.getElementById('facClose').click());
    ok(await Q(pg, 'ready', 'R03'), '⑦ 野菜スープを受け取ると、トマおばさんの話が「♪」');
    const t = await tap(pg, await hidOf(pg, 'R03'));
    const st = await Q(pg, 'state');
    ok(st.qrecipe.includes('cornpotage') && t.text.includes('コーンポタージュ'), '⑦ 家をタップして完了 → 家庭のレシピ「コーンポタージュ」を教わる', st.qrecipe.join());
    await pg.evaluate(() => document.getElementById('questClose').click());
    H0 = await Q(pg, 'home'); const cp = H0.find(h => h.k === 'cornpotage');
    ok(cp.known && cp.inFac && !cp.avail && !cp.inCatalog, '⑦ 教わった後：キッチンに出る。注文には出ない・カタログにもない');
    await openFac('kitchen');
    ok(await pg.locator('#facJob_cornpotage').isVisible() && (await pg.locator('#facBody').innerText()).includes('トマおばさんの家庭のレシピ'), '⑦ キッチンに「コーンポタージュ（トマおばさんの家庭のレシピ）」の行');
    await pg.screenshot({ path: 'screenshots/151_quest_home_recipe.png' });
    await pg.evaluate(() => document.querySelector('#facJob_cornpotage').click()); await pg.waitForTimeout(200);
    let s1 = await save(pg);
    ok(s1.buildings.kitchen.jobs.some(j => j.recipe === 'cornpotage') && s1.storage.corn === 2 && s1.storage.milk === 1, '⑦ 作れる（とうもろこし2・牛乳1を使う）');
    await pg.evaluate(() => document.getElementById('facClose').click());
    s1.buildings.kitchen.jobs.forEach(j => { j.readyAt = 2000; }); await putSave(pg, s1);
    await openFac('kitchen'); await pg.evaluate(() => document.querySelector('#facCollect_0').click()); await pg.waitForTimeout(200);
    await pg.evaluate(() => document.getElementById('facClose').click());
    const s2 = await save(pg);
    ok(s2.storage.cornpotage === 1, '⑦ 受け取ると倉庫にコーンポタージュ1個');
    await pg.evaluate(() => document.getElementById('warehouse').click()); await pg.waitForTimeout(200);
    const g0 = (await save(pg)).gold;
    const sold = await pg.evaluate(() => { const row = [...document.querySelectorAll('#warehouseList .wrow')].find(r => r.innerText.includes('コーンポタージュ')); if (!row) return false; row.querySelector('button').click(); return true; });
    await pg.waitForTimeout(150);
    const s3 = await save(pg);
    ok(sold && s3.storage.cornpotage === 0 && s3.gold === g0 + 140, '⑦ 倉庫で売れる（+140G）', s3.gold - g0);
    await pg.evaluate(() => { const c = document.getElementById('warehouseClose'); if (c) c.click(); });
    // 注文には出ない：教わった町で注文を引き直しても、家庭のレシピは出ない
    const ords = await pg.evaluate(() => { const C = window.__clockseed, ks = ['cornpotage', 'kpudding', 'momodaifuku', 'ringohoney']; return ks.map(k => C.avail(k)); });
    ok(ords.every(v => v === false), '⑦ 注文に出せる品（itemAvailable）に、家庭のレシピは入らない');
    const lvText = await pg.evaluate(() => { let t = ''; for (let lv = 2; lv <= 18; lv++) t += JSON.stringify(window.__clockseed.levelUnlocks(lv)); return t; });
    ok(!/コーンポタージュ|かぼちゃプリン|もも大福|りんごはちみつパン/.test(lvText), '⑦ レベルアップの案内にも出ない');
    await pg.context().close();
    // 4種とも、教わった町で作れて売れる値段がある
    const pg2 = await boot('1', town(18, s => { s.qrecipe = ['cornpotage', 'kpudding', 'momodaifuku', 'ringohoney', 'bogus']; }));
    const H2 = await Q(pg2, 'home'), st2 = await Q(pg2, 'state');
    ok(st2.qrecipe.length === 4 && H2.every(h => h.known && h.inFac && !h.avail && !h.inCatalog && h.price > 0), '⑦ 4種とも施設（' + H2.map(h => h.building).join('・') + '）に出る。知らないキーは読み込みで捨てる', JSON.stringify(H2.map(h => [h.k, h.building, h.price])));
    await pg2.context().close();
  }

  // ===== ⑧ 新しい型の通し =====
  {
    const pg = await boot('1', town(18, s => { s.storage.strawberry = 5; }));
    // 見せて（倉庫の品）：ミナの3話目。品は減らない・変種ストック×2
    await Q(pg, 'setEp', 'R02', 2); await Q(pg, 'accept', 'R02');
    ok(await Q(pg, 'ready', 'R02'), '⑧ 見せて（倉庫の品）：いちご5つで「♪」');
    let t = await tap(pg, await hidOf(pg, 'R02'));
    let st = await Q(pg, 'state'), s = await save(pg);
    ok(st.quests.res.R02.ep === 3 && s.storage.strawberry === 5 && st.stock.sd11 === 2 && t.text.includes('時計塔'), '⑧ 家をタップして完了。いちごは減らない・ハートにんじんのストック×2', JSON.stringify(st.stock));
    await pg.evaluate(() => document.getElementById('questClose').click());
    // 見せて（寄贈数）：ゴロウの1話目
    await Q(pg, 'setEp', 'R24', 0); await Q(pg, 'accept', 'R24');
    ok(!(await Q(pg, 'ready', 'R24')), '⑧ 見せて（寄贈数）：寄贈0では「…」のまま');
    { const s2 = await save(pg); s2.museum = s2.museum || { donated: {}, bundles: {} }; for (const k of ['wheat', 'carrot', 'potato', 'tomato', 'corn', 'strawberry', 'pumpkin', 'grape', 'sweetpotato', 'rice', 'melon', 'flour', 'juice', 'fries', 'tsauce', 'bread', 'jambread', 'milk', 'egg', 'chicken']) s2.museum.donated[k] = true;
      await putSave(pg, s2); }
    ok(await Q(pg, 'ready', 'R24'), '⑧ 寄贈20点で「♪」');
    t = await tap(pg, await hidOf(pg, 'R24'));
    ok((await Q(pg, 'state')).quests.res.R24.ep === 1, '⑧ ゴロウの1話目を終える');
    await pg.evaluate(() => document.getElementById('questClose').click());
    // 手紙（R12 モモばあへ）：ツムギの2話目
    await Q(pg, 'setEp', 'R21', 1); await Q(pg, 'accept', 'R21');
    ok((await Q(pg, 'mark', 'R12')) === 'letter', '⑧ 手紙：モモばあの家に届け先の印');
    t = await tap(pg, await hidOf(pg, 'R12'));
    st = await Q(pg, 'state');
    ok(st.quests.res.R21.ep === 2 && t.text.includes('ツムギちゃんから') && st.qdecor.qd05 === 1, '⑧ モモばあの家で手紙を渡すと、ツムギの話が進み、飾り qd05 をもらう');
    await pg.evaluate(() => document.getElementById('questClose').click());
    // えらべる種：ナギの3話目（体験：はちみつパンを作る）
    await Q(pg, 'setEp', 'R16', 2); await Q(pg, 'accept', 'R16');
    await Q(pg, 'bump', 'craft:honeybread', 1);
    ok(await Q(pg, 'ready', 'R16'), '⑧ 体験（作る）：はちみつパンを1回受け取ると「♪」');
    t = await tap(pg, await hidOf(pg, 'R16'));
    const picks = await pg.evaluate(() => [...document.querySelectorAll('#questBody [data-qseed]')].map(b => b.dataset.qseed));
    ok(picks.length > 0 && !picks.includes('sd11'), '⑧ えらべる種：未解放でストックもない変種から選ぶ（ストックのある sd11 は出ない）', picks.join(','));
    await pg.evaluate(() => document.querySelector('#questBody [data-qseed]').click()); await pg.waitForTimeout(150);
    st = await Q(pg, 'state');
    ok(st.quests.res.R16.ep === 3 && st.stock[picks[0]] === 1, '⑧ えらんだ変種（' + picks[0] + '）のストック×1');
    await pg.evaluate(() => document.getElementById('questClose').click());
    // 体験（収穫）の進み具合の表示
    await Q(pg, 'setEp', 'R21', 2); await Q(pg, 'advanceDay', 1); await Q(pg, 'accept', 'R21'); await Q(pg, 'bump', 'harvest:wheat', 1);
    await pg.evaluate(() => document.getElementById('questHud').click()); await pg.waitForTimeout(150);
    ok((await pg.locator('#qlogBody').innerText()).includes('進み具合 1/3'), '⑧ おねがい帳に体験型の進み具合（1/3）');
    await pg.evaluate(() => document.getElementById('qlogClose').click());
    await pg.context().close();
  }

  // ===== ⑨ セーブ・読み込みの往復 =====
  {
    const pg = await boot('1', town(18, s => { s.qdecor = { qd03: 2, qd07: 1 }; s.qrecipe = ['kpudding', 'momodaifuku']; }));
    for (let i = 0; i < 24; i++) await Q(pg, 'setEp', RID[i], i % 4);
    await pg.evaluate(() => { const C = window.__clockseed.quests; C.advanceDay(1); });
    const acc = [];
    for (const r of ['R05', 'R10', 'R21']) if (await Q(pg, 'gate', r)) { await Q(pg, 'accept', r); acc.push(r); }
    await pg.evaluate(() => window.__clockseed.quests.bump('fish', 0));   // save
    const before = await Q(pg, 'state');
    await reload(pg);
    const after = await Q(pg, 'state');
    ok(JSON.stringify(after.quests) === JSON.stringify(before.quests) && JSON.stringify(after.qdecor) === JSON.stringify(before.qdecor) && JSON.stringify(after.qrecipe) === JSON.stringify(before.qrecipe),
      '⑨ 往復で、全員の話の進み具合・引き受け中（' + acc.join('・') + '）・qd・レシピが同じ');
    ok(RID.every((r, i) => after.quests.res[r].ep === i % 4), '⑨ 24人それぞれの ep（0〜3）が保たれる');
    await pg.context().close();
  }

  // ===== ⑩ JS エラー =====
  ok(errs.length === 0, '⑩ JS エラー 0件', errs.slice(0, 5));
  console.log(fail ? '\n=> 不合格 ' + fail + '件' : '\n=> 全て合格');
  await b.close(); process.exit(fail ? 1 : 0);
})();
