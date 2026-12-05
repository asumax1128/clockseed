// 拡張6「畑の引越し」の通しテスト
//  ① 引越しモードの案内に畑が出る／費用は1区画10G
//  ② 空の畑はタップで持ち上がる。やめればお金も位置もそのまま
//  ③ 持ち上げて空き地に置く：10G払い、位置が保存され、再読み込みでも残る（セーブ version 24）
//  ④ 作物が育っている畑・収穫できる畑は持ち上がらない（理由を伝える）
//  ⑤ 置けない場所：ほかの畑・川・広場・道。お金が足りないと置けない（持ち上げたまま）
//  ⑥ 川沿いは位置で決まる：川のそばへ動かすと育成10%短縮が付き、川沿いの畑を離すと外れる。元の配置の川沿いは今までどおり
//  ⑦ 動かした先で植える・収穫できる。本町から新区画へも動かせる
//  ⑧ v19 のセーブ（plotPos なし）は今までどおりの位置で読み込める
//  ⑨ JS エラー 0
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const URLQ = 'file:///home/user/clockseed/index.html?debug=1&intro=0', O = '/home/user/clockseed/screenshots/';
  const log = (...a) => console.log(...a); let fail = 0; const ok = (c, msg, ...x) => { log((c ? '合格 ' : '不合格 ') + msg, ...x); if (!c) fail++; };
  const errs = [];
  async function boot(save, { vp = { width: 1180, height: 820 }, clock = false } = {}) {
    const ctx = await b.newContext({ viewport: vp }); if (clock) await ctx.clock.install();
    if (save) await ctx.addInitScript(s => { if (!sessionStorage.getItem('__booted')) { sessionStorage.setItem('__booted', '1'); localStorage.clear(); localStorage.setItem('clockseed.save', s); } }, JSON.stringify(save));
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(URLQ); await pg.waitForTimeout(650); return pg;
  }
  const reloadPg = async pg => { const raw = await pg.evaluate(() => localStorage.getItem('clockseed.save')); await pg.context().addInitScript(r => { try { localStorage.setItem('clockseed.save', r); } catch (e) {} }, raw); await pg.reload(); await pg.waitForTimeout(700); };
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const R = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed.reloc[f](...a), [f, a]);
  const st = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const clone = x => JSON.parse(JSON.stringify(x));
  const BKEYS = ['mill', 'kitchen', 'bakery', 'ranch', 'dairy', 'jam', 'restaurant', 'cake'];
  let pg0 = await boot(null); const FRESH = await st(pg0); FRESH.seed = 2; const C = await H(pg0, 'constants'); await pg0.context().close();   // 拡張43：地形は seed 2（横向きの川）で固定する
  const LV8 = 2800, LV9 = 4000;
  function base(exp, o = {}) { const s = clone(FRESH), T = Date.now(); delete s.plotBuilt; delete s.plotWip;   /* 拡張28：種は旧セーブ扱い（移行で上限まで作ってある） */ s.tutorial.done = true; s.tutorial.step = 10; s.townExp = exp; s.gold = o.gold !== undefined ? o.gold : 5000;
    for (const k of BKEYS) s.buildings[k] = { startedAt: T - 9e6, builtAt: T - 8e6, jobs: [], lv: 1 };
    if (o.plots) for (const [i, p] of Object.entries(o.plots)) s.plots[i] = p; return s; }
  const enter = async pg => { await R(pg, 'set', true); await pg.waitForTimeout(120); };
  const tapTile = async (pg, tx, ty) => { await H(pg, 'camSet', (tx + 1) * 16, (ty + 1) * 16, 1.6); await pg.waitForTimeout(150); const c = await R(pg, 'tileScreen', tx, ty); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(150); };
  const pickOk = async (pg, id, pred) => { const list = (await R(pg, 'ok', 'plot', id)).map(k => k.split(',').map(Number)); return list.find(([x, y]) => pred(x, y)) || null; };
  const toast = pg=>pg.evaluate(()=>{const l=window.__clockseed.pend.log(),t=document.getElementById('toast');return (l.length?l[l.length-1].m:'')+'｜'+(t.style.display!=='none'?t.textContent:'');});   // Ver. 1.46：モードの文言は帯へ

  // ===== ①②③ 基本の流れ =====
  {
    const pg = await boot(base(LV8));
    await enter(pg);
    const info = await R(pg, 'info');
    ok(/畑/.test(info.tip) && /柵/.test(info.tip) && /10G/.test(info.tip), '[案内] 引越しの案内に畑・柵と費用（10G）が出る（拡張7で圧縮）');
    ok((await R(pg, 'cost', 'plot', 0)) === 10, '[費用] 畑の引越しは1区画10G');
    // タップで持ち上げ → やめる
    const home0 = await R(pg, 'plotHome', 0);
    await H(pg, 'camSet', (home0[0] + 1) * 16, (home0[1] + 1) * 16, 1.6); await pg.waitForTimeout(150);
    const c0 = await H(pg, 'plotCenter', 0); await pg.mouse.click(c0.x, c0.y); await pg.waitForTimeout(150);
    let sel = await R(pg, 'sel');
    ok(sel && sel.t === 'plot' && sel.id === 0, '[持ち上げ] 空の畑はタップで持ち上がる');
    await R(pg, 'cancel'); const g0 = (await st(pg)).gold;
    ok(!(await R(pg, 'sel')) && g0 === 5000 && Object.keys(await R(pg, 'plotPos')).length === 0, '[やめる] お金も位置もそのまま');
    // 持ち上げて置く
    await R(pg, 'select', 'plot', 0);
    const dest = await pickOk(pg, 0, (x, y) => y >= 2 && y <= 15);
    ok(!!dest, '[置き場所] 本町の中に置ける草地がある', JSON.stringify(dest));
    await tapTile(pg, dest[0], dest[1]);
    const s = await st(pg), tile = await R(pg, 'plotTile', 0);
    ok(!(await R(pg, 'sel')) && s.gold === 4990 && tile[0] === dest[0] && tile[1] === dest[1] && s.plotPos && s.plotPos[0] && s.plotPos[0].tx === dest[0], '[引越し] 10G払って畑が移り、位置が保存された（' + dest + '）');
    ok(s.saveVersion === 25, '[セーブ] version 25');;
    await reloadPg(pg);
    const tile2 = await R(pg, 'plotTile', 0);
    ok(tile2[0] === dest[0] && tile2[1] === dest[1], '[再読み込み] 動かした位置のまま');
    await pg.context().close();
  }

  // ===== ④ 育っている・収穫できる畑は持ち上がらない =====
  {
    const T = Date.now();
    const pg = await boot(base(LV8, { plots: { 1: { crop: 'wheat', plantedAt: T - 1000, readyAt: T + 60000 }, 2: { crop: 'carrot', plantedAt: T - 99999, readyAt: T - 1000 } } }));
    await enter(pg);
    ok((await R(pg, 'select', 'plot', 1)) === false && !(await R(pg, 'sel')) && /育っている/.test(await toast(pg)), '[育成中] 作物が育っている畑は持ち上がらない');
    ok((await R(pg, 'select', 'plot', 2)) === false && !(await R(pg, 'sel')) && /収穫できる/.test(await toast(pg)), '[収穫待ち] 収穫できる畑は持ち上がらない（先に収穫）');
    const lg = await R(pg, 'log');
    ok(lg.filter(e => e.did === 'refused' && e.t === 'plot').length === 2, '[記録] 断ったことが記録に残る');
    await pg.context().close();
  }

  // ===== ⑤ 置けない場所・お金不足 =====
  {
    const pg = await boot(base(LV8));
    await enter(pg);
    const home1 = await R(pg, 'plotHome', 1), home0 = await R(pg, 'plotHome', 0);
    ok(/畑/.test(await R(pg, 'why', 'plot', 0, home1[0], home1[1])), '[置けない] ほかの畑の上');
    const findWhy = async re => pg.evaluate(([re]) => { const w = window.__clockseed.reloc.why; for (let y = -2; y < 30; y++) for (let x = -2; x < 34; x++) if (new RegExp(re).test(w('plot', 0, x, y))) return [x, y]; return null; }, re.source);
    ok(!!(await findWhy(/川の上には置けません/)), '[置けない] 川の上');
    ok(!!(await findWhy(/広場の上には置けません/)), '[置けない] 広場の上');
    ok(!!(await findWhy(/道の上には置けません/)), '[置けない] 道の上');
    // 今の場所に置こうとすると「今の場所です」と伝えて持ち上げたまま（柵の判定より先に、この確認が入る）
    await R(pg, 'select', 'plot', 0); await tapTile(pg, home0[0], home0[1]);
    ok((await R(pg, 'sel')) && /今の場所です/.test(await toast(pg)) && (await st(pg)).gold === 5000, '[自分の場所] 今の場所には置き直さない（お金もそのまま・持ち上げたまま）');
    await R(pg, 'cancel');
    await pg.context().close();
    const poor = await boot(base(LV8, { gold: 5 }));
    await enter(poor); await R(poor, 'select', 'plot', 0);
    const dest = await pickOk(poor, 0, (x, y) => y >= 2 && y <= 15);
    await tapTile(poor, dest[0], dest[1]);
    const sel = await R(poor, 'sel'), s = await st(poor);
    ok(sel && sel.t === 'plot' && s.gold === 5 && /ゴールドが足りません/.test(await toast(poor)), '[お金不足] 置けず、持ち上げたまま・お金もそのまま');
    await poor.context().close();
  }

  // ===== ⑥ 川沿いは位置で決まる =====
  {
    const pg = await boot(base(LV8));
    const homes = []; for (let i = 0; i < 24; i++) homes.push(await R(pg, 'plotHome', i));
    const rows = await pg.evaluate(() => { const t = window.__clockseed.terrain(), o = {}; for (let x = -2; x < 34; x++) o[x] = t.riverRowAt(x); return o; });   // Ver1.44：畑の帯の川は行21±1
    const nearR = (x, y) => [x, x + 1].some(xx => y + 2 === rows[xx] || y - 1 === rows[xx] + 1);
    const expectRiver = homes.map((h, i) => nearR(h[0], h[1]) ? i : -1).filter(i => i >= 0);
    const riv0 = (await H(pg, 'mapInfo')).riverPlots;
    ok(JSON.stringify(riv0) === JSON.stringify(expectRiver), '[川沿い・元] 元の配置の川沿いは、実際の川の位置どおり（' + riv0.join(',') + '）');
    const plainIdx = homes.map((h, i) => i).find(i => !expectRiver.includes(i));
    await enter(pg);
    // 川のそば（行19＝川の北側）へ動かす
    await R(pg, 'select', 'plot', plainIdx);
    const riverDest = await pickOk(pg, plainIdx, (x, y) => nearR(x, y));
    ok(!!riverDest, '[川沿い] 川のそばに置ける草地がある', JSON.stringify(riverDest));
    await tapTile(pg, riverDest[0], riverDest[1]);
    const riv1 = (await H(pg, 'mapInfo')).riverPlots;
    ok(riv1.includes(plainIdx), '[川沿い・付く] 川のそばへ動かすと川沿いになる');
    // 植えると育成が10%短縮
    await R(pg, 'set', false); await pg.waitForTimeout(100);
    await pg.locator('#palette [data-crop="wheat"]').click();
    const t1 = await R(pg, 'plotTile', plainIdx); await H(pg, 'camSet', (t1[0] + 1) * 16, (t1[1] + 1) * 16, 1.6); await pg.waitForTimeout(150);
    const cc = await H(pg, 'plotCenter', plainIdx); await pg.mouse.click(cc.x, cc.y); await pg.waitForTimeout(150);
    const g = await st(pg);
    const dur = g.plots[plainIdx] ? g.plots[plainIdx].readyAt - g.plots[plainIdx].plantedAt : -1;
    ok(dur === Math.ceil(C.CROPS.wheat.growMs * 0.9), '[川沿い・短縮] 育成時間が10%短縮（' + dur + 'ms）');
    await pg.context().close();
    // 川沿いの畑を離すと外れる
    const pg2 = await boot(base(LV8));
    const riverIdx = expectRiver[0];
    await enter(pg2); await R(pg2, 'select', 'plot', riverIdx);
    const away = await pickOk(pg2, riverIdx, (x, y) => y >= 2 && y <= 15);
    await tapTile(pg2, away[0], away[1]);
    const riv2 = (await H(pg2, 'mapInfo')).riverPlots;
    ok(!riv2.includes(riverIdx), '[川沿い・外れる] 川から離すと川沿いでなくなる');
    await pg2.context().close();
  }

  // ===== ⑦ 動かした先で植える・収穫／新区画へ =====
  {
    const pg = await boot(base(LV9), { clock: true });
    await enter(pg);
    await R(pg, 'select', 'plot', 0);
    const d0 = (await H(pg, 'ext3')).open[0];
    const dest = await pickOk(pg, 0, (x, y) => x >= d0.rect.x0 && x < d0.rect.x1 && y >= d0.rect.y0 && y < d0.rect.y1);
    ok(!!dest, '[区画へ] 東の区画に置ける草地がある', JSON.stringify(dest));
    await tapTile(pg, dest[0], dest[1]);
    const tile = await R(pg, 'plotTile', 0);
    ok(tile[0] === dest[0] && tile[1] === dest[1], '[区画へ] 本町の畑が東の区画へ移った');
    await R(pg, 'set', false); await pg.waitForTimeout(100);
    await pg.locator('#palette [data-crop="wheat"]').click();
    await H(pg, 'camSet', (dest[0] + 1) * 16, (dest[1] + 1) * 16, 1.6); await pg.waitForTimeout(150);
    const cc = await H(pg, 'plotCenter', 0); await pg.mouse.click(cc.x, cc.y); await pg.waitForTimeout(150);
    let g = await st(pg);
    ok(g.plots[0] && g.plots[0].crop === 'wheat', '[植える] 動かした先で植えられる');
    await pg.clock.runFor(C.CROPS.wheat.growMs + 1000); await pg.waitForTimeout(120);
    const w0 = (await st(pg)).storage.wheat;
    const cc2 = await H(pg, 'plotCenter', 0); await pg.mouse.click(cc2.x, cc2.y); await pg.waitForTimeout(200);
    g = await st(pg);
    ok(!g.plots[0] && g.storage.wheat > w0, '[収穫] 動かした先で収穫できる（小麦 ' + w0 + '→' + g.storage.wheat + '）');
    await pg.context().close();
  }

  // ===== ⑧ v19 セーブの互換 =====
  {
    const s = base(LV8); s.saveVersion = 19; delete s.plotPos;
    const pg = await boot(s);
    const t0 = await R(pg, 'plotTile', 0), h0 = await R(pg, 'plotHome', 0);
    ok(t0[0] === h0[0] && t0[1] === h0[1], '[v19互換] plotPos のないセーブは今までどおりの位置で読み込める');
    await pg.context().close();
  }

  ok(errs.length === 0, 'JS エラー 0 件', errs.slice(0, 3).join(' / '));
  log(fail ? ('=== 不合格 ' + fail + ' 件 ===') : '=== 全て合格 ===');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
