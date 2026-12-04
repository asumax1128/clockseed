// Ver. 1.45 実機フィードバック5件の専用テスト
//  ① 版は Ver. 1.45・セーブは v25 のまま
//  ② 建設の場所えらびの帯：施設は「建設の場所えらび中」「建設をやめる」、畑は「畑の場所えらび中」「畑づくりをやめる」、引越しは従来の文言。
//     「建設をやめる」で抜けてもお金は減らない
//  ③ チュートリアル手順7：建設パネルの「場所を選ぶ」→配置モード→元の位置以外のマスに置くと、そこで建設が始まり手順8へ。
//     案内していない施設は配置モードに入れない（抜け道なし）
//  ④ 自動の道の廃止：町Lv1→25 で道のマスが Lv1 の初期＋自分の道より増えない。区画の道はデータにもマスにも無い
//  ⑤ 岩山のデータ（被覆・入口・地続き）は Ver. 1.44 と同じ。麓の鉱山の小屋（mtn.yard）は岩山のマスに重ならない
//  ⑥ JS エラー 0
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  async function boot(wish, mutate) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    if (wish) await ctx.addInitScript(w => { if (!sessionStorage.getItem('__w')) { sessionStorage.setItem('__w', '1'); localStorage.clear(); localStorage.setItem('clockseed.seedwish', w); } }, wish);
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(URL); await pg.waitForTimeout(650);
    if (mutate) {
      const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
      mutate(s);
      await ctx.addInitScript(v => { if (sessionStorage.getItem('__mut') !== '1') { sessionStorage.setItem('__mut', '1'); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(s));   // 離脱時の自動保存に上書きされないよう、読み込み前に1回だけ入れる
      await pg.goto(URL); await pg.waitForTimeout(650);
    }
    return pg;
  }
  const save = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const R = (pg, m, ...a) => pg.evaluate(([m, a]) => window.__clockseed.reloc[m](...a), [m, a]);
  const bar = pg => pg.evaluate(() => ({ title: document.querySelector('#moveBarTitle').textContent, exit: document.querySelector('#moveExit').textContent }));
  const rich = (exp, extra) => s => { s.tutorial.done = true; s.tutorial.step = 10; s.gold = 99999; s.townExp = exp; if (extra) extra(s); };
  // 置けるマスを探して置く（元の位置 home は避ける）。戻り値：置いたマス
  const placeSomewhere = (pg, avoid) => pg.evaluate(av => {
    const R = window.__clockseed.reloc;
    for (let r = 2; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const tx = av.tx + dx, ty = av.ty + dy;
      if (R.place(tx, ty) === 'moved') return { tx, ty };
    }
    return null;
  }, avoid);

  // ===== ① 版とセーブ =====
  {
    const pg = await boot('4');
    const ver = await pg.evaluate(() => (document.querySelector('.tver') || {}).textContent);
    const s = await save(pg);
    ok(ver === 'Ver. 1.45' && s.saveVersion === 25, '① Ver. 1.45・セーブ v25', ver, s.saveVersion);
    await pg.context().close();
  }

  // ===== ② 建設の場所えらびの帯 =====
  {
    const pg = await boot('4', rich(1100));
    const g0 = (await save(pg)).gold;
    await pg.evaluate(() => document.querySelector('#buildHud').click()); await pg.waitForTimeout(300);
    const key = await pg.evaluate(() => { const b = [...document.querySelectorAll('#buildPanel [id^="brow_"] button')].find(x => x.textContent.includes('場所を選ぶ') && !x.disabled && x.closest('[id^="brow_"]').id !== 'brow_plot'); if (!b) return null; const row = b.closest('[id^="brow_"]'); b.click(); return row.id.slice(5); });
    await pg.waitForTimeout(300);
    let m = await bar(pg);
    ok(!!key && await R(pg, 'mode') && m.title === '建設の場所えらび中' && m.exit === '建設をやめる', '② 施設の配置中は「建設の場所えらび中」「建設をやめる」', key, JSON.stringify(m));
    await pg.click('#moveExit'); await pg.waitForTimeout(300);
    const s1 = await save(pg);
    ok(!(await R(pg, 'mode')) && s1.gold === g0 && !(s1.buildings || {})[key], '②「建設をやめる」で配置モードを抜け、お金は減らず建設も始まらない', s1.gold, g0);
    await R(pg, 'enterPlot'); await pg.waitForTimeout(250);
    m = await bar(pg);
    ok(await R(pg, 'mode') && m.title === '畑の場所えらび中' && m.exit === '畑づくりをやめる', '② 畑の配置中は「畑の場所えらび中」「畑づくりをやめる」', JSON.stringify(m));
    await pg.click('#moveExit'); await pg.waitForTimeout(250);
    ok(!(await R(pg, 'mode')) && (await save(pg)).gold === g0, '②「畑づくりをやめる」で抜け、お金は減らない');
    await R(pg, 'set', true); await pg.waitForTimeout(250);
    m = await bar(pg);
    ok(m.title === '引越しモード中' && m.exit === '引越しを終わる', '② ふつうの引越しは従来の文言', JSON.stringify(m));
    await R(pg, 'set', false); await pg.waitForTimeout(200);
    await R(pg, 'enterBuild', key); await pg.waitForTimeout(250);   // 選び直し：引越しのあとに建設へ入ると文言が切り替わる
    m = await bar(pg);
    ok(m.title === '建設の場所えらび中' && m.exit === '建設をやめる', '② 引越し→建設へ選び直すと文言が切り替わる', JSON.stringify(m));
    await pg.click('#moveExit'); await pg.waitForTimeout(200);
    await pg.context().close();
  }

  // ===== ③ チュートリアル手順7 =====
  {
    const pg = await boot(null, s => { s.tutorial.step = 7; s.tutorial.done = false; s.gold = 5000; s.townExp = 30; });
    let tut = await H(pg, 'tutorial');
    ok(tut.step === 7 && tut.dom === '#buildHud', '③ 手順7の案内は建設ボタン', tut.text);
    ok(await R(pg, 'enterBuild', 'bakery') === false && !(await R(pg, 'mode')), '③ 案内していない施設（パン屋）は配置モードに入れない');
    await pg.evaluate(() => document.querySelector('#buildHud').click()); await pg.waitForTimeout(350);
    tut = await H(pg, 'tutorial');
    ok(tut.text.includes('場所') && tut.dom === '#brow_mill', '③ パネルでは製粉所の「場所を選ぶ」を案内', tut.text);
    await pg.evaluate(() => document.querySelector('#brow_mill button').click()); await pg.waitForTimeout(350);
    const sel = await R(pg, 'sel'), m = await bar(pg);
    tut = await H(pg, 'tutorial');
    let s = await save(pg);
    ok(await R(pg, 'mode') && sel && sel.id === 'mill' && !(s.buildings || {}).mill, '③「場所を選ぶ」で配置モードに入り、まだ建設は始まらない', JSON.stringify(sel));
    ok(m.title === '建設の場所えらび中' && tut.text.includes('場所') && tut.text.includes('タップ'), '③ 配置中は場所選びの案内', tut.text);
    const home = await pg.evaluate(() => window.__clockseed.reloc.home().mill);
    const at = await placeSomewhere(pg, home); await pg.waitForTimeout(400);
    s = await save(pg);
    ok(!!at && !!(s.buildings || {}).mill && s.facPos && s.facPos.mill && (s.facPos.mill.tx !== home.tx || s.facPos.mill.ty !== home.ty), '③ 元の位置以外のマスに置くと、そこで建設が始まる', JSON.stringify(at), JSON.stringify(s.facPos && s.facPos.mill));
    ok(!(await R(pg, 'mode')), '③ 置いたら配置モードは終わる');
    await pg.waitForTimeout(700);
    tut = await H(pg, 'tutorial');
    ok(tut.step === 8, '③ 建設が始まったら手順8へ', tut.step);
    await pg.context().close();
  }

  // ===== ④ 自動の道の廃止 =====
  {
    // 道のマス（石畳・土・舗装）。畑の中の土の通路（LAYOUT.aisle：仕様どおり残す）と岩山の入口前の土は数えない
    const AISLE = [[9, 7, 8, 1], [9, 10, 8, 1], [9, 7, 12, 1], [9, 10, 11, 1], [9, 13, 11, 1], [2, 18, 26, 1]];
    const roadCount = pg => pg.evaluate(A => { const C = window.__clockseed, b = { x0: -40, y0: -16, x1: 48, y1: 30 }, t = C.mtn().tile; let n = 0;   // 最終形の地図より広い範囲で数える
      const g = C.mtn().geo, anc = g ? g.anchor.map(a => a[0] + ',' + a[1]) : [];   // 岩山の入口前の土（エプロン）も道ではない
      const inA = (x, y) => A.some(([ax, ay, w, h]) => x >= ax && x < ax + w && y >= ay && y < ay + h) || anc.includes(x + ',' + y);
      for (let y = b.y0; y < b.y1; y++) for (let x = b.x0; x < b.x1; x++) { const v = t(x, y); if ((v === 2 || v === 3 || v === 12) && !inA(x, y)) n++; } return n; }, AISLE);
    const pg1 = await boot('11', rich(0));
    const lv1 = await H(pg1, 'ext3'), n1 = await roadCount(pg1);
    ok(lv1.lv === 1, '④ Lv1 の町', lv1.lv);
    await pg1.context().close();
    const pg = await boot('11', rich(99999999, s => { s.roads = [[3, 9, 0], [4, 9, 0]]; }));
    const x = await H(pg, 'ext3'), n25 = await roadCount(pg), own = (await save(pg)).roads.length;
    ok(x.lv >= 25 && n25 <= n1 + own, '④ Lv1→' + x.lv + '：道のマス ' + n1 + ' → ' + n25 + '（自分の道 ' + own + '）で増えない');
    const dRoads = await pg.evaluate(() => { const C = window.__clockseed.ext3(); return C.open.filter(D => D.roads && D.roads.length).length; });
    ok(dRoads === 0, '④ 区画のデータに道が無い', dRoads);
    const inDist = await pg.evaluate(() => { const C = window.__clockseed, x = C.ext3(), t = C.mtn().tile, own = new Set(JSON.parse(localStorage.getItem('clockseed.save')).roads.map(r => r.x + ',' + r.y)); let n = 0;
      for (const D of x.open) { const r = D.rect; for (let y = r.y0; y < r.y1; y++) for (let xx = r.x0; xx < r.x1; xx++) if ((t(xx, y) === 2 || t(xx, y) === 9) && !own.has(xx + ',' + y)) n++; } return n; });
    ok(inDist === 0, '④ 区画のマスに石畳・自動の橋が無い', inDist);
    const net = await H(pg, 'roadInfo');
    ok(net.all.includes('3,9') && net.all.includes('4,9'), '④ 自分の道は道の網に入る', net.all.length);
    await pg.context().close();
  }

  // ===== ⑤ 岩山のデータと麓の小屋 =====
  {
    const exp = { 2: null, 4: null, 11: null, 999: null };
    for (const seed of Object.keys(exp)) {
      const pg = await boot(seed, rich(99999999, s => { s.mtn = { stage: 1 }; }));
      const g = await pg.evaluate(() => { const m = window.__clockseed.mtn(); return m.v2 ? { n: m.rock.length, ex: m.geo.ex, ey: m.geo.ey, anchor: m.geo.anchor, yard: m.geo.yard, rock: m.rock, foot: m.foot, moved: m.moved } : null; });
      if (!g) { ok(true, '⑤ seed ' + seed + '：岩山なし（v1 の町）'); await pg.context().close(); continue; }
      const rk = new Set(g.rock), yardOnRock = g.yard ? g.yard.tiles.filter(([x, y]) => rk.has(x + ',' + y)) : ['no yard'];
      const yardOnAnchor = g.yard ? g.yard.tiles.filter(([x, y]) => g.anchor.some(a => a[0] === x && a[1] === y)) : [];
      ok(yardOnRock.length === 0 && yardOnAnchor.length === 0, '⑤ seed ' + seed + '：小屋と線路の平地（4×2）が岩山・入口前に重ならない', JSON.stringify(g.yard && g.yard.hx), JSON.stringify(yardOnRock));
      const ft = { tx: Math.floor(g.foot.x / 16), ty: Math.floor((g.foot.y - 1) / 16) };
      ok(g.moved && g.yard && g.yard.tiles.some(([x, y]) => x === ft.tx - 1 && y === ft.ty) && g.yard.tiles.some(([x, y]) => x === ft.tx && y === ft.ty), '⑤ seed ' + seed + '：麓の鉱山の足元は小屋の平地の上', JSON.stringify(g.foot));
      // 小屋の高さ（約30ドット）ぶん上まで岩山に重ならない：足元の2マス上の行まで
      const hutTiles = []; for (let dy = 0; dy <= 1; dy++) for (const dx of [-1, 0]) hutTiles.push([ft.tx + dx, ft.ty - dy]);
      ok(hutTiles.every(([x, y]) => !rk.has(x + ',' + y)), '⑤ seed ' + seed + '：小屋の絵のマスは岩山でない', JSON.stringify(hutTiles));
      const why = await pg.evaluate(t => window.__clockseed.mtn().why(t[0], t[1]), g.yard.tiles[0]);
      ok(why.includes('小屋'), '⑤ seed ' + seed + '：小屋の平地には物を置けない', why);
      exp[seed] = { n: g.n, ex: g.ex, ey: g.ey, anchor: g.anchor, rock: g.rock.slice().sort().join(';') };
      await pg.context().close();
    }
    // Ver. 1.44 で記録した岩山（被覆・入口）と同じ：tests/e2e/data/mtn_v144.json
    const fs = require('fs'), ref = JSON.parse(fs.readFileSync(__dirname + '/data/mtn_v144.json', 'utf8'));
    for (const seed of Object.keys(ref)) {
      const a = ref[seed], c = exp[seed];
      ok(!!c && a.n === c.n && a.ex === c.ex && a.ey === c.ey && JSON.stringify(a.anchor) === JSON.stringify(c.anchor) && a.rock === c.rock, '⑤ seed ' + seed + '：岩山のデータ（被覆 ' + a.n + '・入口・アンカー）は Ver. 1.44 と同じ', c && c.n);
    }
  }

  ok(errs.length === 0, '⑥ JS エラー 0', errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fail ? '不合格 ' + fail : '全項目合格');
  process.exit(fail ? 1 : 0);
})();
