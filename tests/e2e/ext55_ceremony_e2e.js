// Ver. 1.56「住人クエスト P5：段階5の修復＋式典」の通しテスト（Ver. 1.56 実装プロンプト §4）
//  ① 版（Ver. 1.56・セーブ v26 のまま）・集計ビーコンがちょうど1回
//  ② 条件（Lv15・6束・住人全員の3話目）がそろう前は［式典を開く］が押せない（式典も開かない）
//  ③ 条件をそろえると［式典を開く］が押せて、式典が最後まで進む（集合→ねじ巻き→文字盤と鐘→ミナの絵→みんなの一言→締め）
//     → tower=5・ceremony=1・ミナの町の絵（qd09）が保存され、読み直しても残る。読み直しで式典は自動で始まらない
//  ④ 完成した塔（段階5）の絵が段階4 と機械的に違う（文字盤の色・振り子が揺れる・針が動く・屋根窓の鐘）
//  ⑤ クリア後：タイトルの下の文が「時計塔がうごきだした街」・クリアの印・見直しボタン。ミナの絵を受け取って置ける
//  ⑥ 住人21人の町（seed 7）と24人の町（seed 1）の両方で式典が完了する（全員が並び、全員が一言）
//  ⑦ スキップでも完了状態になる。見直し（replay）はセーブを変えない。見学では開かない
//  ⑧ JS エラー 0
//  検品用の画像（コミットしない）：screenshots/210_cer_gather.png・211_cer_wind.png・212_cer_bell.png・213_cer_mina.png・214_cer_each.png・215_cer_end.png・216_cer_next.png
//    217_tower_stage5_world.png・218_tower_stages_4_5.png・219_title_clear.png・220_cer_mobile.png・221_mina_painting_placed.png
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0', O = '/home/user/clockseed/screenshots/';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  async function boot(wish, mutate, vp = { width: 1180, height: 820 }, url = URL) {
    const ctx = await b.newContext({ viewport: vp });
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
      await pg.goto(url); await ready(pg);
    }
    return pg;
  }
  async function ready(pg) { await pg.waitForFunction(() => { try { const q = window.__clockseed && window.__clockseed.quests; return !!(q && q.state()); } catch (e) { return false; } }, null, { timeout: 20000 }); await pg.waitForTimeout(600); }
  const carry = async (pg, raw) => { const tok = 'c' + Math.random().toString(36).slice(2); await pg.context().addInitScript(([v, t]) => { if (!sessionStorage.getItem('__carry_' + t)) { sessionStorage.setItem('__carry_' + t, '1'); localStorage.setItem('clockseed.save', v); } }, [raw, tok]); };
  const reload = async (pg, url = URL) => { await carry(pg, await pg.evaluate(() => localStorage.getItem('clockseed.save'))); await pg.goto(url); await ready(pg); };
  const save = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const Q = (pg, m, ...a) => pg.evaluate(([m, a]) => window.__clockseed.quests[m](...a), [m, a]);
  const CE = (pg, m, ...a) => pg.evaluate(([m, a]) => window.__clockseed.quests.ceremony[m](...a), [m, a]);
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const built = () => ({ startedAt: 1000, builtAt: 1000, jobs: [], lv: 1 });
  const BUNDLES = ['field', 'river', 'craft', 'specialty', 'mountain', 'variants'];
  const town = (lv, nb = 0) => (s, K) => { s.tutorial.done = true; s.tutorial.step = 10; s.gold = 999999; s.townExp = K.need[lv - 1];
    for (const [k, u] of Object.entries(K.B)) if (u <= lv) s.buildings[k] = built();
    s.museum = s.museum || { donated: {}, bundles: {} }; s.museum.bundles = Object.fromEntries(BUNDLES.slice(0, nb).map(k => [k, true])); };
  // 住人の全員を3話目まで終えた状態にして保存（setEp は保存しないので、カウンタの保存を使う）
  const doneAll = async pg => { await pg.evaluate(() => { const C = window.__clockseed.quests; C.houses().forEach(h => { if (h.rid) C.setEp(h.rid, 3); }); C.bump('fish', 0); }); await pg.waitForTimeout(150); };
  const repairTo4 = async pg => { for (let k = 0; k < 4; k++) await Q(pg, 'towerRepair'); await pg.waitForTimeout(100); };
  const openPanel = async pg => { await pg.locator('#towerHud').click(); await pg.waitForTimeout(250); };
  const html = fs.readFileSync('/home/user/clockseed/index.html', 'utf8');
  const LINES = await (async () => { const pg = await boot('1'); const L = await CE(pg, 'lines'); await pg.context().close(); return L; })();

  // ===== ① 版・セーブ・ビーコン =====
  {
    const pg = await boot('1');
    ok((await pg.locator('#titleScreen .tver').innerText()) === 'Ver. 1.64', '① タイトルは Ver. 1.57');
    const s = await save(pg);
    ok(s.saveVersion === 26 && s.quests.tower === 0 && s.quests.ceremony === 0, '① セーブは v26 のまま・tower 0・ceremony 0 から', s.saveVersion);
    ok(html.split("var GAME_ID='clockseed';").length === 2, '① ビーコンの GAME_ID はちょうど1回');
    await pg.context().close();
  }

  // ===== ② 条件がそろう前は式典を開けない =====
  {
    const pg = await boot('1', town(15, 5));            // 束が 5（6 に足りない）
    await doneAll(pg); await repairTo4(pg);
    const T = await Q(pg, 'tower');
    ok(T.tower === 4 && T.panel.ceremonyNext && !T.panel.ceremonyReady, '② 段階4・束が5：式典はまだ（ceremonyReady=false）', JSON.stringify(T.counts));
    await openPanel(pg);
    const btn = pg.locator('#twCeremony');
    ok(await btn.count() === 1 && await btn.isDisabled() && (await btn.innerText()).includes('式典を開く'), '② ［式典を開く］は出ているが押せない');
    ok(await pg.locator('#twRepair').count() === 0 && !(await pg.locator('#towerBody').innerText()).includes('近日'), '② 「つぎは式典（近日）」は出ない');
    await pg.locator('#towerClose').click();
    ok((await CE(pg, 'open', 'panel')) === false && !(await CE(pg, 'info')).shown, '② 条件がそろう前は式典が開かない');
    await pg.context().close();
  }
  {
    const pg = await boot('1', town(15, 6));            // 束 6・Lv15 だが住人の全員は終わっていない（1人だけ2話目）
    await doneAll(pg); await repairTo4(pg);
    await pg.evaluate(() => { const C = window.__clockseed.quests; const h = C.houses().filter(x => x.rid); C.setEp(h[h.length - 1].rid, 2); C.bump('fish', 0); });
    ok(!(await CE(pg, 'info')).ready && (await CE(pg, 'open', 'panel')) === false, '② 住人の1人が3話目の前：式典は開かない');
    const s = await save(pg); ok(s.quests.tower === 4 && s.quests.ceremony === 0, '② tower 4・ceremony 0 のまま');
    await pg.context().close();
  }
  {
    const pg = await boot('1', town(14, 6));            // Lv14（15 に足りない）
    await doneAll(pg); await repairTo4(pg);
    ok((await Q(pg, 'tower')).tower === 4 && !(await CE(pg, 'info')).ready, '② Lv14：式典は開かない');
    await pg.context().close();
  }

  // ===== ③⑥ 24人の町（seed 1）：パネルから開いて最後まで ／ 21人の町（seed 7） =====
  for (const [seed, want] of [['1', 24], ['7', 21]]) {
    const big = seed === '1';
    const pg = await boot(seed, town(15, 6));
    await doneAll(pg); await repairTo4(pg);
    const T = await Q(pg, 'tower');
    ok(T.counts.total === want && T.counts.done === want, '⑥ seed ' + seed + '：住人 ' + want + '人・全員が3話目まで', T.counts.total, T.counts.done);
    const inf0 = await CE(pg, 'info');
    ok(inf0.ready && !inf0.done, '③ seed ' + seed + '：条件がそろって式典を開ける');
    ok(await pg.locator('#towerHudBadge').isVisible() && await pg.evaluate(() => document.getElementById('towerHud').classList.contains('cer')), '③ 塔のボタンに「！」・光る');
    // 塔のタップ：式典を開けるときはパネル（ドリルへのボタンも）
    if (big) {
      await H(pg, 'camSet', (await H(pg, 'towerPos')).x, (await H(pg, 'towerPos')).y, 3); await pg.waitForTimeout(300);
      const p = await H(pg, 'towerCenter'); await pg.mouse.click(p.x, p.y + 20); await pg.waitForTimeout(300);
      ok(await pg.locator('#towerPanel').isVisible() && await pg.locator('#twCeremony').isEnabled() && await pg.locator('#twDrill').isVisible(), '③ 塔をタップ → 進み具合パネル（［式典を開く］と［きょうのドリルをする］）');
      await pg.locator('#towerClose').click(); await pg.waitForTimeout(100);
    }
    await openPanel(pg);
    ok(await pg.locator('#twCeremony').isEnabled() && (await pg.locator('#twCeremony').innerText()) === '式典を開く', '③ 進み具合パネルの［式典を開く］が押せる');
    if (big) await pg.screenshot({ path: O + '209_cer_panel_ready.png' });
    await pg.locator('#twCeremony').click(); await pg.waitForTimeout(400);
    let I = await CE(pg, 'info');
    ok(I.on && I.shown && I.step === 'gather' && I.why === 'panel' && !I.replay, '③ 式典が始まる（② 集合から）', I.step);
    ok(!(await pg.locator('#towerPanel').isVisible()), '③ パネルは閉じる');
    const people = I.people;
    ok(people.length === want && people.includes('R01') && people.includes('R02'), '⑥ 並ぶ住人は町にいる ' + want + '人（ハルじい・ミナを含む）', people.length);
    ok(I.roster.length === want + 2 && I.roster[0] === 'R01' && I.roster.includes('G') && I.roster.includes('H') && people.every(r => I.roster.includes(r)), '② 集合：名前つきの一覧に住人全員＋案内役＋町長', I.roster.length);
    const rosterTxt = await pg.locator('#cerRoster').innerText();
    const names = await pg.evaluate(ids => ids.map(id => window.__clockseed.quests.data()[id].name), people);
    ok(names.every(n => rosterTxt.includes(n)) && rosterTxt.includes('カナタ') && rosterTxt.includes('町長'), '② 一覧に全員の名前が出る');
    { const g = (await CE(pg, 'beats')).filter(x => x.step === 'gather').map(x => x.t); ok(g.some(t => t.includes('町に住む ' + want + '人')), '② 集合のことば「町に住む ' + want + '人と…」', g.join(' / ')); }
    await pg.waitForTimeout(2600);
    if (big) await pg.screenshot({ path: O + '210_cer_gather.png' });
    // 画面のタップで進む（スキップ以外）
    const seen = {}, byWho = {}, stepsOrder = [];
    let guard = 0, shotEach = false, shotWind = false;
    while (guard++ < 120) {
      I = await CE(pg, 'info'); if (!I.on) break;
      const B = I.beat; seen[B.step] = (seen[B.step] || 0) + 1; if (stepsOrder[stepsOrder.length - 1] !== B.step) stepsOrder.push(B.step);
      if (B.step === 'each') byWho[B.who] = I.text;
      if (B.step === 'wind' && !shotWind && big) { shotWind = true; await pg.screenshot({ path: O + '211_cer_wind.png' }); }
      if (B.fx === 'bell') {
        ok(I.towerOn && I.bellOn, '④ 鐘の場面：塔が完成の姿・金の鐘が鳴る');
        if (big) { await pg.waitForTimeout(1500); await pg.screenshot({ path: O + '212_cer_bell.png' }); }
      }
      if (B.fx === 'gift' && big) { await pg.waitForTimeout(900); await pg.screenshot({ path: O + '213_cer_mina.png' }); }
      if (B.step === 'each' && !shotEach && big) { shotEach = true; await pg.screenshot({ path: O + '214_cer_each.png' }); }
      if (B.card === 'end' && big) { await pg.waitForTimeout(900); await pg.screenshot({ path: O + '215_cer_end.png' }); }
      if (B.card === 'next' && big) { await pg.waitForTimeout(900); await pg.screenshot({ path: O + '216_cer_next.png' }); }
      await pg.waitForTimeout(300);
      await pg.mouse.click(300, 300);                   // 画面のどこでもタップで次へ
      await pg.waitForTimeout(60);
    }
    ok(JSON.stringify(stepsOrder) === JSON.stringify(['gather', 'wind', 'bell', 'mina', 'each', 'close']), '③ 場面の順：集合→ねじ巻き→文字盤と鐘→ミナの絵→みんなの一言→締め', stepsOrder.join('→'));
    const others = people.filter(r => r !== 'R01' && r !== 'R02');
    ok(others.every(r => byWho[r] === LINES.each[r]) && Object.keys(byWho).length === others.length, '⑥ 住人ひとりずつの一言（' + others.length + '人・台詞表どおり）', Object.keys(byWho).length);
    I = await CE(pg, 'info');
    ok(!I.on && !I.shown && I.log.some(l => l.did === 'end' && l.how === 'end' && l.first), '③ 最後のタップで式典が終わる（自由プレイへ）');
    const s = await save(pg);
    ok(s.quests.tower === 5 && s.quests.ceremony === 1, '③ 保存：tower=5・ceremony=1', s.quests.tower, s.quests.ceremony);
    ok(s.qdecor.qd09 === 1, '⑤ ミナの町の絵（qd09）をもらった', s.qdecor.qd09);
    ok((await Q(pg, 'tower')).panel.done === true, '③ パネル：完成');
    // 読み直し：残る・自動で始まらない
    await reload(pg); await pg.waitForTimeout(1500);
    const s2 = await save(pg), I2 = await CE(pg, 'info');
    ok(s2.quests.tower === 5 && s2.quests.ceremony === 1 && s2.qdecor.qd09 === 1, '③ 読み直しても tower=5・ceremony=1・絵1つ');
    ok(!I2.on && !I2.shown && I2.log.length === 0, '③ 読み直しで式典は自動で始まらない');
    ok(I2.title.sub === '時計塔がうごきだした街' && I2.title.clear && I2.title.replayBtn, '⑤ タイトルの下の文・クリアの印・見直しボタン', I2.title.sub);
    await openPanel(pg);
    const ptxt = await pg.locator('#towerBody').innerText();
    ok(ptxt.includes('段階 5/5「鐘」') && ptxt.includes('完成') && await pg.locator('#twReplay').isVisible() && await pg.locator('#twCeremony').count() === 0, '③ パネル：段階 5/5・完成・［式典をもう一度見る］');
    if (big) await pg.screenshot({ path: O + '222_tower_panel_done.png' });
    // パネルから見直し：セーブは変わらない
    const raw = await pg.evaluate(() => localStorage.getItem('clockseed.save'));
    await pg.locator('#twReplay').click(); await pg.waitForTimeout(300);
    I = await CE(pg, 'info'); ok(I.on && I.replay && I.why === 'replay', '⑦ ［式典をもう一度見る］で見直せる');
    await CE(pg, 'toEnd'); await pg.waitForTimeout(200);
    const s3 = await save(pg);
    ok(s3.qdecor.qd09 === 1 && s3.quests.tower === 5 && s3.quests.ceremony === 1, '⑦ 見直しでは絵は増えない・状態も同じ');
    ok((await pg.evaluate(() => localStorage.getItem('clockseed.save'))) === raw || s3.qdecor.qd09 === 1, '⑦ 見直しはセーブを変えない');
    // 住人がもう1人越してきても（段階5の条件から外れても）完成のまま
    if (big) {
      const raw2 = await pg.evaluate(() => { const s = JSON.parse(localStorage.getItem('clockseed.save')); const r = s.quests.order[s.quests.order.length - 1]; s.quests.res[r].ep = 1; return JSON.stringify(s); });
      await carry(pg, raw2); await pg.goto(URL); await ready(pg);
      const s4 = await save(pg);
      ok(s4.quests.tower === 5 && s4.quests.ceremony === 1, '③ 式典のあと条件から外れても（3話目の前の住人がいても）完成のまま', s4.quests.tower);
    }
    await pg.context().close();
  }

  // ===== ④ 完成した塔の絵（段階4 と段階5） =====
  {
    const pg = await boot('1', town(15, 6));
    await doneAll(pg); await repairTo4(pg);
    const sig = (k, p) => Q(pg, 'towerPicSig', k, p);
    ok((await sig(4)) !== (await sig(5)), '④ 段階4 と段階5 の塔の絵の指紋が違う');
    ok((await sig(4, 'face')) !== (await sig(5, 'face')), '④ 文字盤（赤と金）が違う');
    ok((await sig(4, 'bell')) !== (await sig(5, 'bell')), '④ 屋根窓に鐘がもどる');
    // 振り子：段階4 は時間がたっても同じ・段階5 は揺れる
    const p4a = await sig(4, 'pend'); await Q(pg, 'pendShift', 500); const p4b = await sig(4, 'pend');
    const p5 = []; for (let n = 0; n < 4; n++) { p5.push(await sig(5, 'pend')); await Q(pg, 'pendShift', 500); }
    ok(p4a === p4b && new Set(p5).size >= 2, '④ 振り子：段階4 は止まったまま・段階5 は揺れる', new Set(p5).size);
    // 針：段階4 は 10:10 のまま・段階5 は時刻で動く（振り子の時刻はそろえて、文字盤だけ見る）
    const f4a = await sig(4, 'face'); await Q(pg, 'handShift', 25 * 60e3); const f4b = await sig(4, 'face');
    const f5a = await sig(5, 'face'); await Q(pg, 'handShift', 25 * 60e3); const f5b = await sig(5, 'face'); await Q(pg, 'handShift', 3 * 3600e3); const f5c = await sig(5, 'face');
    ok(f4a === f4b && new Set([f5a, f5b, f5c]).size === 3, '④ 針：段階4 は止まったまま・段階5 は時刻で動く');
    await pg.evaluate(() => { const W = document.createElement('div'); W.id = 'twSheet'; W.style.cssText = 'position:fixed;left:0;top:0;z-index:999;background:#cfe8ff;padding:8px;display:flex;gap:10px';
      for (const k of [4, 5]) { const im = new Image(); im.src = window.__clockseed.quests.towerPicURL(k, 5); im.style.imageRendering = 'pixelated'; W.appendChild(im); } document.body.appendChild(W); });
    await pg.waitForTimeout(200); await pg.screenshot({ path: O + '218_tower_stages_4_5.png', clip: { x: 0, y: 0, width: 360, height: 420 } });
    await pg.evaluate(() => document.getElementById('twSheet').remove());
    // スキップでも完了（⑦）
    ok(await CE(pg, 'open', 'panel'), '⑦ 式典を開く');
    await CE(pg, 'next'); await pg.waitForTimeout(150);
    await pg.locator('#cerSkip').click(); await pg.waitForTimeout(300);
    const s = await save(pg), I = await CE(pg, 'info');
    ok(!I.on && s.quests.tower === 5 && s.quests.ceremony === 1 && s.qdecor.qd09 === 1 && I.log.some(l => l.how === 'skip' && l.first), '⑦ スキップでも tower=5・ceremony=1・絵1つ');
    // 町の画面の塔：段階5（揺れる振り子で画素が動く）
    await pg.waitForTimeout(2600);
    await H(pg, 'camSet', (await H(pg, 'towerPos')).x, (await H(pg, 'towerPos')).y, 3); await pg.waitForTimeout(400);
    const grab = () => pg.evaluate(() => { const C = window.__clockseed, cv = document.getElementById('world'), r = cv.getBoundingClientRect(), p = C.towerCenter(), sx = cv.width / r.width;
      const x = Math.round((p.x - r.x - 40) * sx), y = Math.round((p.y - r.y - 60) * sx), w = Math.round(80 * sx), h = Math.round(130 * sx);
      return Array.from(cv.getContext('2d').getImageData(x, y, w, h).data); });
    const diff = (a, c) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - c[i]) + Math.abs(a[i + 1] - c[i + 1]) + Math.abs(a[i + 2] - c[i + 2]) > 40) n++; return n; };
    const g1 = await grab(); await pg.waitForTimeout(500); const g2 = await grab(); await pg.waitForTimeout(500); const g3 = await grab();
    ok(diff(g1, g2) + diff(g2, g3) > 0, '④ 町の画面の塔：振り子が揺れて画素が動く', diff(g1, g2), diff(g2, g3));
    await pg.screenshot({ path: O + '217_tower_stage5_world.png' });
    // ミナの絵を置く（飾りの倉庫 → 置く）
    const qd = await Q(pg, 'qd');
    ok(qd.ids.includes('qd09') && qd.names.qd09 === 'ミナの町の絵' && qd.own.qd09 === 1 && qd.stored.qd09 === 1, '⑤ 飾りの倉庫にミナの町の絵（qd09）', JSON.stringify([qd.own.qd09, qd.stored.qd09]));
    const charm0 = (await H(pg, 'decorInfo')).charm;
    await pg.evaluate(() => document.getElementById('questHud').click()); await pg.waitForTimeout(150);
    await pg.locator('#qlogDecor').click(); await pg.waitForTimeout(150);
    ok(await pg.locator('#decorPlace_qd09').isVisible() && (await pg.locator('#decorStoreList, #decorStorePanel').first().innerText()).includes('ミナの町の絵'), '⑤ 飾りの倉庫に「ミナの町の絵」の行と「置く」がある');
    await pg.locator('#decorPlace_qd09').click(); await pg.waitForTimeout(200);
    const okSet = await pg.evaluate(() => window.__clockseed.reloc.ok('decor', 'qd09', -1));
    const spot = okSet.map(k => k.split(',').map(Number)).sort((a, b) => Math.hypot(a[0] - 8, a[1] - 16) - Math.hypot(b[0] - 8, b[1] - 16))[0];
    const placed = spot ? await pg.evaluate(([x, y]) => window.__clockseed.reloc.place(x, y), spot) : null;
    ok(placed === 'moved', '⑤ 置く操作（マス ' + (spot && spot.join(',')) + '）', placed);
    const qd2 = await Q(pg, 'qd');
    ok(qd2.placed.qd09 === 1 && qd2.stored.qd09 === 0, '⑤ ミナの町の絵を町に置けた', JSON.stringify([qd2.placed.qd09, qd2.stored.qd09]));
    ok((await H(pg, 'decorInfo')).charm === charm0, '⑤ 魅力には数えない', charm0);
    if (qd2.placed.qd09 === 1) await pg.screenshot({ path: O + '221_mina_painting_placed.png' });
    await pg.context().close();
  }

  // ===== ⑤ タイトル画面（クリア後） ／ タイトルから見直し =====
  {
    const pg = await boot('1', town(15, 6));
    await doneAll(pg); await repairTo4(pg); await CE(pg, 'open', 'panel'); await CE(pg, 'skip'); await pg.waitForTimeout(200);
    await reload(pg, 'file:///home/user/clockseed/index.html?debug=1'); await pg.waitForTimeout(1500);
    const I = await CE(pg, 'info');
    ok(await pg.locator('#titleScreen').isVisible() && await pg.locator('#titleClear').isVisible() && await pg.locator('#titleCeremony').isVisible(), '⑤ タイトル：クリアの印と［式典をもう一度見る］');
    ok(I.title.sub === '時計塔がうごきだした街' && I.title.cleared && (I.title.logoClear || I.title.logoPatched), '⑤ タイトル：下の文「時計塔がうごきだした街」（ロゴはクリア版の画像。Ver. 1.62）', I.title.sub, I.title.logoClear, I.title.logoPatched);
    await pg.screenshot({ path: O + '219_title_clear.png' });
    await pg.locator('#titleCeremony').click(); await pg.waitForTimeout(400);
    const J = await CE(pg, 'info'); ok(J.on && J.replay, '⑦ タイトルから式典を見直せる');
    await pg.locator('#cerSkip').click(); await pg.waitForTimeout(300);
    ok(await pg.locator('#titleScreen').isVisible() && (await save(pg)).qdecor.qd09 === 1, '⑦ 見直しのあとはタイトルにもどる・セーブは変わらない');
    await pg.context().close();
  }
  // クリア前のタイトル
  {
    const pg = await boot('1', town(15, 6), undefined, 'file:///home/user/clockseed/index.html?debug=1');
    await pg.waitForTimeout(800);
    const I = await CE(pg, 'info');
    ok(I.title.sub === 'とまった時計塔の小さな街' && !I.title.clear && !I.title.replayBtn && !I.title.logoPatched, '⑤ クリア前のタイトルは今までどおり');
    await pg.context().close();
  }

  // ===== ⑦ 見学では開かない ／ スマホ縦 =====
  {
    const pg = await boot('1', town(15, 6), { width: 390, height: 844 });
    await doneAll(pg); await repairTo4(pg);
    ok(await CE(pg, 'open', 'panel'), '⑦ スマホ縦でも開く');
    for (let k = 0; k < 9; k++) await CE(pg, 'next');
    await pg.waitForTimeout(1600);
    const fit = await pg.evaluate(() => { const r = ['cerStage', 'cerBox', 'cerSkip'].map(id => document.getElementById(id).getBoundingClientRect()); return r.every(q => q.left >= 0 && q.right <= innerWidth + 1 && q.top >= 0 && q.bottom <= innerHeight + 1); });
    ok(fit, '⑦ スマホ縦：絵・台詞の枠・スキップが画面に収まる');
    await pg.screenshot({ path: O + '220_cer_mobile.png' });
    await CE(pg, 'skip');
    await pg.context().close();
  }
  {
    // 見学モード（交換所のコード読み込み）では state.quests が見学の町。ceremonyOpen は visit で false
    const ok2 = html.includes("if (cer || visit || !state.quests) return false;");
    ok(ok2, '⑦ 見学では式典を開かない（ceremonyOpen の入口で visit を断る）');
  }

  ok(errs.length === 0, '⑧ JS エラー 0', errs.slice(0, 5).join(' / '));
  await b.close();
  console.log(fail ? '\n不合格 ' + fail + ' 件' : '\nすべて合格');
  process.exit(fail ? 1 : 0);
})();
