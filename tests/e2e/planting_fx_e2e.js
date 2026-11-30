// 拡張7：植える演出（収穫と対になる演出）
//  ① ポップアップから植えると、種の粒・土のけむりが出て、記録（ptLog）が残る
//  ② なぞって続けて植えると、コンボが増え、効果音の音程指定（arg）が上がる
//  ③ 1回のなぞりで5マス以上植えても花丸の輪の記録は残らない（拡張8で削除）
//  ④ JS エラー 0
const { chromium } = require('playwright');
const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0', KEY = 'clockseed.save';
const log = (...a) => console.log(...a); let fail = 0; const ok = (c, msg, ...x) => { log((c ? '合格 ' : '不合格 ') + msg, ...x); if (!c) fail++; };
(async () => {
  const b = await chromium.launch();
  async function boot(save) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    if (save) await ctx.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch (e) {} }, [KEY, JSON.stringify(save)]);
    await pg.goto(URL); await pg.waitForTimeout(700);
    return { ctx, pg, errs };
  }
  const H = (pg, n, ...a) => pg.evaluate(([n, a]) => window.__clockseed[n](...a), [n, a]);
  const R = (pg, n, ...a) => pg.evaluate(([n, a]) => window.__clockseed.reloc[n](...a), [n, a]);
  const st = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  let pg0 = (await boot(null)).pg; const FRESH = await st(pg0); await pg0.context().close();
  const base = () => { const s = JSON.parse(JSON.stringify(FRESH)); s.tutorial = Object.assign({}, s.tutorial, { done: true, step: 10 }); s.orders = []; s.orderIds = []; s.nextOrder = null; return s; };

  // ---------- ① ポップアップから植える ----------
  {
    const { ctx, pg, errs } = await boot(base());
    const t = await R(pg, 'plotTile', 0); await H(pg, 'camSet', (t[0] + 1) * 16, (t[1] + 1) * 16, 1.6); await pg.waitForTimeout(150);
    const cc = await H(pg, 'plotCenter', 0); await pg.mouse.click(cc.x, cc.y); await pg.waitForTimeout(200);
    ok(await pg.isVisible('#popup'), '[ポップアップ] 空の畑をタップすると植える画面が出る');
    await pg.locator('#popupRow [data-crop="wheat"]').click(); await pg.waitForTimeout(60);
    const pt = (await H(pg, 'stage9')).ptLog;
    ok(pt.length === 1 && pt[0].plot === 0 && pt[0].combo === 1, '[演出] 植える演出の記録が残る', JSON.stringify(pt));
    const fx = await pg.evaluate(() => ({ seed: document.querySelectorAll('#fxLayer .seed').length, puff: document.querySelectorAll('#fxLayer .puff').length, pring: document.querySelectorAll('#fxLayer .pring').length }));
    ok(fx.seed >= 3 && fx.puff >= 1 && fx.pring >= 1, '[演出] 種の粒・土のけむり・土の輪が出る', JSON.stringify(fx));
    ok(errs.length === 0, '[ポップアップ] JS エラー 0 件', errs.slice(0, 2).join(' / '));
    await ctx.close();
  }

  // ---------- ②③ なぞって植える（6マス） ----------
  {
    const { ctx, pg, errs } = await boot(base());
    await pg.locator('#palette [data-crop="wheat"]').click();
    const t = await R(pg, 'plotTile', 0); await H(pg, 'camSet', (t[0] + 4) * 16, (t[1] + 2) * 16, 1.6); await pg.waitForTimeout(150);
    const c0 = await H(pg, 'plotCenter', 0);
    await pg.mouse.move(c0.x, c0.y); await pg.mouse.down();
    for (let i = 1; i < 6; i++) { const c = await H(pg, 'plotCenter', i); await pg.mouse.move(c.x, c.y, { steps: 4 }); await pg.waitForTimeout(30); }
    await pg.mouse.up(); await pg.waitForTimeout(200);
    const s9 = await H(pg, 'stage9'), pt = s9.ptLog;
    const combos = pt.filter(e => !e.ring).map(e => e.combo);
    ok(combos.length >= 5 && combos.every((v, i) => v === i + 1), '[コンボ] 続けて植えるほどコンボが増える', JSON.stringify(combos));
    ok(!pt.some(e => e.ring), '[花丸] 5マス以上でも花丸の輪は出ない（拡張8で削除）', JSON.stringify(pt.slice(-2)));
    const snd = await H(pg, 'sound');
    const args = snd.log.filter(x => x.name === 'plant').map(x => x.arg);
    ok(args.length >= 5 && args.every((v, i) => v === i), '[効果音] 植える音の音程指定が 0,1,2… と上がる', JSON.stringify(args));
    const g = await st(pg);
    ok(g.plots.slice(0, 6).every(p => p && p.crop === 'wheat'), '[植える] 6マスとも植わっている');
    ok(errs.length === 0, '[なぞり] JS エラー 0 件', errs.slice(0, 2).join(' / '));
    await ctx.close();
  }

  log(fail ? ('=== 不合格 ' + fail + ' 件 ===') : '=== 全て合格 ===');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
