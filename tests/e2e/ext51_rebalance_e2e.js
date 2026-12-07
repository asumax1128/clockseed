// Ver. 1.52「クリア2週間への再調整＋釣りの演出＋ドリル導線と報酬＋新しい経験値の入り口」の通しテスト（Ver. 1.52 実装プロンプト §8）
//  ① 版（Ver. 1.52・セーブ v26 のまま）・集計ビーコンがちょうど1回
//  ② 町Lvの閾値：単調に増える・Lv18 < 61800・Lv19 以降は Lv18 と同じ伸び率。道路・祭り広場・交換掲示板・鉱山の整備は Lv16
//  ③ 釣り：表の合計が100%（±0.1）・ウナギとアユが前より上がっている・FISH_MS は10分
//  ④ 釣果の演出：引き上げると名前が大きく出て、タップで閉じる。まとめて引き上げると珍しい方が大きく、ほかは下に小さく
//  ⑤ DRILL_REWARD が表どおり。A で5問全問正解ならカケラ +20（経験値 +5）
//  ⑥ ストックが足りない畑の時短 → ドリルの案内（あと○問）→ ドリルを終えると時短の画面に自動で戻る／その間に終わっていたら「もうできていました」
//  ⑦ 建設の完成 +10・進化の完成 +10・収穫 +1（倍率なし）
//  ⑧ 採掘の表：各帯の合計が1。JS エラー 0
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  async function boot(mutate, vp = { width: 1180, height: 820 }) {
    const ctx = await b.newContext({ viewport: vp });
    await ctx.addInitScript(() => { localStorage.setItem('clockseed.seedwish', '1'); });
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(URL); await pg.waitForTimeout(600);
    if (mutate) {
      const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
      const K = await pg.evaluate(() => ({ B: Object.fromEntries(Object.entries(window.__clockseed.constants().BUILDINGS).map(([k, v]) => [k, v.unlockLv])), need: Array.from({ length: 21 }, (_, i) => window.__clockseed.expNeed(i + 1)) }));
      mutate(s, K);
      await ctx.addInitScript(v => { if (sessionStorage.getItem('__mut') !== '1') { sessionStorage.setItem('__mut', '1'); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(s));
      await pg.goto(URL); await ready(pg);
    }
    return pg;
  }
  async function ready(pg) { await pg.waitForFunction(() => { try { const q = window.__clockseed && window.__clockseed.quests; return !!(q && q.state()); } catch (e) { return false; } }, null, { timeout: 20000 }); await pg.waitForTimeout(600); }
  const save = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const built = () => ({ startedAt: 1000, builtAt: 1000, jobs: [], lv: 1 });
  const town = (lv, extra) => (s, K) => { s.tutorial.done = true; s.tutorial.step = 10; s.gold = 99999; s.townExp = K.need[lv - 1] + 5;
    for (const [k, u] of Object.entries(K.B)) if (u <= lv) s.buildings[k] = built(); if (extra) extra(s, K); };
  const exp = async pg => (await save(pg)).townExp;
  // 読み直しの直前のセーブを次のページの最初に書き戻す（ext49・ext50 と同じ。並列で重い時の localStorage の取りこぼし対策）
  const reload = async pg => { const raw = await pg.evaluate(() => localStorage.getItem('clockseed.save')), tok = 'c' + Math.random().toString(36).slice(2);
    await pg.context().addInitScript(([v, t]) => { if (!sessionStorage.getItem('__carry_' + t)) { sessionStorage.setItem('__carry_' + t, '1'); localStorage.setItem('clockseed.save', v); } }, [raw, tok]);
    await pg.goto(URL); await ready(pg); };
  const openFish = async pg => { const fa = (await H(pg, 'terrain')).fishAnch[1]; await H(pg, 'camSet', fa.cx, fa.top - 14, 2); await pg.waitForTimeout(300); const c = await H(pg, 'fishCenter'); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(350); };
  async function answer5(pg) { for (let k = 0; k < 5; k++) { const i = await H(pg, 'drillAnswerIndex'); await pg.locator('#drillBody .choice').nth(i).click(); await pg.waitForTimeout(1050); } }

  // ===== ①② 版・ビーコン・閾値・解放Lv =====
  let C;
  {
    const html = fs.readFileSync('/home/user/clockseed/index.html', 'utf8');
    const n = (html.match(/var GAME_ID='clockseed';/g) || []).length;
    ok(n === 1, '① 集計ビーコン（GAME_ID=\'clockseed\'）がちょうど1回ある', n);
    const pg = await boot(null);
    ok((await pg.locator('#titleScreen .tver').innerText()) === 'Ver. 1.52', '① タイトルは Ver. 1.52');
    const s = await save(pg);
    ok(s.saveVersion === 26, '① セーブは v26 のまま', s.saveVersion);
    const need = await pg.evaluate(() => Array.from({ length: 25 }, (_, i) => window.__clockseed.expNeed(i + 1)));
    ok(need.every((v, i) => i === 0 || v > need[i - 1]), '② 町Lvの閾値が単調に増える', need.join(','));
    ok(need[17] < 61800, '② Lv18 の閾値 < 61800（前の版の Lv18）', need[17]);
    const g = need[17] / need[16] ? 11490 / 8720 : 0;
    ok([19, 20, 21, 25].every(L => Math.abs(need[L - 1] - need[L - 2] * g) <= 10), '② Lv19 以降は 11490/8720 の伸び率（10 単位で丸め）', need.slice(17).join(','));
    C = await H(pg, 'constants');
    ok(C.TRADE_LV === 16 && C.FEST_LV === 16 && C.MTN_LV === 16 && C.ROAD_LV[2] === 16, '② 交換掲示板・祭り広場・鉱山の整備・道路は Lv16', C.TRADE_LV, C.FEST_LV, C.MTN_LV, C.ROAD_LV);
    const U = await pg.evaluate(() => [8, 15, 16, 9, 10].map(L => window.__clockseed.levelUnlocks(L).map(u => u.kind + ':' + u.key)));
    ok(!U[0].some(x => /trade|road2|region/.test(x)) && U[2].some(x => /trade/.test(x)) && U[2].some(x => /road2/.test(x)) && U[2].some(x => /mountain/.test(x)) && U[2].some(x => /region/.test(x)) && !U[1].some(x => /mountain/.test(x)),
      '② Lv8・15 の一覧から消え、Lv16 に交換掲示板・道路・鉱山の整備・祭り広場', JSON.stringify(U.slice(0, 3)));
    const keep = await pg.evaluate(() => { const C = window.__clockseed.constants(); return [C.BUILDINGS.apiary.unlockLv, C.BUILDINGS.orchard.unlockLv, C.CROPS.melon.unlockLv]; });
    ok(keep.join() === '9,10,8', '② 養蜂場 Lv9・果樹園 Lv10・メロン Lv8 は動かさない', keep);
    // ③ 釣りの表
    const sh = C.FISH_SHARE, tot = Object.values(sh).reduce((a, v) => a + v, 0);
    ok(Math.abs(tot - 100) <= 0.1, '③ 釣りの表（1年を通した割合）の合計が100%', tot.toFixed(3));
    ok(sh.unagi > 1.1 && sh.ayu > 1.9 && Math.abs(sh.unagi - 4) < 0.3 && Math.abs(sh.ayu - 5) < 0.3 && Math.abs(sh.goldkoi - 0.4) < 0.1, '③ ウナギ・アユが前（1.1%・1.9%）より上がり、金のコイは0.4%のまま', sh.unagi.toFixed(2), sh.ayu.toFixed(2), sh.goldkoi.toFixed(2));
    ok(C.FISH_MS === 10 * 60 * 1000, '③ FISH_MS は10分', C.FISH_MS);
    // ⑧ 採掘の表
    const sums = Object.values(C.MINE_TABLE).map(t => t.reduce((a, [, p]) => a + p, 0));
    ok(sums.every(v => Math.abs(v - 1) < 1e-9), '⑧ 採掘の表：各帯の合計が1', sums.map(v => v.toFixed(3)).join(','));
    // ⑤ 報酬の表
    const want = { A: [90, 4], B: [120, 5], C: [150, 6], D: [180, 8], E: [210, 10], F: [240, 12] };
    ok(Object.entries(want).every(([L, [sec, sh]]) => C.DRILL_REWARD[L].sec === sec && C.DRILL_REWARD[L].shards === sh), '⑤ DRILL_REWARD が表どおり', JSON.stringify(C.DRILL_REWARD));
    ok(C.SPECIAL_SHARDS.S4 === 5 && C.SPECIAL_SHARDS.S5 === 15 && C.FXF_CLEAR_SHARDS === 25 && C.SPECIAL_REWARD.hi.sec === 180 && C.SPECIAL_REWARD.lo.sec === 60, '⑤ 特殊ドリル：FXF 1問5（クリア+25）・テンパズル 1問15・秒は 180/60 のまま');
    ok(C.DRILL_STOCK_MAX === 10800 && C.GACHA_COST === 20, '⑤ ストック上限 10800・ガチャ 20 は変えない');
    await pg.context().close();
  }

  // ===== ③④ 釣果の演出 =====
  {
    const T0 = Date.now();
    const pg = await boot(town(6, s => { s.fish = { spots: [{ at: T0 - 1000, res: 'dojou' }, { at: T0 - 1000, res: 'unagi' }, null], nushi: {} }; }));
    await openFish(pg);
    ok(await pg.locator('#fishGetAll').isVisible(), '④ 2本以上かかっていると「ぜんぶ引き上げる」');
    await pg.locator('#fishGetAll').click(); await pg.waitForTimeout(300);
    ok(await pg.locator('#catchFx').isVisible(), '④ 釣果の演出が出る');
    const name = await pg.locator('#catchName').innerText();
    ok(name === 'ウナギ', '④ まとめて釣ると、珍しい方（ウナギ）が大きく出る', name);
    ok((await pg.locator('#catchFx').getAttribute('class')).includes('rare'), '④ 6%未満はレア（金の枠）');
    ok((await pg.locator('#catchFx .cfx-more').innerText()).includes('ドジョウ'), '④ ほかの魚は下に小さく', await pg.locator('#catchFx .cfx-more').innerText());
    const fsz = await pg.evaluate(() => document.querySelector('#catchFx .cfx-fish img').getBoundingClientRect().width);
    ok(fsz >= 120, '④ 魚の絵は約8倍（128px）', fsz);
    await pg.locator('#catchFx').click(); await pg.waitForTimeout(200);
    ok((await pg.locator('#catchFx').count()) === 0, '④ タップですぐ閉じる');
    const s = await save(pg);
    ok(s.storage.unagi >= 1 && s.storage.dojou >= 1 && !s.fish.spots[0] && !s.fish.spots[1], '④ 2匹とも倉庫に入り、スポットが空く');
    // 1本だけ・ふつうの魚
    await pg.evaluate(() => { const sv = JSON.parse(localStorage.getItem('clockseed.save')); sv.fish.spots[2] = { at: Date.now() - 1000, res: 'funa' }; localStorage.setItem('clockseed.save', JSON.stringify(sv)); });
    await reload(pg); await openFish(pg);
    await pg.locator('#fishGet_2').click(); await pg.waitForTimeout(300);
    ok((await pg.locator('#catchName').innerText()) === 'フナ' && !(await pg.locator('#catchFx').getAttribute('class')).includes('rare'), '④ ふつうの魚は名前だけ（レアの枠なし）');
    await pg.mouse.click(30, 30); await pg.waitForTimeout(200);
    ok((await pg.locator('#catchFx').count()) === 0, '④ 画面のどこをタップしても閉じる');
    // 仕掛けると10分
    const before = Date.now();
    await pg.locator('#fishSet_0').click(); await pg.waitForTimeout(200);
    const sp = (await save(pg)).fish.spots[0];
    ok(sp && sp.at >= before + 9.9 * 60000 && sp.at <= Date.now() + 10 * 60000, '③ 竿を仕掛けると10分', sp && Math.round((sp.at - before) / 1000));
    await pg.context().close();
  }

  // ===== ⑤ ドリルの報酬と経験値（A・5問全問正解） =====
  {
    const pg = await boot(town(6, s => { s.drill.stock = 0; s.drill.shards = 0; s.drill.shardHalf = 0; s.drill.day = ''; s.drill.dayCount = 0; }));
    const e0 = await exp(pg), s0 = await save(pg);
    await pg.locator('#drillHud').click(); await pg.waitForTimeout(250);
    await pg.locator('.lvbtn[data-lv="A"]').click(); await pg.waitForTimeout(150);
    await pg.locator('#drillStartBtn').click(); await pg.waitForTimeout(300);
    await answer5(pg);
    const s1 = await save(pg);
    ok(s1.drill.shards - s0.drill.shards === 20, '⑤ A で5問全問正解 → カケラ +20', s1.drill.shards - s0.drill.shards);
    ok(s1.drill.stock === 450, '⑤ A で5問 → ストック +450秒', s1.drill.stock);
    ok(s1.townExp - e0 === 5, '⑤ ドリル1問ごとに町経験値 +1（5問で +5・倍率なし）', s1.townExp - e0);
    await pg.context().close();
  }

  // ===== ⑥ 時短 → ドリルの案内 → 自動で戻る =====
  {
    const T0 = Date.now();
    const pg = await boot(town(6, s => { s.drill.stock = 0; s.drill.tickets = 0; s.plots[0] = { crop: 'carrot', plantedAt: T0 - 60000, readyAt: T0 + 3 * 3600000 }; }));
    await pg.evaluate(() => window.__clockseed.quests && 0);
    // 育成中の畑をタップ → 時短パネル
    const c = await H(pg, 'plotCenter', 0); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(300);
    ok(await pg.locator('#growPanel').isVisible(), '⑥ 育成中の畑をタップすると時短パネル');
    await pg.locator('#growPanel button', { hasText: '−10分' }).click(); await pg.waitForTimeout(200);
    ok(await pg.locator('#skipGuide').isVisible(), '⑥ ストックが足りないと「ドリルで かせげる」案内が出る');
    const gt = await pg.locator('#skipGuide').innerText();
    ok(/ドリルで .*ぶん かせげるよ/.test(gt) && /A あと7問/.test(gt) && /F あと3問/.test(gt), '⑥ 案内に「○分ぶん かせげるよ」と、レベルごとの「あと○問」（10分＝600秒 → A 90秒で7問・F 240秒で3問）', gt.replace(/\s+/g, ' '));
    await pg.locator('#sgDrill').click(); await pg.waitForTimeout(300);
    ok(await pg.locator('#drillPanel').isVisible() && !(await pg.locator('#growPanel').isVisible()), '⑥ 「ドリルへ」でドリルが開く');
    ok(await pg.locator('#drillBackNote').isVisible(), '⑥ ドリルのメニューに「時短まで あと」');
    ok((await pg.locator('.lvbtn[data-lv="A"] .lvleft').innerText()) === 'あと7問', '⑥ レベルのボタンに「あと○問」', await pg.locator('.lvbtn[data-lv="A"] .lvleft').innerText().catch(() => '—'));
    ok(await pg.locator('[data-sp="FXF"] .lvleft').isVisible(), '⑥ 解放済みの特殊ドリルにも「あと○問」');
    await pg.locator('.lvbtn[data-lv="F"]').click(); await pg.waitForTimeout(150);
    await pg.locator('#drillStartBtn').click(); await pg.waitForTimeout(300);
    await answer5(pg); await pg.waitForTimeout(2000);
    ok(!(await pg.locator('#drillPanel').isVisible()) && await pg.locator('#growPanel').isVisible(), '⑥ セットを終えると、時短の画面に自動で戻る');
    await pg.locator('#growPanel button', { hasText: '−10分' }).click(); await pg.waitForTimeout(200);
    const p0 = (await save(pg)).plots[0];
    ok(p0.readyAt <= T0 + 3 * 3600000 - 590000, '⑥ 戻ったあと、稼いだストックで −10分 できる', Math.round((T0 + 3 * 3600000 - p0.readyAt) / 1000));
    // 途中でやめても戻る（閉じる）
    await pg.evaluate(() => { const sv = JSON.parse(localStorage.getItem('clockseed.save')); });
    await pg.locator('#growPanel button', { hasText: '最大まで' }).click(); await pg.waitForTimeout(250);
    ok(await pg.locator('#skipGuide').isVisible(), '⑥ 「最大まで」で完了に届かないときも案内が出る');
    await pg.locator('#sgDrill').click(); await pg.waitForTimeout(250);
    await pg.locator('#drillClose').click(); await pg.waitForTimeout(300);
    ok(await pg.locator('#growPanel').isVisible(), '⑥ ドリルを途中で閉じても時短の画面に戻る');
    // ドリル中に終わっていたら「もうできていました」
    await pg.locator('#growPanel button', { hasText: '最大まで' }).click(); await pg.waitForTimeout(250);
    await pg.locator('#sgDrill').click(); await pg.waitForTimeout(250);
    await pg.evaluate(() => { const C = window.__clockseed; C.dev && 0; });
    await pg.evaluate(() => { const st = JSON.parse(localStorage.getItem('clockseed.save')); return st; });
    // 畑を育ち終わった状態に（チケットで即完了と同じ道を使わず、時刻を直接ずらす）
    await pg.evaluate(() => window.__clockseed.forceReady && window.__clockseed.forceReady('plot:0'));
    await pg.locator('#drillClose').click(); await pg.waitForTimeout(300);
    const toastT = await pg.evaluate(() => (document.getElementById('toast') || {}).textContent || '');
    ok(toastT.includes('もうできていました') && !(await pg.locator('#growPanel').isVisible()), '⑥ その間に終わっていたら「もうできていました」で閉じる', toastT);
    await pg.context().close();
  }

  // ===== ⑦ 建設・進化・収穫の経験値 =====
  {
    const T0 = Date.now();
    const pg = await boot(town(6, (s, K) => {
      delete s.buildings.bakery; s.buildings.bakery = { startedAt: T0 - 60000, builtAt: T0 + 9000, jobs: [], lv: 1 };
      s.buildings.kitchen = { startedAt: 1000, builtAt: 1000, jobs: [], lv: 1, up: { lv: 2, startedAt: T0 - 60000, readyAt: T0 + 9000 } };
      s.plots[1] = { crop: 'wheat', plantedAt: T0 - 200000, readyAt: T0 - 1000 };
    }));
    const e0 = await exp(pg);
    ok(Date.now() < T0 + 9000, '⑦ （準備）完成前に読み込めた', Date.now() - T0);
    await pg.waitForTimeout(Math.max(0, T0 + 9000 - Date.now()) + 1200);
    const e1 = await exp(pg);
    ok(e1 - e0 === 20, '⑦ 建設の完成 +10・進化の完成 +10（倍率なし）', e1 - e0);
    const c = await H(pg, 'plotCenter', 1); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(400);
    const s2 = await save(pg);
    ok(!s2.plots[1] && s2.townExp - e1 === 1, '⑦ 収穫1回で +1', s2.townExp - e1);
    await reload(pg);
    ok((await exp(pg)) === s2.townExp, '⑦ 読み直しても建設の経験値は二重に入らない', (await exp(pg)) - s2.townExp);
    await pg.context().close();
  }
  // 留守中に完成した建設も +10（seenAt より後に完成）
  {
    const T0 = Date.now();
    const pg = await boot(town(6, s => { s.seenAt = T0 - 600000; delete s.buildings.bakery; s.buildings.bakery = { startedAt: T0 - 900000, builtAt: T0 - 300000, jobs: [], lv: 1 }; }));
    const s = await save(pg), need6 = await H(pg, 'expNeed', 6);
    ok(s.townExp === need6 + 5 + 10, '⑦ 留守中に完成した建設も +10', s.townExp - need6 - 5);
    await pg.context().close();
  }
  // チュートリアル中は入らない
  {
    const pg = await boot(s => { s.tutorial.done = false; s.tutorial.step = 2; s.plots[0] = { crop: 'wheat', plantedAt: Date.now() - 200000, readyAt: Date.now() - 1000 }; });
    const e0 = await exp(pg);
    await pg.evaluate(() => 0);
    const c = await H(pg, 'plotCenter', 0); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(400);
    ok((await exp(pg)) === e0, '⑦ チュートリアル中の収穫では経験値は入らない（台本の Lv2 を崩さない）', (await exp(pg)) - e0);
    await pg.context().close();
  }

  ok(errs.length === 0, 'JS エラー 0 件', errs.slice(0, 3).join(' / '));
  await b.close();
  console.log(fail ? '不合格 ' + fail + '件' : 'すべて合格');
  process.exit(fail ? 1 : 0);
})();
