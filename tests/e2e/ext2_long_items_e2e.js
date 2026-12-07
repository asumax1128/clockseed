// 拡張2「長時間の作物と加工品」の通しテスト（さつまいも・米・メロン／焼きいも・おにぎり・メロンケーキ）
//  ① データの読み戻し：育つ時間・収穫数・単価・解放レベル・加工時間・材料が仕様どおり（仕様の数値はこのテストに別に書いた）。実際に植えて・収穫して・売って・加工して確かめる
//  ② 解放レベル：Lv6 まで（メロンは Lv7 まで）は、植えられず・作れず・注文にも出ない。解放レベル以降は注文の候補に入る（個数の範囲も）
//  ③ 注文：新品目を含む注文が成立し、代金（単価×個数×1.3）・町経験値が合う。特上品を含めた場合も拡張1の規則どおり
//  ④ 特上版：データ駆動で新しい加工品にも特上版がある。拡張1の規則で、特上小麦粉を使うメロンケーキは特上になる
//     （さつまいも・米には変種がなく、作物は特上にならないので、焼きいも・おにぎりは材料から特上にはならない）
//  ⑤ 既存の作物・加工品だけのプレイ（町Lv5）は main と同じ：画面の文字・代金・消費・経験値
//  ⑥ 施設の既存の仕組み（同時加工・進化・隣接）が新しいレシピにも効く
const {chromium}=require('playwright');
const fs=require('fs'),cp=require('child_process');
(async()=>{
const b=await chromium.launch();
const FILE='file:///home/user/clockseed/index.html',URLQ='?debug=1&intro=0',O='/home/user/clockseed/screenshots/';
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
const T0=()=>Date.now();
const none=()=>Object.fromEntries(BKEYS.map(k=>[k,null]));
const built=(o={})=>Object.assign({startedAt:T0()-9e6,builtAt:T0()-8e6,jobs:[],lv:1},o);
const allBuilt=()=>Object.fromEntries(BKEYS.map(k=>[k,built()]));
function base(lv,blds,o={}){const s=clone(FRESH);s.tutorial.done=true;s.tutorial.step=10;s.townExp=LV[lv-1];s.gold=o.gold!==undefined?o.gold:1000;
  s.storage=Object.assign(clone(FRESH.storage),Object.fromEntries(Object.keys(FRESH.storage).map(k=>[k,0])),o.storage||{});
  s.buildings=Object.assign(none(),blds||{});if(o.orders)s.orders=o.orders;if(o.gacha)s.gacha=o.gacha;if(o.plots)s.plots=o.plots;return s;}
const openFac=async(pg,k)=>{for(let i=0;i<6&&await pg.locator('#zoomOut').isEnabled();i++){await pg.locator('#zoomOut').click();await pg.waitForTimeout(80);}await pg.waitForTimeout(700);for(let n=0;n<4;n++){const c=await H(pg,'facCenter',k);await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(300);if(await pg.isVisible('#facPanel'))break;}await pg.waitForTimeout(150);};
const openBoard=async pg=>{const c=await H(pg,'boardCenter');await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(250);};
const rowOf=(pg,i)=>pg.locator('.orow[data-i="'+i+'"]');
const gold13=sum=>Math.floor((sum*13+9)/10);
const ORD=(crop,qty)=>({crop,qty});
const H1=3600000;

// 仕様（このテストに別に書いた数値）
const SPEC_CROPS={sweetpotato:{name:'さつまいも',growMs:2*H1,yield:3,price:120,unlockLv:7},rice:{name:'米',growMs:4*H1,yield:5,price:140,unlockLv:7},melon:{name:'メロン',growMs:8*H1,yield:2,price:700,unlockLv:8}};
const SPEC_RECIPES={yakiimo:{name:'焼きいも',building:'kitchen',inputs:{sweetpotato:2},ms:1*H1,price:330,unlockLv:7},
                    onigiri:{name:'おにぎり',building:'kitchen',inputs:{rice:2},ms:2*H1,price:400,unlockLv:7},
                    melcake:{name:'メロンケーキ',building:'cake',inputs:{melon:1,flour:1,milk:1},ms:4*H1,price:1200,unlockLv:8}};

// ===== ① データの読み戻し =====
log('--- データの読み戻し ---');
for(const [k,sp] of Object.entries(SPEC_CROPS)){
  const c=C.CROPS[k];
  ok(!!c&&c.name===sp.name&&c.growMs===sp.growMs&&c.yield===sp.yield&&c.price===sp.price&&c.unlockLv===sp.unlockLv,'[作物 '+sp.name+'] 育つ '+sp.growMs/H1+'時間・収穫 ×'+sp.yield+'・単価 '+sp.price+'G・町Lv'+sp.unlockLv+'で解放',JSON.stringify(c&&{g:c.growMs,y:c.yield,p:c.price,l:c.unlockLv}));
  ok(!C.VARIANT_KEYS.some(sd=>C.VARIANTS[sd].crop===k),'[作物 '+sp.name+'] 変種はない（ガチャの変種の種に追加していない）');
}
for(const [k,sp] of Object.entries(SPEC_RECIPES)){
  const r=C.RECIPES[k];
  ok(!!r&&r.product.name===sp.name&&r.building===sp.building&&JSON.stringify(r.inputs)===JSON.stringify(sp.inputs)&&r.ms===sp.ms&&r.product.price===sp.price&&r.unlockLv===sp.unlockLv&&r.product.qty===1,
    '[加工品 '+sp.name+'] '+sp.building+'・材料 '+Object.entries(sp.inputs).map(([i,n])=>(C.ITEMS[i]?(C.CROPS[i]?C.CROPS[i].name:i):i)+'×'+n).join('・')+'・加工 '+sp.ms/H1+'時間・単価 '+sp.price+'G・町Lv'+sp.unlockLv+'で解放');
}
ok(Object.keys(C.CROPS).length===11&&Object.keys(C.RECIPES).filter(k=>!C.RECIPES[k].home).length===50,'[数] 作物 11種（既存8＋新3）・レシピ 50（拡張43で+5・Ver. 1.50 の家庭のレシピは数えない）',Object.keys(C.CROPS).length+'/'+Object.keys(C.RECIPES).length);
{ // 既存の数値は変わらない（main の定義と同じ）
  const MAIN='/tmp/clockseed_main_ext2.html';fs.writeFileSync(MAIN,cp.execSync('git -C /home/user/clockseed show origin/main:index.html',{maxBuffer:64e6}));fs.copyFileSync('/home/user/clockseed/title-logo.webp','/tmp/title-logo.webp');
  const pm=await boot(null,{file:'file://'+MAIN});const CM=await H(pm,'constants');await pm.context().close();
  const sameCrops=Object.keys(CM.CROPS).every(k=>JSON.stringify(CM.CROPS[k])===JSON.stringify(C.CROPS[k]));
  const sameRec=Object.keys(CM.RECIPES).every(k=>JSON.stringify(CM.RECIPES[k])===JSON.stringify(C.RECIPES[k]));
  const bldS=o=>JSON.stringify(Object.fromEntries(Object.entries(o).filter(([kk])=>kk!=='wood')));   // 拡張43：施設の木材コスト（wood）は新規追加の項目なので、既存の数値の比較からは外す
  const sameBld=Object.keys(CM.BUILDINGS).every(k=>bldS(CM.BUILDINGS[k])===bldS(C.BUILDINGS[k]))&&JSON.stringify(CM.TOWN_LV_EXP.slice(0,8))===JSON.stringify(C.TOWN_LV_EXP.slice(0,8))&&JSON.stringify(CM.PLOTS_BY_LV)===JSON.stringify(C.PLOTS_BY_LV);
  ok(sameCrops&&sameRec&&sameBld,'[既存の数値] 既存の作物 8種・加工品 14種・施設・町Lv・畑の数は main と1つも変わらない');
}
{ // 実際に植える → 育つ時間・収穫数
  for(const [k,sp] of Object.entries(SPEC_CROPS)){
    const lv=sp.unlockLv,pg=await boot(base(lv,{}));
    const btn=pg.locator('#palette [data-crop="'+k+'"]');await btn.click();
    const c=await H(pg,'plotCenter',0);await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(250);
    let s=await st(pg);const p=s.plots[0];
    ok(!!p&&p.crop===k&&p.readyAt-p.plantedAt===sp.growMs,'[植える '+sp.name+'] 育つ時間 '+(p?(p.readyAt-p.plantedAt)/H1:'-')+'時間（'+sp.growMs/H1+'時間）');
    await pg.evaluate(()=>{});await pg.context().close();
    const s2=base(lv,{});s2.plots[0]={crop:k,plantedAt:T0()-sp.growMs-5000,readyAt:T0()-5000};
    const p2=await boot(s2);const b0=await st(p2);const c2=await H(p2,'plotCenter',0);await p2.mouse.click(c2.x,c2.y);await p2.waitForTimeout(250);const a0=await st(p2);
    ok(a0.storage[k]-b0.storage[k]===sp.yield&&a0.plots[0]===null,'[収穫 '+sp.name+'] 収穫 ×'+(a0.storage[k]-b0.storage[k])+'（'+sp.yield+'）');
    await p2.locator('#warehouse').click();await p2.waitForTimeout(200);const g0=(await st(p2)).gold;
    await p2.locator('#warehouseList .wrow',{hasText:sp.name}).first().locator('button',{hasText:'1個売る'}).click();await p2.waitForTimeout(150);
    const g1=(await st(p2)).gold;ok(g1-g0===sp.price,'[売る '+sp.name+'] 1個売ると +'+(g1-g0)+'G（単価 '+sp.price+'G）');
    await p2.context().close();
  }
}
{ // 実際に加工する：加工時間（施設は単独・Lv1 → ×1.0）と、できる品・単価
  for(const [rk,sp] of Object.entries(SPEC_RECIPES)){
    const stor=Object.assign({},sp.inputs);const blds={[sp.building]:built()};
    const pg=await boot(base(sp.unlockLv,blds,{storage:stor}));await openFac(pg,sp.building);
    await pg.locator('#facJob_'+rk).click();await pg.waitForTimeout(150);let s=await st(pg);const j=s.buildings[sp.building].jobs[0];
    ok(!!j&&j.recipe===rk&&Math.abs((j.readyAt-j.startedAt)-sp.ms)<1&&!j.premium,'[加工 '+sp.name+'] 加工時間 '+(j?(j.readyAt-j.startedAt)/H1:'-')+'時間（'+sp.ms/H1+'時間）・通常の品');
    ok(Object.keys(sp.inputs).every(i=>s.storage[i]===0),'[加工 '+sp.name+'] 材料を消費');
    await pg.context().close();
    const T=T0(),done=base(sp.unlockLv,{[sp.building]:built({jobs:[{recipe:rk,startedAt:T-sp.ms-10,readyAt:T-1}]})});
    const p2=await boot(done);await openFac(p2,sp.building);await p2.locator('#facCollect_0').click();await p2.waitForTimeout(150);s=await st(p2);
    ok(s.storage[rk]===1,'[加工 '+sp.name+'] 受け取ると「'+sp.name+'」が倉庫に入る');
    await p2.locator('#facClose').click();await p2.locator('#warehouse').click();await p2.waitForTimeout(200);const g0=s.gold;
    await p2.locator('#warehouseList .wrow',{hasText:sp.name}).first().locator('button',{hasText:'1個売る'}).click();await p2.waitForTimeout(150);
    ok((await st(p2)).gold-g0===sp.price,'[売る '+sp.name+'] 単価 '+sp.price+'G');
    await p2.context().close();
  }
}

// ===== ② 解放レベル =====
log('--- 解放レベル ---');
{
  // 植える：解放レベルより前は選べない
  for(const [lv,locked,open] of [[6,['sweetpotato','rice','melon'],[]],[7,['melon'],['sweetpotato','rice']],[8,[],['sweetpotato','rice','melon']]]){
    const pg=await boot(base(lv,{}));
    const rows=await pg.$$eval('#palette [data-crop]',els=>els.map(e=>({c:e.dataset.crop,dis:e.disabled,t:e.innerText.replace(/\s+/g,' ')})));
    const by=Object.fromEntries(rows.map(r=>[r.c,r]));
    ok(locked.every(k=>by[k]&&by[k].dis&&new RegExp('町Lv'+SPEC_CROPS[k].unlockLv+'で解放').test(by[k].t)||!by[k])&&open.every(k=>by[k]&&!by[k].dis),'[町Lv'+lv+'] 植える：'+(locked.length?locked.map(k=>SPEC_CROPS[k].name).join('・')+'は「町Lv○で解放」で選べない':'')+(open.length?'／'+open.map(k=>SPEC_CROPS[k].name).join('・')+'は選べる':''));
    await pg.context().close();
  }
  // 作る：解放前は「町Lv○で解放」で押せない
  for(const [lv,rk] of [[6,'yakiimo'],[6,'onigiri'],[7,'melcake']]){
    const sp=SPEC_RECIPES[rk],blds=allBuilt();
    const pg=await boot(base(lv,blds,{storage:Object.assign({melon:1,flour:1,milk:3,sweetpotato:2,rice:2})}));await openFac(pg,sp.building);
    const btn=pg.locator('.mrow',{hasText:sp.name}).first().locator('button');const t=await btn.innerText();
    ok(await btn.isDisabled()&&t==='町Lv'+sp.unlockLv+'で解放','[町Lv'+lv+'] 作る：'+sp.name+'は「'+t+'」で押せない（材料があっても）');
    await pg.context().close();
  }
  // 注文：解放前は出ない／解放後は候補に入る（再抽選の券で多数の注文を引く）
  const g=clone(FRESH.gacha);g.items.cs03=900;g.dex.cs03=1;
  const seen={};
  for(const lv of [6,7,8]){
    const pg=await boot(base(lv,allBuilt(),{gacha:g,storage:{wheat:0}}));await openBoard(pg);
    const kinds={},qty={};
    for(let k=0;k<500;k++){const o=(await st(pg)).orders[k%3];kinds[o.crop]=(kinds[o.crop]||0)+1;(qty[o.crop]=qty[o.crop]||new Set()).add(o.qty);await pg.locator('.orow:not(.peddler)').nth(k%3).locator('.rrbtn').click();}
    seen[lv]={kinds:Object.keys(kinds),qty};
    const NEW=['sweetpotato','rice','melon','yakiimo','onigiri','melcake'];
    const want=lv===6?[]:lv===7?['sweetpotato','rice','yakiimo','onigiri']:NEW;
    const got=NEW.filter(k=>kinds[k]);
    ok(JSON.stringify(got.sort())===JSON.stringify(want.slice().sort()),'[町Lv'+lv+'] 注文 500件に出た新品目：'+(got.join('・')||'なし')+(lv===6?'（解放前は出ない）':lv===7?'（メロン・メロンケーキはまだ）':'（6種すべて）'));
    // 個数の範囲（データの orderQty の範囲に収まる）
    const inRange=got.every(k=>{const [lo,hi]=C.ITEMS[k].orderQty;return [...qty[k]].every(q=>q>=lo&&q<=hi);});
    ok(inRange,'[町Lv'+lv+'] 新品目の注文の個数は範囲内：'+got.map(k=>k+' '+C.ITEMS[k].orderQty.join('〜')).join('／'));
    await pg.context().close();
  }
}

// ===== ③ 新品目を含む注文 =====
log('--- 新品目の注文 ---');
{
  const cases=[{k:'sweetpotato',q:3,stor:{sweetpotato:3},unit:120},{k:'rice',q:4,stor:{rice:4},unit:140},{k:'melon',q:2,stor:{melon:2},unit:700},
               {k:'yakiimo',q:2,stor:{yakiimo:2},unit:330},{k:'onigiri',q:2,stor:{onigiri:2},unit:400},{k:'melcake',q:1,stor:{melcake:1},unit:1200}];
  for(const c of cases){
    const pg=await boot(base(8,allBuilt(),{storage:c.stor,orders:[ORD(c.k,c.q),ORD('wheat',3),ORD('carrot',3)]}));await openBoard(pg);
    const row=rowOf(pg,0),txt=(await row.innerText()).replace(/\s+/g,' ');const want=gold13(c.unit*c.q),wantExp=Math.ceil(C.ITEMS[c.k].orderExp*1.3-1e-9);   // 拡張34：町Lv8の注文倍率 ×1.3
    ok(await row.locator('.act').isEnabled()&&(await row.locator('.act').innerText())==='納品'&&txt.includes(String(want)),'['+C.ITEMS[c.k].name+'×'+c.q+'] 注文が成立：単価 '+c.unit+'G×'+c.q+'×1.3＝'+want+'G の表示と、「納品」が押せる');
    const b0=await st(pg);await row.locator('.act').click();await pg.waitForTimeout(250);const a0=await st(pg);
    ok(a0.gold-b0.gold===want&&a0.townExp-b0.townExp===wantExp&&a0.storage[c.k]===0,'['+C.ITEMS[c.k].name+'×'+c.q+'] 納品：+'+(a0.gold-b0.gold)+'G（'+want+'）・町経験値 +'+(a0.townExp-b0.townExp)+'（'+wantExp+'）');
    if(c.k==='melcake')await pg.screenshot({path:O+'140_order_melcake.png'});
    await pg.context().close();
  }
  // 足りないとき
  const pg=await boot(base(8,allBuilt(),{storage:{melon:1},orders:[ORD('melon',3),ORD('wheat',3),ORD('carrot',3)]}));await openBoard(pg);
  ok(await rowOf(pg,0).locator('.act').isDisabled()&&(await rowOf(pg,0).locator('.act').innerText())==='あと2個','[足りない] メロン×3 の注文に1個：「あと2個」で押せない');await pg.context().close();
  // 特上品を含む注文（拡張1の規則）：特上焼きいも1＋焼きいも1 → 単価 330＋ceil(330×1.5)=495
  const p2=await boot(base(8,allBuilt(),{storage:{yakiimo:1,pr_yakiimo:1},orders:[ORD('yakiimo',2),ORD('wheat',3),ORD('carrot',3)]}));await openBoard(p2);
  const row2=rowOf(p2,0),t2=(await row2.innerText()).replace(/\s+/g,' ');
  const sum=330+Math.floor((330*150+99)/100),want2=gold13(sum),exp2=Math.ceil(Math.ceil(40*1.3-1e-9)*1.2-1e-9);   /* 拡張34：町Lv倍率 ×1.3 のあとに特上 +20% */
  ok(/特上品を使います：特上焼きいも×1/.test(t2)&&t2.includes('特上+20%'),'[特上品] 特上焼きいもを使う注文の表示（「特上品を使います：特上焼きいも×1」「特上+20%」）');
  const b2=await st(p2);await row2.locator('.act').click();await p2.waitForTimeout(250);const a2=await st(p2);
  ok(a2.gold-b2.gold===want2&&a2.townExp-b2.townExp===exp2&&a2.storage.yakiimo===0&&a2.storage.pr_yakiimo===0,'[特上品] 検算：焼きいも1×330G＋特上焼きいも1×495G＝'+sum+'G → ×1.3 を切り上げ＝'+want2+'G（実際 +'+(a2.gold-b2.gold)+'G）・町経験値 '+40+' → '+exp2+'（+20%）');
  await p2.context().close();
}

// ===== ④ 特上版 =====
log('--- 特上版 ---');
{
  const names=Object.keys(C.RECIPES).filter(r=>C.RECIPES[r].product.key!=='milk').map(r=>C.RECIPES[r].product.key);
  ok(['yakiimo','onigiri','melcake'].every(k=>C.ITEMS['pr_'+k]&&names.includes(k)),'[特上版の品目] 特上焼きいも・特上おにぎり・特上メロンケーキの品目が、レシピのデータから自動で作られる',names.length+'種');
  ok(!C.ITEMS.pr_sweetpotato&&!C.ITEMS.pr_rice&&!C.ITEMS.pr_melon,'[特上版の品目] 作物（さつまいも・米・メロン）に特上版はない');
  // 特上小麦粉を使うメロンケーキは特上
  const pg=await boot(base(8,allBuilt(),{storage:{melon:1,flour:0,pr_flour:1,milk:1}}));await openFac(pg,'cake');
  const t=(await pg.locator('.mrow',{hasText:'メロンケーキ'}).first().innerText()).replace(/\s+/g,' ');
  ok(/小麦粉\s?（特上でも可）/.test(t)&&/特上\s?メロンケーキ/.test(t),'[特上の連鎖] 材料「小麦粉（特上でも可）」・できる品「特上メロンケーキ」の表示');
  await pg.locator('#facJob_melcake').click();await pg.waitForTimeout(150);let s=await st(pg);
  ok(s.buildings.cake.jobs[0]&&s.buildings.cake.jobs[0].premium===true&&s.storage.melon===0&&s.storage.pr_flour===0&&s.storage.milk===0,'[特上の連鎖] 特上小麦粉を使うと、メロンケーキは特上（premium=true）');
  await pg.screenshot({path:O+'141_facility_cake_premium.png'});await pg.context().close();
  const T=T0(),p2=await boot(base(8,{cake:built({jobs:[{recipe:'melcake',startedAt:T-4*H1,readyAt:T-1,premium:true}]})}));await openFac(p2,'cake');await p2.locator('#facCollect_0').click();await p2.waitForTimeout(150);s=await st(p2);
  ok(s.storage.pr_melcake===1&&s.storage.melcake===0,'[特上の連鎖] 受け取ると「特上メロンケーキ」（特上メロンケーキ 1・メロンケーキ 0）');await p2.context().close();
  // 通常の小麦粉だけなら通常
  const p3=await boot(base(8,allBuilt(),{storage:{melon:1,flour:1,milk:1}}));await openFac(p3,'cake');await p3.locator('#facJob_melcake').click();await p3.waitForTimeout(150);s=await st(p3);
  ok(s.buildings.cake.jobs[0]&&!s.buildings.cake.jobs[0].premium,'[特上の連鎖] 通常の材料だけなら、通常のメロンケーキ');await p3.context().close();
  // 焼きいも・おにぎり：材料（さつまいも・米）には変種も特上品もないので、材料からは特上にならない（特上品の在庫は注文で使える）
  for(const [rk,stor] of [['yakiimo',{sweetpotato:2}],['onigiri',{rice:2}]]){
    const sp=SPEC_RECIPES[rk],p4=await boot(base(8,allBuilt(),{storage:stor}));await openFac(p4,'kitchen');
    const tt=(await p4.locator('.mrow',{hasText:sp.name}).first().innerText()).replace(/\s+/g,' ');
    await p4.locator('#facJob_'+rk).click();await p4.waitForTimeout(150);const q=await st(p4);
    ok(!/特上/.test(tt)&&q.buildings.kitchen.jobs[0]&&!q.buildings.kitchen.jobs[0].premium,'['+sp.name+'] 材料に変種・特上品を使えない作物なので、通常の品になる');await p4.context().close();
  }
}

// ===== ⑤ 既存の作物・加工品だけのプレイは変わらない（町Lv5・main と同じ操作） =====
log('--- 既存だけのプレイ ---');
{
  const MAIN='/tmp/clockseed_main_ext2.html';
  const sv=()=>base(4,{mill:built(),kitchen:built(),bakery:built()},{storage:{wheat:6,carrot:5,potato:4,flour:3,tomato:3,juice:2},orders:[ORD('wheat',3),ORD('carrot',3),ORD('juice',2)]});   /* 拡張34の町Lv倍率が掛からない Lv4 で main と比べる */
  const drive=async file=>{
    const pg=await boot(sv(),{file});const out={};
    out.palette=(await pg.locator('#palette').innerText()).replace(/\s+/g,' ');
    await openBoard(pg);out.orders=(await pg.locator('#orderList').innerText()).replace(/\s+/g,' ');
    const b=await st(pg);await rowOf(pg,0).locator('.act').click();await pg.waitForTimeout(250);await rowOf(pg,2).locator('.act').click().catch(()=>{});await pg.waitForTimeout(250);
    const a=await st(pg);out.delta={gold:a.gold-b.gold,exp:a.townExp-b.townExp,wheat:a.storage.wheat-b.storage.wheat,juice:a.storage.juice-b.storage.juice};
    await pg.locator('#ordersClose').click();await openFac(pg,'kitchen');out.kitchen=(await pg.locator('#facBody').innerText()).replace(/\s+/g,' ').replace(/あと \d+:\d\d/g,'');
    await pg.locator('#facJob_juice').click();await pg.waitForTimeout(150);const c=await st(pg);out.after={carrot:c.storage.carrot,jobs:c.buildings.kitchen.jobs.length,ms:c.buildings.kitchen.jobs[0]&&Math.round(c.buildings.kitchen.jobs[0].readyAt-c.buildings.kitchen.jobs[0].startedAt)};
    await pg.context().close();return out;};
  const mine=await drive(FILE),theirs=await drive('file://'+MAIN);
  ok(mine.palette===theirs.palette,'[変わらない] 作物の選択（パレット）が main と同じ（町Lv4）',mine.palette.slice(0,50));
  ok(mine.orders===theirs.orders,'[変わらない] 注文パネルの文字が main と同じ');
  ok(JSON.stringify(mine.delta)===JSON.stringify(theirs.delta)&&mine.delta.gold>0,'[変わらない] 納品の代金・経験値・消費が main と同じ',JSON.stringify(mine.delta));
  const stripNew=t=>t.replace(/(?:さつまいも|米) \d+\/2 → (?:焼きいも|おにぎり) ×1 加工 \S+ ／ 単価 \d+G ／ 経験値 \d+ 町Lv7で解放 ?/g,'').replace(/(?:アユ|フナ|ニジマス) \d+\/\d+ → (?:魚の塩焼き|フナの甘露煮|ニジマスのムニエル) ×1 加工 \S+ ／ 単価 \d+G ／ 経験値 \d+ (?:材料が足りません|加工開始|町Lv6で解放|町Lv5で解放) ?/g,'').replace(/にんじん \d+\/1 ＋ トマト \d+\/1 ＋ じゃがいも \d+\/1 → 野菜スープ ×1 加工 \S+ ／ 単価 \d+G ／ 経験値 \d+ (?:材料が足りません|加工開始) ?/g,'').replace(/卵 \d+\/1 ＋ 牛乳 \d+\/1 → オムレツ ×1 加工 \S+ ／ 単価 \d+G ／ 経験値 \d+ (?:材料が足りません|加工開始|町Lv5で解放) ?/g,'').replace(/ ?引っ越す/g,'');   // 拡張19の魚料理3行も比較から除く（塩焼き・甘露煮はLv5で解放済み＝材料不足の行、ムニエルは町Lv6で解放の行）   // 解放前のレシピは、ほかのレシピと同じく「町Lv○で解放」の行で並ぶ（段階8aまでと同じ見せ方）。拡張8で増えた「引っ越す」ボタンも比較から除く
  ok(/焼きいも/.test(mine.kitchen)&&/町Lv7で解放/.test(mine.kitchen)&&stripNew(mine.kitchen).trim()===stripNew(theirs.kitchen).trim(),'[変わらない] キッチンのパネルの文字（レシピ・時間・単価）は main と同じ。違いは、新しいレシピの行（拡張2の2つ＋拡張19の魚料理3つ＋拡張33の料理2つ）だけ');
  ok(JSON.stringify(mine.after)===JSON.stringify(theirs.after),'[変わらない] 加工の材料の消費・加工時間も同じ',JSON.stringify(mine.after));
}

// ===== ⑥ 既存の仕組み（同時加工・進化・隣接）が新しいレシピにも効く =====
log('--- 既存の仕組み ---');
{
  // キッチン Lv3：焼きいも・おにぎり・焼きいも を同時に（3つまで・4つ目は止まる）。進化 ×0.70。隣接なし（製粉所なし）
  const pg=await boot(base(8,{kitchen:built({lv:3})},{storage:{sweetpotato:6,rice:2}}));await openFac(pg,'kitchen');
  for(const rk of ['yakiimo','onigiri','yakiimo']){await pg.locator('#facJob_'+rk).click();await pg.waitForTimeout(120);}
  let s=await st(pg);const js=s.buildings.kitchen.jobs;
  ok(js.map(j=>j.recipe).join()==='yakiimo,onigiri,yakiimo','[同時加工] キッチン Lv3：焼きいも・おにぎり・焼きいもを同時に');
  ok(js.every(j=>Math.abs((j.readyAt-j.startedAt)-SPEC_RECIPES[j.recipe].ms*0.7)<1),'[進化] 加工時間は ×0.70（焼きいも '+(js[0].readyAt-js[0].startedAt)/60000+'分・おにぎり '+(js[1].readyAt-js[1].startedAt)/60000+'分）');
  await pg.waitForTimeout(3500);await pg.screenshot({path:O+'142_facility_kitchen_new_recipes.png'});   // 3つ同時に動いているキッチン（新しいレシピの行つき）
  await pg.locator('#facJob_yakiimo').click();await pg.waitForTimeout(150);
  ok((await st(pg)).buildings.kitchen.jobs.length===3&&/枠がいっぱいです/.test(await pg.innerText('#toast')),'[同時加工] 4つ目は止まる');
  await pg.context().close();
  // 隣接：キッチン・ケーキ屋は、ほかの施設と隣り合わない配置なので、全施設を建てても加工時間は ×1.0（隣接の10%短縮は、隣り合う施設の配置があるパン屋などで 段階8a のテストが確かめている）
  const p2=await boot(base(8,allBuilt(),{storage:{sweetpotato:2,melon:1,flour:1,milk:1}}));await openFac(p2,'kitchen');await p2.locator('#facJob_yakiimo').click();await p2.waitForTimeout(150);
  const j=(await st(p2)).buildings.kitchen.jobs[0];
  ok(j&&Math.abs((j.readyAt-j.startedAt)-H1)<1,'[隣接] 全施設を建てたキッチンの焼きいもは ×1.0（隣り合う施設がない配置）：'+(j&&(j.readyAt-j.startedAt)/60000)+'分');
  await p2.context().close();
  // 時短：新しいジョブにも効く（残り時間が長いので追い込み区間までの1秒＝1秒短縮）
  const T=T0(),s3=base(8,{kitchen:built({jobs:[{recipe:'onigiri',startedAt:T-1000,readyAt:T-1000+2*H1}]})});s3.drill.stock=3600;
  const p3=await boot(s3);const b3=(await st(p3)).buildings.kitchen.jobs[0].readyAt;await openFac(p3,'kitchen');await p3.locator('#facSkip_0').click();await p3.waitForTimeout(250);
  await p3.locator('.srow[data-id="job:kitchen"] button',{hasText:'−10分'}).click();await p3.waitForTimeout(200);
  const a3=(await st(p3)).buildings.kitchen.jobs[0].readyAt;ok(a3===b3-600000,'[時短] おにぎり（2時間）にも時短が効く（−10分）');await p3.context().close();
}

// ===== スクリーンショット：新しい作物の畑 =====
{
  const T=T0(),s=base(8,allBuilt(),{storage:{sweetpotato:0}});
  s.plots[0]={crop:'sweetpotato',plantedAt:T-3*H1,readyAt:T-1};s.plots[1]={crop:'rice',plantedAt:T-5*H1,readyAt:T-1};s.plots[2]={crop:'melon',plantedAt:T-9*H1,readyAt:T-1};
  s.plots[3]={crop:'sweetpotato',plantedAt:T-1*H1,readyAt:T+1*H1};s.plots[4]={crop:'rice',plantedAt:T-2*H1,readyAt:T+2*H1};s.plots[5]={crop:'melon',plantedAt:T-4*H1,readyAt:T+4*H1};
  s.plots[6]={crop:'sweetpotato',plantedAt:T-60000,readyAt:T+2*H1-60000};s.plots[7]={crop:'rice',plantedAt:T-60000,readyAt:T+4*H1-60000};s.plots[8]={crop:'melon',plantedAt:T-60000,readyAt:T+8*H1-60000};
  const pg=await boot(s,{dsf:2});await pg.waitForTimeout(500);await pg.screenshot({path:O+'143_new_crops_field_tablet.png'});
  const pp=await boot(s,{vp:{width:390,height:844},dsf:2});await pp.waitForTimeout(600);await pp.screenshot({path:O+'143_new_crops_field_phone.png'});
  const ov=await pp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);ok(ov,'[スマホ縦] 新しい作物が増えても、ページが横にはみ出さない');
  await pp.context().close();await pg.context().close();
}

ok(errs.length===0,'[JS エラー] '+errs.length+'件',errs.slice(0,3));
log(fail?'=> 不合格 '+fail+'件':'=> 全て合格');
await b.close();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
