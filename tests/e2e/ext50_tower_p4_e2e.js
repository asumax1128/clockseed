// Ver. 1.51「住人クエスト P4（進み具合パネル＋時計塔の修復）」の通しテスト（設計書 docs/design_quest_goal.md §1-2・§4・§8 の P4／Ver. 1.51 実装指示）
//  ① 版（Ver. 1.51・セーブ v26 のまま）・集計ビーコンがちょうど1回・TOWER_STAGES（6/9/12/14/15）
//  ② パネルの3本柱（町の発展・博物館・住人の幸せ）の値が、実際の状態（町Lv・受け取った束・3話目まで終えた住人／町にいる住人）と一致する
//  ③ 条件が足りない段階では［修復する］が押せない（押しても tower は増えない）
//  ④ 条件をそろえると押せる → tower がちょうど1増える → 再読み込みでも保たれる。次の段階の条件がなければ、続けて押しても増えない
//  ⑤ 段階0〜4で塔の見た目が変わる（パネルの絵の指紋と、町の画面の塔のまわりの画素で確かめる）。段階4の次は「つぎは式典（近日）」で押せない
//  ⑥ 時計塔のボタンを足しても、世界の位置・大きさが変わらない（ボタンのない町Lv1 とボタンのある町で比べる。stage8f と同じ物差し）
//  ⑦ 修復できるようになると、ボタンに「！」が出る（修復すると消える）
//  ⑧ 見学モード・チュートリアル中はボタンが出ず、パネルを開けない。JS エラー 0
const { chromium } = require('playwright');
const UI164 = (pg, id) => pg.evaluate(id => { const e = document.getElementById(id); if (!e || e.offsetParent) return; const bar = e.closest('#editBar'), menu = e.closest('#menuPanel'); if (bar && bar.style.display !== 'flex') document.getElementById('editHud').click(); if (menu && menu.style.display !== 'flex') document.getElementById('menuHud').click(); }, id);   // Ver. 1.64：建設・道・橋・柵・引越しは「つくる」の中、図鑑・交換掲示板は「メニュー」の中。押す前に入れ物を開く
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0', O = '/home/user/clockseed/screenshots/';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  async function boot(wish, mutate, vp = { width: 1180, height: 820 }) {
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
      await pg.goto(URL); await ready(pg);
    }
    return pg;
  }
  async function ready(pg) { await pg.waitForFunction(() => { try { const q = window.__clockseed && window.__clockseed.quests; return !!(q && q.state()); } catch (e) { return false; } }, null, { timeout: 20000 }); await pg.waitForTimeout(600); }
  // 読み直しの直前のセーブ文字列を次のページの最初に書き戻す（ext49 と同じ。並列で重い時の localStorage の取りこぼし対策）
  const carry = async (pg, raw) => { const tok = 'c' + Math.random().toString(36).slice(2); await pg.context().addInitScript(([v, t]) => { if (!sessionStorage.getItem('__carry_' + t)) { sessionStorage.setItem('__carry_' + t, '1'); localStorage.setItem('clockseed.save', v); } }, [raw, tok]); };
  const reload = async pg => { await carry(pg, await pg.evaluate(() => localStorage.getItem('clockseed.save'))); await pg.goto(URL); await ready(pg); };
  const save = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const Q = (pg, m, ...a) => pg.evaluate(([m, a]) => window.__clockseed.quests[m](...a), [m, a]);
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const built = () => ({ startedAt: 1000, builtAt: 1000, jobs: [], lv: 1 });
  const BUNDLES = ['field', 'river', 'craft', 'specialty', 'mountain', 'variants'];
  // 町Lv lv・束 nb 個の町（施設は解放Lvで建てた）
  const town = (lv, nb = 0, extra) => (s, K) => { s.tutorial.done = true; s.tutorial.step = 10; s.gold = 999999; s.townExp = K.need[lv - 1];
    for (const [k, u] of Object.entries(K.B)) if (u <= lv) s.buildings[k] = built();
    s.museum = s.museum || { donated: {}, bundles: {} }; s.museum.bundles = Object.fromEntries(BUNDLES.slice(0, nb).map(k => [k, true])); if (extra) extra(s, K); };
  // 住人 n 人を3話目まで終えた状態にして保存する（setEp は保存しないので、カウンタの保存を使う）
  const doneN = async (pg, n) => { await pg.evaluate(n => { const C = window.__clockseed.quests; C.houses().forEach((h, i) => C.setEp(h.rid, i < n ? 3 : 0)); C.bump('fish', 0); }, n); await pg.waitForTimeout(150); };
  const openPanel = async pg => { await pg.locator('#towerHud').click(); await pg.waitForTimeout(200); };
  const panelText = pg => pg.evaluate(() => document.getElementById('towerBody').innerText.replace(/\s+/g, ' '));
  const T = async pg => (await Q(pg, 'tower'));

  // ===== ① 版・ビーコン・段階の表 =====
  {
    const html = fs.readFileSync('/home/user/clockseed/index.html', 'utf8');
    const n = (html.match(/var GAME_ID='clockseed';/g) || []).length;
    ok(n === 1, '① 集計ビーコン（GAME_ID=\'clockseed\'）がちょうど1回ある', n);
    const pg = await boot('1');
    ok((await pg.locator('#titleScreen .tver').innerText()) === 'Ver. 1.70', '① タイトルは Ver. 1.57');
    const s = await save(pg);
    ok(s.saveVersion === 26 && s.quests && s.quests.tower === 0, '① セーブは v26 のまま・tower 0 から', s.saveVersion);
    const st = (await T(pg)).stages;
    ok(JSON.stringify(st.map(x => [x.name, x.lv, x.bundles, x.residents])) === JSON.stringify([['文字盤', 6, 1, 1], ['振り子', 9, 2, 3], ['歯車', 12, 3, 7], ['針', 14, 5, 14], ['鐘', 15, 6, 'all']]),
      '① TOWER_STAGES：Lv 6/9/12/14/15・束 1/2/3/5/6・住人 1/3/7/14/全員', JSON.stringify(st.map(x => x.lv)));
    await pg.context().close();
  }

  // ===== ② 3本柱の値 =====
  {
    const pg = await boot('1', town(12, 3));
    await doneN(pg, 5);
    await openPanel(pg);
    ok(await pg.locator('#towerPanel').isVisible(), '② 時計塔のボタンでパネルが開く');
    const t = await T(pg), P = t.panel, st = await Q(pg, 'state');
    const real = await pg.evaluate(() => { const C = window.__clockseed; return { lv: C.mapInfo().level, bundles: Object.values(JSON.parse(localStorage.getItem('clockseed.save')).museum.bundles || {}).filter(Boolean).length }; });   // 受け取った束（state.museum.bundles）
    const doneReal = st.quests.order.filter(r => st.quests.res[r].ep >= 3).length, total = st.quests.order.length;
    const bar = k => P.bars.find(x => x.key === k);
    ok(bar('lv').cur === real.lv && bar('lv').goal === 15, '② 町の発展：Lv' + bar('lv').cur + ' / ' + bar('lv').goal + '（実際の町Lv ' + real.lv + '）');
    ok(bar('bundles').cur === real.bundles && real.bundles === 3 && bar('bundles').goal === 6, '② 博物館：' + bar('bundles').cur + ' / 6 束（受け取った束 ' + real.bundles + '）');
    ok(bar('residents').cur === doneReal && doneReal === 5 && bar('residents').goal === total && total > 5, '② 住人の幸せ：' + bar('residents').cur + ' / ' + bar('residents').goal + ' 人（3話目まで ' + doneReal + '・町にいる住人 ' + total + '）');
    const txt = await panelText(pg);
    ok(txt.includes('Lv' + real.lv + ' / 15') && txt.includes('3 / 6 バンドル') && txt.includes('5 / ' + total + ' 人') && txt.includes('町の発展') && txt.includes('博物館') && txt.includes('住人の幸せ'), '② パネルの文字も同じ値', txt.slice(0, 160));
    ok(txt.includes('まだ修復していません') && txt.includes('つぎの段階「文字盤」：Lv6・バンドル1つ・1人') && txt.includes('そろいました'), '② 段階0：見出しと、つぎの段階（文字盤）の3条件');
    await pg.locator('#towerClose').click();
    await pg.context().close();
  }

  // ===== ③ 条件が足りないと押せない ／ ⑦ バッジ =====
  {
    const pg = await boot('1', town(5, 0));
    ok(await pg.locator('#towerHud').isVisible() && (await pg.locator('#towerHudNum').innerText()) === '0/5', '③ 町Lv5（住人あり）：時計塔のボタンが出る（0/5）');
    ok(!(await pg.locator('#towerHudBadge').isVisible()), '⑦ 修復できない間は「！」が出ない');
    await openPanel(pg);
    const txt = await panelText(pg);
    ok(await pg.locator('#twRepair').isDisabled() && txt.includes('あと Lv1・バンドル1つ・1人'), '③ 足りない項目だけ「あと Lv1・バンドル1つ・1人」・［修復する］は押せない', txt.match(/あと[^）]*/) && txt.match(/あと[^修]*/)[0]);
    await pg.locator('#twRepair').click({ force: true }); await pg.waitForTimeout(150);
    ok((await save(pg)).quests.tower === 0 && (await Q(pg, 'towerRepair')) === false && (await T(pg)).tower === 0, '③ 押しても（直接呼んでも）tower は 0 のまま');
    await pg.locator('#towerClose').click();
    await pg.context().close();
  }
  {   // 1項目だけ足りない（町Lv6・束1・住人0）：不足分は住人だけ
    const pg = await boot('1', town(6, 1));
    await openPanel(pg);
    const txt = await panelText(pg);
    ok(await pg.locator('#twRepair').isDisabled() && /あと 1人/.test(txt) && !/あと Lv/.test(txt) && !/バンドル/.test(txt.split('あと')[1] || ''), '③ 足りている項目は出さない（「あと 1人」だけ）', (txt.match(/あと[^修「]*/) || [''])[0]);
    await pg.locator('#towerClose').click();
    // ⑦ 1人終えると「！」
    await doneN(pg, 1); await pg.waitForTimeout(200);
    ok(await pg.locator('#towerHudBadge').isVisible(), '⑦ 3条件がそろうとボタンに「！」が出る');
    await openPanel(pg);
    ok(!(await pg.locator('#twRepair').isDisabled()), '④ ［修復する］が押せるようになる');
    await pg.screenshot({ path: O + '152_tower_panel_ready.png' });
    await pg.locator('#twRepair').click(); await pg.waitForTimeout(300);
    const s = await save(pg);
    ok(s.quests.tower === 1 && (await T(pg)).tower === 1 && (await pg.locator('#towerHudNum').innerText()) === '1/5', '④ 押すと tower がちょうど1増える（すぐ保存・ボタンは 1/5）', s.quests.tower);
    ok(await pg.locator('#twRepair').isDisabled() && (await panelText(pg)).includes('段階 1/5「文字盤」'), '④ 次の段階（振り子）の条件はないので、また押せない');
    for (let i = 0; i < 3; i++) await pg.locator('#twRepair').click({ force: true });
    await pg.waitForTimeout(150);
    ok((await save(pg)).quests.tower === 1, '④ 続けて押しても増えない（1 のまま）');
    await pg.locator('#towerClose').click(); await pg.waitForTimeout(150);
    ok(!(await pg.locator('#towerHudBadge').isVisible()), '⑦ 修復すると「！」は消える');
    const sGold = s.gold, sStore = JSON.stringify(s.storage);
    await reload(pg);
    const s2 = await save(pg);
    ok(s2.quests.tower === 1 && (await T(pg)).tower === 1 && (await pg.locator('#towerHudNum').innerText()) === '1/5', '④ 再読み込みしても tower 1 のまま');
    ok(s2.gold === sGold && JSON.stringify(s2.storage) === sStore, '④ 修復はゴールド・品物を使わない');
    await pg.context().close();
  }

  // ===== ⑤ 段階0〜4の見た目 ／ ④ 段階4まで続けて修復 =====
  {
    const pg = await boot('1', town(15, 5));
    await doneN(pg, 14);
    const sig = []; for (let k = 0; k <= 4; k++) sig.push(await Q(pg, 'towerPicSig', k));
    ok(new Set(sig).size === 5, '⑤ パネルの塔の絵：段階0〜4の指紋がすべて違う', sig.join(','));
    // 町の画面：塔のまわりの画素（世界のキャンバスから読む）。同じ段階で2回読んだ揺らぎより、段階ごとの違いが大きいこと
    await H(pg, 'camSet', (await H(pg, 'towerPos')).x, (await H(pg, 'towerPos')).y, 3); await pg.waitForTimeout(300);
    const grab = () => pg.evaluate(() => { const C = window.__clockseed, cv = document.getElementById('world'), r = cv.getBoundingClientRect(), p = C.towerCenter(), sx = cv.width / r.width;
      const x = Math.round((p.x - r.x - 60) * sx), y = Math.round((p.y - r.y - 260) * sx), w = Math.round(120 * sx), h = Math.round(330 * sx);   // Ver. 1.67：塔の絵が縦横2倍になったので、文字盤まで入るように上へ広げる   // Ver. 1.60：新しい塔の文字盤は根元から約17ドット上（窓を上へ広げた）
      return Array.from(cv.getContext('2d').getImageData(x, y, w, h).data); });
    const diff = (a, c) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - c[i]) + Math.abs(a[i + 1] - c[i + 1]) + Math.abs(a[i + 2] - c[i + 2]) > 40) n++; return n; };
    const px = [await grab()]; await pg.waitForTimeout(250); const noise = diff(px[0], await grab());
    const shots = [];
    for (let k = 1; k <= 4; k++) {
      ok((await T(pg)).panel.canRepair === true, '④ 段階' + (k - 1) + '：次の段階「' + ['文字盤', '振り子', '歯車', '針'][k - 1] + '」の条件がそろっていて押せる');
      await Q(pg, 'towerRepair'); await pg.waitForTimeout(2700);   // 修復の光（2.4秒）が消えてから読む
      px.push(await grab()); shots.push(k);
      if (k === 4) await pg.screenshot({ path: O + '153_tower_stage4_world.png' });
    }
    const d = []; for (let k = 1; k <= 4; k++) d.push(diff(px[k - 1], px[k]));
    ok(d.every(v => v > Math.max(20, noise * 3)), '⑤ 町の画面の塔：段階0→1→2→3→4 で画素が変わる（変わった画素 ' + d.join('・') + '／同じ段階の揺らぎ ' + noise + '）');
    ok((await save(pg)).quests.tower === 4, '④ 段階4まで修復できた');
    await openPanel(pg);
    const txt = await panelText(pg);
    ok(await pg.locator('#twCeremony').isDisabled() && (await pg.locator('#twCeremony').innerText()).includes('式典を開く') && txt.includes('あとは鐘だけ') && txt.includes('段階 4/5「針」'), '⑤ 段階4：「あとは鐘だけ」・［式典を開く］は条件（6束）がそろうまで押せない（Ver. 1.56 で「つぎは式典（近日）」から変更）');
    await pg.screenshot({ path: O + '154_tower_panel_stage4.png' });
    ok((await Q(pg, 'towerRepair')) === false && (await save(pg)).quests.tower === 4, '④ 段階5 は［修復する］では上がらない（式典で上がる・tower は 4 のまま）');
    await pg.locator('#towerClose').click();
    // パネルの絵の一覧（段階0〜4）
    await pg.evaluate(() => { const W = document.createElement('div'); W.id = 'twSheet'; W.style.cssText = 'position:fixed;left:0;top:0;z-index:999;background:#cfe8ff;padding:8px;display:flex;gap:10px';
      for (let k = 0; k <= 4; k++) { const im = new Image(); im.src = window.__clockseed.quests.towerPicURL(k, 4); im.style.imageRendering = 'pixelated'; W.appendChild(im); } document.body.appendChild(W); });
    await pg.waitForTimeout(200); await pg.screenshot({ path: O + '155_tower_stages_0to4.png', clip: { x: 0, y: 0, width: 680, height: 470 } });
    await pg.context().close();
  }

  // ===== ⑥ 世界の位置・大きさ =====
  for (const [w, h] of [[768, 1024], [1024, 768], [1366, 1024], [1920, 1080]]) {
    const R = {};
    for (const [lv, nb, nd] of [[1, 0, 0], [5, 0, 0], [12, 3, 7]]) {
      const pg = await boot('1', town(lv, nb), { width: w, height: h });
      if (nd) await doneN(pg, nd);
      await pg.waitForTimeout(250);
      R[lv] = await pg.evaluate(() => { const r = document.getElementById('world').getBoundingClientRect(), bd = document.getElementById('topBand').getBoundingClientRect(), t = document.getElementById('towerHud'), tb = t.getBoundingClientRect();
        return { y: Math.round(r.y), h: Math.round(r.height), band: Math.round(bd.height), t: t.style.display !== 'none', badge: document.getElementById('towerHudBadge').style.display !== 'none', inBand: tb.bottom <= bd.bottom + 1 && tb.right <= innerWidth + 1 && tb.width > 0 }; });
      await pg.context().close();
    }
    ok(!R[1].t && R[5].t && R[12].t && R[12].badge && R[5].inBand && R[12].inBand && [5, 12].every(l => R[l].y === R[1].y && R[l].h === R[1].h && R[l].band === R[1].band),
      '⑥ [' + w + '×' + h + '] ボタンのない町Lv1 と、ボタンのある町Lv5・ボタン＋「！」の町Lv12 で、世界の y・高さ・上の帯の高さが同じ（Lv1 y' + R[1].y + ' h' + R[1].h + '／Lv5 y' + R[5].y + ' h' + R[5].h + '／Lv12 y' + R[12].y + ' h' + R[12].h + '・帯 ' + R[1].band + '）');
  }

  // ===== ⑧ チュートリアル中・見学モード =====
  {
    const pg = await boot('1', town(12, 3, s => { s.tutorial.done = false; s.tutorial.step = 3; }));
    ok(!(await pg.locator('#towerHud').isVisible()), '⑧ チュートリアル中は時計塔のボタンが出ない');
    await pg.evaluate(() => document.getElementById('towerHud').click()); await pg.waitForTimeout(150);
    ok(!(await pg.locator('#towerPanel').isVisible()) && (await Q(pg, 'towerRepair')) === false, '⑧ チュートリアル中はパネルを開けず、修復もできない');
    await pg.context().close();
  }
  {
    const pg = await boot('1', town(16, 3));   // Ver. 1.52：交換掲示板（見学）は Lv16 から
    await doneN(pg, 7);
    ok(await pg.locator('#towerHud').isVisible(), '⑧ 自分の町では時計塔のボタンが出る');
    await openPanel(pg); await pg.locator('#towerClose').click();
    await UI164(pg,'tradeHud').then(()=>pg.locator('#tradeHud').click()); await pg.waitForTimeout(150);
    await pg.locator('#townIssue').click(); await pg.waitForTimeout(100);
    const code = await pg.locator('#townCode').inputValue();
    await pg.locator('#visitInput').fill(code); await pg.locator('#visitGo').click(); await pg.waitForTimeout(400);
    ok(await pg.locator('#visitBar').isVisible() && !(await pg.locator('#towerHud').isVisible()) && !(await pg.locator('#towerPanel').isVisible()), '⑧ 見学中は時計塔のボタンもパネルも出ない');
    await pg.evaluate(() => document.getElementById('towerHud').click()); await pg.waitForTimeout(150);
    ok(!(await pg.locator('#towerPanel').isVisible()) && (await Q(pg, 'towerRepair')) === false, '⑧ 見学中はパネルを開けず、修復もできない');
    await pg.locator('#visitEnd').click(); await pg.waitForTimeout(300);
    ok(await pg.locator('#towerHud').isVisible() && (await save(pg)).quests.tower === 0, '⑧ 見学を終えると元どおり（tower は 0 のまま）');
    await pg.context().close();
  }

  ok(errs.length === 0, '⑧ JS エラー 0件', errs.slice(0, 3));
  console.log(fail ? '=> 不合格 ' + fail + '件' : '=> 全て合格');
  await b.close(); process.exit(fail ? 1 : 0);
})();
