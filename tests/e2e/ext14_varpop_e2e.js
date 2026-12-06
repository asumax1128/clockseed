// 拡張14「変種えらびをポップアップに＋Ver. 1.42」の通しテスト
//  ① タイトルに Ver. 1.42 と出る
//  ② 変種のある作物をタップすると、帯の上にポップアップが出る（帯の高さ・キャンバスの高さは変わらない）
//  ③ ポップアップで変種を選んで植えられる／選び直して「通常」も植えられる
//  ④ 変種のない作物はポップアップなしで従来どおり選べる
const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch();
const log=(...a)=>console.log(...a);let fail=0;const ok=(c,msg,...x)=>{log((c?'合格 ':'不合格 ')+msg,...x);if(!c)fail++;};
const errs=[];
const ctx=await b.newContext({viewport:{width:1180,height:820}});
const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await pg.goto('file:///home/user/clockseed/index.html?debug=1');await pg.waitForTimeout(500);
ok((await pg.locator('#titleScreen .tver').innerText())=== 'Ver. 1.48','[タイトル] Ver. 1.44 と出る');
await pg.evaluate(()=>{const s=JSON.parse(localStorage.getItem('clockseed.save'));s.tutorial.done=true;s.tutorial.step=10;
  s.townExp=600;s.gacha.items={sd14:1,sd10:1};s.gacha.dex={sd14:1,sd10:1};localStorage.setItem('clockseed.save',JSON.stringify(s));});
await pg.goto('file:///home/user/clockseed/index.html?debug=1&intro=0');await pg.waitForTimeout(500);
const bandH=()=>pg.evaluate(()=>document.getElementById('botBand').getBoundingClientRect().height);
const cvH=()=>pg.evaluate(()=>document.getElementById('world').clientHeight);
const save=()=>pg.evaluate(()=>JSON.parse(localStorage.getItem('clockseed.save')));
const h0=await bandH(), c0=await cvH();
// ② かぼちゃ（変種 sd14 所持）をタップ → ポップアップ
await pg.locator('#palette .tool',{hasText:'かぼちゃ'}).click();await pg.waitForTimeout(150);
ok(await pg.isVisible('#variantPop'),'[ポップアップ] かぼちゃタップで出る');
const btns=await pg.$$eval('#variantPop .vbtn',x=>x.map(e=>e.dataset.v));
ok(btns.length===2&&btns[0]===''&&btns[1]==='sd14','[ポップアップ] 中身は 通常＋変種1つ',JSON.stringify(btns));
ok((await bandH())===h0,'[帯の高さ] ポップアップ表示でも変わらない',h0,'->',await bandH());
ok((await cvH())===c0,'[町の高さ] ポップアップ表示でも変わらない',c0,'->',await cvH());
// ③ 変種を選んで植える
await pg.locator('#variantPop .vbtn[data-v="sd14"]').click();await pg.waitForTimeout(100);
ok(!(await pg.isVisible('#variantPop')),'[ポップアップ] 選ぶと閉じる');
const c1=await pg.evaluate(()=>window.__clockseed.plotCenter(0));await pg.mouse.click(c1.x,c1.y);await pg.waitForTimeout(150);
let s=await save();ok(s.plots[0]&&s.plots[0].crop==='pumpkin'&&s.plots[0].v==='sd14','[植え付け] 区画0に変種かぼちゃ',JSON.stringify(s.plots[0]&&{c:s.plots[0].crop,v:s.plots[0].v}));
// 選び直し：選択中のかぼちゃをもう一度タップ → ポップアップ再表示 → 通常で植える
await pg.locator('#palette .tool',{hasText:'かぼちゃ'}).click();await pg.waitForTimeout(150);
ok(await pg.isVisible('#variantPop'),'[ポップアップ] 選択中タップで選び直しが開く');
await pg.locator('#variantPop .vbtn[data-v=""]').click();await pg.waitForTimeout(100);
const c2=await pg.evaluate(()=>window.__clockseed.plotCenter(1));await pg.mouse.click(c2.x,c2.y);await pg.waitForTimeout(150);
s=await save();ok(s.plots[1]&&s.plots[1].crop==='pumpkin'&&!s.plots[1].v,'[植え付け] 区画1に通常かぼちゃ',JSON.stringify(s.plots[1]&&{c:s.plots[1].crop,v:s.plots[1].v||null}));
// ポップアップ表示中にもう一度タップ → 選択解除＆閉じる
await pg.locator('#palette .tool',{hasText:'かぼちゃ'}).click();await pg.waitForTimeout(120);
await pg.locator('#palette .tool',{hasText:'かぼちゃ'}).click();await pg.waitForTimeout(120);
ok(!(await pg.isVisible('#variantPop')),'[ポップアップ] 開いているときの再タップで閉じる');
// ④ 変種のない作物（小麦）はポップアップなし
await pg.locator('#palette .tool',{hasText:'小麦'}).click();await pg.waitForTimeout(120);
ok(!(await pg.isVisible('#variantPop')),'[ポップアップ] 変種のない作物では出ない');
ok(errs.length===0,'[JS エラー] 0件',errs.slice(0,3));
log(fail?'\n=> 不合格 '+fail+'件':'\n=> 全て合格');
await b.close();process.exit(fail?1:0);
})();
