// 拡張7：柵のパーツ化（生成・引越し・購入）＋引越しバーの圧縮
//  ① v20以前のセーブ・新規セーブでは、今までの柵の輪がタイルのパーツとして生成される（門は開く）
//  ② 柵は引越しモードで10Gで動かせる（置けない場所は理由を伝える）
//  ③ 「柵を買う」ボタンで買う態勢に入り、タップで1マス木材×1で置ける（拡張43）
//  ④ 柵のあるマスには他の物を置けない・道も敷けない
//  ⑤ 引越しバーの案内文に施設ごとの価格リストが無い（短い）
//  ⑥ JS エラー 0
const { chromium } = require('playwright');
const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0', KEY = 'clockseed.save';
const log = (...a) => console.log(...a); let fail = 0; const ok = (c, msg, ...x) => { log((c ? '合格 ' : '不合格 ') + msg, ...x); if (!c) fail++; };
(async () => {
const okPend=async pg=>{for(const id of ['roadOk','fenceOk','plantOk','moveOk'])if(await pg.isVisible('#'+id)){await pg.click('#'+id);await pg.waitForTimeout(120);}};   // Ver. 1.46：なぞり設置は仮置き → 帯の確定ボタンで適用
  const b = await chromium.launch();
  async function boot(save) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    if (save) await ctx.addInitScript(([k, v]) => { try { if (!sessionStorage.getItem('__booted')) { sessionStorage.setItem('__booted', '1'); localStorage.setItem(k, v); } } catch (e) {} }, [KEY, JSON.stringify(save)]);
    await pg.goto(URL); await pg.waitForTimeout(700);
    return { ctx, pg, errs };
  }
  const H = (pg, n, ...a) => pg.evaluate(([n, a]) => window.__clockseed[n](...a), [n, a]);
  const R = (pg, n, ...a) => pg.evaluate(([n, a]) => window.__clockseed.reloc[n](...a), [n, a]);
  const st = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const toast = pg=>pg.evaluate(()=>{const l=window.__clockseed.pend.log(),t=document.getElementById('toast');return (l.length?l[l.length-1].m:'')+'｜'+(t.style.display!=='none'?t.textContent:'');});
  let pg0 = (await boot(null)).pg; const FRESH = await st(pg0); await pg0.context().close();
  const base = (exp, extra) => { const s = JSON.parse(JSON.stringify(FRESH)); s.fences = null; s.townExp = exp; s.gold = 5000; s.seed = 2; s.storage.wood = 10; s.tutorial = Object.assign({}, s.tutorial, { done: true, step: 10 }); s.orders = []; s.orderIds = []; s.nextOrder = null; return Object.assign(s, extra || {}); };   // 拡張43：seed 2（横向きの川）に固定・柵は木材で買う
  const tapTile = async (pg, tx, ty) => { const p = await R(pg, 'tileScreen', tx, ty); await pg.mouse.click(p.x, p.y); await pg.waitForTimeout(130); await okPend(pg); };

  // ---------- ① 生成（Lv1：門は西だけ・Lv3：東も門） ----------
  {
    const { ctx, pg, errs } = await boot(base(0));
    const f = await R(pg, 'fences');
    ok(f.length === 29, '[生成・Lv1] 柵パーツは29個（輪の変換）', f.length);
    ok(await R(pg, 'fenceAt', 8, 5) && await R(pg, 'fenceAt', 17, 10) && await R(pg, 'fenceAt', 12, 4), '[生成・Lv1] 輪の位置にパーツがある');
    ok(!(await R(pg, 'fenceAt', 8, 7)), '[生成・Lv1] 西の門（通路の行）は開いている');
    ok(await R(pg, 'fenceAt', 17, 7), '[生成・Lv1] 東はまだ門が無い（Lv3から）');
    ok((await st(pg)).saveVersion === 26 && (await st(pg)).fences.length === 29, '[生成・Lv1] セーブ v25 に保存される');
    ok(errs.length === 0, '[生成・Lv1] JS エラー 0 件', errs.slice(0, 2).join(' / '));
    await ctx.close();
  }
  {
    const { ctx, pg } = await boot(base(180));
    const f = await R(pg, 'fences');
    ok(f.length === 40, '[生成・Lv3] 柵パーツは40個（東へ広がった輪）', f.length);
    ok(!(await R(pg, 'fenceAt', 20, 7)) && await R(pg, 'fenceAt', 20, 8), '[生成・Lv3] 東の門も開いている');
    await ctx.close();
  }
  {
    const s20 = base(0); delete s20.fences; s20.saveVersion = 20;
    const { ctx, pg } = await boot(s20);
    ok((await R(pg, 'fences')).length === 29, '[v20互換] fences の無いセーブは今までの輪で生成される');
    await ctx.close();
  }

  // ---------- ⑤ バーの案内文 ----------
  {
    const { ctx, pg } = await boot(base(2800));
    await R(pg, 'set', true); await pg.waitForTimeout(120);
    const tip = await pg.evaluate(() => document.getElementById('moveBarTip').textContent);
    ok(!/製粉所|キッチン80/.test(tip) && /柵/.test(tip) && tip.length < 110, '[バー] 案内文は価格リストなしの短い文（' + tip.length + '文字）');
    ok(await pg.isVisible('#moveFence'), '[バー] 「柵を買う」ボタンが出ている');
    await ctx.close();
  }

  // ---------- ② 引越し ----------
  {
    const { ctx, pg, errs } = await boot(base(2800));
    await R(pg, 'set', true);
    ok((await R(pg, 'cost', 'fence', '8,5')) === 10, '[費用] 柵の引越しは10G');
    const okSet = await R(pg, 'ok', 'fence', '8,5');
    ok(okSet.length > 0, '[置ける場所] 柵を置けるマスがある', okSet.length);
    const dest = okSet.map(k => k.split(',').map(Number)).find(([x, y]) => x >= 0 && x <= 24 && y >= 0 && y <= 17 && !(x === 8 && y === 5));
    await R(pg, 'select', 'fence', '8,5');
    ok((await R(pg, 'sel')).id === '8,5', '[持ち上げ] 柵が持ち上がる');
    await H(pg, 'camSet', (dest[0] + 1) * 16, (dest[1] + 1) * 16, 1.6); await pg.waitForTimeout(150);
    await tapTile(pg, dest[0], dest[1]);
    const g = await st(pg);
    ok(g.gold === 4990 && !(await R(pg, 'fenceAt', 8, 5)) && await R(pg, 'fenceAt', dest[0], dest[1]), '[引越し] 10G払って柵が移った');
    await pg.reload(); await pg.waitForTimeout(700);
    ok(await R(pg, 'fenceAt', dest[0], dest[1]), '[再読み込み] 動かした位置のまま');
    const home0 = await R(pg, 'plotHome', 0);
    ok(/畑/.test(await R(pg, 'why', 'fence', dest.join(','), home0[0], home0[1])), '[置けない] 畑の上');
    const rv4 = await pg.evaluate(() => window.__clockseed.terrain().riverRowAt(4));   // Ver1.44：川の行は seed で±1動く
    ok(/川/.test(await R(pg, 'why', 'fence', dest.join(','), 4, rv4)), '[置けない] 川の上');
    ok(errs.length === 0, '[引越し] JS エラー 0 件', errs.slice(0, 2).join(' / '));
    await ctx.close();
  }

  // ---------- ③ 購入 ----------
  {
    const { ctx, pg, errs } = await boot(base(2800));
    await R(pg, 'set', true);
    await pg.click('#moveFence'); await pg.waitForTimeout(120);
    ok(await R(pg, 'fenceBuy'), '[買う] ボタンで買う態勢に入る');
    const spot = await pg.evaluate(() => { const w = window.__clockseed.reloc.fenceWhy; for (let y = 1; y < 18; y++) for (let x = 2; x < 25; x++) if (w(x, y) === '') return [x, y]; return null; });
    ok(!!spot, '[買う] 置ける草地がある', JSON.stringify(spot));
    await R(pg, 'clearFenceLog');
    await H(pg, 'camSet', (spot[0] + 1) * 16, (spot[1] + 1) * 16, 1.6); await pg.waitForTimeout(150);
    await tapTile(pg, spot[0], spot[1]);
    let g = await st(pg);
    ok(g.storage.wood === 9 && g.gold === 5000 && await R(pg, 'fenceAt', spot[0], spot[1]), '[買う] タップで1マス木材×1で置ける（ゴールドは減らない）');
    ok((await R(pg, 'fenceLog')).some(e => e.did === 'bought' && e.tx === spot[0] && e.ty === spot[1]), '[買う] 記録が残る');
    ok(/すでに柵/.test(await R(pg, 'fenceWhy', spot[0], spot[1])), '[買えない] 同じマスには重ねられない');
    ok(/畑|川|道|広場/.test(await R(pg, 'fenceWhy', 4, await pg.evaluate(() => window.__clockseed.terrain().riverRowAt(4)))), '[買えない] 川には置けない');
    await pg.click('#moveFence'); await pg.waitForTimeout(120);
    ok(!(await R(pg, 'fenceBuy')), '[買う] もう一度押すと買う態勢が終わる');
    ok(errs.length === 0, '[買う] JS エラー 0 件', errs.slice(0, 2).join(' / '));
    await ctx.close();
  }
  {
    const sv = base(2800); sv.storage.wood = 0;   // 拡張43：柵の不足は木材で見る
    const { ctx, pg } = await boot(sv);
    await R(pg, 'set', true); await R(pg, 'setFenceBuy', true);
    const spot = await pg.evaluate(() => { const w = window.__clockseed.reloc.fenceWhy; for (let y = 1; y < 18; y++) for (let x = 2; x < 25; x++) if (w(x, y) === '') return [x, y]; return null; });
    ok((await R(pg, 'fenceAct', spot[0], spot[1])) === 'refused' && (await st(pg)).storage.wood === 0 && /木材が足りません/.test(await toast(pg)), '[木材不足] 置けず、木材もそのまま');
    await ctx.close();
  }

  // ---------- ④ 柵が置いてあるマスには他の物を置けない ----------
  {
    const { ctx, pg } = await boot(base(2800));
    ok(/柵/.test(await R(pg, 'why', 'plot', 0, 8, 4)), '[ふさぐ] 柵のあるマスには畑を置けない');
    const rw = await pg.evaluate(() => { const W = window.__clockseed; return W.reloc.fenceAt(8, 4); });
    ok(rw === true, '[ふさぐ] 既定の柵が判定に使われている');
    await ctx.close();
  }

  log(fail ? ('=== 不合格 ' + fail + ' 件 ===') : '=== 全て合格 ===');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
