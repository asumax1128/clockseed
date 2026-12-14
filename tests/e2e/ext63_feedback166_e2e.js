// Ver. 1.66「フィードバック4件」の通しテスト（Ver. 1.66 実装指示）
//  A 収穫の気持ちよさ：作物が弧を描いて飛び出し、バウンドして消える／「ポン」の効果音（連続収穫で音程が上がり、間があくと戻る）／
//    土の粒・葉っぱ／変種は金色に光る
//  B 目標の帯の出来事表示は約2秒で目標に戻る
//  C 目標の帯・おねがい表示がカナタの声（一人称ぼく・語りかけ）
//  D お手伝いドリル：見学先の町でドリル → 自分のカケラは増える・自分のストックは増えない → 見学を終えるとお手伝いコード →
//    相手が受け取るとストックに入る（上限 43,200秒）→ 相手が次に町を開いたとき、カナタ「○○が手伝ってくれたよ」
//  E 版 Ver. 1.66・セーブ v26・GAME_ID はちょうど1回・JS エラー 0
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  async function boot(save, url = URL, w = 1180, h = 820) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    if (save) await ctx.addInitScript(v => { if (!sessionStorage.getItem('__boot')) { sessionStorage.setItem('__boot', '1'); localStorage.clear(); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(save));
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(url);
    await pg.waitForFunction(() => { try { return !!(window.__clockseed && window.__clockseed.goal); } catch (e) { return false; } }, null, { timeout: 20000 });
    await pg.waitForTimeout(600);
    return pg;
  }
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => f.split('.').reduce((o, p) => o[p], window.__clockseed)(...a), [f, a]);
  const unlock = pg => pg.evaluate(() => document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  const raw = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  let FRESH; { const pg = await boot(null); FRESH = await raw(pg); await pg.context().close(); }
  const town = (exp = 999999, f) => { const s = JSON.parse(JSON.stringify(FRESH)); s.seed = 2; s.tutorial.done = true; s.tutorial.step = 10; s.seenAt = Date.now(); s.townExp = exp; s.gold = 5000;
    s.guide = { met: true, opening: true, seen: 10, build: 2, r01: false };
    for (const k of ['mill', 'kitchen', 'bakery']) s.buildings[k] = { startedAt: 0, builtAt: 1, jobs: [], lv: 1 }; if (f) f(s); return s; };

  // ---------- E 版・セーブ・ビーコン ----------
  const html = fs.readFileSync('/home/user/clockseed/index.html', 'utf8');
  {
    const pg = await boot(null);
    ok((await pg.textContent('.tver')).trim() === 'Ver. 1.67', 'E タイトルの版が Ver. 1.67', await pg.textContent('.tver'));
    ok((await raw(pg)).saveVersion === 26, 'E セーブは v26 のまま');
    ok(html.split("var GAME_ID='clockseed';").length - 1 === 1, 'E 集計ビーコン（GAME_ID）がちょうど1回');
    await pg.context().close();
  }

  // ---------- A 収穫の気持ちよさ ----------
  {
    const T = Date.now();
    const pg = await boot(town(999999, s => { for (let i = 0; i < 4; i++) s.plots[i] = { crop: 'wheat', plantedAt: T - 9e6, readyAt: T - 1000 }; s.plots[3].v = 'sd01'; }));
    await unlock(pg);
    const tap = async i => { const c = await H(pg, 'plotCenter', i); await pg.mouse.click(c.x, c.y); };
    const n0 = (await H(pg, 'sound')).log.length;
    await tap(0); await pg.waitForTimeout(120);
    const mid = await pg.evaluate(() => ({ pop: document.querySelectorAll('#fxLayer .hvpop').length, dirt: document.querySelectorAll('#fxLayer .dirt').length, leaf: document.querySelectorAll('#fxLayer .leaf').length }));
    ok(mid.pop >= 1 && mid.dirt >= 1 && mid.leaf >= 1, 'A 収穫すると作物が飛び出し、土の粒と葉っぱが出る', JSON.stringify(mid));
    await pg.waitForTimeout(300); await tap(1); await pg.waitForTimeout(300); await tap(2);
    await pg.waitForTimeout(1600); await tap(3); await pg.waitForTimeout(150);
    const gold = await pg.evaluate(() => ({ pop: document.querySelectorAll('#fxLayer .hvpop.gold').length, glow: document.querySelectorAll('#fxLayer .hvglow').length, spk: document.querySelectorAll('#fxLayer .spk.gold').length }));
    ok(gold.pop >= 1 && gold.glow >= 1 && gold.spk >= 1, 'A 変種（まる小麦）は金色に光る', JSON.stringify(gold));
    const pops = (await H(pg, 'sound')).log.slice(n0).filter(x => x.name === 'hpop');
    ok(pops.length === 4 && pops.every(x => x.played), 'A 収穫ごとに「ポン」が鳴る（既存の効果音の仕組み）', JSON.stringify(pops));
    ok(pops[0].arg === 0 && pops[1].arg === 1 && pops[2].arg === 2, 'A 連続収穫で音程が上がる（0→1→2）', pops.map(x => x.arg).join(','));
    ok(pops[3].arg === 0, 'A 間があくと音程が元に戻る', pops[3] && pops[3].arg);
    const hv = (await H(pg, 'stage9')).hvLog.filter(e => !e.ring);
    ok(hv.length === 4 && hv.every(e => e.pop && e.dirt > 0 && e.leaf > 0), 'A 記録：毎回 弧・土・葉', hv.length);
    ok(hv.map(e => e.gold).join() === 'false,false,false,true', 'A 金色は変種だけ', hv.map(e => e.gold).join());
    await pg.waitForTimeout(1200);
    ok(await pg.evaluate(() => document.querySelectorAll('#fxLayer .hvpop').length) === 0, 'A 飛び出した作物は少しして消える');
    await pg.screenshot({ path: '/home/user/clockseed/screenshots/ext63_harvest.png' });
    await pg.context().close();
  }

  // ---------- B 出来事は約2秒で目標に戻る ----------
  {
    const pg = await boot(town());
    await H(pg, 'logNote', 'テストの出来事'); const g1 = await H(pg, 'goal');
    ok(g1.mode === 'event' && g1.shown === 'テストの出来事' && g1.evLeft > 1700 && g1.evLeft <= 2000, 'B 出来事の表示時間は2秒', JSON.stringify({ mode: g1.mode, evLeft: Math.round(g1.evLeft) }));
    await pg.waitForTimeout(1200); const g2 = await H(pg, 'goal');
    ok(g2.mode === 'event', 'B 1.2秒後はまだ出来事', g2.mode);
    await pg.waitForTimeout(1100); const g3 = await H(pg, 'goal');
    ok(g3.mode !== 'event' && g3.shown === g3.text, 'B 約2秒で目標に戻る', JSON.stringify({ mode: g3.mode, shown: g3.shown }));
    await pg.context().close();
  }

  // ---------- C カナタの声 ----------
  {
    const pg = await boot(town(0, s => { s.guide = { met: true, opening: true, seen: 0, build: 0, r01: false }; s.tutorial.done = false; s.tutorial.step = 0; }), URL + '&guide=1');
    const g = await H(pg, 'goal');
    ok(/植えてみよう！$/.test(g.text) && !/おねがい：/.test(g.text), 'C 目標の帯：「畑に小麦を植えてみよう！」（「カナタのおねがい：」ではない）', g.text);
    ok(!/カナタのおねがい：/.test(html), 'C 「カナタのおねがい：」の書き方が残っていない');
    for (const t of ['にんじんを育てて、町をLv2にしよう！', '時計塔で、ドリル5問に挑戦してみよう！', '製粉所で、小麦粉を作ってみよう！', '町に製粉所を建ててみよう！', 'が、なにか話したそうにしてるよ', 'に直せるよ！ タップして見てみて'])
      ok(html.includes(t), 'C 声の文：' + t);
    await pg.context().close();
  }

  // ---------- D お手伝いドリル ----------
  // 友だち（B）の町のコード（版2：町のID入り）
  const SB = town(999999, s => { s.trade.uid = 'FRND01'; s.drill.stock = 1000; });
  let bCode;
  { const pg = await boot(SB); const h = await H(pg, 'help'); bCode = h.myTown; ok(h.max === 43200, 'D ストックの上限は 43,200秒（12時間）', h.max);
    const d = await pg.evaluate(c => window.ClockseedCode.decodeTown(c), bCode); ok(d.ok && d.version === 2 && d.id === 'FRND01', 'D 町のコードに町のIDが入る（版2）', bCode, JSON.stringify(d));
    { const c = await H(pg, 'towerCenter'); await pg.mouse.click(c.x, c.y); await pg.waitForTimeout(300);
      const st = await pg.evaluate(() => { const e = document.querySelector('#drillPanel .dstat span'); return e ? e.textContent.trim() : null; });
      ok(st === '16:40 / 12時間', 'D 上限の表示は「/ 12時間」（ストック量は分:秒のまま）', st); }
    await pg.context().close(); }
  // 自分（A）が見学してドリル
  const SA = town(999999, s => { s.trade.uid = 'HELPR1'; s.drill.stock = 500; s.drill.shards = 10; });
  let helpCode;
  {
    const pg = await boot(SA);
    await pg.evaluate(() => document.getElementById('tradeHud').click()); await pg.waitForTimeout(200);
    await pg.locator('#visitInput').fill(bCode); await pg.locator('#visitGo').click(); await pg.waitForTimeout(400);
    ok((await H(pg, 'help')).visiting && await pg.isVisible('#visitHelp'), 'D 見学中に「お手伝いドリル」ボタン', await pg.textContent('#visitHelp'));
    await pg.locator('#visitHelp').click(); await pg.waitForTimeout(200);
    ok((await pg.textContent('#drillTitle')).trim() === 'お手伝いドリル' && await pg.isVisible('#helpStat') && !(await pg.isVisible('#drillSkipBtn')), 'D お手伝いドリルの画面（時短を使う・図鑑は出さない）', await pg.textContent('#helpStat'));
    await pg.locator('#drillStartBtn').click(); await pg.waitForTimeout(300);
    for (let k = 0; k < 5; k++) { await pg.waitForSelector('#drillBody .choice:not([disabled])', { timeout: 6000 }); const i = await H(pg, 'drillAnswerIndex'); await pg.locator('#drillBody .choice').nth(i).click(); await pg.waitForTimeout(1100); }
    const h = await H(pg, 'help');
    ok(h.cur.n === 5 && h.cur.sec > 0, 'D 5問ぶんの時短が「とどける分」にたまる', JSON.stringify(h.cur));
    ok(h.stock === 500, 'D 自分のストックは増えない', h.stock);
    ok(h.shards > 10, 'D 自分のカケラは増える', h.shards);
    const own = await raw(pg); ok(own.drill.shards === h.shards && own.drill.stock === 500 && own.trade.uid === 'HELPR1', 'D 見学中もカケラは自分のセーブに入る（町は相手のまま変えない）', own.drill.shards);
    const sec = h.cur.sec;
    await pg.locator('#drillClose').click(); await pg.waitForTimeout(150);
    await pg.locator('#visitEnd').click(); await pg.waitForTimeout(400);
    const h2 = await H(pg, 'help');
    ok(!h2.visiting && h2.out.length === 1 && h2.out[0].to === 'FRND01' && h2.out[0].sec === sec && h2.out[0].n === 5, 'D 見学を終えると、お手伝いの成果が残る（あて先＝友だちの町）', JSON.stringify(h2.out));
    ok(await pg.isVisible('#helpName') && (await pg.inputValue('#helpCode')) === '', 'D 名前を入れるまでコードは出ない');
    await pg.locator('#helpName').fill('ハルト'); await pg.locator('#helpName').dispatchEvent('change'); await pg.waitForTimeout(150);
    helpCode = await pg.inputValue('#helpCode');
    const dh = await pg.evaluate(c => window.ClockseedCode.decodeHelp(c), helpCode);
    ok(/^TOKI-HELP-/.test(helpCode) && dh.ok && dh.name === 'ハルト' && dh.to === 'FRND01' && dh.from === 'HELPR1' && dh.sec === sec, 'D お手伝いコード（名前・あて先・時短）', helpCode, JSON.stringify(dh));
    // 自分あてのコードは受け取れない
    await pg.locator('#helpInput').fill(helpCode); await pg.locator('#helpRecv').click(); await pg.waitForTimeout(100);
    ok(/受け取れません|ほかの町/.test(await pg.textContent('#helpMsg')), 'D 自分では受け取れない', await pg.textContent('#helpMsg'));
    await pg.locator('#visitInput').fill(helpCode); await pg.locator('#visitGo').click(); await pg.waitForTimeout(100);
    ok(/お手伝いを受け取る/.test(await pg.textContent('#visitMsg')), 'D 見学の欄にお手伝いコードを入れると、受け取る場所を案内', await pg.textContent('#visitMsg'));
    await pg.context().close();
  }
  // 友だち（B）が受け取る → 次に開いたときにカナタが伝える
  {
    const pg = await boot(SB, URL + '&guide=1');
    await pg.evaluate(() => document.getElementById('tradeHud').click()); await pg.waitForTimeout(200);
    await pg.locator('#helpInput').fill(helpCode); await pg.locator('#helpRecv').click(); await pg.waitForTimeout(150);
    const h = await H(pg, 'help');
    const dh = await pg.evaluate(c => window.ClockseedCode.decodeHelp(c), helpCode);
    ok(h.stock === 1000 + dh.sec && h.inn.length === 1, 'D 友だちのストックに入る', h.stock, dh.sec);
    ok(/ハルト/.test(await pg.textContent('#helpMsg')), 'D 受け取りのメッセージに名前', await pg.textContent('#helpMsg'));
    await pg.locator('#helpInput').fill(helpCode); await pg.locator('#helpRecv').click(); await pg.waitForTimeout(100);
    ok(/もう受け取って/.test(await pg.textContent('#helpMsg')) && (await H(pg, 'help')).stock === h.stock, 'D 同じコードは2回受け取れない');
    ok((await raw(pg)).drill.stock === h.stock, 'D 受け取りはセーブされる');
    // 次に町を開く
    await pg.reload(); await pg.waitForFunction(() => { try { return !!(window.__clockseed && window.__clockseed.goal); } catch (e) { return false; } }); await pg.waitForTimeout(2500);
    const g = await H(pg, 'guide');
    const lines = g.talk ? g.talk.lines.map(l => Array.isArray(l) ? l[1] : (l.text || l)).join(' ') : '';
    ok(g.talk && g.talk.title === 'カナタ' && /ハルトが手伝ってくれたよ/.test(JSON.stringify(g.talk)), 'D 次に開いたとき、カナタ「ハルトが手伝ってくれたよ」', JSON.stringify(g.talk));
    await pg.screenshot({ path: '/home/user/clockseed/screenshots/ext63_help_news.png' });
    ok((await H(pg, 'help')).news.length === 0, 'D 伝えたら知らせは消える');
    await pg.context().close();
  }
  // 上限：受け取っても 43,200秒で頭打ち
  {
    const pg = await boot(town(999999, s => { s.trade.uid = 'FRND01'; s.drill.stock = 43000; }));
    const r = await H(pg, 'helpReceive', helpCode);
    const h = await H(pg, 'help');
    ok(r.ok && h.stock === 43200 && r.got === 200, 'D 受け取っても 43,200秒で頭打ち', JSON.stringify(r), h.stock);
    const other = await pg.evaluate(() => window.ClockseedCode.encodeHelp({ to: 'OTHER9', from: 'ZZZZZ1', helpId: 'ABCDEFGH', sec: 300, n: 5, day: 1, name: 'ミナ' }));
    const r2 = await H(pg, 'helpReceive', other); ok(!r2.ok && /ほかの町/.test(r2.msg), 'D ほかの町あてのお手伝いは受け取れない', r2.msg);
    await pg.context().close();
  }

  ok(errs.length === 0, 'E JS エラー 0', errs.slice(0, 5));
  await b.close();
  console.log(fail ? '\n不合格 ' + fail + ' 件' : '\nすべて合格');
  process.exit(fail ? 1 : 0);
})();
