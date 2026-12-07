// 修正の回帰テスト：進化完了済み（up保持・lv未確定）の施設のジョブが、読み込みで消えないこと
//  バグの内容：facLv は up の完了を見て実効Lv（例：3）を返すので枠は3つ使えるのに、load の
//  ジョブ上限は保存された lv（例：2）だけで数えていた → 3つ目を回して開き直すと黙って消えた。
//  ① lv2＋完了済みup(lv3)＋3ジョブ → 3件とも残る（facInfo の lv=3・枠=3）
//  ② lv2＋完了済みup(lv3)＋2ジョブ → 2件のまま（増えない）
//  ③ lv2・up無し＋不正な3ジョブ → 上限2に切り詰められる（サニタイズは生きている）
//  ④ lv2＋工事中up(lv3・未完了)＋完了済み2ジョブ → 2件残る
//  ⑤ v14形式（job 単体）→ 1枠目として引き継がれる
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const url = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  const ctx0 = await b.newContext({ viewport: { width: 1180, height: 820 } });
  const pg0 = await ctx0.newPage(); await pg0.goto(url); await pg0.waitForTimeout(500);
  const FRESH = await pg0.evaluate(() => JSON.parse(localStorage.getItem('clockseed.save')));
  await ctx0.close();
  const T = Date.now();
  const job = (dt, done) => ({ recipe: 'flour', startedAt: T - 3600e3, readyAt: done ? T - 60e3 : T + dt });
  async function boot(mill) {
    const s = JSON.parse(JSON.stringify(FRESH));
    s.tutorial.done = true; s.tutorial.step = 10; s.townExp = 2770; s.gold = 99999;
    s.buildings.mill = mill;
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    await ctx.addInitScript((sv) => { localStorage.clear(); localStorage.setItem('clockseed.save', sv); }, JSON.stringify(s));
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(url); await pg.waitForTimeout(600);
    const info = await pg.evaluate(() => window.__clockseed.facInfo('mill'));
    await ctx.close();
    return info;
  }
  const base = { startedAt: T - 9e6, builtAt: T - 8e6 };
  let info = await boot({ ...base, lv: 2, up: { lv: 3, startedAt: T - 7200e3, readyAt: T - 3600e3 }, jobs: [job(600e3), job(900e3), job(1200e3)] });
  ok(info.jobs.length === 3 && info.lv === 3 && info.slots === 3, '① 完了済み進化＋3ジョブ → 3件残る', 'jobs=' + info.jobs.length, 'lv=' + info.lv);
  info = await boot({ ...base, lv: 2, up: { lv: 3, startedAt: T - 7200e3, readyAt: T - 3600e3 }, jobs: [job(600e3), job(900e3)] });
  ok(info.jobs.length === 2, '② 完了済み進化＋2ジョブ → 2件のまま', 'jobs=' + info.jobs.length);
  info = await boot({ ...base, lv: 2, jobs: [job(600e3), job(900e3), job(1200e3)] });
  ok(info.jobs.length === 2 && info.lv === 2, '③ up無し・不正な3ジョブ → 2件に切り詰め', 'jobs=' + info.jobs.length);
  info = await boot({ ...base, lv: 2, up: { lv: 3, startedAt: T - 60e3, readyAt: T + 3600e3 }, jobs: [job(0, true), job(0, true)] });
  ok(info.jobs.length === 2 && info.evolving === true, '④ 工事中＋完了済み2ジョブ → 2件残る', 'jobs=' + info.jobs.length, 'evolving=' + info.evolving);
  info = await boot({ ...base, lv: 1, job: job(600e3) });
  ok(info.jobs.length === 1, '⑤ v14形式 job単体 → 1件引き継ぎ', 'jobs=' + info.jobs.length);
  ok(errs.length === 0, 'JSエラーなし', errs.join(';'));
  console.log(fail === 0 ? '=== 全て合格 ===' : '=== 不合格 ' + fail + ' 件 ===');
  await b.close(); process.exit(fail ? 1 : 0);
})();
