// ドリル問題文の「文字の収まり」テスト（スマホ縦・問題文の右端が切れた件の対策）
//  ① 全48種の問題をスマホ幅（390・430）で表示し、まとまり（.ph）がパネルからはみ出さない
//  ② 表示したあとで文字が広くなった場合（描画エンジンの計測のずれを letter-spacing で再現。実際にはみ出すまで広げる）、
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
    // Ver. 1.69：固定の .18em では端末の文字幅によってはみ出さない（前提が成り立たない）ので、実際にはみ出すまで .03em ずつ広げる
    const before = await measure(pg); let widened = before, em = .18;
    for (; em <= .6 && !widened.over; em += .03) {
      await pg.evaluate(v => { document.querySelector('.dq-prompt').style.letterSpacing = v + 'em'; }, em);
      await pg.waitForTimeout(60); widened = await measure(pg);
    }
    ok(!before.over && widened.over && widened.fs === before.fs, `[${w}幅] 前提：広げる前は収まり、字間を広げると（計り直す前は）はみ出す（字間 ${(em - .03).toFixed(2)}em・fs ${widened.fs}）`);
    await pg.evaluate(() => window.dispatchEvent(new Event('resize')));
    await pg.waitForTimeout(120);
    const after = await measure(pg);
    ok(widened.over && !after.over && after.fs < widened.fs, `[${w}幅] 後から広くなっても計り直しで収まる（fs ${widened.fs} → ${after.fs}）`);
    ok(errs.length === 0, `[${w}幅] JS エラー 0 件`, errs.slice(0, 2).join(' / '));
    await ctx.close();
  }
  log(fail ? ('=== 不合格 ' + fail + ' 件 ===') : '=== 全て合格 ===');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
