// 拡張44「岩山と麓の鉱山」の通しテスト（Ver. 1.47 の仕様へ移植：鉱山は最初から麓・整備は Lv15 から）
//  ① Ver. 1.47／新しい町はセーブ v25（terrainV=3・mtn）
//  1. 同じ seed なら2回起動して同じ地形（岩山・家の位置）
//  2. 岩山のマスには置けない（理由文「岩山には置けません」）。家と木は岩山に無い
//  3. 整備（テストモードの即時完了）：看板から整備パネル・30,000G・24時間・ドリルの時短の対象
//     段階1のあとも麓で採掘できる。段階2で入口に近い岩山の平地に置ける。段階3で岩山の平地すべて・洞窟の口
//  4. 段階0の間は岩山の平地に置けない（理由文「岩山の整備がまだです」）
//  5. レベル解放表に Lv15 の「鉱山の整備」の行
const { chromium } = require('playwright');
(async () => {
const okPend=async pg=>{for(const id of ['roadOk','fenceOk','plantOk','moveOk'])if(await pg.isVisible('#'+id)){await pg.click('#'+id);await pg.waitForTimeout(120);}};   // Ver. 1.46：なぞり設置は仮置き → 帯の確定ボタンで適用
  const b = await chromium.launch();
  const URLI = 'file:///home/user/clockseed/index.html?debug=1&intro=0', URLT = 'file:///home/user/clockseed/index.html?debug=1';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  // seed を決めて新しい町を作り、mutate でセーブを書き換えて開き直す
  // seed の新しい町を作り（1つ目の文脈）、セーブを mutate で書き換えて、2つ目の文脈で1回だけ読み込む
  // （同じ文脈で読み込み直すと、読み込みの最初に localStorage が古く見えることがあり、種を入れ直す仕組みが誤作動するため）
  async function openWith(saveObj, { title = false } = {}) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    await ctx.addInitScript(v => { localStorage.clear(); localStorage.setItem('clockseed.save', v); }, JSON.stringify(saveObj));
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    pg.on('dialog', async d => { await d.accept('1125'); });
    await pg.goto(title ? URLT : URLI); await pg.waitForTimeout(700);
    return pg;
  }
  const fresh = {};
  async function boot(seed, mutate, opt) {
    if (!fresh[seed]) {
      const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
      await ctx.addInitScript(w => { localStorage.clear(); localStorage.setItem('clockseed.seedwish', w); }, String(seed));
      const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
      await pg.goto(URLI); await pg.waitForTimeout(500);
      fresh[seed] = await pg.evaluate(() => localStorage.getItem('clockseed.save')); await ctx.close();
    }
    const s = JSON.parse(fresh[seed]); s.tutorial.done = true; s.tutorial.step = 10;
    if (mutate) mutate(s);
    return openWith(s, opt);
  }
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const M = pg => H(pg, 'mtn');
  const st = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const LV25 = s => { s.townExp = 99999999; s.gold = 500000; s.guide = { met: true, opening: true, seen: 10, build: 2, r01: false }; };   // Ver. 1.53：案内役とは会った町
  const look = async (pg, wx, wy, z = 1.6) => { await H(pg, 'camSet', wx, wy, z); await pg.waitForTimeout(250); };
  const tapW = async (pg, wx, wy) => { const p = await H(pg, 'worldToScreen', wx, wy); await pg.mouse.click(p.x, p.y); await pg.waitForTimeout(250); await okPend(pg); };
  const toast = pg=>pg.evaluate(()=>{const l=window.__clockseed.pend.log(),t=document.getElementById('toast');return (l.length?l[l.length-1].m:'')+'｜'+(t.style.display!=='none'?t.textContent:'');});

  // ===== ① 版とセーブ =====
  {
    const pg = await boot(11, null, { title: true });
    ok((await pg.locator('#titleScreen .tver').innerText()) === 'Ver. 1.58', '① タイトルは Ver. 1.47');
    const s = await st(pg);
    ok(s.saveVersion === 26 && s.terrainV === 3 && s.mtn && s.mtn.stage === 0 && s.mtn.until === 0, '① 新しい町はセーブ v25・terrainV=3・mtn = { stage: 0, until: 0 }', JSON.stringify([s.saveVersion, s.terrainV, s.mtn]));
    await pg.context().close();
  }
  // ===== 1. 決定論 =====
  {
    const sig = async seed => { const pg = await boot(seed, LV25); const m = await M(pg), t = await H(pg, 'terrain'); await pg.context().close(); return m.rock.slice().sort().join(';') + '|' + JSON.stringify(t.housePos); };
    let same = true; for (const seed of [11, 424242]) if ((await sig(seed)) !== (await sig(seed))) same = false;
    ok(same, '1. 同じ seed なら2回起動して同じ地形（岩山・家の位置）');
  }
  const SF = 1;   // Ver. 1.47：西の岩山・縦の川（鉱山が町の側にある seed。東の岩山で川の向こうになる seed は橋が要る）
  // ===== 2・4. 岩山と岩山の平地 =====
  let bandFlat = [];
  {
    const pg = await boot(SF, LV25);
    const r = await pg.evaluate(() => { const H = window.__clockseed, m = H.mtn(), rk = new Set(m.rock), t = H.terrain(), out = { rockWhy: {}, band: [], houseOnRock: [], treeOnRock: 0 };
      const r0 = m.rock[Math.floor(m.rock.length / 2)].split(',').map(Number);
      out.rockWhy = { mtn: m.why(r0[0], r0[1]), reloc: m.relocWhy(r0[0], r0[1]), road: m.roadWhy(r0[0], r0[1]) };
      for (let y = -12; y < 24; y++) for (let x = -34; x < 42; x++) if (m.why(x, y) === '岩山の整備がまだです') out.band.push([x, y]);
      for (const [id, q] of Object.entries(t.housePos)) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) if (rk.has((q.tx + dx) + ',' + (q.ty + dy))) out.houseOnRock.push(id);
      for (const tr of H.reloc.trees()) if (tr.shown && rk.has(tr.tx + ',' + tr.ty)) out.treeOnRock++;
      return out; });
    ok(r.rockWhy.mtn === '岩山には置けません' && r.rockWhy.reloc !== '' && r.rockWhy.road !== '', '2. 岩山のマスには置けない（施設・道とも）：「' + r.rockWhy.mtn + '」', JSON.stringify(r.rockWhy));
    ok(r.houseOnRock.length === 0 && r.treeOnRock === 0, '2. 家と木は岩山に無い', JSON.stringify(r.houseOnRock), r.treeOnRock);
    bandFlat = r.band;
    ok(bandFlat.length > 0, '4. 段階0：岩山の平地（' + bandFlat.length + 'マス）は「岩山の整備がまだです」');
    await pg.context().close();
  }
  // ===== 3. 整備の流れ =====
  {
    const pg = await boot(SF, s => { LV25(s); s.drill.stock = 3600; }, { title: true });
    for (let i = 0; i < 5; i++) { await pg.locator('.tver').click(); await pg.waitForTimeout(60); }
    await pg.waitForTimeout(300);
    ok(await H(pg, 'devUnlocked'), '3. テストモードを開く（合言葉）');
    await pg.evaluate(() => document.getElementById('titleContinue').click()); await pg.waitForTimeout(500);
    let m = await M(pg); const F = m.foot;
    ok(m.stage === 0 && !('moved' in m), '3. 整備前（段階0）：鉱山は最初から麓');
    await look(pg, F.x, F.y - 20);
    const sc = (await M(pg)).signCenter; await pg.mouse.click(sc.x, sc.y); await pg.waitForTimeout(300);
    const body = (await pg.innerText('#mtnBody')).replace(/\s+/g, ' ');
    ok(await pg.isVisible('#mtnPanel') && /まだしていません/.test(body) && /30,000G/.test(body) && /24時間/.test(body) && await pg.isVisible('#mtnGo'), '3. 看板のタップで整備パネル（段階・次の整備・費用・所要時間・整備ボタン）：「' + body.slice(0, 90) + '…」');
    const g0 = (await st(pg)).gold; await pg.locator('#mtnGo').click(); await pg.waitForTimeout(250);
    let s = await st(pg); m = await M(pg);
    ok(g0 - s.gold === 30000 && m.busy && s.mtn.until > Date.now() + 23 * 3600e3, '3. 第1段：30,000G を払って整備が始まる（24時間後に完了）');
    const tm = (await H(pg, 'timers')).find(x => x.id === 'mtn');
    ok(!!tm, '3. 整備中は時短の対象（タイマー一覧に「鉱山の整備」）', tm && tm.label);
    await pg.locator('#mtnClose').click();
    await pg.locator('#drillHud').click(); await pg.waitForTimeout(250);
    await pg.locator('#drillSkipBtn').click().catch(() => {}); await pg.waitForTimeout(300);
    const u0 = s.mtn.until, row = pg.locator('.srow[data-id="mtn"] button').first();
    if (await row.count()) { await row.click(); await pg.waitForTimeout(300); }
    s = await st(pg);
    ok(s.mtn.until < u0 && s.drill.stock < 3600, '3. ドリルの時短で整備の完了が早まる（' + Math.round((u0 - s.mtn.until) / 1000) + '秒・ストック 3600 → ' + s.drill.stock + '）');
    await pg.keyboard.press('Escape').catch(() => {}); for (const id of ['skipPanel', 'drillPanel']) await pg.evaluate(i => { const e = document.getElementById(i); if (e) e.style.display = 'none'; }, id);
    await pg.locator('#devHud').click(); await pg.waitForTimeout(250); await pg.locator('#devInstantBtn').click(); await pg.waitForTimeout(900);
    await pg.locator('#devClose').click().catch(() => {}); await pg.waitForTimeout(300);
    m = await M(pg); s = await st(pg);
    ok(m.stage === 1 && !m.busy && s.mtn.stage === 1 && m.parts.tower, '3. 即時完了で第1段が終わる（櫓小屋と線路・mtn.stage=1）');
    await look(pg, F.x, F.y - 20);
    const mc = await H(pg, 'mineCenter'); await pg.mouse.click(mc.x, mc.y); await pg.waitForTimeout(350);
    ok(await pg.isVisible('#minePanel') && /鉱山 B1階/.test(await pg.innerText('#mineTitle')), '3. 第1段のあとも麓の鉱山で採掘パネルが開く');
    await pg.locator('[id^="mineCell_"]').first().click(); await pg.waitForTimeout(300);
    const dug = Object.values((await H(pg, 'mine')).floors).flat().filter(c => c.s >= 1).length;
    ok(dug >= 1, '3. 掘削ができる（' + dug + 'マス）');
    await pg.locator('#mineClose').click();
    const w1 = await pg.evaluate(([x, y]) => window.__clockseed.mtn().relocWhy(x, y), bandFlat[0]);
    ok(w1 === '岩山の整備がまだです', '3. 第1段のあとも、岩山の平地はまだ置けない：「' + w1 + '」');
    // 第2段
    await look(pg, F.x, F.y - 20); const sc2 = (await M(pg)).signCenter; await pg.mouse.click(sc2.x, sc2.y); await pg.waitForTimeout(300);
    const b2 = (await pg.innerText('#mtnBody')).replace(/\s+/g, ' ');
    ok(/第1段まで/.test(b2) && /60,000G/.test(b2), '3. パネルは第1段まで終了・次は 60,000G：「' + b2.slice(0, 60) + '…」');
    await pg.locator('#mtnGo').click(); await pg.waitForTimeout(1200); m = await M(pg);
    ok(m.stage === 2 && m.parts.materials && m.parts.carts === 2, '3. 第2段（60,000G）が即時完了：線路がのび、資材とトロッコ');
    await pg.locator('#mtnClose').click(); await pg.waitForTimeout(150);
    const cls = await pg.evaluate(B => { const m = window.__clockseed.mtn(); const near = [], far = []; for (const [x, y] of B) { const w = m.why(x, y); if (w === '') near.push([x, y]); else if (/第3段/.test(w)) far.push([x, y]); } return { near, far }; }, bandFlat);
    ok(cls.near.length > 0, '3. 第2段で入口に近い岩山の平地に置ける（' + cls.near.length + 'マス）');
    ok(cls.far.length > 0, '3. 第2段では入口から離れた平地はまだ（「第3段の整備のあとに置けます」・' + cls.far.length + 'マス）');
    const rt = await pg.evaluate(B => { const m = window.__clockseed.mtn(); return B.find(([x, y]) => m.roadWhy(x, y) === '') || null; }, cls.near);
    if (rt) {
      const r0 = (await st(pg)).roads.length; await pg.evaluate(() => window.__clockseed.road.set(true));
      await look(pg, rt[0] * 16 + 8, rt[1] * 16 + 8); await tapW(pg, rt[0] * 16 + 8, rt[1] * 16 + 8);
      const r1 = (await st(pg)).roads.length; await pg.evaluate(() => window.__clockseed.road.set(false));
      ok(r1 === r0 + 1, '3. 第2段のあと、入口に近い平地（' + rt + '）に道を敷けた（' + r0 + ' → ' + r1 + '）', await toast(pg));
    } else ok(false, '3. 道を敷ける近くの平地が見つからない');
    // 第3段
    await pg.locator('#mtnPanel').evaluate(e => { e.style.display = 'none'; });
    await look(pg, F.x, F.y - 20); const sc3 = (await M(pg)).signCenter; await pg.mouse.click(sc3.x, sc3.y); await pg.waitForTimeout(300);
    ok(/100,000G/.test(await pg.innerText('#mtnBody')), '3. 次は第3段（100,000G）');
    await pg.locator('#mtnGo').click(); await pg.waitForTimeout(1200); m = await M(pg); await pg.locator('#mtnClose').click();
    const farOk = await pg.evaluate(B => { const m = window.__clockseed.mtn(); return B.every(([x, y]) => m.why(x, y) === ''); }, cls.far);
    ok(m.stage === 3 && farOk, '3. 第3段で岩山の平地すべてに置ける');
    const cv = m.geo.cave; await look(pg, cv[0] * 16 + 8, cv[1] * 16 + 8); await tapW(pg, cv[0] * 16 + 8, cv[1] * 16 + 8);
    const tc = await toast(pg);
    ok(/洞窟の奥は暗くて、まだ先へは進めない/.test(tc), '3. 第3段で洞窟の口：タップすると「' + tc + '」');
    await pg.screenshot({ path: '/home/user/clockseed/screenshots/190_mountain_stage3.png' });
    s = await st(pg);
    ok(s.mtn.stage === 3 && s.gold === 500000 - 30000 - 60000 - 100000 - 10, '3. 費用の合計：500,000 − 30,000 − 60,000 − 100,000 − 道1マス10 ＝ ' + s.gold + 'G');
    const sv3 = await st(pg); await pg.context().close(); const pr = await openWith(sv3); m = await M(pr);
    ok(m.stage === 3, '3. 再読み込みしても段階3', JSON.stringify((await st(pr)).mtn));
    await pr.context().close();
  }
  // ===== 5. 解放表 =====
  {
    const pg = await boot(11, LV25);
    const lu = JSON.stringify(await H(pg, 'levelUnlocks', 16));
    ok(/鉱山の整備/.test(lu), '5. 解放表 Lv16 に「鉱山の整備」の行（Ver. 1.52 で Lv15→16）');
    const m = await M(pg); await look(pg, m.foot.x, m.foot.y - 20, 1.4);
    await pg.screenshot({ path: '/home/user/clockseed/screenshots/190_mountain_stage0.png' }); await pg.context().close();
  }

  ok(errs.length === 0, '[JS エラー] ' + errs.length + '件', errs.slice(0, 3));
  console.log(fail ? '=> 不合格 ' + fail + '件' : '=> 全て合格');
  await b.close(); process.exit(fail ? 1 : 0);
})();
