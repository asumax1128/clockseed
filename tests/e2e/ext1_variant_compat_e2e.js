// 拡張1「変種の互換（変種を元作物の代わりに使える）」の通しテスト
//  ① 加工レシピ：元作物が0でも変種だけで作れる／変種を使うと出来上がりは「特上」版（まる小麦 → 特上小麦粉）・通常の材料だけなら通常の品／
//     材料に特上品が使われても特上版（特上小麦粉 → 特上パン：連鎖）／全レシピ分をデータから確かめる（作物・牛乳に特上版はない）／消費は通常品（元作物）が先
//  ② 注文：元作物の注文に変種を混ぜて納品できる。代金＝品ごとの単価の合計×1.3（切り上げ）。町の経験値は注文単位。消費は元作物が先
//     変種の注文（v_…）は従来どおりその変種だけ。足りないときは「あと○個」で押せない
//  ③ 表示：レシピの材料に「（変種でも可）」・所持数は合計（内訳つき）。注文は合計で押せる・変種を使うときは「変種を使います：…」と「納品（変種を使う）」
//  ③' 特上品：通常品の上位互換（通常品が必要なレシピ・注文に使える。合計で判定・通常品が先）／単価＝通常品×1.5（切り上げ）／注文に特上品を1つでも納品すると町経験値 +20%（切り上げ）
//     ・「特上品に住人が喜んだ」のトースト・ログ／図鑑の収録数は変わらない／在庫・納品・パネルで名前の前に「特上」
//  ④ 変種・特上品を持っていない通常プレイは今までと変わらない（main と同じ操作で、画面の文字・代金・消費・経験値が一致）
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
const unit=k=>{const base=k.startsWith('v_')?CROPS[VAR[k.slice(2)].crop].price:C.ITEMS[k].price,bonus=k.startsWith('v_')?VAR[k.slice(2)].bonus:0;return Math.floor((base*(100+bonus)+99)/100);};
const gold13=sum=>Math.floor((sum*13+9)/10);   // 切り上げ：合計×1.3
const own=(g,ids)=>{for(const id of ids){g.items[id]=1;g.dex[id]=1;}return g;};
function base(blds,o={}){const s=clone(FRESH);s.tutorial.done=true;s.tutorial.step=10;s.townExp=LV[7];s.gold=1000;
  s.storage=Object.assign(clone(FRESH.storage),Object.fromEntries(Object.keys(FRESH.storage).map(k=>[k,0])),o.storage||{});
  s.buildings=Object.assign(none(),blds||{});s.orders=o.orders||s.orders;if(o.gacha)s.gacha=o.gacha;if(o.museum)s.museum=o.museum;if(o.seenAt)s.seenAt=o.seenAt;if(o.qrecipe)s.qrecipe=o.qrecipe;return s;}
const openFac=async(pg,k)=>{for(let i=0;i<6&&await pg.locator('#zoomOut').isEnabled();i++){await pg.locator('#zoomOut').click();await pg.waitForTimeout(80);}await pg.waitForTimeout(700);for(let n=0;n<4;n++){const c=await H(pg,'facCenter',k);await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(300);if(await pg.isVisible('#facPanel'))break;}await pg.waitForTimeout(150);};
// 完成して受け取る前のジョブを最初から入れた町で、受け取る（再読み込みに頼らない）。受け取ったあとの倉庫を返す
async function collectDone(bk,rk,premium,stor={},museum){
  const T=T0(),jobs=[Object.assign({recipe:rk,startedAt:T-5000,readyAt:T-1},premium?{premium:true}:{})];
  const pg=await boot(base({[bk]:built({lv:1,jobs})},{storage:stor,museum}));await openFac(pg,bk);
  const row=(await pg.locator('.jrow').first().innerText()).replace(/\s+/g,' ');
  await pg.locator('#facCollect_0').click();await pg.waitForTimeout(150);const s=await st(pg);await pg.context().close();return {storage:s.storage,row};}
const openBoard=async pg=>{const c=await H(pg,'boardCenter');await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(250);};
// 小麦の変種は sd01（+5%）と sd09（+0%）。VARIANT_KEYS の順で、sd01 が先
const WHEAT_V=VKEYS.filter(sd=>VAR[sd].crop==='wheat');

// ===== ① 加工レシピ =====
log('--- 加工レシピ ---');
ok(JSON.stringify(WHEAT_V)==='["sd01","sd09"]','[前提] 小麦の変種は '+WHEAT_V.join('・'));
// 特上版の品目：全レシピ分（材料なしの生産品＝牛乳・卵・鶏肉を除く）がデータから作られ、作物・材料なし生産品にはない
{
  const keys=Object.keys(REC),prods=keys.map(r=>REC[r].product.key);
  const expectPrem=prods.filter(k=>!['milk','egg','chicken'].includes(k));
  const got=Object.keys(C.ITEMS).filter(k=>k.startsWith('pr_')).map(k=>k.slice(3));
  ok(JSON.stringify(got.sort())===JSON.stringify(expectPrem.slice().sort())&&expectPrem.length===prods.length-3,'[特上版の品目] 加工品の全レシピ '+expectPrem.length+' 種に特上版がある（レシピのデータから）：'+got.join('・'));
  ok(!Object.keys(CROPS).some(k=>C.ITEMS['pr_'+k])&&!C.ITEMS.pr_milk&&!C.ITEMS.pr_egg&&!C.ITEMS.pr_chicken,'[特上版の品目] 作物そのものと材料なしの生産品（牛乳・卵・鶏肉）には特上版がない');
  ok(expectPrem.every(k=>C.ITEMS['pr_'+k].price===C.ITEMS[k].price),'[特上版の品目] 基本価格は通常品と同じ（単価の×1.5 は実際の取引で確かめる）');
}
{
  // 変種だけで作ると、出来上がりは特上版
  const g=own(clone(FRESH.gacha),['sd01']);
  const pg=await boot(base({mill:built({lv:1})},{storage:{wheat:0,v_sd01:2},gacha:g}));await openFac(pg,'mill');
  const ins=(await pg.locator('.mrow').first().innerText()).replace(/\s+/g,' ');
  ok(/小麦\s?（変種でも可）/.test(ins)&&/2\/2/.test(ins)&&/通常 0＋変種 2/.test(ins),'[表示] 材料の行：「小麦（変種でも可）」・所持数は合計（2/2）・内訳「通常 0＋変種 2」',ins.slice(0,60));
  ok(/特上\s?小麦粉/.test(ins)&&/特上 ×1\.5/.test(ins)&&/できる品は特上/.test(ins),'[表示] できる品は「特上小麦粉」と、特上になること・単価×1.5 を出す',ins.slice(ins.indexOf('→'),ins.indexOf('→')+60));
  ok(await pg.locator('#facJob_flour').isEnabled()&&(await pg.locator('#facJob_flour').innerText())==='加工開始','[レシピ] 元作物が0でも、変種だけで「加工開始」が押せる');
  await pg.locator('#facJob_flour').click();await pg.waitForTimeout(150);
  let s=await st(pg);
  ok(s.storage.wheat===0&&s.storage.v_sd01===0&&s.buildings.mill.jobs.length===1&&s.buildings.mill.jobs[0].premium===true,'[レシピ] 変種2つが材料になり、このジョブは特上（開始時に決まる：premium=true）');
  const jr=(await pg.locator('.jrow').first().innerText()).replace(/\s+/g,' ');
  ok(/特上小麦粉/.test(jr),'[表示] 動いているジョブの行も「特上小麦粉」',jr.slice(0,30));
  const cd=await collectDone('mill','flour',true);s=await st(pg);
  ok(/特上小麦粉/.test(cd.row)&&cd.storage.pr_flour===REC.flour.product.qty&&cd.storage.flour===0,'[レシピ] 受け取ると「特上小麦粉」が倉庫に入る（特上小麦粉 +1・小麦粉 0）');
  await pg.evaluate(()=>{});
  await pg.context().close();
  const ph=await boot(base({mill:built({lv:1})},{storage:{flour:0,pr_flour:1}}));
  const hud=await ph.evaluate(()=>({n:document.getElementById('sPr_flour')&&document.getElementById('sPr_flour').textContent,title:document.getElementById('stockPr_flour')&&document.getElementById('stockPr_flour').title}));
  ok(hud.n==='1'&&hud.title==='特上小麦粉','[表示] 倉庫（上の帯）に「特上小麦粉」が出る',JSON.stringify(hud));
  await ph.locator('#warehouse').click();await ph.waitForTimeout(200);
  const wh=(await ph.locator('#warehouseList .wrow',{hasText:'特上'}).first().innerText()).replace(/\s+/g,' ');
  ok(/特上/.test(wh)&&/単価 53G/.test(wh)&&/通常品の1\.5倍/.test(wh),'[表示] 倉庫パネル：名前の前に「特上」・単価 53G（通常の35G×1.5＝52.5 → 53）',wh.slice(0,60));
  await ph.context().close();
}
{
  // 通常の材料だけでは、特上にならない
  const pg=await boot(base({mill:built({lv:1})},{storage:{wheat:2}}));await openFac(pg,'mill');
  const t=(await pg.locator('.mrow').first().innerText()).replace(/\s+/g,' ');
  ok(!/特上/.test(t)&&!/変種でも可/.test(t),'[通常の材料] 通常の材料だけのときは、表示に「特上」も「変種でも可」も出ない');
  await pg.locator('#facJob_flour').click();await pg.waitForTimeout(150);let s=await st(pg);
  ok(s.buildings.mill.jobs.length===1&&s.buildings.mill.jobs[0].premium===undefined,'[通常の材料] 通常の小麦だけで作ると特上にならない（premium なし）');
  s=await collectDone('mill','flour',false);
  ok(s.storage.flour===1&&s.storage.pr_flour===0,'[通常の材料] できるのは通常の小麦粉（小麦粉 1・特上小麦粉 0）');await pg.context().close();
}
{
  // 特上の連鎖：特上小麦粉 → 特上パン（小麦粉が必要なレシピに特上小麦粉を使える）
  const T=T0();
  const pg=await boot(base({bakery:built({lv:1})},{storage:{flour:0,pr_flour:2}}));await openFac(pg,'bakery');
  const ins=(await pg.locator('.mrow',{hasText:'パン'}).first().innerText()).replace(/\s+/g,' ');
  ok(/小麦粉\s?（特上でも可）\s?2\/2/.test(ins)&&/通常 0＋特上 2/.test(ins)&&/特上\s?パン/.test(ins),'[連鎖・表示] 材料「小麦粉（特上でも可）2/2（通常 0＋特上 2）」・できる品「特上パン」',ins.slice(0,80));
  await pg.locator('#facJob_bread').click();await pg.waitForTimeout(150);let s=await st(pg);
  ok(s.storage.pr_flour===0&&s.buildings.bakery.jobs[0].premium===true,'[連鎖] 特上小麦粉2つを材料に、特上のパンの加工が始まる');
  s=await collectDone('bakery','bread',true);
  ok(s.storage.pr_bread===1&&s.storage.bread===0,'[連鎖] 特上パンができる（特上パン 1・パン 0）');await pg.context().close();
  // 通常品が先：小麦粉1＋特上小麦粉1 → 通常品を先に使い、特上品が1つ使われたので特上
  const p2=await boot(base({bakery:built({lv:1})},{storage:{flour:1,pr_flour:3}}));await openFac(p2,'bakery');
  await p2.locator('#facJob_bread').click();await p2.waitForTimeout(150);const s2=await st(p2);
  ok(s2.storage.flour===0&&s2.storage.pr_flour===2&&s2.buildings.bakery.jobs[0].premium===true,'[消費の順] 小麦粉1＋特上小麦粉3：通常品1を先に、足りない1を特上品から（特上小麦粉 3→2）・特上品が1つ使われたので特上');
  await p2.context().close();
  // 通常品が足りていれば、特上品は使わない
  const p3=await boot(base({bakery:built({lv:1})},{storage:{flour:2,pr_flour:3}}));await openFac(p3,'bakery');
  await p3.locator('#facJob_bread').click();await p3.waitForTimeout(150);const s3=await st(p3);
  ok(s3.storage.flour===0&&s3.storage.pr_flour===3&&s3.buildings.bakery.jobs[0].premium===undefined,'[消費の順] 小麦粉が足りていれば特上品は使わない・できるのは通常のパン');await p3.context().close();
  // 変種＋特上の材料が混ざるレシピ（ジャムパン：小麦粉＋ジャム）。特上がどちらか1つでも使われれば特上
  const p4=await boot(base({bakery:built({lv:1}),jam:built({lv:1})},{storage:{flour:1,sjam:0,pr_sjam:1}}));await openFac(p4,'bakery');
  await p4.locator('#facJob_jambread').click();await p4.waitForTimeout(150);const s4=await st(p4);
  ok(s4.storage.flour===0&&s4.storage.pr_sjam===0&&s4.buildings.bakery.jobs[0].premium===true,'[連鎖] ジャムパン：通常の小麦粉＋特上ジャム → 特上ジャムパン（材料の1つが特上なら特上）');await p4.context().close();
}
{
  // データ駆動：全レシピについて、変種・特上品を材料にすると特上／通常の材料だけなら通常
  const g=own(clone(FRESH.gacha),VKEYS);
  const premiumForm=(ik,n)=>CROPS[ik]?(VKEYS.find(sd=>VAR[sd].crop===ik)?{['v_'+VKEYS.find(sd=>VAR[sd].crop===ik)]:n}:{[ik]:n}):(C.ITEMS['pr_'+ik]?{['pr_'+ik]:n}:{[ik]:n});   // 材料を「特上になる形」で用意（作物＝変種、加工品＝特上品、牛乳＝通常）
  const isPremForm=o=>Object.keys(o).some(k=>k.startsWith('v_')||k.startsWith('pr_'));
  let nChecked=0,bad=[];
  for(const rk of Object.keys(REC)){
    const R=REC[rk];if(R.unlockLv&&R.unlockLv>8)continue;
    if(C.BUILDINGS[R.building]&&C.BUILDINGS[R.building].unlockLv>8)continue;   // 拡張40：施設の解放レベルで作れないレシピ（養蜂場Lv9・果樹園Lv10）は、この町（Lv8）では対象外
    for(const mode of ['premium','normal']){
      const stor={};for(const [ik,n] of Object.entries(R.inputs))Object.assign(stor,mode==='premium'?premiumForm(ik,n):{[ik]:n});
      const wantPrem=mode==='premium'&&Object.entries(R.inputs).some(([ik,n])=>isPremForm(premiumForm(ik,n)))&&R.product.key!=='milk';
      const pg=await boot(base({[R.building]:built({lv:1})},{storage:stor,gacha:g,museum:R.museum?{donated:{},bundles:{variants:true}}:undefined,qrecipe:R.home?[rk]:undefined}));await openFac(pg,R.building);   // Ver. 1.50：家庭のレシピは教わった町で確かめる   // 拡張24：博物館の限定レシピは、変種バンドルを受け取った町でないと作れない
      await pg.locator('#facJob_'+rk).click({timeout:3000}).catch(()=>{});await pg.waitForTimeout(100);
      let s=await st(pg);const j=s.buildings[R.building].jobs[0];
      let good=!!j&&(!!j.premium===wantPrem);
      await pg.context().close();
      if(good){const out=await collectDone(R.building,rk,wantPrem,{},R.museum?{donated:{},bundles:{variants:true}}:undefined);s=out;
        const outKey=(wantPrem?'pr_':'')+R.product.key,other=(wantPrem?'':'pr_')+R.product.key;
        good=s.storage[outKey]===R.product.qty&&(C.ITEMS[other]?s.storage[other]===0:true);}
      nChecked++;if(!good)bad.push(rk+'/'+mode);}
  }
  ok(bad.length===0&&nChecked===2*Object.keys(REC).filter(r=>!(REC[r].unlockLv>8)&&!(C.BUILDINGS[REC[r].building]&&C.BUILDINGS[REC[r].building].unlockLv>8)).length&&nChecked>=24,'[全レシピ] '+nChecked+'通り（全レシピ×〔材料を変種・特上品にする／通常の材料だけ〕）で、特上になる・ならないと、できる品の名前が一致（牛乳と、牛乳だけが材料のレシピは通常のまま）',bad.join(','));
}
{
  // 消費の順（元作物が先）— 小麦粉は小麦2つ
  const g=own(clone(FRESH.gacha),['sd01','sd09']);
  const cases=[{w:2,v1:3,v9:3,name:'元作物だけで足りる → 変種は減らない'},
               {w:1,v1:3,v9:3,name:'元作物1＋変種（sd01）1 → 元作物を使い切ってから変種'},
               {w:0,v1:1,v9:3,name:'元作物0 → 変種を種の番号順（sd01 が先・足りない分を sd09）'}];
  for(const c of cases){
    const pg=await boot(base({mill:built({lv:1})},{storage:{wheat:c.w,v_sd01:c.v1,v_sd09:c.v9},gacha:g}));await openFac(pg,'mill');
    await pg.locator('#facJob_flour').click();await pg.waitForTimeout(150);const s=await st(pg);
    const used={wheat:c.w-s.storage.wheat,v_sd01:c.v1-s.storage.v_sd01,v_sd09:c.v9-s.storage.v_sd09};
    const want={wheat:Math.min(2,c.w),v_sd01:Math.min(Math.max(0,2-c.w),c.v1),v_sd09:Math.max(0,2-c.w-c.v1)};
    ok(JSON.stringify(used)===JSON.stringify(want)&&used.wheat+used.v_sd01+used.v_sd09===2,'[消費の順] '+c.name+'（使った数 '+JSON.stringify(used)+'）');
    await pg.context().close();}
  const pg=await boot(base({mill:built({lv:1})},{storage:{wheat:0,v_sd01:1},gacha:g}));await openFac(pg,'mill');
  ok(await pg.locator('#facJob_flour').isDisabled()&&(await pg.locator('#facJob_flour').innerText())==='材料が足りません','[レシピ] 元作物と変種の合計が足りなければ「材料が足りません」');await pg.context().close();
  const g2=own(clone(FRESH.gacha),['sd02','sd11']);
  const p2=await boot(base({kitchen:built({lv:1})},{storage:{carrot:1,v_sd02:1,v_sd11:1},gacha:g2}));await openFac(p2,'kitchen');
  await p2.locator('#facJob_juice').click();await p2.waitForTimeout(150);const s2=await st(p2);
  ok(s2.buildings.kitchen.jobs.length===1&&s2.storage.carrot===0&&s2.storage.v_sd02===0&&s2.storage.v_sd11===0&&s2.buildings.kitchen.jobs[0].premium===true,'[レシピ] にんじんジュース（にんじん3つ）：通常1＋変種2（sd02・sd11）の合計3で作れて、すべて消費・特上');await p2.context().close();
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
  ok(dExp===Math.ceil(C.ITEMS.wheat.orderExp*1.3-1e-9),'[経験値] 町の経験値は注文単位のまま（拡張34：町Lv8倍率 ×1.3 で +'+dExp+'）');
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

// ===== ③' 特上品：注文・単価・町経験値 +20% =====
log('--- 特上品の注文 ---');
const prUnit=k=>Math.floor((unit(k)*150+99)/100);   // 特上品の単価＝通常品の単価×1.5（切り上げ）。このテストに別に書いた
{
  // 検算の例：小麦粉×3 の注文に、通常の小麦粉1＋特上小麦粉2
  const pg=await boot(base({mill:built({lv:1})},{storage:{flour:1,pr_flour:2},orders:[ORD('flour',3),ORD('carrot',3),ORD('potato',3)]}));
  await openBoard(pg);const row=rowOf(pg,0),txt=(await row.innerText()).replace(/\s+/g,' ');
  const sum=1*unit('flour')+2*prUnit('flour'),wantGold=gold13(sum),oldGold=gold13(3*unit('flour')),oldExp=C.ITEMS.flour.orderExp,wantExp=Math.ceil(Math.ceil(oldExp*1.3-1e-9)*1.2-1e-9);   /* 拡張34：町Lv倍率 ×1.3 のあとに特上 +20% */
  ok(/倉庫に 3個（通常 1＋特上 2）/.test(txt),'[表示] 倉庫に 3個（通常 1＋特上 2）',txt.slice(0,70));
  ok(/特上品を使います：特上小麦粉×2/.test(txt)&&/住人が喜ぶ/.test(txt)&&/特上\+20%/.test(txt),'[表示] 「特上品を使います：特上小麦粉×2（住人が喜ぶ：町経験値 +20%…）」と、報酬の横に「特上+20%」');
  ok(await row.locator('.act').isEnabled()&&(await row.locator('.act').innerText())==='納品（特上品を使う）','[表示] 合計で足りていれば押せる・ボタンは「納品（特上品を使う）」');
  ok(txt.includes(String(wantGold))&&txt.includes('町経験値 +'+wantExp),'[表示] 代金 '+wantGold+'G・町経験値 +'+wantExp+' が納品の前から出る');
  await pg.screenshot({path:O+'132_order_premium_deliver.png'});
  const before=await st(pg),dex0=await pg.innerText('#dexHudNum');await row.locator('.act').click();await pg.waitForTimeout(300);const after=await st(pg);
  const toast=await pg.innerText('#toast'),L=await H(pg,'log');
  ok(after.gold-before.gold===wantGold&&wantGold!==oldGold,'[代金] 検算：通常の小麦粉1×'+unit('flour')+'G ＋ 特上小麦粉2×'+prUnit('flour')+'G（'+unit('flour')+'×1.5＝'+(unit('flour')*1.5)+' → 切り上げ）＝'+sum+'G → ×1.3 を切り上げ＝'+wantGold+'G（実際 +'+(after.gold-before.gold)+'G。通常品だけの計算なら '+oldGold+'G）');
  ok(after.townExp-before.townExp===wantExp,'[経験値] 特上品を1つ以上納品 → 町経験値 +20%（切り上げ）：'+oldExp+' → '+wantExp+'（実際 +'+(after.townExp-before.townExp)+'）');
  ok(after.storage.flour===0&&after.storage.pr_flour===0,'[消費] 通常品1→特上品2 の順にすべて消費');
  ok(/特上品に住人が喜んだ/.test(toast)&&L.some(e=>/特上品に住人が喜んだ/.test(e.text)),'[ログ] 納品したときのお知らせ「'+toast.slice(0,24)+'…」と、出来事ログ「'+((L.find(e=>/特上品に住人/.test(e.text))||{}).text||'')+'」');
  ok((await pg.innerText('#dexHudNum'))===dex0,'[図鑑] 図鑑の収録数は変わらない（'+dex0+'）');
  await pg.context().close();
}
{
  // 通常品だけで納品：+20% なし
  const pg=await boot(base({mill:built({lv:1})},{storage:{flour:5,pr_flour:2},orders:[ORD('flour',3),ORD('carrot',3),ORD('potato',3)]}));
  await openBoard(pg);const row=rowOf(pg,0),txt=(await row.innerText()).replace(/\s+/g,' ');
  ok(!/特上品を使います/.test(txt)&&!/特上\+20%/.test(txt)&&(await row.locator('.act').innerText())==='納品','[特上なし] 通常の小麦粉だけで足りるなら、特上品は使わず「納品」（特上+20% なし）');
  const b=await st(pg);await row.locator('.act').click();await pg.waitForTimeout(250);const a=await st(pg);
  ok(a.townExp-b.townExp===Math.ceil(C.ITEMS.flour.orderExp*1.3-1e-9)&&a.gold-b.gold===gold13(3*unit('flour'))&&a.storage.pr_flour===2&&a.storage.flour===2&&!(await H(pg,'log')).some(e=>/特上品に住人/.test(e.text)),'[特上なし] 経験値 +'+Math.ceil(C.ITEMS.flour.orderExp*1.3-1e-9)+'（特上ボーナスなし・町Lv8倍率のみ）・代金 '+gold13(3*unit('flour'))+'G・特上品は減らない・ログなし');
  await pg.context().close();
  // 特上品だけ（通常品0）：特上品で納品できる
  const p2=await boot(base({mill:built({lv:1})},{storage:{flour:0,pr_flour:3},orders:[ORD('flour',3),ORD('carrot',3),ORD('potato',3)]}));
  await openBoard(p2);const b2=await st(p2);await rowOf(p2,0).locator('.act').click();await p2.waitForTimeout(250);const a2=await st(p2);
  ok(a2.gold-b2.gold===gold13(3*prUnit('flour'))&&a2.townExp-b2.townExp===Math.ceil(Math.ceil(C.ITEMS.flour.orderExp*1.3-1e-9)*1.2-1e-9)&&a2.storage.pr_flour===0,'[特上品だけ] 通常品が0でも、特上品で納品できる：代金 '+gold13(3*prUnit('flour'))+'G・町経験値 +'+(a2.townExp-b2.townExp));
  await p2.context().close();
  // 倉庫から売る：特上品は単価×1.5
  const p3=await boot(base({mill:built({lv:1})},{storage:{flour:2,pr_flour:2}}));await p3.locator('#warehouse').click();await p3.waitForTimeout(200);
  const bg=await st(p3);await p3.locator('#warehouseList .wrow',{hasText:'特上'}).first().locator('button',{hasText:'全部売る'}).click();await p3.waitForTimeout(150);const ag=await st(p3);
  ok(ag.gold-bg.gold===2*prUnit('flour')&&ag.storage.pr_flour===0&&ag.storage.flour===2,'[売る] 特上小麦粉を売ると単価 '+prUnit('flour')+'G×2＝'+2*prUnit('flour')+'G（通常の小麦粉は減らない）');
  await p3.context().close();
}

// ===== ④ 通常プレイは変わらない =====
log('--- 変種を持っていない通常プレイ ---');
{
  const MAIN='/tmp/clockseed_main_ext1.html';fs.writeFileSync(MAIN,cp.execSync('git -C /home/user/clockseed show origin/main:index.html',{maxBuffer:64e6}));
  fs.copyFileSync('/home/user/clockseed/title-logo.webp','/tmp/title-logo.webp');
  const sv=()=>{const s=base({mill:built({lv:1}),kitchen:built({lv:1})},{storage:{wheat:6,carrot:5,potato:4,flour:3},orders:[ORD('wheat',3),ORD('carrot',3),ORD('potato',3)]});s.townExp=300;return s;};   // 拡張34の町Lv倍率が掛からない Lv4 で main と比べる
  const drive=async file=>{
    const pg=await boot(sv(),{file});const out={};
    await openBoard(pg);out.orders=(await pg.locator('#orderList').innerText()).replace(/\s+/g,' ');
    const b=await st(pg);await rowOf(pg,0).locator('.act').click();await pg.waitForTimeout(250);await rowOf(pg,1).locator('.act').click().catch(()=>{});await pg.waitForTimeout(250);
    const a=await st(pg);out.delta={gold:a.gold-b.gold,exp:a.townExp-b.townExp,wheat:a.storage.wheat-b.storage.wheat,carrot:a.storage.carrot-b.storage.carrot};
    await pg.locator('#ordersClose').click();await openFac(pg,'mill');out.mill=(await pg.locator('#facBody').innerText()).replace(/\s+/g,' ').replace(/あと \d+:\d\d/g,'').replace(/ ?引っ越す/g,'');   // 拡張8で増えた「引っ越す」ボタンは比較から除く
    await pg.locator('#facJob_flour').click();await pg.waitForTimeout(150);const c=await st(pg);out.after={wheat:c.storage.wheat,jobs:c.buildings.mill.jobs?c.buildings.mill.jobs.length:(c.buildings.mill.job?1:0)};
    await pg.context().close();return out;};
  const mine=await drive(FILE),theirs=await drive('file://'+MAIN);
  ok(mine.orders===theirs.orders,'[変わらない] 注文パネルの文字が main と同じ（変種を持っていない場合）');
  ok(JSON.stringify(mine.delta)===JSON.stringify(theirs.delta)&&mine.delta.gold>0,'[変わらない] 納品の代金・経験値・消費が main と同じ',JSON.stringify(mine.delta));
  ok(mine.mill===theirs.mill&&!/変種でも可/.test(mine.mill),'[変わらない] 施設パネルの文字も main と同じ（「変種でも可」は出ない。拡張8の「引っ越す」ボタンは除く）');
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
    // 変種だけで作ると特上
    pg=await boot(base({mill:built({lv:1})},{storage:{wheat:0,v_sd01:2},gacha:g}),{file});await openFac(pg,'mill');await pg.locator('#facJob_flour').click({timeout:3000}).catch(()=>{});await pg.waitForTimeout(120);
    s=await st(pg);r.prem=!!s.buildings.mill.jobs[0]&&s.buildings.mill.jobs[0].premium===true;await pg.context().close();
    // 特上の連鎖（特上小麦粉は小麦粉が必要なレシピに使える）
    pg=await boot(base({bakery:built({lv:1})},{storage:{flour:0,pr_flour:2}}),{file});await openFac(pg,'bakery');await pg.locator('#facJob_bread').click({timeout:3000}).catch(()=>{});await pg.waitForTimeout(120);
    s=await st(pg);r.chain=!!s.buildings.bakery.jobs[0]&&s.buildings.bakery.jobs[0].premium===true&&s.storage.pr_flour===0;await pg.context().close();
    // 特上品を含む注文：町経験値 +20%・代金は特上の単価（×1.5）
    pg=await boot(base({mill:built({lv:1})},{storage:{flour:1,pr_flour:2},orders:[ORD('flour',3),ORD('carrot',3),ORD('potato',3)]}),{file});await openBoard(pg);
    const b1=await st(pg);await rowOf(pg,0).locator('.act').click({timeout:3000}).catch(()=>{});await pg.waitForTimeout(250);const a1=await st(pg);
    r.premExp=a1.townExp-b1.townExp===Math.ceil(Math.ceil(C.ITEMS.flour.orderExp*1.3-1e-9)*1.2-1e-9);
    r.premPrice=a1.gold-b1.gold===gold13(unit('flour')+2*prUnit('flour'));await pg.context().close();
    return r;}
  const real='/tmp/clockseed_ext1_real.html';fs.writeFileSync(real,SRC);fs.copyFileSync('/home/user/clockseed/title-logo.webp','/tmp/title-logo.webp');
  const R0=await probe('file://'+real);ok(Object.values(R0).every(Boolean)&&Object.keys(R0).length===8,'[壊しテスト] 本物は8つの要点（消費の順・変種だけで加工・変種を混ぜて納品・代金・変種で特上・特上の連鎖・特上の経験値+20%・特上の単価×1.5）すべて合格',JSON.stringify(R0));
  const MUT=[
    ['消費が変種から先になる（元作物が後）',"    take(k);\n    if (CROPS[k]) for (const sd of variantsOf(k)) { if (!n) break; take('v_' + sd); }","    if (CROPS[k]) for (const sd of variantsOf(k)) { if (!n) break; take('v_' + sd); }\n    take(k);",'order'],
    ['元作物が0だと、変種があっても加工できない',"const haveFor = k => state.storage[k] + (CROPS[k] ? variantsOf(k).reduce(","const haveFor = k => state.storage[k] + (false && CROPS[k] ? variantsOf(k).reduce(",'recipe'],
    ['注文に変種を混ぜられない（元作物だけで判定）',"if (!o || haveFor(o.crop) < o.qty) return false;","if (!o || state.storage[o.crop] < o.qty) return false;",'deliver'],
    ['変種を材料にしても特上にならない（通常品ができる）',"const prem = !NO_PREMIUM.has(r.product.key) && plans.some(","const prem = false && plans.some(",'prem'],
    ['特上品を通常品の代わりに使えない（所持の合計に入らない）',"+ (premiumOf(k) ? state.storage[premiumOf(k)] : 0);   // 通常品＋変種","+ 0;   // 通常品＋変種",'chain'],
    ['特上品を納品しても町経験値が増えない',"exp: prem ? premiumExp(e0) : e0, premium: prem","exp: e0, premium: prem",'premExp'],
    ['特上品の単価が通常品と同じ（×1.0）',"const PREMIUM_PRICE_PCT = 150,","const PREMIUM_PRICE_PCT = 100,",'premPrice'],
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
