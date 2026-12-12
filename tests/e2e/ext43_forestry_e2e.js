// 拡張43「橋＋川ロック＋林業＋縦川＋建設予定地の廃止」の通しテスト
//  ① Ver. 1.42／セーブv24／データ（製材所・木材・木工品・炭・丸太・博物館95）
//  ② 縦向きの川（seedで縦/横・釣り場は西岸・家は川と重ならない）
//  ③ 橋と川ロック（対岸はロック→橋で開く／撤去ガード／石橋はLv6・Ver. 1.47 で旧来の町も新しい地形なので橋モード可）
//  ④ 建設予定地の廃止（未建設の施設はタップで開かない）＋建設パネルから建てられる
//  ⑤ チュートリアル手順7（「建設から建ててみよう」→パネルで製粉所→手順8へ）
//  ⑥ 林業（植樹→成長→伐採→丸太／自然木の伐採／苗木の在庫／Ver. 1.48：切った木はその場で消え、二度切れない）
//  ⑦ 製材所（丸太→木材・木工品）とかまど（炭）
//  ⑧ 柵は木材で買う／施設の建設費に木材
//  ⑨ JS エラー 0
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
  const B = (pg, m, ...a) => pg.evaluate(([m, a]) => window.__clockseed.bridge[m](...a), [m, a]);
  const F = (pg, m, ...a) => pg.evaluate(([m, a]) => window.__clockseed.forest[m](...a), [m, a]);
  const R = (pg, m, ...a) => pg.evaluate(([m, a]) => window.__clockseed.reloc[m](...a), [m, a]);
  const rich = (exp, extra) => s => { s.tutorial.done = true; s.tutorial.step = 10; s.gold = 99999; s.townExp = exp; if (extra) extra(s); };

  // ===== ① バージョンとデータ =====
  {
    const pg = await boot('4', rich(1550));
    ok(await pg.locator('.tver').innerText() === 'Ver. 1.64', '① タイトルは Ver. 1.44');
    const s = await save(pg);
    ok(s.saveVersion === 26 && Array.isArray(s.bridges) && Array.isArray(s.trees) && Array.isArray(s.cutTrees), '① セーブv25（bridges・trees・cutTrees）', s.saveVersion);
    const C = await pg.evaluate(() => window.__clockseed.constants());
    ok(C.BUILDINGS.sawmill && C.BUILDINGS.sawmill.unlockLv === 3 && C.BUILDINGS.sawmill.cost === 400, '① 製材所は町Lv3・400G');
    ok(Object.keys(C.RECIPES).filter(k => !C.RECIPES[k].home).length === 50, '① レシピは50品（Ver. 1.50 の家庭のレシピは数えない）', Object.keys(C.RECIPES).length);
    ok(C.RECIPES.wood.building === 'sawmill' && C.RECIPES.wood.inputs.log === 1 && C.RECIPES.wood.product.qty === 2, '① 木材：製材所・丸太1→×2');
    ok(C.RECIPES.charcoal.building === 'furnace' && C.RECIPES.charcoal.unlockLv === 6 && C.RECIPES.charcoal.inputs.wood === 2, '① 炭：かまど・Lv6・木材2');
    ok(C.ITEMS.log && C.ITEMS.log.unlockLv === 2, '① 丸太は素材（Lv2）');
    ok(C.BUILDINGS.museum.wood === 5 && C.BUILDINGS.orchard.wood === 8, '① 施設の木材費（博物館5・果樹園8）');
    const mi = await pg.evaluate(() => window.__clockseed.museumInfo());
    ok(mi.total === 95 && mi.cats.join() === '27,50,7,11', '① 博物館カタログは95品目', JSON.stringify(mi.cats));
    await pg.context().close();
  }

  // ===== ② 縦向きの川 =====
  {
    const pg = await boot('4', rich(1550));
    const t = await pg.evaluate(() => { const T = window.__clockseed.terrain(), c10 = T.riverColAt(10), c12 = T.riverColAt(12); return { orient: T.orient, col10: c10, r1: T.isRiver(c10, 10), r2: T.isRiver(c12 + 1, 12), r3: T.isRiver(20, 10), fishWant: [0, 8, 16].map(y => T.riverColAt(y) * 16 - 8), far: T.farSide(35, 10), near: T.farSide(10, 10), fishAnch: T.fishAnch }; });
    ok(t.orient === 'v', '② seed 4 は縦向きの川', t.orient);
    ok(t.col10 >= 27 && t.col10 <= 29 && t.r1 && t.r2 && !t.r3, '② 川は2マス幅・畑の帯（y4〜19）では列28±1（Ver1.44）', t.col10);
    ok(t.far && !t.near, '② 対岸は東側');
    ok(t.fishAnch.length === 3 && t.fishAnch.every((a, i) => a.cx === t.fishWant[i]), '② 釣り場は西岸（川に追従）', JSON.stringify(t.fishAnch));
    const overlap2 = await pg.evaluate(() => { const T = window.__clockseed.terrain(); return window.__clockseed.reloc.houses().some(h => { for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) if (T.isRiver(h.tx + dx, h.ty + dy)) return true; return false; }); });
    ok(!overlap2, '② 家は川と重ならない');
    await pg.context().close();
    const pg2 = await boot('2');
    const t2 = await pg2.evaluate(() => { const T = window.__clockseed.terrain(); return { orient: T.orient, row14: T.riverRowAt(14), r: T.isRiver(14, T.riverRowAt(14)) && T.isRiver(14, T.riverRowAt(14) + 1) }; });   // Ver. 1.47：行は±1 動くので、その行の2マスが川かを見る
    ok(t2.orient === 'h' && t2.row14 >= 20 && t2.row14 <= 22 && t2.r, '② seed 2 は横向きの川（畑の帯は行21±1）', t2.row14);
    await pg2.context().close();
  }

  // ===== ③ 橋と川ロック =====
  {
    const pg = await boot('4', rich(1550, s => { s.storage.stone = 10; s.storage.wood = 10; }));
    const c10 = await pg.evaluate(() => window.__clockseed.terrain().riverColAt(10)), c14 = await pg.evaluate(() => window.__clockseed.terrain().riverColAt(14));   // Ver1.44：川の列は seed で±1動く
    ok(await B(pg, 'locked', 31, 10) === true && await B(pg, 'connected', 31, 10) === false, '③ 橋がないと対岸はロック');
    ok(await B(pg, 'connected', 10, 10) === true, '③ 広場側はつながっている');
    const trees = await F(pg, 'natureTrees');
    const why = await R(pg, 'why', 'tree', trees[0].id, 31, 10);
    ok(typeof why === 'string' && why.includes('橋'), '③ 対岸への配置は「橋」の理由で断られる', why);
    ok(await B(pg, 'set', true) === true, '③ 橋モードに入れる');
    await B(pg, 'setMat', 's');
    ok(await B(pg, 'act', c10, 10) === 'built' && await B(pg, 'act', c10 + 1, 10) === 'built', '③ 石橋を架ける（川の2列）');
    let s = await save(pg);
    ok(s.storage.stone === 8 && s.bridges.length === 2, '③ 石×2を消費・橋2マス', s.storage.stone, s.bridges.length);
    ok(await B(pg, 'locked', 31, 10) === false && await B(pg, 'connected', 31, 10) === true, '③ 橋で対岸が開く');
    ok(await B(pg, 'act', c10, 10) === 'refused', '③ 橋が1か所だけの間は取り除けない');
    await B(pg, 'resetStroke');
    ok(await B(pg, 'act', c14, 14) === 'built' && await B(pg, 'act', c14 + 1, 14) === 'built', '③ 2か所目の橋');
    await B(pg, 'resetStroke');
    ok(await B(pg, 'act', c10, 10) === 'removed' && await B(pg, 'act', c10 + 1, 10) === 'removed', '③ 2か所あれば1か所目を取り除ける');
    ok(await B(pg, 'connected', 31, 10) === true, '③ 残った橋で対岸はつながったまま');
    await B(pg, 'resetStroke');
    ok(await B(pg, 'act', c14, 14) === 'refused', '③ また1か所になると取り除けない');
    await pg.context().close();

    const pg5 = await boot('4', rich(870, s => { s.storage.stone = 10; s.storage.wood = 10; }));   // 町Lv5
    await B(pg5, 'set', true); await B(pg5, 'setMat', 's');
    ok(await B(pg5, 'act', c10, 10) === 'refused', '③ 石橋は町Lv6が必要');
    await B(pg5, 'setMat', 'w');
    ok(await B(pg5, 'act', c10, 10) === 'built', '③ 木の橋は町Lv5で架けられる');
    const s5 = await save(pg5);
    ok(s5.storage.wood === 9, '③ 木×1を消費', s5.storage.wood);
    await pg5.context().close();

    const pgL = await boot(null, s => { s.saveVersion = 22; delete s.seed; delete s.terrainV; s.tutorial.done = true; s.townExp = 1550; });
    const tL = await pgL.evaluate(() => window.__clockseed.terrain());
    ok(tL.terrainV === 3 && tL.seed === 20261127, '③ 旧セーブは seed 20261127 の新しい地形で作り直す（Ver. 1.47：terrainV=3）', tL.terrainV, tL.orient);
    ok(await B(pgL, 'set', true) === true, '③ 作り直した旧来の町でも橋モードが使える（Ver. 1.47：川ロックは全部の町で同じ）'); await B(pgL, 'set', false);
    await pgL.context().close();
  }

  // ===== ④ 建設予定地の廃止 =====
  {
    const pg = await boot('2', rich(180));
    for (let i = 0; i < 6 && await pg.locator('#zoomOut').isEnabled(); i++) { await pg.locator('#zoomOut').click(); await pg.waitForTimeout(60); }
    await pg.waitForTimeout(400);
    const c = await pg.evaluate(() => window.__clockseed.facCenter('bakery'));
    await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(350);
    ok(!(await pg.locator('#facPanel').isVisible()), '④ 未建設の施設はタップで開かない（建設予定地の廃止）');
    await pg.evaluate(() => document.querySelector('#buildHud').click()); await pg.waitForTimeout(300);
    ok(await pg.locator('#buildPanel').isVisible(), '④ 建設パネルが開く');
    await pg.evaluate(() => document.querySelector('#brow_bakery button').click()); await pg.waitForTimeout(300);
    await pg.evaluate(() => { const H = window.__clockseed, home = H.reloc.home().bakery; H.reloc.place(home.tx, home.ty); });
    await pg.waitForTimeout(300);
    const s = await save(pg);
    ok(!!s.buildings.bakery && s.gold === 99999 - 300, '④ 建設パネルからパン屋を建てられる（−300G）', s.gold);
    await pg.context().close();
  }

  // ===== ⑤ チュートリアル手順7 =====
  {
    const pg = await boot(null, s => { s.tutorial.step = 7; s.tutorial.done = false; s.gold = 5000; s.townExp = 40; });
    let tut = await pg.evaluate(() => window.__clockseed.tutorial());
    ok(tut.step === 7 && tut.text.includes('建設') && ['#editHud', '#buildHud'].includes(tut.dom), '⑤ 手順7の案内は「建設から建ててみよう」', tut.text, tut.dom);
    await pg.evaluate(() => document.querySelector('#buildHud').click()); await pg.waitForTimeout(400);
    ok(await pg.locator('#buildPanel').isVisible(), '⑤ チュートリアル中でも建設パネルが開く');
    tut = await pg.evaluate(() => window.__clockseed.tutorial());
    ok(tut.text.includes('場所を選ぶ') && tut.dom === '#brow_mill', '⑤ パネルを開くと製粉所の行が案内される', tut.text, tut.dom);
    await pg.evaluate(() => document.querySelector('#brow_mill button').click()); await pg.waitForTimeout(300);
    ok(await R(pg, 'mode'), '⑤ 「場所を選ぶ」で配置モードに入る（Ver. 1.45：チュートリアルでも場所を選ぶ）');
    await pg.evaluate(() => { const H = window.__clockseed, home = H.reloc.home().mill; H.reloc.place(home.tx, home.ty); }); await pg.waitForTimeout(900);   // 建設が始まって手順が進むまで待つ
    let s = await save(pg);
    ok(!!s.buildings.mill, '⑤ 製粉所の建設が始まる');
    s.buildings.mill.builtAt = 1; s.buildings.mill.startedAt = 0;
    await pg.evaluate(v => { localStorage.setItem('clockseed.save', JSON.stringify(v)); }, s);
    await pg.goto(URL); await pg.waitForTimeout(900);
    tut = await pg.evaluate(() => window.__clockseed.tutorial());
    ok(tut.step === 8, '⑤ 製粉所が建つと手順8へ', tut.step);
    await pg.context().close();
  }

  // ===== ⑥ 林業 =====
  let plantAt = null;
  {
    const pg = await boot('2', rich(180));
    plantAt = await pg.evaluate(() => {
      const F = window.__clockseed.forest;
      for (const [tx, ty] of [[6, 0], [8, 0], [10, 0], [12, 0], [6, 2], [14, 2], [4, 4], [16, 4], [18, 0], [20, 2]]) {
        if (F.plant('toak', tx, ty) === 'planted') return [tx, ty];
      }
      return null;
    });
    ok(!!plantAt, '⑥ 植樹できる', JSON.stringify(plantAt));
    let s = await save(pg);
    ok(s.gold === 99999 - 150 && s.trees.length === 1, '⑥ 苗木150G・木が1本記録される', s.gold);
    const tid = s.trees[0].id;
    ok(await F(pg, 'stage', tid) === 0, '⑥ 植えた直後は苗（段階0）');
    s.trees[0].at = Date.now() - 4 * 86400000;
    await pg.evaluate(v => { localStorage.setItem('clockseed.save', JSON.stringify(v)); }, s);
    await pg.goto(URL); await pg.waitForTimeout(650);
    ok(await F(pg, 'stage', tid) === 2, '⑥ 3日ぶん育つと成木（段階2）');
    const st = await F(pg, 'treeStatics');
    const mine = st.find(o => o.planted && o.planted.id === tid);
    ok(!!mine, '⑥ 植えた木が町の木として出ている');
    ok(await F(pg, 'cut', { t: 'tree', o: mine }) === true, '⑥ 伐採できる');
    s = await save(pg);
    ok((s.storage.log || 0) === 3 && s.trees.length === 0, '⑥ 丸太×3が手に入り、木は消える', s.storage.log);
    // Ver. 1.48：切った木はその場で画面から消え、二度目の伐採はできない
    ok(!(await F(pg, 'treeStatics')).some(o => o.planted && o.planted.id === tid), '⑥ 植えた木は再読込なしで画面から消える');
    ok(await F(pg, 'cut', { t: 'tree', o: mine }) === false && ((await save(pg)).storage.log || 0) === 3, '⑥ 切った植えた木はもう一度は切れない（丸太は増えない）');
    // 自然木の伐採
    const nat = await F(pg, 'natureTrees');
    const n0 = nat[0], want = n0.kind === 'pine' ? 2 : 3;
    ok(await F(pg, 'cut', { t: 'tree', o: n0 }) === true, '⑥ 自然木も伐採できる');
    s = await save(pg);
    ok((s.storage.log || 0) === 3 + want && (s.cutTrees || []).includes(n0.id), '⑥ 自然木の丸太と更地化の記録', s.storage.log);
    ok(!(await F(pg, 'treeStatics')).some(o => o.id === n0.id) && !(await F(pg, 'natureTrees')).some(o => o.id === n0.id), '⑥ 切った自然木は再読込なしで画面から消える');
    ok(await F(pg, 'cut', { t: 'tree', o: n0 }) === false, '⑥ 同じ自然木はもう一度は切れない');
    s = await save(pg);
    ok((s.storage.log || 0) === 3 + want && s.cutTrees.filter(i => i === n0.id).length === 1, '⑥ 二度目で丸太は増えず、記録も1件のまま', s.storage.log);
    await pg.goto(URL); await pg.waitForTimeout(650);
    const st2 = await F(pg, 'treeStatics');
    ok(!st2.some(o => o.id === n0.id), '⑥ 切った自然木は再読込でも出てこない');
    // 苗木の在庫で植える
    s = await save(pg); s.sapStock = { tquick: 1 }; const g0 = s.gold;
    await pg.evaluate(v => { localStorage.setItem('clockseed.save', JSON.stringify(v)); }, s);
    await pg.goto(URL); await pg.waitForTimeout(650);
    const at2 = await pg.evaluate(() => { const F = window.__clockseed.forest; for (const [tx, ty] of [[6, 0], [8, 0], [10, 0], [12, 0], [6, 2], [14, 2]]) { if (F.plant('tquick', tx, ty) === 'planted') return [tx, ty]; } return null; });
    s = await save(pg);
    ok(!!at2 && s.gold === g0 && (s.sapStock.tquick || 0) === 0, '⑥ 苗木の在庫があればゴールドは減らない', s.gold, g0);
    await pg.context().close();
  }

  // ===== ⑦ 製材所と炭 =====
  {
    const pg = await boot('2', rich(1550, s => {
      s.buildings.sawmill = { startedAt: 1000, builtAt: 1000, jobs: [], lv: 1 };
      s.buildings.furnace = { startedAt: 1000, builtAt: 1000, jobs: [], lv: 1 };
      s.storage.log = 3; s.storage.wood = 2;
    }));
    const openFac = async k => { for (let i = 0; i < 6 && await pg.locator('#zoomOut').isEnabled(); i++) { await pg.locator('#zoomOut').click(); await pg.waitForTimeout(60); } await pg.waitForTimeout(400); const c = await pg.evaluate(kk => window.__clockseed.facCenter(kk), k); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(350); };
    const ffJob = async (fac, rk) => { const s = await save(pg); const j = (s.buildings[fac].jobs || []).find(j => j.recipe === rk); if (j) { j.readyAt = 1; j.startedAt = 0; } await pg.evaluate(v => { localStorage.setItem('clockseed.save', JSON.stringify(v)); }, s); await pg.goto(URL); await pg.waitForTimeout(700); };
    await openFac('sawmill');
    ok(await pg.locator('#facJob_wood').isVisible() && await pg.locator('#facJob_woodsign').isVisible(), '⑦ 製材所に木材と木工品のボタンがある');
    await pg.evaluate(() => document.querySelector('#facJob_wood').click()); await pg.waitForTimeout(250);
    await ffJob('sawmill', 'wood');
    await openFac('sawmill');
    await pg.evaluate(() => document.querySelector('#facCollect_0').click()); await pg.waitForTimeout(250);
    let s = await save(pg);
    ok((s.storage.wood || 0) === 4 && (s.storage.log || 0) === 2, '⑦ 丸太1→木材×2', s.storage.wood, s.storage.log);
    await pg.evaluate(() => document.querySelector('#facJob_woodsign').click()); await pg.waitForTimeout(250);
    await ffJob('sawmill', 'woodsign');
    await openFac('sawmill');
    await pg.evaluate(() => document.querySelector('#facCollect_0').click()); await pg.waitForTimeout(250);
    s = await save(pg);
    ok((s.storage.woodsign || 0) === 1 && (s.storage.wood || 0) === 2, '⑦ 木の看板（木材×2）', s.storage.woodsign, s.storage.wood);
    await pg.evaluate(() => document.querySelector('#facClose').click()); await pg.waitForTimeout(200);
    await openFac('furnace');
    ok(await pg.locator('#facJob_charcoal').isVisible(), '⑦ かまどに炭のボタンがある（Lv6）');
    await pg.evaluate(() => document.querySelector('#facJob_charcoal').click()); await pg.waitForTimeout(250);
    await ffJob('furnace', 'charcoal');
    await openFac('furnace');
    await pg.evaluate(() => document.querySelector('#facCollect_0').click()); await pg.waitForTimeout(250);
    s = await save(pg);
    ok((s.storage.charcoal || 0) === 1 && (s.storage.wood || 0) === 0, '⑦ 炭（木材×2→炭×1）', s.storage.charcoal, s.storage.wood);
    await pg.context().close();
  }

  // ===== ⑧ 柵は木材／施設の木材費 =====
  {
    const pg = await boot('2', rich(180, s => { s.storage.wood = 1; s.gold = 1000; }));
    const spot = await pg.evaluate(() => {
      const R = window.__clockseed.reloc;
      for (let x = 4; x <= 20; x++) for (let y = 0; y <= 6; y++) if (!R.fenceWhy(x, y)) return [x, y];
      return null;
    });
    ok(!!spot, '⑧ 柵を置ける場所がある');
    await pg.evaluate(() => window.__clockseed.fmode.set(true));
    const r1 = await pg.evaluate(([x, y]) => window.__clockseed.fmode.act(x, y), spot);
    let s = await save(pg);
    ok((s.storage.wood || 0) === 0 && s.gold === 1000 && await R(pg, 'fenceAt', spot[0], spot[1]), '⑧ 柵は木材×1で買う（ゴールドは減らない）', r1, s.storage.wood, s.gold);
    const spot2 = await pg.evaluate(() => { const R = window.__clockseed.reloc; for (let x = 4; x <= 20; x++) for (let y = 0; y <= 6; y++) if (!R.fenceWhy(x, y)) return [x, y]; return null; });
    await pg.evaluate(([x, y]) => window.__clockseed.fmode.act(x, y), spot2);
    const flog = await R(pg, 'fenceLog');
    ok(flog.length && flog[flog.length - 1].why === 'wood', '⑧ 木材が尽きると柵は置けない');
    await pg.context().close();

    const pg6 = await boot('2', rich(1550, s => { s.storage.wood = 0; }));
    await pg6.evaluate(() => { const H = window.__clockseed, home = H.reloc.home().museum; H.reloc.enterBuild('museum'); H.reloc.place(home.tx, home.ty); });
    await pg6.waitForTimeout(300);
    let s6 = await save(pg6);
    ok(!s6.buildings.museum && s6.gold === 99999, '⑧ 木材が足りないと博物館は建てられない');
    s6.storage.wood = 5;
    await pg6.evaluate(v => { localStorage.setItem('clockseed.save', JSON.stringify(v)); }, s6);
    await pg6.goto(URL); await pg6.waitForTimeout(650);
    await pg6.evaluate(() => { const H = window.__clockseed, home = H.reloc.home().museum; H.reloc.enterBuild('museum'); H.reloc.place(home.tx, home.ty); });
    await pg6.waitForTimeout(300);
    s6 = await save(pg6);
    ok(!!s6.buildings.museum && (s6.storage.wood || 0) === 0 && s6.gold === 99999 - 2000, '⑧ 木材×5と2000Gで博物館が建つ', s6.gold, s6.storage.wood);
    await pg6.context().close();
  }

  ok(errs.length === 0, '⑨ JS エラー 0', errs.slice(0, 3).join(' | '));
  console.log(fail === 0 ? '=== ALL PASS ===' : '=== ' + fail + ' FAIL ===');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('ERR', e.message); process.exit(2); });
