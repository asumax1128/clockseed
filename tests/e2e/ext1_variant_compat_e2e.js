// 拡張1「変種の互換（変種を元作物の代わりに使える）」の通しテスト
//  ① 加工レシピ：元作物が0でも変種だけで作れる／出来上がりは通常の品（まる小麦から作っても「小麦粉」）／元作物と変種が両方あるとき、消費は元作物が先
//  ② 注文：元作物の注文に変種を混ぜて納品できる。代金＝品ごとの単価の合計×1.3（切り上げ）。町の経験値は注文単位。消費は元作物が先
//     変種の注文（v_…）は従来どおりその変種だけ。足りないときは「あと○個」で押せない
//  ③ 表示：レシピの材料に「（変種でも可）」・所持数は合計（内訳つき）。注文は合計で押せる・変種を使うときは「変種を使います：…」と「納品（変種を使う）」
//  ④ 変種を持っていない通常プレイは今までと変わらない（main と同じ操作で、画面の文字・代金・消費・経験値が一致）
//  ⑤ 壊しテスト：仕組みをわざと壊したコピーで、同じ確認が不合格になる
const {chromium}=require('playwright');
const fs=require('fs'),cp=require('child_process');
(async()=>{
const b=await chromium.launch();
const URLQ='?debug=1&intro=0',FILE='file:///home/user/clockseed/index.html',O='/home/user/clockseed/screenshots/';
const log=(...a)=>console.log(...a);let fail=0;const ok=(c,msg,...x)=>{log((c?'合格 ':'不合格 ')+msg,...x);if(!c)fail++;};
const errs=[];
async function boot(save,{file=FILE,vp={width:1180,height:820},dsf=1}={}){
  const ctx=await b.newContext({viewport:vp,deviceScaleFactor:dsf});
  if(save)await ctx.addInitScript(s=>{if(!sessionStorage.getItem('__booted')){sessionStorage.setItem('__booted','1');localStorage.clear();localStorage.setItem('clockseed.save',s);}},JSON.stringify(save));
  const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await pg.goto(file+URLQ);await pg.waitForTimeout(500);return pg;}
const H=(pg,f,...a)=>pg.evaluate(([f,a])=>window.__clockseed[f](...a),[f,a]);
const st=pg=>pg.evaluate(()=>JSON.parse(localStorage.getItem('clockseed.save')));
const clone=x=>JSON.parse(JSON.stringify(x));
const LV=[0,30,120,300,600,1100,1800,2800];
const BKEYS=['mill','kitchen','bakery','ranch','dairy','jam','restaurant','cake'];
let pg0=await boot(null);const FRESH=await st(pg0);const C=await H(pg0,'constants');await pg0.context().close();
const CROPS=C.CROPS,REC=C.RECIPES,VAR=C.VARIANTS,VKEYS=C.VARIANT_KEYS;
const T0=()=>Date.now();
const none=()=>Object.fromEntries(BKEYS.map(k=>[k,null]));
const built=(o={})=>Object.assign({startedAt:T0()-9e6,builtAt:T0()-8e6,jobs:[],lv:1},o);
// 単価の式（ガチャのお手伝いなしの素の状態）：基本価格×(100＋変種の上乗せ)を切り上げ。このテストに別に書いた
const unit=k=>{const base=k.startsWith('v_')?CROPS[VAR[k.slice(2)].crop].price:CROPS[k].price,bonus=k.startsWith('v_')?VAR[k.slice(2)].bonus:0;return Math.floor((base*(100+bonus)+99)/100);};
const gold13=sum=>Math.floor((sum*13+9)/10);   // 切り上げ：合計×1.3
const own=(g,ids)=>{for(const id of ids){g.items[id]=1;g.dex[id]=1;}return g;};
function base(blds,o={}){const s=clone(FRESH);s.tutorial.done=true;s.tutorial.step=10;s.townExp=LV[7];s.gold=1000;
  s.storage=Object.assign(clone(FRESH.storage),Object.fromEntries(Object.keys(FRESH.storage).map(k=>[k,0])),o.storage||{});
  s.buildings=Object.assign(none(),blds||{});s.orders=o.orders||s.orders;if(o.gacha)s.gacha=o.gacha;if(o.seenAt)s.seenAt=o.seenAt;return s;}
const openFac=async(pg,k)=>{for(let i=0;i<6&&await pg.locator('#zoomOut').isEnabled();i++){await pg.locator('#zoomOut').click();await pg.waitForTimeout(80);}await pg.waitForTimeout(700);const c=await H(pg,'facCenter',k);await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(250);};
const openBoard=async pg=>{const c=await H(pg,'boardCenter');await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(250);};
// 小麦の変種は sd01（+5%）と sd09（+0%）。VARIANT_KEYS の順で、sd01 が先
const WHEAT_V=VKEYS.filter(sd=>VAR[sd].crop==='wheat');

// ===== ① 加工レシピ =====
log('--- 加工レシピ ---');
ok(JSON.stringify(WHEAT_V)==='["sd01","sd09"]','[前提] 小麦の変種は '+WHEAT_V.join('・'));
{
  // 元作物が0でも、変種だけで作れる。出来上がりは通常の品
  const g=own(clone(FRESH.gacha),['sd01']);
  const pg=await boot(base({mill:built({lv:1})},{storage:{wheat:0,v_sd01:2},gacha:g}));await openFac(pg,'mill');
  const ins=(await pg.locator('.mrow').first().innerText()).replace(/\s+/g,' ');
  ok(/小麦\s?（変種でも可）/.test(ins)&&/2\/2/.test(ins)&&/通常 0＋変種 2/.test(ins),'[表示] 材料の行：「小麦（変種でも可）」・所持数は合計（2/2）・内訳「通常 0＋変種 2」',ins.slice(0,60));
  ok(await pg.locator('#facJob_flour').isEnabled()&&(await pg.locator('#facJob_flour').innerText())==='加工開始','[レシピ] 元作物が0でも、変種だけで「加工開始」が押せる');
  await pg.locator('#facJob_flour').click();await pg.waitForTimeout(150);
  let s=await st(pg);
  ok(s.storage.wheat===0&&s.storage.v_sd01===0&&s.buildings.mill.jobs.length===1&&s.buildings.mill.jobs[0].recipe==='flour','[レシピ] 変種2つが材料として消費されて、加工が始まる（小麦 0・まる小麦 0）');
  // 完成 → 受け取り：通常の品「小麦粉」
  await pg.evaluate(()=>{const s=JSON.parse(localStorage.getItem('clockseed.save'));const j=s.buildings.mill.jobs[0];j.readyAt=Date.now()-1;localStorage.setItem('clockseed.save',JSON.stringify(s));});await pg.reload();await pg.waitForTimeout(500);
  await openFac(pg,'mill');await pg.locator('#facCollect_0').click();await pg.waitForTimeout(150);s=await st(pg);
  const extra=Object.keys(s.storage).filter(k=>/flour/.test(k));
  ok(s.storage.flour===REC.flour.product.qty&&extra.length===1&&extra[0]==='flour','[レシピ] 出来上がりは通常の品「小麦粉」（まる小麦から作っても変種版にならない。小麦粉に関する倉庫の品は '+extra.join(',')+' だけ）');
  await pg.context().close();
}
{
  // 元作物と変種が両方あるとき：元作物が先、足りない分を変種から（小麦粉は小麦2つ）
  const g=own(clone(FRESH.gacha),['sd01','sd09']);
  const cases=[{w:2,v1:3,v9:3,use:{wheat:2,v_sd01:0,v_sd09:0},name:'元作物だけで足りる → 変種は減らない'},
               {w:1,v1:3,v9:3,use:{wheat:1,v_sd01:1,v_sd09:0},name:'元作物1＋変種（sd01）1 → 元作物を使い切ってから変種'},
               {w:0,v1:1,v9:3,use:{wheat:0,v_sd01:1,v_sd09:1},name:'元作物0 → 変種を種の番号順（sd01 が先・足りない分を sd09）'}];
  for(const c of cases){
    const pg=await boot(base({mill:built({lv:1})},{storage:{wheat:c.w,v_sd01:c.v1,v_sd09:c.v9},gacha:g}));await openFac(pg,'mill');
    await pg.locator('#facJob_flour').click();await pg.waitForTimeout(150);const s=await st(pg);
    const used={wheat:c.w-s.storage.wheat,v_sd01:c.v1-s.storage.v_sd01,v_sd09:c.v9-s.storage.v_sd09};
    const want={wheat:Math.min(2,c.w),v_sd01:Math.min(Math.max(0,2-c.w),c.v1),v_sd09:Math.max(0,2-c.w-c.v1)};
    ok(JSON.stringify(used)===JSON.stringify(want)&&used.wheat+used.v_sd01+used.v_sd09===2,'[消費の順] '+c.name+'（使った数 '+JSON.stringify(used)+'）');
    await pg.context().close();}
  // 合計が足りないとき：押せない
  const pg=await boot(base({mill:built({lv:1})},{storage:{wheat:0,v_sd01:1},gacha:g}));await openFac(pg,'mill');
  ok(await pg.locator('#facJob_flour').isDisabled()&&(await pg.locator('#facJob_flour').innerText())==='材料が足りません','[レシピ] 元作物と変種の合計が足りなければ「材料が足りません」');await pg.context().close();
  // 2つの材料をもつレシピ（ジャムパン：小麦粉＋ジャム）や、小麦以外（キッチン：にんじん3つ）でも
  const g2=own(clone(FRESH.gacha),['sd02','sd11']);
  const p2=await boot(base({kitchen:built({lv:1})},{storage:{carrot:1,v_sd02:1,v_sd11:1},gacha:g2}));await openFac(p2,'kitchen');
  await p2.locator('#facJob_juice').click();await p2.waitForTimeout(150);const s2=await st(p2);
  ok(s2.buildings.kitchen.jobs.length===1&&s2.storage.carrot===0&&s2.storage.v_sd02===0&&s2.storage.v_sd11===0,'[レシピ] にんじんジュース（にんじん3つ）：通常1＋変種2（sd02・sd11）の合計3で作れて、すべて消費');await p2.context().close();
}

// ===== ② 注文 =====
log('--- 注文 ---');
const ORD=(crop,qty)=>({crop,qty});
const rowOf=(pg,i)=>pg.locator('.orow[data-i="'+i+'"]');
{
  // 検算できる例：小麦×5 の注文に、元作物2＋まる小麦(sd01)2＋sd09 1
  const g=own(clone(FRESH.gacha),['sd01','sd09']);
  const pg=await boot(base({}, {storage:{wheat:2,v_sd01:2,v_sd09:1},gacha:g,orders:[ORD('wheat',5),ORD('carrot',3),ORD('potato',3)]}));
  await openBoard(pg);
  const row=rowOf(pg,0),txt=(await row.innerText()).replace(/\s+/g,' ');
  const sumUnits=2*unit('wheat')+2*unit('v_sd01')+1*unit('v_sd09'),wantGold=gold13(sumUnits),oldGold=gold13(5*unit('wheat'));
  ok(/倉庫に 5個（小麦 2＋変種 3）/.test(txt),'[表示] 倉庫に 5個（小麦 2＋変種 3）',txt.slice(0,80));
  ok(/変種を使います：まる小麦×2・.+×1/.test(txt)||/変種を使います/.test(txt),'[表示] 変種を使う場合の表示「変種を使います：…」',txt.slice(txt.indexOf('変種を使います'),txt.indexOf('変種を使います')+40));
  ok(await row.locator('.act').isEnabled()&&(await row.locator('.act').innerText())==='納品（変種を使う）','[表示] 合計で足りていれば押せる・ボタンは「納品（変種を使う）」');
  ok(txt.includes(String(wantGold)),'[表示] 代金の表示は '+wantGold+'G（変種の分は変種の単価）');
  await pg.screenshot({path:O+'130_order_variant_deliver.png'});
  const before=await st(pg);await row.locator('.act').click();await pg.waitForTimeout(250);const after=await st(pg);
  const dGold=after.gold-before.gold,dExp=after.townExp-before.townExp;
  ok(dGold===wantGold&&wantGold!==oldGold,'[代金] 検算：元作物2×'+unit('wheat')+'G ＋ まる小麦2×'+unit('v_sd01')+'G ＋ sd09 1×'+unit('v_sd09')+'G ＝ '+sumUnits+'G → ×1.3 を切り上げ＝'+wantGold+'G（実際 +'+dGold+'G。元作物だけの計算なら '+oldGold+'G）');
  ok(dExp===C.ITEMS.wheat.orderExp,'[経験値] 町の経験値は注文単位のまま（+'+dExp+'）');
  ok(after.storage.wheat===0&&after.storage.v_sd01===0&&after.storage.v_sd09===0,'[消費] 元作物2→変種 sd01 2→sd09 1 の順にすべて消費');
  await pg.context().close();
}
{
  // 一部だけ変種：元作物が先に使われ、sd01 が先・sd09 は残る
  const g=own(clone(FRESH.gacha),['sd01','sd09']);
  const pg=await boot(base({}, {storage:{wheat:2,v_sd01:2,v_sd09:4},gacha:g,orders:[ORD('wheat',3),ORD('carrot',3),ORD('potato',3)]}));
  await openBoard(pg);const before=await st(pg);await rowOf(pg,0).locator('.act').click();await pg.waitForTimeout(250);const after=await st(pg);
  const want=gold13(2*unit('wheat')+1*unit('v_sd01'));
  ok(after.gold-before.gold===want&&after.storage.wheat===0&&after.storage.v_sd01===1&&after.storage.v_sd09===4,'[消費の順] 小麦×3：元作物2→sd01 1（sd01 は1つ残り、sd09 は4つのまま）・代金 '+want+'G（'+(after.gold-before.gold)+'）');
  await pg.context().close();
}
{
  // 足りないとき／元作物だけのとき／変種の注文
  const g=own(clone(FRESH.gacha),['sd01']);
  let pg=await boot(base({}, {storage:{wheat:1,v_sd01:1},gacha:g,orders:[ORD('wheat',4),ORD('carrot',3),ORD('potato',3)]}));await openBoard(pg);
  ok(await rowOf(pg,0).locator('.act').isDisabled()&&(await rowOf(pg,0).locator('.act').innerText())==='あと2個','[足りない] 合計2個で4個の注文：「あと2個」で押せない');
  await pg.context().close();
  pg=await boot(base({}, {storage:{wheat:6,v_sd01:5},gacha:g,orders:[ORD('wheat',5),ORD('carrot',3),ORD('potato',3)]}));await openBoard(pg);
  const t=(await rowOf(pg,0).innerText()).replace(/\s+/g,' ');
  ok(!/変種を使います/.test(t)&&(await rowOf(pg,0).locator('.act').innerText())==='納品'&&/倉庫に 11個（小麦 6＋変種 5）/.test(t)&&t.includes(String(gold13(5*unit('wheat')))),'[元作物だけで足りる] 変種を持っていても、元作物だけで足りれば変種は使わず従来どおり（「納品」・代金 '+gold13(5*unit('wheat'))+'G）');
  const b0=await st(pg);await rowOf(pg,0).locator('.act').click();await pg.waitForTimeout(200);const a0=await st(pg);
  ok(a0.storage.wheat===1&&a0.storage.v_sd01===5&&a0.gold-b0.gold===gold13(5*unit('wheat')),'[元作物だけで足りる] 元作物5つを消費・変種は減らない');
  await pg.context().close();
  // 変種の注文（v_sd01）：元作物では代用できない・その変種だけ
  pg=await boot(base({}, {storage:{wheat:9,v_sd01:1,v_sd09:9},gacha:g,orders:[ORD('v_sd01',3),ORD('carrot',3),ORD('potato',3)]}));await openBoard(pg);
  ok(await rowOf(pg,0).locator('.act').isDisabled()&&(await rowOf(pg,0).locator('.act').innerText())==='あと2個','[変種の注文] 変種 sd01 の注文は、元作物や別の変種では代用できない（「あと2個」）');
  await pg.context().close();
  // 同じ品の注文を2件続けて：2件目は残った変種で
  pg=await boot(base({}, {storage:{wheat:0,v_sd01:6},gacha:g,orders:[ORD('wheat',3),ORD('wheat',3),ORD('potato',3)]}));await openBoard(pg);
  const b1=await st(pg);await rowOf(pg,0).locator('.act').click();await pg.waitForTimeout(250);
  const m=await st(pg);const e=rowOf(pg,1);const can=await e.locator('.act').isEnabled().catch(()=>false);
  ok(m.storage.v_sd01===3&&can,'[2件続けて] 1件目で変種3つ消費（残り3）→ 2件目も変種で納品できる');
  await pg.context().close();
}
{
  // 納品できる注文の知らせ（ログ・掲示板の「！」）も、変種を含めた合計で
  const g=own(clone(FRESH.gacha),['sd01']);
  const T=T0(),sv=base({}, {storage:{wheat:0,v_sd01:0},gacha:g,orders:[ORD('wheat',3),ORD('carrot',3),ORD('potato',3)]});
  sv.plots[0]={crop:'wheat',v:'sd01',plantedAt:T-9e6,readyAt:T-1000};   // 育ちきった変種の小麦（収穫すると変種が3つ入る）
  const pg=await boot(sv);await pg.waitForTimeout(300);
  ok(!(await H(pg,'log')).some(e=>/注文の小麦×3が納品できる/.test(e.text)),'[知らせ] 収穫の前は、納品できる注文はない');
  const c=await H(pg,'plotCenter',0);await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(700);
  const s1=await st(pg),L=await H(pg,'log');
  ok(s1.storage.v_sd01===3&&L.some(e=>/注文の小麦×3が納品できる/.test(e.text)),'[知らせ] 変種を収穫して合計が足りたら「注文の小麦×3が納品できる」と知らせる（出来事ログ）',L.map(e=>e.text).join('／').slice(0,80));
  await pg.context().close();
}

// ===== ④ 通常プレイは変わらない =====
log('--- 変種を持っていない通常プレイ ---');
{
  const MAIN='/tmp/clockseed_main_ext1.html';fs.writeFileSync(MAIN,cp.execSync('git -C /home/user/clockseed show origin/main:index.html',{maxBuffer:64e6}));
  fs.copyFileSync('/home/user/clockseed/title-logo.webp','/tmp/title-logo.webp');
  const sv=()=>base({mill:built({lv:1}),kitchen:built({lv:1})},{storage:{wheat:6,carrot:5,potato:4,flour:3},orders:[ORD('wheat',3),ORD('carrot',3),ORD('potato',3)]});
  const drive=async file=>{
    const pg=await boot(sv(),{file});const out={};
    await openBoard(pg);out.orders=(await pg.locator('#orderList').innerText()).replace(/\s+/g,' ');
    const b=await st(pg);await rowOf(pg,0).locator('.act').click();await pg.waitForTimeout(250);await rowOf(pg,1).locator('.act').click().catch(()=>{});await pg.waitForTimeout(250);
    const a=await st(pg);out.delta={gold:a.gold-b.gold,exp:a.townExp-b.townExp,wheat:a.storage.wheat-b.storage.wheat,carrot:a.storage.carrot-b.storage.carrot};
    await pg.locator('#ordersClose').click();await openFac(pg,'mill');out.mill=(await pg.locator('#facBody').innerText()).replace(/\s+/g,' ').replace(/あと \d+:\d\d/g,'');
    await pg.locator('#facJob_flour').click();await pg.waitForTimeout(150);const c=await st(pg);out.after={wheat:c.storage.wheat,jobs:c.buildings.mill.jobs?c.buildings.mill.jobs.length:(c.buildings.mill.job?1:0)};
    await pg.context().close();return out;};
  const mine=await drive(FILE),theirs=await drive('file://'+MAIN);
  ok(mine.orders===theirs.orders,'[変わらない] 注文パネルの文字が main と同じ（変種を持っていない場合）');
  ok(JSON.stringify(mine.delta)===JSON.stringify(theirs.delta)&&mine.delta.gold>0,'[変わらない] 納品の代金・経験値・消費が main と同じ',JSON.stringify(mine.delta));
  ok(mine.mill===theirs.mill&&!/変種でも可/.test(mine.mill),'[変わらない] 施設パネルの文字も main と同じ（「変種でも可」は出ない）');
  ok(JSON.stringify(mine.after)===JSON.stringify(theirs.after),'[変わらない] 加工を始めたあとの材料の消費も同じ',JSON.stringify(mine.after));
}

// ===== スクリーンショット：変種で代用できるレシピの材料表示 =====
{
  const g=own(clone(FRESH.gacha),['sd01','sd09','sd02']);
  const pg=await boot(base({mill:built({lv:2}),kitchen:built({lv:1})},{storage:{wheat:1,v_sd01:2,v_sd09:1,carrot:2,v_sd02:1},gacha:g}),{dsf:2});
  await openFac(pg,'mill');await pg.waitForTimeout(300);await pg.locator('#facPanel .box').screenshot({path:O+'131_recipe_variant_ok_mill.png'});
  await pg.locator('#facClose').click();await openFac(pg,'kitchen');await pg.waitForTimeout(300);await pg.locator('#facPanel .box').screenshot({path:O+'131_recipe_variant_ok_kitchen.png'});
  const pp=await boot(base({mill:built({lv:1})},{storage:{wheat:1,v_sd01:2},gacha:g}),{vp:{width:390,height:844},dsf:2});
  await openFac(pp,'mill');await pp.waitForTimeout(300);
  const fits=await pp.evaluate(()=>{const r=document.querySelector('#facPanel .box').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&document.documentElement.scrollWidth<=innerWidth;});
  ok(fits,'[表示] スマホ縦でも、変種の表示が画面に収まる');await pp.locator('#facPanel .box').screenshot({path:O+'131_recipe_variant_ok_phone.png'});
  await pp.context().close();await pg.context().close();
}

// ===== ⑤ 壊しテスト =====
log('--- 壊しテスト ---');
{
  const SRC=fs.readFileSync('/home/user/clockseed/index.html','utf8');
  async function probe(file){
    const r={};
    const g=own(clone(FRESH.gacha),['sd01','sd09']);
    let pg=await boot(base({mill:built({lv:1})},{storage:{wheat:1,v_sd01:3,v_sd09:3},gacha:g}),{file});await openFac(pg,'mill');
    const en=await pg.locator('#facJob_flour').isEnabled();await pg.locator('#facJob_flour').click().catch(()=>{});await pg.waitForTimeout(120);let s=await st(pg);
    r.order=en&&s.storage.wheat===0&&s.storage.v_sd01===2&&s.storage.v_sd09===3;   // 元作物が先
    await pg.context().close();
    pg=await boot(base({mill:built({lv:1})},{storage:{wheat:0,v_sd01:2},gacha:g}),{file});await openFac(pg,'mill');
    r.recipe=await pg.locator('#facJob_flour').isEnabled();await pg.context().close();
    pg=await boot(base({}, {storage:{wheat:2,v_sd01:2,v_sd09:1},gacha:g,orders:[ORD('wheat',5),ORD('carrot',3),ORD('potato',3)]}),{file});await openBoard(pg);
    const b0=await st(pg);const en2=await rowOf(pg,0).locator('.act').isEnabled();await rowOf(pg,0).locator('.act').click({timeout:3000}).catch(()=>{});await pg.waitForTimeout(250);const a0=await st(pg);
    r.deliver=en2&&a0.storage.v_sd01===0;
    r.price=a0.gold-b0.gold===gold13(2*unit('wheat')+2*unit('v_sd01')+unit('v_sd09'));
    await pg.context().close();
    return r;}
  const real='/tmp/clockseed_ext1_real.html';fs.writeFileSync(real,SRC);fs.copyFileSync('/home/user/clockseed/title-logo.webp','/tmp/title-logo.webp');
  const R0=await probe('file://'+real);ok(Object.values(R0).every(Boolean)&&Object.keys(R0).length===4,'[壊しテスト] 本物は4つの要点（消費の順・変種だけで加工・変種を混ぜて納品・代金）すべて合格',JSON.stringify(R0));
  const MUT=[
    ['消費が変種から先になる（元作物が後）',"const out = [], a = Math.min(n, state.storage[k]); if (a > 0) out.push([k, a]); n -= a;\n    if (CROPS[k]) for (const sd of variantsOf(k)) { if (!n) break; const key = 'v_' + sd, b = Math.min(n, state.storage[key]); if (b > 0) out.push([key, b]); n -= b; }",
     "const out = []; if (CROPS[k]) for (const sd of variantsOf(k)) { if (!n) break; const key = 'v_' + sd, b = Math.min(n, state.storage[key]); if (b > 0) out.push([key, b]); n -= b; }\n    const a = Math.min(n, state.storage[k]); if (a > 0) out.push([k, a]); n -= a;",'order'],
    ['元作物が0だと、変種があっても加工できない',"const haveFor = k => state.storage[k] + (CROPS[k] ? variantsOf(k).reduce(","const haveFor = k => state.storage[k] + (false && CROPS[k] ? variantsOf(k).reduce(",'recipe'],
    ['注文に変種を混ぜられない（元作物だけで判定）',"if (!o || haveFor(o.crop) < o.qty) return false;","if (!o || state.storage[o.crop] < o.qty) return false;",'deliver'],
    ['代金が変種でも元作物の単価で数えられる',"const orderGold = items => Math.floor((items.reduce((a, [k, n]) => a + unitPrice(k) * n, 0) * 13 + 9) / 10);","const orderGold = items => Math.floor((items.reduce((a, [k, n]) => a + unitPrice(k.replace(/^v_.*$/, 'wheat')) * n, 0) * 13 + 9) / 10);",'price'],
  ];
  for(const [name,from,to,key] of MUT){
    if(!SRC.includes(from)){ok(false,'[壊しテスト] '+name+'：壊す場所が見つからない');continue;}
    const f='/tmp/clockseed_ext1_mut_'+key+'.html';fs.writeFileSync(f,SRC.replace(from,to));
    const R=await probe('file://'+f);ok(R[key]===false,'[壊しテスト] '+name+' → 「'+key+'」の確認が不合格になる（検出）',JSON.stringify(R));
  }
}

ok(errs.length===0,'[JS エラー] '+errs.length+'件',errs.slice(0,3));
log(fail?'=> 不合格 '+fail+'件':'=> 全て合格');
await b.close();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
