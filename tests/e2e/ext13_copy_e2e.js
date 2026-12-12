// 拡張13「図鑑の文言磨き（堀井さん風）＋Ver. 1.42」の通しテスト
//  ① タイトルに Ver. 1.42 と出る
//  ② 図鑑の各カテゴリで、新しい説明文が表示される（旧文は残っていない）
const {chromium}=require('playwright');
const UI164 = (pg, id) => pg.evaluate(id => { const e = document.getElementById(id); if (!e || e.offsetParent) return; const bar = e.closest('#editBar'), menu = e.closest('#menuPanel'); if (bar && bar.style.display !== 'flex') document.getElementById('editHud').click(); if (menu && menu.style.display !== 'flex') document.getElementById('menuHud').click(); }, id);   // Ver. 1.64：建設・道・橋・柵・引越しは「つくる」の中、図鑑・交換掲示板は「メニュー」の中。押す前に入れ物を開く
(async()=>{
const b=await chromium.launch();
const log=(...a)=>console.log(...a);let fail=0;const ok=(c,msg,...x)=>{log((c?'合格 ':'不合格 ')+msg,...x);if(!c)fail++;};
const errs=[];
const ctx=await b.newContext({viewport:{width:1180,height:820}});
const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
// ① タイトル
await pg.goto('file:///home/user/clockseed/index.html?debug=1');await pg.waitForTimeout(500);
ok((await pg.locator('#titleScreen .tver').innerText())=== 'Ver. 1.64','[タイトル] Ver. 1.44 と出る');
// ② 図鑑（所持扱いのセーブを用意）
await pg.evaluate(()=>{const s=JSON.parse(localStorage.getItem('clockseed.save'));s.tutorial.done=true;s.tutorial.step=10;
  s.gacha.dex={sd01:1,dc14:1,hp11:1,cs09:1};s.gacha.items={sd01:1,dc14:1,hp11:1,cs09:1};localStorage.setItem('clockseed.save',JSON.stringify(s));});
await pg.goto('file:///home/user/clockseed/index.html?debug=1&intro=0');await pg.waitForTimeout(500);
await UI164(pg,'dexHud').then(()=>pg.locator('#dexHud').click());await pg.waitForTimeout(300);
ok(await pg.isVisible('#dexPanel'),'[図鑑] 開く');
const cases=[['変種の種','まんまるに実る小麦。なんだか福がありそう'],['町の飾り','待つ時間も、贈り物'],['お手伝い','時間は、貸すものらしい'],['消耗品','町じゅうの時計が、少しだけ早回し']];
for(const [tab,text] of cases){
  await pg.locator('.dextabs button',{hasText:tab}).click();await pg.waitForTimeout(150);
  const body=await pg.locator('#dexBody').innerText();
  ok(body.includes(text),'[図鑑・'+tab+'] 新しい文が表示される',text);
}
const all=await pg.locator('#dexBody').innerText();
ok(!all.includes('見た目が丸い')&&!all.includes('実時間でゆっくり育ち'),'［図鑑］ 旧文が残っていない');
ok(errs.length===0,'[JS エラー] 0件',errs.slice(0,3));
log(fail?'\n=> 不合格 '+fail+'件':'\n=> 全て合格');
await b.close();process.exit(fail?1:0);
})();
