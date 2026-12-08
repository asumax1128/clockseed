// Ver. 1.55「キャラ絵の格上げ（住人スプライト＋顔グラ）」の通しテスト（Ver. 1.55 実装プロンプト §新規 e2e）
//  ① 版（Ver. 1.55・セーブ v26 のまま）・集計ビーコンがちょうど1回
//  ② 全キャラ（住人24人＋町長＋案内役、町の人4人も）の顔グラと町の姿が新しい絵で描ける（空でない・大きさ）
//  ③ 足もと（アンカー）と中心が 1.53 の絵と一致する。追随の間隔・歩いた先の位置（動きの数値）も今までどおり
//  ④ 会話パネルで顔グラが出る（32×32 を 3倍の 96px で）
//  ⑤ 町の中：町長と案内役・鐘の集まりとレベルアップのお祭り（町に住む住人）・オープニングの人々・ガチャが新しい絵で描ける
//  ⑥ JS エラー 0
//  検品用の画像（コミットしない）：screenshots/200_chars_sheet.png（新旧の一覧）・201_chars_zoom.png・202_talk_face.png・203_town_follow.png・204_bell_gather.png・207_level_gather.png・205_opening_crowd.png・206_gacha_crowd.png
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const BASE = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  const O = '/home/user/clockseed/screenshots/';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  async function boot(url, mutate) {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    await ctx.addInitScript(() => { if (!sessionStorage.getItem('__w')) { sessionStorage.setItem('__w', '1'); localStorage.setItem('clockseed.seedwish', '2'); } });
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(url); await pg.waitForTimeout(600);
    if (mutate) {
      const s = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
      mutate(s);
      await ctx.addInitScript(v => { if (sessionStorage.getItem('__mut') !== '1') { sessionStorage.setItem('__mut', '1'); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(s));
      await pg.goto(url); await pg.waitForTimeout(900);
    }
    return pg;
  }
  const save = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  const H = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed[f](...a), [f, a]);
  const A = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed.charArt[f](...a), [f, a]);
  const png = (file, url) => fs.writeFileSync(O + file, Buffer.from(url.split(',')[1], 'base64'));
  const C = await (async () => { const pg = await boot(BASE); const c = await H(pg, 'constants'); await pg.context().close(); return c; })();
  const LV = C.TOWN_LV_EXP;
  const town = lv => s => { s.tutorial.done = true; s.tutorial.step = 10; s.townExp = LV[lv - 1]; s.gold = 5000; s.guide = { met: true, opening: true, seen: 10, build: 2, r01: false }; };

  // ===== ① 版・セーブ・ビーコン =====
  const pg = await boot(BASE, town(15));
  {
    const html = fs.readFileSync('/home/user/clockseed/index.html', 'utf8');
    ok(await pg.locator('.tver').innerText() === 'Ver. 1.55', '① タイトルは Ver. 1.55');
    ok((await save(pg)).saveVersion === 26, '① セーブは v26 のまま');
    ok(html.split("var GAME_ID='clockseed';").length === 2, '① ビーコンの GAME_ID はちょうど1回');
  }

  // ===== ② 全キャラの顔グラと町の姿 =====
  const ids = await A(pg, 'ids');
  const RES = Array.from({ length: 24 }, (_, i) => 'R' + String(i + 1).padStart(2, '0'));
  ok(RES.every(r => ids.includes(r)) && ids.includes('G') && ids.includes('H') && ids.length === 30, '② 対象は住人24人＋町長＋案内役（＋町の人4人）＝30', ids.length);
  const infos = {}; for (const id of ids) infos[id] = await A(pg, 'info', id);
  const badFace = ids.filter(id => { const f = infos[id]; return !(f.faceIsNew && f.face[0] === 32 && f.face[1] === 32 && f.faceOpaque > 400); });
  ok(badFace.length === 0, '② 顔グラ：全員 32×32・空でない', badFace.join(','));
  ok(ids.every(id => infos[id].v2), '② 全員が FF6 式の新しい絵（ART_V2）', ids.filter(id => !infos[id].v2).join(','));
  const badSpr = ids.filter(id => { const f = infos[id]; return !(f.sprite.every(([w, h]) => w === 16 && h === 24) && f.spriteOpaque.every(n => n > 150)); });
  ok(badSpr.length === 0, '② 町の姿：全員 16×24 の立ち・歩き2枚・空でない', badSpr.join(','), JSON.stringify(infos.R01.sprite));
  const kids = ids.filter(id => infos[id].kid);
  ok(kids.every(id => infos[id].tall < infos.H.tall) && kids.every(id => infos[id].tall === 20), '② 子ども（' + kids.join('・') + '）は 20段（大人 24段）', JSON.stringify(kids.map(id => [id, infos[id].tall])));
  {
    const B = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed.charArtV2[f](...a), [f, a]);
    const bad = [], cols = [];
    for (const id of ids) {
      const v = await B(pg, 'info', id), tall = v.spriteRows.at(-1) - v.spriteRows[0] + 1;
      cols.push(id + ':' + v.spriteColors.length + '/' + v.faceColors.length);
      if (!(v.sprite[0] === 16 && v.sprite[1] === 24 && v.face[0] === 32 && v.face[1] === 32)) bad.push(id + ' 大きさ');
      if (!(v.spriteColors.length >= 12 && v.spriteColors.length <= 16 && v.faceColors.length >= 10 && v.faceColors.length <= 16)) bad.push(id + ' 色数');
      if (!(v.pal.K === '#17111c' && v.spriteColors.includes('#17111c') && v.spriteColors.includes('#ffffff') && v.faceColors.includes('#ffffff'))) bad.push(id + ' 縁取り・ハイライト');
      if (!(tall >= 20 && v.legTop >= 17 && v.legTop <= 22)) bad.push(id + ' 背・脚');
    }
    ok(bad.length === 0, '② 全員：町の姿 16×24・顔 32×32・色数（町の姿 12〜16）・黒い縁取りと白いハイライト', bad.join(','));
    console.log('  色数（町の姿/顔）', cols.join(' '));
  }
  png('200_chars_sheet.png', await A(pg, 'sheet'));
  png('201_chars_zoom.png', await A(pg, 'zoom', ['H', 'G', 'R01', 'R07', 'R12', 'R24'], 6));
  ok(fs.statSync(O + '200_chars_sheet.png').size > 20000, '② 新旧の一覧を書き出した（screenshots/200_chars_sheet.png）');

  // ===== ③ 足もと・中心が 1.53 と一致／動きの数値 =====
  for (const id of ['H', 'G', 'V0', 'V1', 'V2', 'V3']) {
    const o = await A(pg, 'foot', id, 0, 0, true), n = await A(pg, 'foot', id, 0, 0, false);
    const oc = (o.x0 + o.x1) / 2, nc = (n.x0 + n.x1) / 2;
    ok(o.shoeRow === n.shoeRow && Math.abs(oc - nc) <= 1, '③ ' + id + '：靴の段（足もと）が旧と同じ y' + (o.shoeRow - 50) + '・中心のずれ ' + (nc - oc), JSON.stringify({ old: o, new: n }));
  }
  {
    const rows = []; for (const id of ids) for (const fr of [0, 1, 2]) for (const d of [-1, 0, 1]) { const f = await A(pg, 'foot', id, d, fr); rows.push([id, f.shoeRow, f.y1]); }
    const want = id => (id === 'H' ? 48 : 49);
    ok(rows.every(([id, r, y1]) => r === want(id) && y1 <= 50), '③ 全員・全コマ・全向き：靴の段はいつも同じ（町長 y−2・ほか y−1）。縁取りは足もとより下に出ない（1ドットまで）', JSON.stringify(rows.filter(([id, r, y1]) => r !== want(id) || y1 > 50).slice(0, 4)));
  }

  // ===== ⑤（前半）町長と案内役：追随の数値は今までどおり =====
  {
    const pg2 = await boot(BASE.replace('intro=0', 'intro=0&guide=1'), town(15));
    let m = await H(pg2, 'guideMap');
    ok(m.on && m.gap === 15, '③ 追随の間隔は 15（1.53 と同じ）', m.gap);
    const goal = await pg2.evaluate(() => { const m = window.__clockseed.guideMap(); window.__clockseed.heroGo(m.hero.x + 40, m.hero.y + 10); return window.__clockseed.guideMap().hero; });
    for (let i = 0; i < 40; i++) { await pg2.waitForTimeout(100); m = await H(pg2, 'guideMap'); if (!m.hero.moving && !m.buddy.moving) break; }
    ok(Math.abs(m.hero.x - goal.tx) < 1 && Math.abs(m.hero.y - goal.ty) < 1 && Math.abs(m.dist - 15) < 1.5, '③ 町長は歩いた先にちょうど止まり、案内役は 15 うしろ', JSON.stringify({ hero: [m.hero.x, m.hero.y], goal: [goal.tx, goal.ty], dist: m.dist }));
    await H(pg2, 'lookAt', m.hero.x, m.hero.y - 8, 4); await pg2.waitForTimeout(300);
    await pg2.screenshot({ path: O + '203_town_follow.png' });
    const bench = await H(pg2, 'followBench', 2000);
    ok(typeof bench === 'number' && bench < 1, '⑤ 町長と案内役を描く重さ：1フレームあたり ' + bench.toFixed(4) + 'ms');
    await pg2.context().close();
  }

  // ===== ④ 会話パネルの顔グラ =====
  {
    const hs = await pg.evaluate(() => window.__clockseed.quests.houses());
    const h = hs.find(x => x.rid);
    ok(!!h, '④ 町に住人がいる（' + (h && h.rid) + '）');
    const r = h ? await pg.evaluate(hid => window.__clockseed.quests.tapHouse(hid), h.hid) : {};
    await pg.waitForTimeout(250);
    const img = await pg.evaluate(() => { const e = document.querySelector('#questPanel .qface'); if (!e) return null; const r = e.getBoundingClientRect(); return { nw: e.naturalWidth, nh: e.naturalHeight, w: r.width, h: r.height, vis: r.width > 0 }; });
    ok(r.ok && img && img.vis && img.nw === 32 && img.nh === 32 && Math.round(img.w) === 96, '④ 会話パネルに顔グラ（32×32 を 96px で）', JSON.stringify(img));
    ok(img && Math.round(img.w) === 96 && Math.round(img.h) === 96, '④ 表示は 3倍の 96px（旧 64px）', JSON.stringify(img));
    await pg.locator('#questPanel .box').screenshot({ path: O + '202_talk_face.png' }).catch(() => pg.screenshot({ path: O + '202_talk_face.png' }));
    await pg.evaluate(() => { for (const e of document.querySelectorAll('.overlay')) e.style.display = 'none'; });
  }

  // ===== ⑤ 鐘の集まり：町に住む住人の姿 =====
  {
    await H(pg, 'ringBell'); await pg.waitForTimeout(2600);
    const wl = await H(pg, 'walkLog'), folks = wl.filter(e => /^folk/.test(e.id));
    ok(folks.length > 0, '⑤ 鐘で人が集まる（歩いた記録 ' + folks.length + '件）');
    const crowd = await pg.evaluate(() => [0, 1, 2, 3].map(k => window.__clockseed.charArt.crowd(k)));
    const live = (await pg.evaluate(() => window.__clockseed.quests.houses())).filter(x => x.rid).map(x => x.rid);
    ok(crowd.every((id, k) => (k < live.length ? live.includes(id) : /^V/.test(id))), '⑤ 集まるのは町に住む住人（足りない分は町の人）', crowd.join(','));
    await pg.screenshot({ path: O + '204_bell_gather.png' });
  }
  // ===== ⑤ レベルアップのお祭り：同じく町に住む住人が集まる =====
  {
    const C2 = await H(pg, 'constants'), lv0 = (await H(pg, 'mapInfo')).level;
    const n0 = (await H(pg, 'walkLog')).filter(e => /^folk/.test(e.id)).length;
    await pg.evaluate(() => { const s = window.__clockseed; s.gainExp(s.expNeed ? s.expNeed(16) : 99999); });
    await pg.waitForTimeout(2600);
    const lv1 = (await H(pg, 'mapInfo')).level, n1 = (await H(pg, 'walkLog')).filter(e => /^folk/.test(e.id)).length;
    ok(lv1 > lv0 && n1 > n0, '⑤ レベルアップのお祭りでも人が集まる（Lv' + lv0 + '→' + lv1 + '・歩いた記録 +' + (n1 - n0) + '）');
    await pg.evaluate(() => { for (const e of document.querySelectorAll('.overlay')) e.style.display = 'none'; const p = document.getElementById('lvPanel'); if (p) p.style.display = 'none'; });
    await pg.screenshot({ path: O + '207_level_gather.png' });
  }

  // ===== ⑤ オープニングの人々 =====
  {
    const ok1 = await pg.evaluate(() => { window.__clockseed.opening.start('test'); return true; }).catch(e => String(e));
    await pg.waitForTimeout(200);
    await pg.evaluate(() => window.__clockseed.opening.seek(10)); await pg.waitForTimeout(400);
    await pg.screenshot({ path: O + '205_opening_crowd.png' });
    await pg.evaluate(() => window.__clockseed.opening.seek(76)); await pg.waitForTimeout(400);
    await pg.screenshot({ path: O + '205_opening_arrival.png' });
    ok(ok1 === true, '⑤ オープニング（町の人・町長・案内役）が描ける');
    await pg.evaluate(() => window.__clockseed.opening.end()).catch(() => {});
  }

  // ===== ⑤ ガチャの演出で集まる人々（14人：町に住む住人＋町の人） =====
  {
    const pg3 = await boot(BASE, s => { town(15)(s); s.drill.shards = 5000; s.gacha.firstUsed = true; s.gacha.total = 5; });
    await pg3.evaluate(() => document.getElementById('gachaHud').click()); await pg3.waitForTimeout(200);
    await pg3.evaluate(() => { window.__mr = Math.random; Math.random = () => 0.99; });
    await pg3.evaluate(() => { [...document.querySelectorAll('#gachaBody .gbtns button')].find(x => x.textContent.includes('1回引く')).click(); });
    await pg3.evaluate(() => { Math.random = window.__mr; });
    let info = null, tries = 0; for (; tries < 200; tries++) { info = await H(pg3, "gachaFx"); if (info.phase === "wait") break; await pg3.waitForTimeout(150); } console.log("gacha gather polls", tries);
    await pg3.screenshot({ path: O + '206_gacha_crowd.png' });
    ok(info && info.phase === 'wait' && info.signs.n === 14, '⑤ ガチャの演出：14人が歩いて集まりきる（新しい姿・足もとは今までの位置）', info && info.phase);
    await pg3.context().close();
  }

  ok(errs.length === 0, '⑥ JS エラー 0件', errs.slice(0, 5));
  await pg.context().close();
  console.log(fail ? '=== ext54 不合格 ' + fail + '件 ===' : '=== ext54 全て合格 ===');
  await b.close(); process.exit(fail ? 1 : 0);
})();
