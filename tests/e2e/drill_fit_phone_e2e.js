// ドリル問題文の「文字の収まり」テスト（スマホ縦・問題文の右端が切れた件の対策）
//  ① 全48種の問題をスマホ幅（390・430）で表示し、まとまり（.ph）がパネルからはみ出さない
//  ② 表示したあとで文字が広くなった場合（描画エンジンの計測のずれを letter-spacing で再現）、
//     resize の計り直しでフォントが下がって収まる
//  ③ JS エラー 0
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const log = (...a) => console.log(...a); let fail = 0; const ok = (c, msg, ...x) => { log((c ? '合格 ' : '不合格 ') + msg, ...x); if (!c) fail++; };
  const TYPES = []; for (const L of ['A', 'B', 'C', 'D', 'E', 'F']) for (let i = 1; i <= 8; i++) TYPES.push(L + i);
  const measure = pg => pg.evaluate(() => {
    const el = document.querySelector('.dq-prompt'); if (!el) return null;
    const w = el.getBoundingClientRect();
    let maxR = 0; el.querySelectorAll('.ph').forEach(p => { maxR = Math.max(maxR, p.getBoundingClientRect().right - w.left); });
    return { over: maxR > el.clientWidth + 1 || el.scrollWidth > el.clientWidth + 1, fs: parseFloat(getComputedStyle(el).fontSize) };
  });
  for (const [w, h] of [[390, 844], [430, 932]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto('file:///home/user/clockseed/index.html?debug=1&intro=0'); await pg.waitForTimeout(700);
    let bad = 0, n = 0;
    for (const t of TYPES) for (let seed = 1; seed <= 12; seed++) {
      await pg.evaluate(([t, s]) => window.__clockseed.drillShow(t, s), [t, seed]);
      await pg.waitForTimeout(25);
      const m = await measure(pg); n++;
      if (m && m.over) bad++;
    }
    ok(bad === 0, `[${w}幅] 全48種×12問＝${n}問で問題文がはみ出さない（はみ出し ${bad} 件）`);
    await pg.evaluate(() => { window.__clockseed.drillShow('D1', 30); });
    await pg.waitForTimeout(120);
    await pg.evaluate(() => { document.querySelector('.dq-prompt').style.letterSpacing = '.18em'; });
    await pg.waitForTimeout(60);
    const widened = await measure(pg);
    await pg.evaluate(() => window.dispatchEvent(new Event('resize')));
    await pg.waitForTimeout(120);
    const after = await measure(pg);
    ok(widened.over && !after.over && after.fs < 28, `[${w}幅] 後から広くなっても計り直しで収まる（fs ${after.fs}）`);
    ok(errs.length === 0, `[${w}幅] JS エラー 0 件`, errs.slice(0, 2).join(' / '));
    await ctx.close();
  }
  log(fail ? ('=== 不合格 ' + fail + ' 件 ===') : '=== 全て合格 ===');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
