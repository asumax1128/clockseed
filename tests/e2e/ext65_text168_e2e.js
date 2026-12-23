// Ver. 1.68「文章校閲の反映（脱字1件＋表記統一1件）」の通しテスト（Ver. 1.68 指示書）
//  ① タイトルに今の版（Ver. 1.70）が出る
//  ② 修正1（R17 マキ 第2話の手紙・トマおばさんの台詞）：脱字の文が無く、直した文がちょうど1か所
//  ③ 修正2（R08 ルリのサブクエのお礼）：「メロディー」が0件、「いいメロディが浮かびました」が1か所
//  ④ データ経由：quests.data() の R17 の eps[1]（手紙・相手 R03）の台詞に直した文が入っている
//  ⑤ JS エラー 0
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const URL = 'file:///home/user/clockseed/index.html?debug=1&intro=0';
  let fail = 0; const ok = (c, m, ...x) => { console.log((c ? '合格 ' : '不合格 ') + m, ...x); if (!c) fail++; };
  const errs = [];
  const html = fs.readFileSync('/home/user/clockseed/index.html', 'utf8');
  const cnt = s => html.split(s).length - 1;
  const OLD1 = 'あせらずゆっくり、がこつなのよ', NEW1 = 'あせらずゆっくり作るのが、こつなのよ', NEW1_FULL = 'マキちゃんから。チーズはね、あせらずゆっくり作るのが、こつなのよ';

  const pg = await b.newPage({ viewport: { width: 1180, height: 820 } });
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto(URL);
  await pg.waitForFunction(() => { try { return !!(window.__clockseed && window.__clockseed.quests && window.__clockseed.quests.data); } catch (e) { return false; } }, null, { timeout: 20000 });
  await pg.waitForTimeout(600);

  // ① タイトルの版
  const ver = (await pg.textContent('.tver')).trim();
  ok(ver === 'Ver. 1.70', '① タイトルに Ver. 1.70 と出る', ver);

  // ② 修正1（脱字）
  ok(cnt(OLD1) === 0, '② 脱字の文「' + OLD1 + '」が無い', cnt(OLD1));
  ok(cnt(NEW1) === 1, '② 直した文「' + NEW1 + '」がちょうど1か所', cnt(NEW1));

  // ③ 修正2（表記統一）
  ok(cnt('メロディー') === 0, '③「メロディー」が0件', cnt('メロディー'));
  ok(cnt('いいメロディが浮かびました') === 1, '③「いいメロディが浮かびました」が1か所', cnt('いいメロディが浮かびました'));

  // ④ データ経由（quests.data() の R17 eps[1]）
  const ep = await pg.evaluate(() => { const e = window.__clockseed.quests.data().R17.eps[1]; return { type: e.type, to: e.to, lines: e.lines }; });
  ok(ep.type === 'letter' && ep.to === 'R03', '④ R17 の eps[1] は手紙型・相手は R03', JSON.stringify({ type: ep.type, to: ep.to }));
  ok(ep.lines.includes(NEW1_FULL), '④ R17 の eps[1] の台詞に直した文が入っている', ep.lines.find(l => l.includes('チーズはね')));

  ok(errs.length === 0, '⑤ JS エラー 0', errs.slice(0, 5));
  await b.close();
  console.log(fail ? '\n不合格 ' + fail + ' 件' : '\nすべて合格');
  process.exit(fail ? 1 : 0);
})();
