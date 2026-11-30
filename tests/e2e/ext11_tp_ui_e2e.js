// 拡張11「テンパズル（移植版）の修正」の通しテスト（福山の指摘 2026-12-01）
//  ① スタート画面：難易度（入門・初級・中級）のボタンが無い。ボタンは「あそぶ」。説明文は 。の後で改行される
//  ② プレイ画面：「難易度」ボタンが無い。「町に戻る」がある（ギブアップ・別の問題へと並ぶ）
//  ③ 「町に戻る」→ テンパズルもドリルメニューも閉じて町へ（×はドリルメニューへ戻る）
//  ④ 終了後（ギブアップ）でも「町に戻る」がある
//  ⑤ 問題は全プールから：何十問か送ると、複数のティアの組が出る（難易度分けなし）
const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch();
const url='file:///home/user/clockseed/index.html?debug=1&intro=0';
const log=(...a)=>console.log(...a);let fail=0;const ok=(c,msg,...x)=>{log((c?'合格 ':'不合格 ')+msg,...x);if(!c)fail++;};
const errs=[];
const ctx=await b.newContext({viewport:{width:1180,height:820}});
const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await pg.goto(url);await pg.waitForTimeout(400);
await pg.evaluate(()=>{const s=JSON.parse(localStorage.getItem('clockseed.save'));s.townExp=300;s.tutorial.done=true;s.tutorial.step=10;localStorage.setItem('clockseed.save',JSON.stringify(s));});
await pg.reload();await pg.waitForTimeout(400);
const tp=()=>pg.evaluate(()=>window.__clockseed.tp());
const openTp=async()=>{const c=await pg.evaluate(()=>window.__clockseed.towerCenter());await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(200);await pg.locator('[data-sp="TP"]').click();await pg.waitForTimeout(200);};

// ① スタート画面
await openTp();
ok(await pg.locator('.tp-tier').count()===0,'[画面] 難易度ボタンが無い');
ok((await pg.locator('#tpGo').innerText()).trim()==='あそぶ','[画面] スタートは「あそぶ」');
const intro=await pg.locator('.tp-select p').first().innerHTML(),note=await pg.locator('.tp-note').innerHTML();
ok(intro.includes('作ろう。<br>'),'［改行］「…10を作ろう。」の後で改行',intro.slice(0,60));
ok(note.includes('）。<br>'),'［改行］ ごほうびの文の後で改行',note.slice(0,60));
ok(await pg.locator('[data-mode="A"]').count()===1&&await pg.locator('[data-mode="B"]').count()===1,'[画面] 操作方法A・Bは残る');

// ② プレイ画面
await pg.locator('#tpGo').click();await pg.waitForTimeout(200);
ok(await pg.locator('#tpTier').count()===0,'[プレイ] 「難易度」ボタンが無い');
ok(await pg.locator('#tpTown').count()===1&&await pg.locator('#tpGive').count()===1&&await pg.locator('#tpSkip').count()===1,'[プレイ] 町に戻る・ギブアップ・別の問題へ が並ぶ');
ok((await pg.locator('.tp-digits').innerText()).replace(/\s/g,'').length===4,'[プレイ] 4つの数が表示される');

// ③ 町に戻る
await pg.locator('#tpTown').click();await pg.waitForTimeout(200);
ok(!(await pg.isVisible('#tpPanel'))&&!(await pg.isVisible('#drillPanel')),'[町に戻る] テンパズルもドリルメニューも閉じる');

// ④ ギブアップ後にもある
await openTp();await pg.locator('#tpGo').click();await pg.waitForTimeout(200);
await pg.locator('#tpGive').click();await pg.waitForTimeout(200);
ok(await pg.locator('#tpTown').count()===1&&await pg.locator('#tpNext').count()===1,'[終了後] 町に戻る・次の問題へ が並ぶ');
await pg.locator('#tpTown').click();await pg.waitForTimeout(200);
ok(!(await pg.isVisible('#tpPanel'))&&!(await pg.isVisible('#drillPanel')),'[終了後] 町に戻るで町へ');

// ⑤ 全プールから出題
await openTp();await pg.locator('#tpGo').click();await pg.waitForTimeout(200);
const tiers=new Set([(await tp()).tier]);
for(let k=0;k<40&&tiers.size<3;k++){await pg.locator('#tpSkip').click();await pg.waitForTimeout(60);tiers.add((await tp()).tier);}
ok(tiers.size>=2,'[出題] 複数のティアの組が出る（難易度分けなし）',[...tiers].join('・'));
await pg.locator('#tpTown').click();

ok(errs.length===0,'[JS エラー] 0件',errs.slice(0,3));
log(fail?'\n=> 不合格 '+fail+'件':'\n=> 全て合格');
await b.close();process.exit(fail?1:0);
})();
