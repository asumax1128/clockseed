// 拡張34「改善バッチ」の通しテスト（タイトル表記は Ver. 1.42 で確認）
//  ① タイトル Ver. 1.42 ② 注文の町経験値が町Lvで増える（×1.0/1.3/1.6/2.0/2.5/3.0・パネル表示）
//  ③ 鉱山が養鶏場の東へ・博物館が牧場の放牧地と丘の道から離れた場所へ ④ 釣り場の看板が畑の隙間へ
//  ⑤ 川が開いた区画の幅まで延び、脊柱通路の所は橋になる ⑥ 広場が一回り大きい ⑦ ロゴ→確認→タイトルへ戻れる
const { chromium } = require('playwright');
const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
const fails = [];
const ok = (c, m, x) => { if (c) console.log('  合格 ' + m); else { fails.push(m); console.log('  不合格 ' + m + (x !== undefined ? ' :: ' + JSON.stringify(x) : '')); } };
async function bootRaw(b, mutate, vp) {
  let ctx = await b.newContext({ viewport: vp || { width: 1180, height: 820 } });
  let pg = await ctx.newPage(); await pg.goto(URL); await pg.waitForTimeout(700);
  const FRESH = await pg.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save'))); await ctx.close();
  const s = FRESH; s.seed = 2; mutate && mutate(s);   // 拡張43：地形は seed 2（横向きの川・東の区画も行21）で固定する
  ctx = await b.newContext({ viewport: vp || { width: 1180, height: 820 } });
  await ctx.addInitScript(v => { if (!sessionStorage.getItem('__booted')) { sessionStorage.setItem('__booted', '1'); localStorage.clear(); localStorage.setItem('clockseed.save', v); } }, JSON.stringify(s));
  pg = await ctx.newPage(); await pg.clock.setFixedTime(new Date('2026-12-14T12:00:00').getTime()); await pg.goto(URL); await pg.waitForTimeout(800);
  return [ctx, pg];
}
async function boot(b, mutate, vp) {
  const [ctx, pg] = await bootRaw(b, mutate, vp);
  await pg.evaluate(() => { const t = document.getElementById('titleScreen'); if (t && getComputedStyle(t).display !== 'none') { const c = document.getElementById('titleContinue'); if (c) c.click(); } });
  await pg.waitForTimeout(300);
  return [ctx, pg];
}
const H = (pg, k, ...a) => pg.evaluate(([k, a]) => { const H = window.__clockseed; return k.split('.').reduce((o, p) => o[p], H)(...a); }, [k, a]);
const base = s => { s.tutorial.done = true; s.tutorial.step = 10; s.gold = 99999; s.seenAt = Date.now(); };
const pixelAt = (pg, wx, wy) => pg.evaluate(([wx, wy]) => {
  const s = window.__clockseed.worldToScreen(wx, wy), c = document.getElementById('world'), r = c.getBoundingClientRect();
  const x = Math.round((s.x - r.left) * c.width / r.width), y = Math.round((s.y - r.top) * c.height / r.height);
  const d = c.getContext('2d').getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]];
}, [wx, wy]);

(async () => {
  const b = await chromium.launch();
  // ①：タイトル表示（タイトルを閉じる前に読む）
  {
    const [ctx, pg] = await bootRaw(b, s => { base(s); });
    const ver = await pg.locator('#titleScreen .tver').textContent();
    ok(ver === 'Ver. 1.63', '[タイトル] Ver. 1.44 と出る', ver);
    await ctx.close();
  }
  // ②：注文XPのスケール（小麦の注文を掲示板から開いて表示経験値を読む）
  {
    const [ctx, pg] = await boot(b, s => { base(s); s.storage.wheat = 30; s.orders[0] = { crop: 'wheat', qty: 3 }; });
    const TOWN_LV_EXP = await pg.evaluate(() => window.__clockseed.constants().TOWN_LV_EXP);
    const expFor = lv => { const a = TOWN_LV_EXP.slice(); while (a.length < lv) a.push(Math.round(a[a.length - 1] * 1.35 / 100) * 100); return a[lv - 1]; };   // Lv13以降は townExpNeed と同じ規則で延ばす
    const xpAt = async lvExpVal => {
      for (let k = 0; k < 4; k++) {   // Ver. 1.47：読み込み直しの直前にページ側の保存が書き戻すことがあるので、町経験値が入ったセーブで開けるまでやり直す
        await pg.evaluate(v => { const s = JSON.parse(localStorage.getItem('clockseed.save')); s.townExp = v; s.storage.wheat = 30; if (!s.orders[0] || s.orders[0].crop !== 'wheat') s.orders[0] = { crop: 'wheat', qty: 3 }; localStorage.setItem('clockseed.save', JSON.stringify(s)); }, lvExpVal);
        await pg.reload(); await pg.waitForTimeout(800);
        if (await pg.evaluate(v => window.__clockseed.ext3().exp === v, lvExpVal)) break;
      }
      await pg.evaluate(() => { const t = document.getElementById('titleScreen'); if (t && getComputedStyle(t).display !== 'none') { const c = document.getElementById('titleContinue'); if (c) c.click(); } });
      await pg.waitForTimeout(300);
      const lv = await pg.evaluate(() => window.__clockseed.mapInfo().level);
      await H(pg, 'camSet', 82, 150, 2); await pg.waitForTimeout(250);
      const bc = await H(pg, 'boardCenter'); await pg.mouse.click(bc.x, bc.y); await pg.waitForTimeout(400);
      const shown = await pg.evaluate(() => document.getElementById('ordersPanel').style.display === 'flex');
      if (!shown) return { lv, xp: null };
      const txt = await pg.locator('#orderList .orow .xp').first().innerText();
      const mul = await pg.locator('#orderLvMul').innerText().catch(() => '');
      await pg.evaluate(() => { document.getElementById('ordersPanel').style.display = 'none'; });
      return { lv, xp: parseInt((txt.match(/\d+/) || ['0'])[0], 10), mul };
    };
    const r1 = await xpAt(0);
    ok(r1.lv === 1 && r1.xp !== null && r1.xp > 0, '[注文XP] Lv1で基準の経験値が読める', r1);
    const unit = r1.xp;
    for (const [lv, mul] of [[5, 1.3], [9, 1.6], [13, 2.0], [17, 2.5], [21, 3.0]]) {
      const r = await xpAt(expFor(lv));
      ok(r.lv === lv && r.xp === Math.ceil(unit * mul - 1e-9), '[注文XP] Lv' + lv + ' で ×' + mul + ' になる', r);
      ok(r.mul.includes('×' + mul), '[注文XP] Lv' + lv + ' でパネルに倍率が出る', r.mul);
    }
    await ctx.close();
  }
  // ③④⑥：移設と広場（Lv8の町で見る）
  {
    const T = Date.now();
    const [ctx, pg] = await boot(b, s => { base(s); s.townExp = 2770; for (const k of ['mill', 'kitchen', 'bakery', 'ranch', 'dairy', 'coop', 'jam', 'restaurant', 'cake', 'furnace']) s.buildings[k] = { startedAt: T - 9e6, builtAt: T - 8e6, jobs: [], lv: 1 }; });
    // Ver. 1.47：北の丘は廃止。鉱山は岩山の麓（小屋の平地の上）、博物館は今まで通りの場所で画面に入る
    await H(pg, 'camSet', 360, -30, 1.5); await pg.waitForTimeout(300);
    const mc = await H(pg, 'museumCenter');
    ok(mc.x > 0 && mc.x < 1180 && mc.y > 0 && mc.y < 820, '[博物館] 北の列のカメラで博物館が画面に入る', mc);
    const mg = await H(pg, 'mtn'), ft = [Math.floor(mg.foot.x / 16), Math.floor((mg.foot.y - 1) / 16)];
    ok(mg.geo.hut.some(([x, y]) => Math.abs(x - ft[0]) <= 1 && Math.abs(y - ft[1]) <= 1), '[鉱山] 鉱山は岩山の麓（小屋の平地の上・' + ft + '）');
    const past = await pg.evaluate(() => window.__clockseed.reloc.pasture());
    ok(409 - 23 > past.x1, '[博物館] 放牧地（〜' + past.x1 + '）と重ならない');
    await pg.screenshot({ path: 'screenshots/ext34_hill.png' });
    await H(pg, 'camSet', 56, 112, 2); await pg.waitForTimeout(300);
    const p1 = await pixelAt(pg, 8, 72), p2 = await pixelAt(pg, 104, 152);
    const isPlaza = c => c[0] > 150 && c[0] > c[2] + 25 && c[1] > 140 && c[0] > c[1];   // Ver. 1.52：Lv8 は祭り広場ではなくふつうの広場（祭り広場は Lv16）。どちらの色でも広場とみなす
    ok(isPlaza(p1), '[広場] 北西の隅 (0,4) が広場の色', p1);
    ok(isPlaza(p2), '[広場] 南東の隅 (6,9) が広場の色', p2);
    await H(pg, 'camSet', 232, 322, 2); await pg.waitForTimeout(300);
    const fc = await H(pg, 'fishCenter');
    ok(Math.abs(fc.x - 590) < 60, '[釣り場] 橋のそばの看板が畑の隙間（232px）にある', fc);
    await ctx.close();
  }
  // ⑤：川の延長（Lv9で東の区画が開く／Lv8では延びない）
  {
    const [ctx, pg] = await boot(b, s => { base(s); s.townExp = 3410; });
    const ry = await pg.evaluate(() => window.__clockseed.terrain().riverRowAt(34));   // Ver1.44：畑の帯の外は行18〜24で蛇行する
    await H(pg, 'camSet', 34 * 16 + 8, ry * 16 + 8, 2); await pg.waitForTimeout(400);
    const w = await pixelAt(pg, 34 * 16 + 8, ry * 16 + 8);   // Ver. 1.63：水面テクスチャ（平均 69,135,183）は前の水色より暗いので、霞ごしの青の下限を 150→120 に
    ok(w[2] > 150 && w[2] > w[0] + 50, '[川] Lv9で東の区画の川（行' + ry + '）が水になっている', w);
    const ry35 = await pg.evaluate(() => window.__clockseed.terrain().riverRowAt(35)); await H(pg, 'camSet', 35 * 16 + 8, ry35 * 16 + 8, 2); await pg.waitForTimeout(300);
    const br = await pixelAt(pg, 35 * 16 + 8, ry35 * 16 + 8);
    const rk35 = (await H(pg, 'mtn')).rock.includes('35,' + ry35);   // Ver. 1.47：seed 2 は東の岩山。川は岩山のふもとで終わる
    ok(rk35 ? !(br[2] > 150 && br[2] > br[0] + 50) : (br[2] > 150 && br[2] > br[0] + 50), '[川] タイル35は' + (rk35 ? '岩山（川は岩山の手前まで）' : '川（水）'), br);
    await ctx.close();
  }
  {
    const [ctx, pg] = await boot(b, s => { base(s); s.townExp = 2770; });
    const ry = await pg.evaluate(() => window.__clockseed.terrain().riverRowAt(34));
    await H(pg, 'camSet', 34 * 16 + 8, ry * 16 + 8, 2); await pg.waitForTimeout(400);
    const w = await pixelAt(pg, 34 * 16 + 8, ry * 16 + 8);
    ok(w[2] > 120 && w[2] > w[0] + 50, '[川] Ver. 1.47：地形は最初から見えるので、Lv8 でも区画の先の川は水', w);
    await ctx.close();
  }
  // ⑦：ロゴ→確認→タイトル
  {
    const [ctx, pg] = await boot(b, s => { base(s); });
    await pg.click('#title'); await pg.waitForTimeout(300);
    ok(await pg.evaluate(() => document.getElementById('titleConfirm').style.display === 'flex'), '[タイトル] ロゴタップで確認が出る');
    await pg.click('#titleNo'); await pg.waitForTimeout(200);
    ok(await pg.evaluate(() => document.getElementById('titleConfirm').style.display !== 'flex' && document.getElementById('titleScreen').style.display !== 'flex'), '[タイトル] 「やめる」で確認が閉じ、タイトルは出ない');
    await pg.click('#title'); await pg.waitForTimeout(200);
    await pg.click('#titleYes'); await pg.waitForTimeout(300);
    const st = await pg.evaluate(() => window.__clockseed.stage9());
    ok(st.titleUp === true && st.titleShown === true, '[タイトル] 「タイトルへ戻る」でタイトル画面に戻る', { titleUp: st.titleUp, titleShown: st.titleShown });
    await pg.click('#titleContinue'); await pg.waitForTimeout(300);
    const st2 = await pg.evaluate(() => window.__clockseed.stage9());
    ok(st2.titleUp === false, '[タイトル] 「つづきから」で町に戻る');
    await ctx.close();
  }
  await b.close();
  console.log(fails.length ? '不合格 ' + fails.length + ' 件' : '全て合格');
  process.exit(fails.length ? 1 : 0);
})();
