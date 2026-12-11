// Ver. 1.55「キャラ絵の格上げ（住人スプライト＋顔グラ）」の通しテスト（Ver. 1.55 実装プロンプト §新規 e2e）
//  ① 版（Ver. 1.58・セーブ v26 のまま）・集計ビーコンがちょうど1回
//  ② 全キャラ（住人24人＋町長＋案内役、町の人4人も）の顔グラと町の姿が新しい絵で描ける（空でない・大きさ）
//  ②'' Ver. 1.58：町の姿は監督の sprites158.json の全身スプライト（9コマ：c0 正面・c1 背面・c2 右向き横 × r0 立ち・r1 左足・r2 右足）。
//      全30人の size が一致・9コマがそろう・1コマの色は24色以内・画素がファイルと1つずつ同じ（データも焼いた絵も）・旧 sprite と legTop は無い・顔は無傷
//  ③ 足もと（アンカー）：全員・全コマ・全向きで足もとの段が 1.57 と同じ（町長 y−1・ほか y）・高さ32ワールドpx・立ちの足もとの中心が x。追随の間隔・歩いた先の位置（動きの数値）も今までどおり
//  ⑤' Ver. 1.58：歩くとコマが 0→1→0→2 と回る（実フレーム r0・r1・r2）・横へ歩くと横向き（c2。左は左右反転）・止まると正面の立ち。背面は焼いてあるが向きの判定からは使わない
//  ④ 会話パネルで顔グラが出る（Ver. 1.57：128×128 を等倍の 128px で。パネルを出しても世界の位置は変わらない。会話の記録など小さい顔は 1/4 の 32px。スマホ幅 600px 以下では会話パネルの顔だけ 96px）
//  ②' Ver. 1.57：顔グラは監督の faces128.json（128×128・1人24色以内）。町の人 V0・V1・V3 は新しい顔に合わせて町の姿も描き直し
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
    ok(await pg.locator('.tver').innerText() === 'Ver. 1.61', '① タイトルは Ver. 1.59');
    ok((await save(pg)).saveVersion === 26, '① セーブは v26 のまま');
    ok(html.split("var GAME_ID='clockseed';").length === 2, '① ビーコンの GAME_ID はちょうど1回');
  }

  // ===== ② 全キャラの顔グラと町の姿 =====
  const ids = await A(pg, 'ids');
  const RES = Array.from({ length: 24 }, (_, i) => 'R' + String(i + 1).padStart(2, '0'));
  ok(RES.every(r => ids.includes(r)) && ids.includes('G') && ids.includes('H') && ids.length === 30, '② 対象は住人24人＋町長＋案内役（＋町の人4人）＝30', ids.length);
  const infos = {}; for (const id of ids) infos[id] = await A(pg, 'info', id);
  const badFace = ids.filter(id => { const f = infos[id]; return !(f.faceIsNew && f.face[0] === 128 && f.face[1] === 128 && f.faceOpaque > 6400); });
  ok(badFace.length === 0, '② 顔グラ：全員 128×128・空でない（不透明 6400 画素より多い）', badFace.join(','));
  ok(ids.every(id => infos[id].v2), '② 全員が FF6 式の新しい絵（ART_V2）', ids.filter(id => !infos[id].v2).join(','));
  {
    const B = (pg, f, ...a) => pg.evaluate(([f, a]) => window.__clockseed.charArtV2[f](...a), [f, a]);
    const SJ = ['/home/user/clockseed/docs/sprites158.json'].find(f => fs.existsSync(f));   // 監督から受け取った全身スプライトの元データ
    const SP = SJ ? JSON.parse(fs.readFileSync(SJ, 'utf8')) : null;
    ok(!!SP && Object.keys(SP).length === 30 && ids.every(id => SP[id]), "②'' sprites158.json に30人ぶんがある", SP && Object.keys(SP).length);
    const FR = ['r0c0', 'r0c1', 'r0c2', 'r1c0', 'r1c1', 'r1c2', 'r2c0', 'r2c1', 'r2c2'];
    const bad = { size: [], frames: [], colors: [], pixels: [], baked: [], old: [], drawn: [], face: [] }, pals = [];
    for (const id of ids) {
      const v = await B(pg, 'info', id), want = SP && SP[id], f = infos[id];
      pals.push([id, v.palCount]);
      if (!(want && v.size[0] === want.size[0] && v.size[1] === want.size[1])) bad.size.push(id + ':' + v.size);
      if (!(FR.every(k => v.frames[k] && v.frames[k].w === v.size[0] && v.frames[k].h === v.size[1] && v.frames[k].wide) && Object.keys(v.frames).length === 9)) bad.frames.push(id);
      const over = FR.filter(k => !(v.frames[k] && v.frames[k].colors.length <= 24)); if (over.length) bad.colors.push(id + ':' + over.join('/'));
      if (!(v.keys.join() === 'size,pal,frames,face')) bad.old.push(id + ':' + v.keys.join('/'));   // 旧 sprite（16×24）と legTop は無い
      if (!(v.face[0] === 128 && v.face[1] === 128 && v.faceColors.length >= 10 && v.faceColors.length <= 24)) bad.face.push(id);
      if (!(f.sprite.every(([w, h]) => w === v.size[0] && h === v.size[1]) && f.spriteOpaque.every(n => n > 300) && Math.abs(f.drawn[1] - 32) < 1e-9 && Math.abs(f.drawn[0] - 32 * v.size[0] / v.size[1]) < 1e-9)) bad.drawn.push(id + ':' + JSON.stringify(f.drawn));
      if (want) {
        // データ（文字と pal）とファイルの画素が1つずつ同じ
        for (const k of FR) { const got = await B(pg, 'frame', id, k), w = want.frames[k]; let n = 0;
          w.rows.forEach((r, y) => [...r].forEach((ch, x) => { const e = ch === '.' ? null : w.pal[ch].toLowerCase(); if (!got || got[y][x] !== e) n++; })); if (n) bad.pixels.push(id + ' ' + k + ':' + n); }
        // 焼いた絵（キャンバス）も同じ：正面 c0・背面 c1・右向き c2・左向き＝c2 の左右反転
        for (const [dir, col, mir] of [[0, 'c0', false], ['back', 'c1', false], [1, 'c2', false], [-1, 'c2', true]]) for (const fr of [0, 1, 2]) {
          const got = await A(pg, 'pixels', id, dir, fr), w = want.frames['r' + fr + col], W = want.size[0]; let n = 0;
          w.rows.forEach((r, y) => [...r].forEach((ch, x) => { const e = ch === '.' ? null : w.pal[ch].toLowerCase(), gx = mir ? W - 1 - x : x; if (got[y][gx] !== e) n++; }));
          if (n) bad.baked.push(id + ' ' + dir + '/' + fr + ':' + n); }
      }
    }
    ok(bad.size.length === 0, "②'' 全30人の大きさが sprites158.json と一致（幅20〜25×高さ37〜40）", bad.size.join(','));
    ok(bad.frames.length === 0, "②'' 9コマ（r0c0〜r2c2）がすべてそろう（どのコマも同じ大きさ）", bad.frames.join(','));
    ok(bad.colors.length === 0, "②'' どのコマも使う色は24色以内", bad.colors.join(','));
    ok(bad.pixels.length === 0, "②'' 9コマの画素が sprites158.json と1つずつ同じ（pal の文字の付け替えで色が変わっていない）", bad.pixels.slice(0, 6).join(','));
    ok(bad.baked.length === 0, "②'' 焼いた絵も同じ：正面 c0・背面 c1（焼いておく）・右向き c2・左向き＝c2 の左右反転", bad.baked.slice(0, 6).join(','));
    ok(bad.old.length === 0, "②'' 旧 sprite（16×24）と legTop は無い（size・pal・frames・face だけ）", bad.old.join(','));
    ok(bad.face.length === 0, "②'' 顔：128×128・24色以内（pal の色が増えても顔は変わらない）", bad.face.join(','));
    ok(bad.drawn.length === 0, "②'' 焼いた絵はネイティブの大きさのまま・空でない・描く大きさは高さ32ワールドpx（幅は縦横比どおり）", bad.drawn.join(','));
    const pc = pals.map(p => p[1]).sort((a, b) => a - b);
    console.log('  統合後の pal の色数（顔24＋町の姿）', 'min ' + pc[0] + '・中央 ' + (pc.length % 2 ? pc[(pc.length - 1) / 2] : (pc[pc.length / 2 - 1] + pc[pc.length / 2]) / 2) + '・max ' + pc[pc.length - 1], pals.map(p => p.join(':')).join(' '));
    // 向きとコマ → 使う絵（drawChar の dir の意味は −1／0／1 のまま。背面 c1 は焼いてあるだけ）
    const pk = []; for (const id of ids) for (const fr of [0, 1, 2]) for (const [dir, key, flip] of [[0, 'c0', false], [1, 'c2', false], [-1, 'c2', true], ['back', 'c1', false]]) { const r = await A(pg, 'pick', id, dir, fr); if (!(r.key === 'r' + fr + key && r.flip === flip)) pk.push(id + ' ' + dir + '/' + fr + ':' + r.key + (r.flip ? '反転' : '')); }
    ok(pk.length === 0, "②'' 向き・コマの対応：dir 0＝正面 c0・dir 1＝右向き c2・dir −1＝c2 の左右反転／frame 0・1・2＝r0・r1・r2", pk.slice(0, 6).join(','));
    // 顔は 1.57 の faces128.json と1画素ずつ同じ（ファイルがあるときだけ）
    const FJ = ['/home/user/clockseed/docs/faces128.json'].find(f => fs.existsSync(f));   // 監督から受け取った顔グラの元データ
    if (FJ) {
      const F64 = JSON.parse(fs.readFileSync(FJ, 'utf8')), diff = [];
      for (const id of Object.keys(F64)) { const a = await pg.evaluate(id => window.__clockseed.charArtV2.face(id), id);
        let n = 0; F64[id].face.forEach((r, y) => [...r].forEach((ch, x) => { const want = ch === '.' ? null : F64[id].pal[ch].toLowerCase(); if (a[y][x] !== want) n++; })); if (n) diff.push(id + ':' + n); }
      ok(Object.keys(F64).length === 30 && diff.length === 0, "②' 顔グラ30人ぶんが faces128.json と1画素ずつ同じ（顔データは無傷）", diff.join(','));
    } else console.log("  （faces128.json が無いので画素の照合は省略）");
  }
  png('200_chars_sheet.png', await A(pg, 'sheet'));
  png('201_chars_zoom.png', await A(pg, 'zoom', ['H', 'G', 'R01', 'R07', 'R12', 'R24'], 6));
  ok(fs.statSync(O + '200_chars_sheet.png').size > 20000, '② 新旧の一覧を書き出した（screenshots/200_chars_sheet.png）');

  // ===== ③ 足もと（アンカー）：Ver. 1.58 の全身スプライトでも 1.57 と同じ =====
  {
    const rows = [], cen = [];
    for (const id of ids) for (const fr of [0, 1, 2]) for (const d of [-1, 0, 1]) {
      const f = await A(pg, 'foot', id, d, fr);
      rows.push([id, d, fr, f.y1, f.y0, f.smooth]);
      if (fr === 0) cen.push([id, d, (f.bx0 + f.bx1 + 1) / 2 - 30]);
    }
    const want = id => (id === 'H' ? 49 : 50);
    const bad = rows.filter(([id, d, fr, y1, y0]) => y1 !== want(id) || y1 - y0 + 1 > 32 || y1 - y0 + 1 < 29);
    ok(bad.length === 0, '③ 全員・全コマ・全向き：足もとの段は 1.57 と同じ（(x, y) に描くと絵の下の縁が y＋1：町長 y−1・ほか y）・高さは32ワールドpx', JSON.stringify(bad.slice(0, 4)));
    const off = cen.filter(([, , dx]) => Math.abs(dx) > 1);
    ok(off.length === 0, '③ 立ちの足もとの中心が x（ずれ 1 ワールドpx まで。正面・右向き・左向き）', JSON.stringify(off.slice(0, 4)), 'ずれの最大 ' + Math.max(...cen.map(c => Math.abs(c[2]))));
    ok(rows.every(r => r[5] === true), '③ drawChar は描くときだけなめらか補間を切り、元に戻す（ドットのまま縮小）');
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
    // ===== ⑤' Ver. 1.58：歩くと実フレームが 0→1→0→2 と回る・横へ歩くと横向き（左は左右反転） =====
    const walk = async dx => {
      await A(pg2, 'trace', true);
      await pg2.evaluate(dx => { const m = window.__clockseed.guideMap(); window.__clockseed.heroGo(m.hero.x + dx, m.hero.y); }, dx);
      await pg2.waitForTimeout(1000);
      return A(pg2, 'traceGet');
    };
    const tR = await walk(70), tL = await walk(-70);
    for (let i = 0; i < 40; i++) { await pg2.waitForTimeout(100); m = await H(pg2, 'guideMap'); if (!m.hero.moving && !m.buddy.moving) break; }
    await A(pg2, 'trace', true); await pg2.waitForTimeout(400); const tS = await A(pg2, 'traceGet'); await A(pg2, 'trace', false);
    const frs = (tr, id) => { const out = []; for (const e of tr) if (e[0] === id && out[out.length - 1] !== e[2]) out.push(e[2]); return out; };
    const cycleOk = seq => { const ok1 = seq.every((f, i) => i === 0 || [[1, 0], [0, 2], [2, 0], [0, 1]].some(([a, b]) => seq[i - 1] === a && f === b)); return ok1 && seq.join('').includes('1020'); };
    const sR = frs(tR, 'H'), sL = frs(tL, 'H'), gR = frs(tR, 'G');
    ok(cycleOk(sR) && cycleOk(sL), "⑤' 町長：歩いているあいだ、コマは 0→1→0→2→0→1… と回る（walkFrame の [1,0,2,0] のまま）", sR.join(''), sL.join(''));
    ok(gR.length > 2 && cycleOk(gR), "⑤' 案内役も同じ回り方", gR.join(''));
    const keyOk = (tr, id, dir, flip) => { const e = tr.filter(x => x[0] === id && x[1] === dir); return e.length > 0 && e.every(x => x[3] === 'r' + x[2] + 'c2' && x[4] === flip); };
    ok(keyOk(tR, 'H', 1, false) && tR.filter(x => x[0] === 'H').every(x => x[1] === 1), "⑤' 右へ歩く町長は右向き横（c2）の r0・r1・r2", JSON.stringify(tR.filter(x => x[0] === 'H').slice(0, 3)));
    ok(keyOk(tL, 'H', -1, true) && tL.filter(x => x[0] === 'H').some(x => x[1] === -1), "⑤' 左へ歩く町長は横向き（c2）を左右反転", JSON.stringify(tL.filter(x => x[0] === 'H' && x[1] === -1).slice(0, 3)));
    ok(keyOk(tR, 'G', 1, false) || keyOk(tL, 'G', -1, true), "⑤' 案内役も横へ歩くと横向き（左は左右反転）");
    const stand = tS.filter(x => x[0] === 'H');
    ok(stand.length > 0 && stand.every(x => x[2] === 0 && x[3] === 'r0c' + (x[1] ? 2 : 0)), "⑤' 止まると立ち（r0）：向き 0 は正面 c0、左右は横向き c2", JSON.stringify(stand.slice(0, 2)));
    ok([...tR, ...tL, ...tS].every(x => !/c1$/.test(x[3])), "⑤' 背面（c1）は焼いてあるが、向きの判定からは使わない（今回は配線しない）");
    await pg2.context().close();
  }

  // ===== ④ 会話パネルの顔グラ =====
  {
    const hs = await pg.evaluate(() => window.__clockseed.quests.houses());
    const h = hs.find(x => x.rid);
    ok(!!h, '④ 町に住人がいる（' + (h && h.rid) + '）');
    const w0 = await pg.evaluate(() => { const r = document.getElementById('world').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); });
    const r = h ? await pg.evaluate(hid => window.__clockseed.quests.tapHouse(hid), h.hid) : {};
    await pg.waitForTimeout(250);
    const img = await pg.evaluate(() => { const e = document.querySelector('#questPanel .qface'); if (!e) return null; const r = e.getBoundingClientRect(); return { nw: e.naturalWidth, nh: e.naturalHeight, w: r.width, h: r.height, vis: r.width > 0 }; });
    ok(r.ok && img && img.vis && img.nw === 128 && img.nh === 128 && Math.round(img.w) === 128 && Math.round(img.h) === 128, '④ 会話パネルに顔グラ（128×128 を等倍の 128px で）', JSON.stringify(img));
    ok(img && Math.round(img.w) === 128 && Math.round(img.h) === 128, '④ 表示は等倍の 128px（Ver. 1.57。旧 96px）', JSON.stringify(img));
    const w1 = await pg.evaluate(() => { const r = document.getElementById('world').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); });
    ok(JSON.stringify(w0) === JSON.stringify(w1), '④ パネルを出しても世界（#world）の位置・大きさは変わらない', JSON.stringify(w0), JSON.stringify(w1));
    await pg.locator('#questPanel .box').screenshot({ path: O + '202_talk_face.png' }).catch(() => pg.screenshot({ path: O + '202_talk_face.png' }));
    await pg.evaluate(() => { for (const e of document.querySelectorAll('.overlay')) e.style.display = 'none'; });
    // 小さい顔（会話の記録・案内の帯・式典の一覧）は 128×128 を 1/4 の 32px で。式典の台詞枠は 1/2 の 64px
    const small = await pg.evaluate(() => {
      const q = document.createElement('div'); q.className = 'qlog'; document.body.appendChild(q); const im = document.createElement('img'); im.className = 'qface'; q.appendChild(im); const s1 = getComputedStyle(im); const qlog = [s1.width, s1.height]; q.remove();
      const t = getComputedStyle(document.getElementById('tutFace')), c = getComputedStyle(document.getElementById('cerFace'));
      const ro = document.getElementById('cerRoster'), sp = document.createElement('span'), i2 = document.createElement('img'); sp.appendChild(i2); ro.appendChild(sp); const s2 = getComputedStyle(i2); const roster = [s2.width, s2.height]; sp.remove();
      return { qlog, tut: [t.width, t.height], cer: [c.width, c.height], roster }; });
    ok(small.qlog.join() === '32px,32px' && small.tut.join() === '32px,32px' && small.roster.join() === '32px,32px' && small.cer.join() === '64px,64px', '④ 小さい顔：会話の記録・案内の帯・式典の一覧は 32px（1/4）、式典の台詞枠は 64px（1/2）', JSON.stringify(small));
    // Ver. 1.57 小修正：スマホ幅（390px。既存のブレークポイント max-width:600px）では会話パネルの顔だけ 96px。広い画面は 128px のまま
    if (h) {
      await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(300);
      const p0 = await pg.evaluate(() => { const r = document.getElementById('world').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); });
      const r2 = await pg.evaluate(hid => window.__clockseed.quests.tapHouse(hid), h.hid); await pg.waitForTimeout(250);
      const pimg = await pg.evaluate(() => { const e = document.querySelector('#questPanel .qface'); if (!e) return null; const r = e.getBoundingClientRect(); return { nw: e.naturalWidth, w: r.width, h: r.height, vis: r.width > 0 }; });
      const p1 = await pg.evaluate(() => { const r = document.getElementById('world').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); });
      const psmall = await pg.evaluate(() => {
        const q = document.createElement('div'); q.className = 'qlog'; document.body.appendChild(q); const im = document.createElement('img'); im.className = 'qface'; q.appendChild(im); const s1 = getComputedStyle(im); const qlog = [s1.width, s1.height]; q.remove();
        const t = getComputedStyle(document.getElementById('tutFace')), c = getComputedStyle(document.getElementById('cerFace'));
        return { qlog, tut: [t.width, t.height], cer: [c.width, c.height] }; });
      await pg.screenshot({ path: O + '202_talk_face_phone.png' });
      ok(r2.ok && pimg && pimg.vis && pimg.nw === 128 && Math.round(pimg.w) === 96 && Math.round(pimg.h) === 96, '④ スマホ幅（390px）では会話パネルの顔は 96px', JSON.stringify(pimg));
      ok(psmall.qlog.join() === '32px,32px' && psmall.tut.join() === '32px,32px' && psmall.cer.join() === '64px,64px', '④ スマホ幅でも小さい顔は 32px・式典の台詞枠は 64px のまま', JSON.stringify(psmall));
      ok(JSON.stringify(p0) === JSON.stringify(p1), '④ スマホ幅でもパネルを出して世界（#world）の位置・大きさは変わらない', JSON.stringify(p0), JSON.stringify(p1));
      await pg.evaluate(() => { for (const e of document.querySelectorAll('.overlay')) e.style.display = 'none'; });
      await pg.setViewportSize({ width: 1180, height: 820 }); await pg.waitForTimeout(300);
      const r3 = await pg.evaluate(hid => window.__clockseed.quests.tapHouse(hid), h.hid); await pg.waitForTimeout(250);
      const wimg = await pg.evaluate(() => { const e = document.querySelector('#questPanel .qface'); const r = e.getBoundingClientRect(); return { w: r.width, h: r.height }; });
      ok(r3.ok && Math.round(wimg.w) === 128 && Math.round(wimg.h) === 128, '④ 広い画面（1180px）に戻すと会話パネルの顔は 128px', JSON.stringify(wimg));
      await pg.evaluate(() => { for (const e of document.querySelectorAll('.overlay')) e.style.display = 'none'; });
    }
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
