// 拡張9「町のBGM（曲ファイル）」の通しテスト
//  ① http 経由：曲ファイル（ogg）が読み込まれ、デコードでき、ループポイント（6.014s→77.227s）で再生される
//  ② BGMボタンで止まる／再開する
//  ③ file:// 経由：ファイルを読まず、従来の生成BGMに自動で切り替わる（コンソールを汚さない）
//  ④ JSエラー0
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = '/home/user/clockseed';
const MIME = { '.html': 'text/html; charset=utf-8', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.webp': 'image/webp', '.js': 'text/javascript' };

(async () => {
  const log = (...a) => console.log(...a);
  let fail = 0;
  const ok = (c, msg, ...x) => { log((c ? '合格 ' : '不合格 ') + msg, ...x); if (!c) fail++; };

  const server = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    if (u === '/favicon.ico') { res.writeHead(204); res.end(); return; }
    const f = path.join(ROOT, u === '/' ? 'index.html' : u);
    fs.readFile(f, (e, d) => {
      if (e) { res.writeHead(404); res.end('nf'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
      res.end(d);
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  log('server port', port);

  const b = await chromium.launch();
  const errs = [];
  const mk = async (url) => {
    const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(url);
    await pg.waitForTimeout(500);
    return pg;
  };
  const sound = pg => pg.evaluate(() => window.__clockseed.sound());
  const tap = pg => pg.evaluate(() => document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));

  // ===== ① http：ファイルBGM =====
  let pg = await mk(`http://127.0.0.1:${port}/index.html?debug=1&intro=0`);
  await tap(pg);
  let info = null;
  for (let i = 0; i < 40; i++) { info = await sound(pg); if (info.bgmFile.state === 'ready') break; await pg.waitForTimeout(250); }
  log('bgmFile', JSON.stringify(info.bgmFile), 'bgm', info.bgm, 'ctx', info.ctx);
  ok(info.bgmFile.state === 'ready', '曲ファイルが読み込めた（ready）');
  ok(Math.abs(info.bgmFile.dur - 77.23) < 1.0, '曲の長さが約77.2秒', info.bgmFile.dur);
  ok(Math.abs(info.bgmFile.loopStart - 265244 / 44100) < 0.01, 'ループ開始がタグどおり約6.014秒', info.bgmFile.loopStart);
  ok(Math.abs(info.bgmFile.loopEnd - (265244 + 3140578) / 44100) < 0.01, 'ループ終了がタグどおり約77.227秒', info.bgmFile.loopEnd);
  ok(info.bgmFile.playing === true && info.bgm === true, 'ファイルBGMが再生中');
  await pg.context().close();

  // ===== ② オン・オフ =====
  pg = await mk(`http://127.0.0.1:${port}/index.html?debug=1&intro=0`);
  await tap(pg);
  for (let i = 0; i < 40; i++) { info = await sound(pg); if (info.bgmFile.playing) break; await pg.waitForTimeout(250); }
  ok(info.bgmFile.playing === true, '（オフ検査の前提）再生中');
  await pg.click('#bgmBtn');
  await pg.waitForTimeout(600);
  info = await sound(pg);
  ok(info.bgmFile.playing === false && info.bgm === false, 'BGMボタンで止まる', JSON.stringify(info.bgmFile));
  await pg.click('#bgmBtn');
  await pg.waitForTimeout(600);
  info = await sound(pg);
  ok(info.bgmFile.playing === true && info.bgm === true, 'BGMボタンで再開する', JSON.stringify(info.bgmFile));
  await pg.context().close();

  // ===== ③ file://：生成BGMにフォールバック =====
  pg = await mk('file:///home/user/clockseed/index.html?debug=1&intro=0');
  await tap(pg);
  await pg.waitForTimeout(1200);
  info = await sound(pg);
  log('file:// bgmFile', JSON.stringify(info.bgmFile), 'bgm', info.bgm, 'bgmLog', info.bgmLog.length);
  ok(info.bgmFile.state === 'failed', 'file:// ではファイルを読まない（failed）');
  ok(info.bgm === true && info.bgmLog.length > 0, '生成BGMが代わりに鳴っている');
  await pg.context().close();

  ok(errs.length === 0, 'JSエラー0', errs.slice(0, 3));
  await b.close();
  server.close();
  log(fail === 0 ? '全て合格' : `不合格 ${fail} 件`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
