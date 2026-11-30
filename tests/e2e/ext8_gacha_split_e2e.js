// 拡張8：ガチャ分離＋演出強化／引越しバーの帯内化／花丸の削除／畑タップ時短／施設パネルの「引っ越す」
//  ① ガチャは上の帯の専用ボタン→専用パネル。時計塔のパネルには無い。確率（UR3・SR12・R30・C55）が表示される
//  ② サインの不変条件：金の針はSR以上だけ・虹の針はURだけ・新月はSR以上だけ。人数の分布は大きく重なる
//  ③ 演出の流れ：gather→（タップでスキップ）wait→落下→burst→カード→閉じる。単発はサインkey＝結果／10連はサインkey＝最高レア
//  ④ 引越しバーは上部の帯の中に出る（画面に重ならない）
//  ⑤ 植える・収穫とも、5マス以上でも花丸の輪の記録が残らない
//  ⑥ 育成中の畑をタップすると時短パネルが出て、その畑だけ進められる
//  ⑦ 施設パネルに「引っ越す」があり、押すとその施設を持ち上げた状態で引越しモードに入る
//  ⑧ JS エラー 0
const { chromium } = require('playwright');
const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0', KEY = 'clockseed.save';
const log = (...a) => console.log(...a); let fail = 0; const ok = (c, msg, ...x) => { log((c ? '合格 ' : '不合格 ') + msg, ...x); if (!c) fail++; };
(async () => {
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
  let pg0 = (await boot(null)).pg; const FRESH = await st(pg0); await pg0.context().close();
  const base = extra => { const s = JSON.parse(JSON.stringify(FRESH)); s.tutorial = Object.assign({}, s.tutorial, { done: true, step: 10 }); s.orders = []; s.orderIds = []; s.nextOrder = null; return Object.assign(s, extra || {}); };

  // ---------- ① 分離＋確率 ----------
  {
    const { ctx, pg, errs } = await boot(base({ drill: Object.assign({}, FRESH.drill, { shards: 500 }) }));
    await pg.evaluate(() => document.getElementById('gachaHud').click()); await pg.waitForTimeout(150);
    ok(await pg.isVisible('#gachaPanel'), '[分離] 帯のボタンでガチャパネルが開く');
    const rates = await pg.evaluate(() => { const el = document.querySelector('#gachaBody .grates'); return el ? el.textContent : ''; });
    ok(/3%/.test(rates) && /12%/.test(rates) && /30%/.test(rates) && /55%/.test(rates), '[確率] UR3・SR12・レア30・コモン55 が表示される', rates);
    await pg.evaluate(() => document.getElementById('gachaClose').click()); await pg.waitForTimeout(100);
    await pg.evaluate(() => document.getElementById('drillHud').click()); await pg.waitForTimeout(150);
    ok(await pg.evaluate(() => !document.querySelector('#drillBody .gbox')), '[分離] 時計塔のパネルにガチャは無い');
    ok(errs.length === 0, '[分離] JS エラー 0 件', errs.slice(0, 2).join(' / '));
    await ctx.close();
  }

  // ---------- ② サインの不変条件 ----------
  {
    const { ctx, pg } = await boot(base());
    const dist = await pg.evaluate(() => {
      const out = {};
      for (const k of ['C', 'R', 'SR', 'UR']) {
        const rows = []; for (let i = 0; i < 400; i++) rows.push(window.__clockseed.gachaSignsFor(k));
        out[k] = { gold: rows.filter(r => r.hand === 'gold').length, rainbow: rows.filter(r => r.hand === 'rainbow').length, moon3: rows.filter(r => r.moon === 3).length, nMin: Math.min(...rows.map(r => r.n)), nMax: Math.max(...rows.map(r => r.n)) };
      }
      return out;
    });
    ok(dist.C.gold === 0 && dist.R.gold === 0 && dist.SR.gold > 0, '[サイン] 金の針はSR以上だけ', JSON.stringify({ SR: dist.SR.gold, UR: dist.UR.gold }));
    ok(dist.C.rainbow === 0 && dist.R.rainbow === 0 && dist.SR.rainbow === 0 && dist.UR.rainbow > 0, '[サイン] 虹の針はURだけ');
    ok(dist.C.moon3 === 0 && dist.R.moon3 === 0 && dist.SR.moon3 > 0 && dist.UR.moon3 > 0, '[サイン] 新月はSR以上だけ', JSON.stringify({ SR: dist.SR.moon3, UR: dist.UR.moon3 }));
    ok(dist.C.nMax >= 7 && dist.SR.nMin <= 3 && dist.UR.nMin <= 6, '[サイン] 人数の分布が重なる（少なくてもSR・多くてもコモン）', JSON.stringify({ Cmax: dist.C.nMax, SRmin: dist.SR.nMin }));
    await ctx.close();
  }

  // ---------- ③ 演出の流れ（単発・10連） ----------
  {
    const sv = base({ drill: Object.assign({}, FRESH.drill, { shards: 5000 }) });
    sv.gacha = Object.assign({}, sv.gacha, { firstUsed: true, total: 5 });   // 初回固定（まる小麦）を済ませた状態にする
    const { ctx, pg, errs } = await boot(sv);
    await pg.evaluate(() => document.getElementById('gachaHud').click()); await pg.waitForTimeout(150);
    // 乱数を固定して「UR・14人」を確実に出し、gather が続いている状態を検証する
    await pg.evaluate(() => { window.__mr = Math.random; Math.random = () => 0.99; });
    await pg.evaluate(() => { [...document.querySelectorAll('#gachaBody .gbtns button')].find(x => x.textContent.includes('1回引く')).click(); });
    await pg.evaluate(() => { Math.random = window.__mr; });
    await pg.waitForTimeout(250);
    let info = await H(pg, 'gachaFx');
    ok(info.active && info.phase === 'gather', '[演出] gather から始まる', info.phase);
    ok(info.signs.key === 'UR' && info.signs.n === 14, '[演出] サインは結果（UR・大勢）に寄る', JSON.stringify(info.signs));
    await pg.mouse.click(590, 410); await pg.waitForTimeout(120);
    info = await H(pg, 'gachaFx'); ok(info.phase === 'wait', '[演出] タップで gather をスキップできる', info.phase);
    await pg.mouse.click(590, 410); await pg.waitForTimeout(900);
    info = await H(pg, 'gachaFx'); ok(info.phase === 'burst' || info.phase === 'card', '[演出] 落下→バースト', info.phase);
    await pg.waitForTimeout(900);
    info = await H(pg, 'gachaFx'); ok(info.phase === 'card' && info.carded, '[演出] 結果カードが出る');
    ok(info.signs.key === info.rarity, '[演出] 単発はサインkey＝結果のレア度', info.signs.key, info.rarity);
    await pg.mouse.click(590, 410); await pg.waitForTimeout(200);
    info = await H(pg, 'gachaFx');
    ok(!info.active && await pg.evaluate(() => !!document.querySelector('#gachaBody .gcard')), '[演出] 終わると結果一覧がガチャパネルに出ている');
    // 10連
    await pg.evaluate(() => { const bs = [...document.querySelectorAll('#gachaBody .dacts button')]; const t = bs.find(x => x.textContent.includes('もう10連')) || [...document.querySelectorAll('#gachaBody .gbtns button')].find(x => x.textContent.includes('10連')); t.click(); });
    await pg.waitForTimeout(250);
    info = await H(pg, 'gachaFx');
    ok(info.active && info.n === 10, '[10連] 演出が始まる');
    const skey = info.signs.key;
    await pg.evaluate(() => document.getElementById('gachaAll').click()); await pg.waitForTimeout(200);
    const maxR = await pg.evaluate(() => { const rank = { C: 0, R: 1, SR: 2, UR: 3 }; let m = 'C'; for (const c of document.querySelectorAll('#gachaBody .ggrid .gcard')) for (const r of ['C', 'R', 'SR', 'UR']) if (c.classList.contains('r-' + r) && rank[r] > rank[m]) m = r; return m; });
    ok(skey === maxR, '[10連] サインkey＝10連の中の最高レア', skey, 'vs', maxR);
    ok(errs.length === 0, '[演出] JS エラー 0 件', errs.slice(0, 2).join(' / '));
    await ctx.close();
  }

  // ---------- ④ 引越しバーは帯の中 ----------
  {
    const { ctx, pg } = await boot(base({ gold: 5000 }));
    await R(pg, 'set', true); await pg.waitForTimeout(400);
    const pos = await pg.evaluate(() => {
      const band = document.getElementById('topBand').getBoundingClientRect(), bar = document.getElementById('moveBar').getBoundingClientRect(), cv = document.getElementById('world').getBoundingClientRect();
      return { inside: bar.top >= band.top - 1 && bar.bottom <= band.bottom + 1, cvTop: Math.round(cv.top), bandBottom: Math.round(band.bottom) };
    });
    ok(pos.inside, '[帯] 引越しバーが上部の帯の中に出る', JSON.stringify(pos));
    ok(Math.abs(pos.cvTop - pos.bandBottom) <= 2, '[帯] 町の画面は帯の下から始まる（バーが画面に重ならない）', JSON.stringify(pos));
    await R(pg, 'set', false); await pg.waitForTimeout(200);
    await ctx.close();
  }

  // ---------- ⑤ 花丸なし（植える） ----------
  {
    const { ctx, pg, errs } = await boot(base());
    await pg.locator('#palette [data-crop="wheat"]').click();
    const t = await R(pg, 'plotTile', 0); await H(pg, 'camSet', (t[0] + 4) * 16, (t[1] + 2) * 16, 1.6); await pg.waitForTimeout(150);
    const c0 = await H(pg, 'plotCenter', 0);
    await pg.mouse.move(c0.x, c0.y); await pg.mouse.down();
    for (let i = 1; i < 6; i++) { const c = await H(pg, 'plotCenter', i); await pg.mouse.move(c.x, c.y, { steps: 4 }); await pg.waitForTimeout(30); }
    await pg.mouse.up(); await pg.waitForTimeout(200);
    const pt = (await H(pg, 'stage9')).ptLog;
    ok(pt.filter(e => !e.ring).length >= 5, '[植える] 6マス植えられる', pt.length);
    ok(!pt.some(e => e.ring), '[花丸] 植える側に花丸の輪の記録が無い');
    ok(errs.length === 0, '[植える] JS エラー 0 件', errs.slice(0, 2).join(' / '));
    await ctx.close();
  }

  // ---------- ⑤ 花丸なし（収穫） ----------
  {
    const T = Date.now(), s = base();
    s.plots = s.plots.map((p, i) => i < 6 ? { crop: 'wheat', plantedAt: T - 130000, readyAt: T - 1000 } : p);
    const { ctx, pg, errs } = await boot(s);
    const t = await R(pg, 'plotTile', 0); await H(pg, 'camSet', (t[0] + 4) * 16, (t[1] + 2) * 16, 1.6); await pg.waitForTimeout(150);
    const c0 = await H(pg, 'plotCenter', 0);
    await pg.mouse.move(c0.x, c0.y); await pg.mouse.down();
    for (let i = 1; i < 6; i++) { const c = await H(pg, 'plotCenter', i); await pg.mouse.move(c.x, c.y, { steps: 4 }); await pg.waitForTimeout(30); }
    await pg.mouse.up(); await pg.waitForTimeout(200);
    const hv = (await H(pg, 'stage9')).hvLog;
    ok(hv.filter(e => !e.ring).length >= 5, '[収穫] 6マス収穫できる', hv.length);
    ok(!hv.some(e => e.ring), '[花丸] 収穫側にも花丸の輪の記録が無い');
    ok(errs.length === 0, '[収穫] JS エラー 0 件', errs.slice(0, 2).join(' / '));
    await ctx.close();
  }

  // ---------- ⑥ 畑タップで時短 ----------
  {
    const T = Date.now(), s = base({ drill: Object.assign({}, FRESH.drill, { stock: 600, tickets: 0 }) });
    s.plots = s.plots.map((p, i) => i === 0 ? { crop: 'wheat', plantedAt: T - 10000, readyAt: T + 110000 } : p);
    const { ctx, pg, errs } = await boot(s);
    const t = await R(pg, 'plotTile', 0); await H(pg, 'camSet', (t[0] + 1) * 16, (t[1] + 1) * 16, 1.6); await pg.waitForTimeout(150);
    const cc = await H(pg, 'plotCenter', 0); await pg.mouse.click(cc.x, cc.y); await pg.waitForTimeout(250);
    ok(await pg.isVisible('#growPanel'), '[畑タップ] 育成中の畑をタップすると時短パネルが出る');
    await pg.click('#growMaxBtn'); await pg.waitForTimeout(250);
    const after = await st(pg);
    ok(after.plots[0].readyAt <= Date.now() + 1000, '[畑タップ] 「最大まで」でその畑が育ち終わる');
    ok(after.drill.stock < 600, '[畑タップ] ストックを消費する', 'stock=' + after.drill.stock);
    ok(!(await pg.isVisible('#growPanel')), '[畑タップ] 終わるとパネルが閉じる');
    ok(errs.length === 0, '[畑タップ] JS エラー 0 件', errs.slice(0, 2).join(' / '));
    await ctx.close();
  }

  // ---------- ⑦ 施設パネルの「引っ越す」 ----------
  {
    const T = Date.now(), s = base({ gold: 5000, townExp: 300 });
    s.buildings = Object.assign({}, s.buildings, { mill: { startedAt: T - 9e6, builtAt: T - 8e6, jobs: [], lv: 1 } });
    const { ctx, pg, errs } = await boot(s);
    const ft = await R(pg, 'tile', 'mill'); await H(pg, 'camSet', ft.tx * 16 + 16, ft.ty * 16 + 16, 1.6); await pg.waitForTimeout(150);
    const fc = await R(pg, 'facScreen', 'mill');
    await pg.mouse.click(fc.x, fc.y); await pg.waitForTimeout(250);
    ok(await pg.isVisible('#facPanel'), '[施設] 製粉所をタップするとパネルが出る');
    ok(await pg.isVisible('#facMoveBtn'), '[施設] パネルに「引っ越す」がある');
    await pg.click('#facMoveBtn'); await pg.waitForTimeout(250);
    const sel = await R(pg, 'sel');
    ok(await R(pg, 'mode') && sel && sel.t === 'fac' && sel.id === 'mill', '[施設] 押すと製粉所を持ち上げた状態で引越しモードに入る', JSON.stringify(sel));
    ok(errs.length === 0, '[施設] JS エラー 0 件', errs.slice(0, 2).join(' / '));
    await ctx.close();
  }

  log(fail ? ('=== 不合格 ' + fail + ' 件 ===') : '=== 全て合格 ===');
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
