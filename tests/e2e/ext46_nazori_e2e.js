// Ver. 1.46 なぞり系UIの修正束の専用テスト
//  ① Ver. 1.46・セーブ v25
//  ② 植樹：なぞっても確定までゴールド・在庫・木が変わらない／「やめる」で変わらない／「植える」で表示どおり変わる
//  ③ 道：敷く・貼り替えは仮置き → 確定。取り除きは即時
//  ④ 柵：設置（柵モード・引越しの「柵を買う」）は仮置き → 確定（木材は確定まで減らない）。撤去は即時
//  ⑤ モード入場文と断りの理由は、中央の toast ではなく帯に出る
//  ⑥ 苗木に土の盛り・確定直後はハイライト（状態で判定）
//  ⑦ 2本指でカメラ／モード終了で仮置きは捨てる
//  ⑧ JS エラー 0
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  async function boot(wish, mutate) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true });
    if (wish) await ctx.addInitScript(w => { if (!sessionStorage.getItem('__w')) { sessionStorage.setItem('__w', '1'); localStorage.clear(); localStorage.setItem('clockseed.seedwish', w); } }, wish);
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(URL); await pg.waitForTimeout(650);
    if (mutate) {
      const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
      mutate(s);
      await ctx.addInitScript(v => { if (sessionStorage.getItem('__mut') !== '1') { sessionStorage.setItem('__mut', '1'); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(s));
      await pg.goto(URL); await pg.waitForTimeout(650);
    }
    return pg;
  }
  const st = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => { let o = window.__clockseed; const p = f.split('.'); for (let i = 0; i < p.length - 1; i++) o = o[p[i]]; return o[p[p.length - 1]](...a); }, [f, a]);
  const rich = (exp, extra) => s => { s.tutorial.done = true; s.tutorial.step = 10; s.gold = 1000; s.townExp = exp; if (extra) extra(s); };
  const toastShown = pg => pg.evaluate(() => getComputedStyle(document.querySelector('#toast')).display !== 'none');
  // マスの列（なぞる）：中央へカメラを寄せてから、最初のマスで押して最後のマスまで動かして離す
  async function drag(pg, tiles) {
    const [cx, cy] = tiles[Math.floor(tiles.length / 2)];
    await H(pg, 'camSet', cx * 16 + 8, cy * 16 + 8, 2); await pg.waitForTimeout(250);
    const p0 = await H(pg, 'road.tileScreen', tiles[0][0], tiles[0][1]);
    await pg.mouse.move(p0.x, p0.y); await pg.mouse.down();
    for (const [x, y] of tiles.slice(1)) { const p = await H(pg, 'road.tileScreen', x, y); await pg.mouse.move(p.x, p.y, { steps: 3 }); }
    await pg.mouse.up(); await pg.waitForTimeout(200);
  }
  // kind で仮置きできる横3マスを探す
  const findRow = (pg, kind, n = 3) => pg.evaluate(([kind, n]) => {
    const P = window.__clockseed.pend;
    for (let y = 2; y <= 16; y++) for (let x = 0; x <= 24; x++) { const r = []; for (let i = 0; i < n; i++) r.push([x + i, y]); if (r.every(([a, c]) => P.why(kind, a, c) === '')) return r; }
    return null;
  }, [kind, n]);

  // ===== ① =====
  {
    const pg = await boot('4');
    const ver = await pg.evaluate(() => document.querySelector('.tver').textContent), s = await st(pg);
    ok(ver === 'Ver. 1.51' && s.saveVersion === 26, '① Ver. 1.46・セーブ v25', ver, s.saveVersion);
    await pg.context().close();
  }

  // ===== ② 植樹 ＋ ⑤ 帯 ＋ ⑥ 苗木 =====
  {
    const pg = await boot('4', rich(1100, s => { s.sapStock = { toak: 1 }; }));
    await H(pg, 'forest.setPlant', 'toak'); await pg.waitForTimeout(200);
    let bar = await H(pg, 'pend.bar', 'plant');
    ok(!(await toastShown(pg)) && /なぞって/.test(bar.msg), '⑤ 植樹モードの入場文は帯に出る（toast なし）', bar.msg);
    const row = await findRow(pg, 'plant');
    ok(!!row, '② 植えられる3マス', JSON.stringify(row));
    const s0 = await st(pg);
    await drag(pg, row);
    let s1 = await st(pg), pi = await H(pg, 'pend.info');
    bar = await H(pg, 'pend.bar', 'plant');
    ok(s1.gold === s0.gold && JSON.stringify(s1.sapStock) === JSON.stringify(s0.sapStock) && (s1.trees || []).length === (s0.trees || []).length, '② なぞっただけではゴールド・在庫・木は変わらない', s1.gold);
    ok(pi && pi.n === 3 && pi.ready && bar.pend.includes('3本（在庫1・購入2）・300G') && bar.ok.shown && bar.ok.text.includes('植える'), '② 帯に「3本（在庫1・購入2）・300G」と「植える」', bar.pend, bar.ok.text);
    await pg.click('#plantNo'); await pg.waitForTimeout(200);
    s1 = await st(pg);
    ok(!(await H(pg, 'pend.info')) && s1.gold === s0.gold && (s1.sapStock.toak || 0) === 1 && (s1.trees || []).length === (s0.trees || []).length, '② 「やめる」で仮置きが消え、何も変わらない');
    await drag(pg, row);
    await pg.click('#plantOk'); await pg.waitForTimeout(250);
    s1 = await st(pg);
    const added = (s1.trees || []).length - (s0.trees || []).length;
    ok(added === 3 && s1.gold === s0.gold - 300 && (s1.sapStock.toak || 0) === 0, '② 「植える」で3本・−300G（在庫1を使う）', added, s1.gold);
    ok(await H(pg, 'forest.plantMode') && !(await H(pg, 'pend.info')), '② 確定してもモードは続く');
    const marks = await H(pg, 'forest.marks'), mine = marks.slice(-3);
    ok(mine.every(m => m.mound && m.glow && m.stage === 0), '⑥ 植えた苗木は土の盛りつき・ハイライト中', JSON.stringify(mine.map(m => [m.mound, m.glow])));
    await pg.waitForTimeout(4300);
    const m2 = (await H(pg, 'forest.marks')).slice(-3);
    ok(m2.every(m => m.mound && !m.glow), '⑥ ハイライトは数秒で消え、土の盛りは残る');
    await H(pg, 'forest.endPlant');
    // 足りない：ゴールド 150G で4マスなぞる → 1本ぶんだけ仮置き、理由は帯（toast なし）
    await pg.context().close();
    const pg2 = await boot('4', rich(1100, s => { s.gold = 150; s.sapStock = {}; }));
    await H(pg2, 'forest.setPlant', 'toak'); await pg2.waitForTimeout(150);
    const r4 = await findRow(pg2, 'plant', 4);
    await drag(pg2, r4);
    const pi2 = await H(pg2, 'pend.info'), b2 = await H(pg2, 'pend.bar', 'plant');
    ok(pi2 && pi2.n === 1 && b2.warn === false && b2.pend.includes('1本・150G'), '② ゴールドが足りる分（1本）までしか仮置きしない', pi2 && pi2.n, b2.pend);
    ok(!(await toastShown(pg2)) && (await H(pg2, 'pend.log')).some(l => l.k === 'plant' && l.warn && /ゴールドが足りません/.test(l.m)), '⑤ 「ゴールドが足りません」は帯に出る（toast なし）');
    await pg2.context().close();
  }

  // ===== ② 確定の瞬間の扱い（置けなくなったマスは除く／足りなくなったら全部やめる） =====
  {
    const pg = await boot('4', rich(1100, s => { s.sapStock = {}; s.storage = Object.assign({}, s.storage, { wood: 5 }); }));
    await H(pg, 'forest.setPlant', 'toak'); await pg.waitForTimeout(150);
    const row = await findRow(pg, 'plant', 3), s0 = await st(pg);
    await drag(pg, row);
    await H(pg, 'reloc.fenceAct', row[1][0], row[1][1]);   // 仮置きの真ん中のマスに、あとから柵が置かれた
    await pg.click('#plantOk'); await pg.waitForTimeout(250);
    let s1 = await st(pg), bar = await H(pg, 'pend.bar', 'plant');
    ok((s1.trees || []).length === (s0.trees || []).length + 2 && s1.gold === s0.gold - 300 && /1マスは除きました/.test(bar.msg), '② 確定の時に置けなくなったマスだけ除き、払うのは適用した2本分', s1.gold, bar.msg);
    await drag(pg, await findRow(pg, 'plant', 2));
    await H(pg, 'pend.setGold', 100);                     // 確定の前にお金が減った
    await pg.click('#plantOk'); await pg.waitForTimeout(250);
    const s2 = await st(pg); bar = await H(pg, 'pend.bar', 'plant');
    ok((s2.trees || []).length === (s1.trees || []).length && s2.gold === s1.gold && bar.warn && /確定しませんでした/.test(bar.msg) && !(await H(pg, 'pend.info')), '② 確定の時に足りなければ、まったく適用しない（一部だけ植えない）', bar.msg);
    await pg.context().close();
  }

  // ===== ③ 道 =====
  {
    const pg = await boot('4', rich(1100));
    await H(pg, 'road.set', true); await pg.waitForTimeout(200);
    let bar = await H(pg, 'pend.bar', 'road');
    ok(!(await toastShown(pg)) && /なぞって/.test(bar.msg), '⑤ 道づくりの入場文は帯に出る', bar.msg);
    const row = await findRow(pg, 'road', 4), s0 = await st(pg);
    await drag(pg, row);
    let s1 = await st(pg); bar = await H(pg, 'pend.bar', 'road');
    ok(s1.gold === s0.gold && s1.roads.length === s0.roads.length && bar.pend.includes('4マス・40G') && bar.ok.text.includes('敷く'), '③ なぞっても敷かれない・帯に「4マス・40G」「敷く」', bar.pend);
    await pg.click('#roadOk'); await pg.waitForTimeout(250);
    s1 = await st(pg);
    ok(s1.roads.length === s0.roads.length + 4 && s1.gold === s0.gold - 40, '③ 「敷く」で4マス・−40G', s1.gold);
    // 貼り替え：Lv6 の石の道（30G）を選んで自分の道をなぞる
    await pg.evaluate(() => document.querySelector('#roadTypes [data-rt="1"]').click()); await pg.waitForTimeout(150);
    await drag(pg, row.slice(0, 2));
    let s2 = await st(pg); bar = await H(pg, 'pend.bar', 'road');
    ok(JSON.stringify(s2.roads) === JSON.stringify(s1.roads) && s2.gold === s1.gold && bar.pend.includes('貼り替え 2マス・40G') && bar.ok.text.includes('貼り替える'), '③ 貼り替えも仮置き（差額 2×20G）', bar.pend);
    await pg.click('#roadOk'); await pg.waitForTimeout(250);
    s2 = await st(pg);
    ok(s2.gold === s1.gold - 40 && s2.roads.filter(r => r[2] === 1).length === 2, '③ 「貼り替える」で差額を払い2マスが石の道に', s2.gold);
    // 取り除きは即時：石の道を選んだまま石の道をなぞる
    await drag(pg, row.slice(0, 1));
    const s3 = await st(pg);
    ok(s3.roads.length === s2.roads.length - 1 && !(await H(pg, 'pend.info')), '③ 取り除きは確定なしで即時', s3.roads.length);
    // 断りの理由は帯：川の上
    await H(pg, 'road.set', false); await pg.waitForTimeout(100); await H(pg, 'road.set', true);
    await pg.waitForTimeout(3000);   // （モード終了のお知らせが消えるまで）
    await drag(pg, [[1, 5]]);   // 広場
    bar = await H(pg, 'pend.bar', 'road');
    ok(!(await toastShown(pg)) && bar.warn && /広場/.test(bar.msg) && !(await H(pg, 'pend.info')), '⑤ 「広場の上には敷けません」は帯に出る（toast なし・仮置きに入らない）', bar.msg);
    // ⑦ 2本指で捨てる／モード終了で捨てる
    await drag(pg, row.slice(2, 4).map(([x, y]) => [x, y + 0]));
    await drag(pg, (await findRow(pg, 'road', 2)));
    ok(!!(await H(pg, 'pend.info')), '⑦ 仮置きあり');
    await pg.evaluate(() => { const c = document.querySelector('#world'), r = c.getBoundingClientRect(); const ev = (t, id, x) => c.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: r.left + x, clientY: r.top + 300, bubbles: true, isPrimary: id === 11 })); ev('pointerdown', 11, 400); ev('pointerdown', 12, 600); ev('pointerup', 12, 600); ev('pointerup', 11, 400); });
    await pg.waitForTimeout(200);
    const s4 = await st(pg);
    ok(!(await H(pg, 'pend.info')) && s4.gold === s3.gold && s4.roads.length === s3.roads.length, '⑦ 2本指で仮置きは捨てられ、お金は減らない');
    await drag(pg, (await findRow(pg, 'road', 2)));
    await H(pg, 'road.set', false); await pg.waitForTimeout(150);
    const s5 = await st(pg);
    ok(!(await H(pg, 'pend.info')) && s5.gold === s3.gold && s5.roads.length === s3.roads.length, '⑦ モードを終えると仮置きは捨てられる');
    await pg.context().close();
  }

  // ===== ④ 柵 =====
  {
    const pg = await boot('4', rich(1100, s => { s.storage = Object.assign({}, s.storage, { wood: 10 }); }));
    await H(pg, 'fmode.set', true); await pg.waitForTimeout(200);
    let bar = await H(pg, 'pend.bar', 'fence');
    ok(!(await toastShown(pg)) && /なぞって/.test(bar.msg), '⑤ 柵モードの入場文は帯に出る', bar.msg);
    const row = await findRow(pg, 'fence', 5), s0 = await st(pg);
    await drag(pg, row);
    let s1 = await st(pg); bar = await H(pg, 'pend.bar', 'fence');
    ok(s1.storage.wood === 10 && (s1.fences || []).length === (s0.fences || []).length && bar.pend.includes('柵 5マス・木材×5') && bar.ok.text.includes('置く'), '④ なぞっても木材は減らない・帯に「柵 5マス・木材×5」', bar.pend);
    await pg.click('#fenceOk'); await pg.waitForTimeout(250);
    s1 = await st(pg);
    ok(s1.storage.wood === 5 && s1.fences.length === (s0.fences || []).length + 5, '④ 「置く」で5マス・木材−5', s1.storage.wood);
    await drag(pg, row.slice(0, 2));
    const s2 = await st(pg);
    ok(s2.fences.length === s1.fences.length - 2 && s2.storage.wood === 5 && !(await H(pg, 'pend.info')), '④ 撤去は即時（返金なし）', s2.fences.length);
    // 引越しの「柵を買う」も同じ方式
    await H(pg, 'fmode.set', false); await pg.waitForTimeout(2000); await H(pg, 'reloc.set', true); await pg.waitForTimeout(150);   // （柵モード終了のお知らせが消えるまで待つ）
    await pg.click('#moveFence'); await pg.waitForTimeout(150);
    bar = await H(pg, 'pend.bar', 'move');
    ok(!(await toastShown(pg)) && /なぞって柵/.test(bar.msg), '⑤ 「柵を買う」の案内は帯に出る', bar.msg);
    const r2 = await findRow(pg, 'fencebuy', 3);
    await drag(pg, r2);
    let s3 = await st(pg); bar = await H(pg, 'pend.bar', 'move');
    ok(s3.storage.wood === 5 && s3.fences.length === s2.fences.length && bar.pend.includes('柵 3マス・木材×3'), '④ 引越しの「柵を買う」も仮置き', bar.pend);
    await pg.click('#moveOk'); await pg.waitForTimeout(250);
    s3 = await st(pg);
    ok(s3.storage.wood === 2 && s3.fences.length === s2.fences.length + 3, '④ 確定で3マス・木材−3', s3.storage.wood);
    await pg.context().close();
  }

  // ===== ⑤ 引越し・橋の帯 =====
  {
    const pg = await boot('4', rich(1100));
    await H(pg, 'reloc.set', true); await pg.waitForTimeout(150);
    const bar = await H(pg, 'pend.bar', 'move');
    ok(!(await toastShown(pg)) && /タップ/.test(bar.msg), '⑤ 引越しモードの入場文は帯に出る', bar.msg);
    await pg.context().close();
  }

  ok(errs.length === 0, '⑧ JS エラー 0', errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fail ? '不合格 ' + fail : '全項目合格');
  process.exit(fail ? 1 : 0);
})();
