// 段階10「施設の同時加工（進化レベル＝同時に作れる数）」の通しテスト
//  ① 枠の数：Lv1＝1つ・Lv2＝2つ・Lv3＝3つまで同時に走り、次の加工は止まる（製粉所・キッチン・牧場）。同じレシピの重ね掛けも、別々のレシピの混在もできる。
//     枠がいっぱいのときに始めようとすると、その旨が出る。空き枠は「あと○枠 作れる」。完成を受け取ると枠が空く
//  ② ジョブごとの時間：進化の時間短縮（×0.85／×0.70）と隣接（−10%）が、2つ目以降のジョブにも1つ目と同じに効く（式はこのテストに別に書いた）
//  ③ 独立に進む：別々の時刻に始めたジョブが、別々の時刻に完了する（時計を進めて確かめる）。完了は出来事ログに1行ずつ
//  ④ 時短はジョブごと：指定したジョブにだけ効き、ほかのジョブは動かない。ストックの消費は式どおり（お手伝いの効率も、そのジョブの分だけ）
//  ⑤ 移行（v14 → v15）：加工中のジョブが1枠目のジョブとしてそのまま引き継がれる（残り時間・対象の品・時短の量）。保存し直しても壊れない
//  ⑥ 表示：施設のパネル（ジョブを1行ずつ・あと○枠）・町の進み具合バー（一番早く終わるもの＋他にも動いている印）・留守のあいだの完了のまとめ・配達ねこ
const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch();
const url='file:///home/user/clockseed/index.html?debug=1&intro=0';const O='/home/user/clockseed/screenshots/';
const log=(...a)=>console.log(...a);let fail=0;const ok=(c,msg,...x)=>{log((c?'合格 ':'不合格 ')+msg,...x);if(!c)fail++;};
const errs=[];
async function boot(save,{clock=false,vp={width:1180,height:820},dsf=1}={}){
  const ctx=await b.newContext({viewport:vp,deviceScaleFactor:dsf});
  if(save)await ctx.addInitScript(s=>{if(!sessionStorage.getItem('__booted')){sessionStorage.setItem('__booted','1');localStorage.clear();localStorage.setItem('clockseed.save',s);}},JSON.stringify(save));
  const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  if(clock)await pg.clock.install({time:Date.now()});
  await pg.goto(url);await pg.waitForTimeout(500);return pg;}
const H=(pg,f,...a)=>pg.evaluate(([f,a])=>window.__clockseed[f](...a),[f,a]);
const st=pg=>pg.evaluate(()=>JSON.parse(localStorage.getItem('clockseed.save')));
const clone=x=>JSON.parse(JSON.stringify(x));
const LV=[0,40,180,520,870,1550,2160,2770];
const BKEYS=['mill','kitchen','bakery','ranch','dairy','jam','restaurant','cake'];
let pg0=await boot(null);const FRESH=await st(pg0);const C=await H(pg0,'constants');await pg0.context().close();
const REC=C.RECIPES,EVO={1:100,2:85,3:70};
const T0=()=>Date.now();
const none=()=>Object.fromEntries(BKEYS.map(k=>[k,null]));
const built=(o={})=>Object.assign({startedAt:T0()-9e6,builtAt:T0()-8e6,jobs:[],lv:1},o);
const base=(blds,o={})=>{const s=clone(FRESH);s.tutorial.done=true;s.tutorial.step=10;s.townExp=LV[7];s.gold=99999;
  s.storage=Object.assign(clone(FRESH.storage),{wheat:99,carrot:99,potato:99,tomato:99,flour:99,milk:99,corn:99,strawberry:99,pumpkin:99,grape:99,butter:99,sjam:99,cheese:99},o.storage||{});
  s.buildings=Object.assign(none(),blds);delete o.storage;return Object.assign(s,o);};
const openFac=async(pg,k)=>{for(let i=0;i<6&&await pg.locator('#zoomOut').isEnabled();i++){await pg.locator('#zoomOut').click();await pg.waitForTimeout(80);}await pg.waitForTimeout(700);const c=await H(pg,'facCenter',k);await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(250);};
const recOf=bk=>Object.keys(REC).filter(r=>REC[r].building===bk);
const jobsOf=async(pg,k)=>(await st(pg)).buildings[k].jobs;
const exp=(rk,L,adj)=>{let ms=REC[rk].ms*EVO[L]/100;if(adj)ms=Math.ceil(ms*0.9);return ms;};   // 基本 ×進化 → 隣接（−10%・切り上げ）。このテストに別に書いた式

// ===== ① 枠の数 =====
log('--- 枠の数 ---');
for(const [bk,rk] of [['mill','flour'],['kitchen','juice'],['ranch','milk']]){
  for(const L of [1,2,3]){
    const pg=await boot(base({[bk]:built({lv:L})}));await openFac(pg,bk);
    const free0=await pg.innerText('#slotFree');
    ok(free0===`あと${L}枠 作れる`&&(await pg.innerText('#slotUsed'))===`0/${L}`,'['+bk+' Lv'+L+'] 始める前：「'+free0+'」（0/'+L+'）');
    for(let n=1;n<=L;n++){await pg.locator('#facJob_'+rk).click();await pg.waitForTimeout(120);}
    let js=await jobsOf(pg,bk);const full=await pg.innerText('#slotFree');
    ok(js.length===L&&js.every(j=>j.recipe===rk)&&(await pg.locator('.jrow').count())===L,'['+bk+' Lv'+L+'] '+L+'つまで同時に走る（ジョブの行 '+L+'本）');
    ok(/枠がいっぱい/.test(full)&&(await pg.innerText('#slotUsed'))===`${L}/${L}`,'['+bk+' Lv'+L+'] 枠が埋まると「'+full+'」');
    const before=JSON.stringify(js),stk=JSON.stringify((await st(pg)).storage);
    await pg.locator('#facJob_'+rk).click();await pg.waitForTimeout(150);
    const toast=await pg.innerText('#toast');
    ok(JSON.stringify(await jobsOf(pg,bk))===before&&JSON.stringify((await st(pg)).storage)===stk&&/枠がいっぱいです/.test(toast),'['+bk+' Lv'+L+'] '+(L+1)+'つ目は止まる（ジョブも材料も変わらず「'+toast.slice(0,22)+'…」と伝える）');
    if(L===3&&bk==='kitchen'){ // 別のレシピも同じ枠を使う：枠が埋まっていれば、別のレシピも止まる
      await pg.locator('#facJob_fries').click();await pg.waitForTimeout(120);ok((await jobsOf(pg,bk)).length===3,'[kitchen Lv3] 別のレシピでも4つ目は止まる');}
    await pg.context().close();
  }
}
{ // 同じレシピの重ね掛けと、別々のレシピの混在（キッチン Lv3）
  const pg=await boot(base({kitchen:built({lv:3})}));await openFac(pg,'kitchen');
  await pg.locator('#facJob_juice').click();await pg.waitForTimeout(100);await pg.locator('#facJob_fries').click();await pg.waitForTimeout(100);await pg.locator('#facJob_juice').click();await pg.waitForTimeout(100);
  const js=await jobsOf(pg,'kitchen'),s=await st(pg);
  ok(js.map(j=>j.recipe).join()==='juice,fries,juice','[混在] にんじんジュース・ポテトフライ・にんじんジュース（同じレシピの重ね掛けと別のレシピ）',js.map(j=>j.recipe).join());
  ok(s.storage.carrot===99-3*2&&s.storage.potato===99-2,'[混在] 材料はジョブを始めるたびに消費（にんじん 99→'+s.storage.carrot+'・じゃがいも 99→'+s.storage.potato+'）');
  const t=await H(pg,'timers');ok(t.filter(x=>/^job:kitchen/.test(x.id)).length===3&&new Set(t.map(x=>x.id)).size===t.length,'[混在] 時短の対象として、3件が別々のジョブになる（'+t.filter(x=>/^job:kitchen/.test(x.id)).map(x=>x.id).join(',')+'）');
  await pg.context().close();
}
{ // 進化の工事中は加工できない・動いているジョブがあるうちは進化できない
  const T=T0();let pg=await boot(base({mill:built({lv:1,jobs:[{recipe:'flour',startedAt:T-1000,readyAt:T+60000}]})}));await openFac(pg,'mill');
  ok(await pg.locator('#evoBtn').isDisabled()&&(await pg.locator('#evoBtn').innerText()).includes('加工が終わるまで'),'[進化] 動いているジョブがあるうちは進化を始められない');await pg.context().close();
  pg=await boot(base({mill:built({lv:1,up:{lv:2,startedAt:T-1000,readyAt:T+60000}})}));await openFac(pg,'mill');
  ok(await pg.locator('#facJob_flour').isDisabled()&&(await pg.locator('#facJob_flour').innerText())==='進化の工事中','[進化] 進化の工事中は加工を始められない');await pg.context().close();
}

// ===== ② ジョブごとの時間：進化と隣接が2つ目以降にも =====
log('--- ジョブごとの時間 ---');
for(const L of [1,2,3]){
  // 製粉所（単独）
  let pg=await boot(base({mill:built({lv:L})}));await openFac(pg,'mill');
  for(let n=0;n<L;n++){await pg.locator('#facJob_flour').click();await pg.waitForTimeout(100);}
  let js=await jobsOf(pg,'mill');const want=exp('flour',L,false);
  ok(js.length===L&&js.every(j=>Math.abs((j.readyAt-j.startedAt)-want)<1),'[製粉所 Lv'+L+'・単独] '+L+'つのジョブすべてが '+want/1000+'秒（×'+EVO[L]/100+'）：'+js.map(j=>(j.readyAt-j.startedAt)/1000).join('・')+'秒');
  await pg.context().close();
  // パン屋（ジャム工房と隣接）
  pg=await boot(base({bakery:built({lv:L}),jam:built()}));await openFac(pg,'bakery');
  for(let n=0;n<L;n++){await pg.locator('#facJob_bread').click();await pg.waitForTimeout(100);}
  js=await jobsOf(pg,'bakery');const wantA=exp('bread',L,true);
  ok(js.length===L&&js.every(j=>Math.abs((j.readyAt-j.startedAt)-wantA)<1),'[パン屋 Lv'+L+'・隣接] '+L+'つのジョブすべてが '+wantA/1000+'秒（×'+EVO[L]/100+' → ×0.9）：'+js.map(j=>(j.readyAt-j.startedAt)/1000).join('・')+'秒');
  if(L===3){await pg.waitForTimeout(100);await pg.screenshot({path:O+'120_facility_three_jobs_bakery.png'});}
  await pg.context().close();
}
{ // 別々のレシピでも、それぞれのレシピの時間で（キッチン Lv3・隣接なし）
  const pg=await boot(base({kitchen:built({lv:3})}));await openFac(pg,'kitchen');
  for(const rk of ['juice','fries','tsauce']){await pg.locator('#facJob_'+rk).click();await pg.waitForTimeout(100);}
  const js=await jobsOf(pg,'kitchen');
  ok(js.every(j=>Math.abs((j.readyAt-j.startedAt)-exp(j.recipe,3,false))<1)&&new Set(js.map(j=>j.readyAt-j.startedAt)).size===3,'[キッチン Lv3] レシピごとの時間（'+js.map(j=>j.recipe+' '+(j.readyAt-j.startedAt)/1000+'秒').join('・')+'）');
  await pg.context().close();
}

// ===== ③ 独立に進む：別々の時刻に完了 =====
log('--- 独立に進む ---');
{
  const pg=await boot(base({mill:built({lv:3})}),{clock:true});await openFac(pg,'mill');
  const D=exp('flour',3,false),starts=[];
  await pg.locator('#facJob_flour').click();await pg.waitForTimeout(80);starts.push(await pg.evaluate(()=>Date.now()));
  await pg.clock.runFor(30000);await pg.waitForTimeout(80);await pg.locator('#facJob_flour').click();await pg.waitForTimeout(80);starts.push(await pg.evaluate(()=>Date.now()));
  await pg.clock.runFor(30000);await pg.waitForTimeout(80);await pg.locator('#facJob_flour').click();await pg.waitForTimeout(80);starts.push(await pg.evaluate(()=>Date.now()));
  const js=await jobsOf(pg,'mill');
  ok(js.length===3&&js[1].readyAt-js[0].readyAt>=29000&&js[2].readyAt-js[1].readyAt>=29000,'[別々の時刻] 3つのジョブの完了時刻は別々（'+js.map(j=>Math.round((j.readyAt-js[0].readyAt)/1000)+'秒').join(' / ')+'）');
  const doneN=async()=>(await H(pg,'log')).filter(e=>/製粉所で小麦粉ができた/.test(e.text)).length;
  const now0=starts[2];await pg.clock.runFor(js[0].readyAt-now0+1000);await pg.waitForTimeout(200);
  let t=await H(pg,'timers');
  ok(await doneN()===1&&t.filter(x=>/^job:mill/.test(x.id)).length===2,'[別々の時刻] 1つ目だけが完了：ログ 1行・まだ動いているジョブ 2つ');
  ok((await pg.innerText('#slotUsed'))==='3/3'&&/枠がいっぱい/.test(await pg.innerText('#slotFree')),'[別々の時刻] 完成を受け取る前は、枠は埋まったまま（3/3）');
  await pg.locator('#facCollect_0').click();await pg.waitForTimeout(150);
  const s1=await st(pg);
  ok(s1.buildings.mill.jobs.length===2&&s1.storage.flour===99+1&&(await pg.innerText('#slotFree'))==='あと1枠 作れる','[別々の時刻] 受け取ると倉庫に小麦粉+1・枠が1つ空く（「'+await pg.innerText('#slotFree')+'」）');
  await pg.clock.runFor(js[1].readyAt-js[0].readyAt+500);await pg.waitForTimeout(200);
  t=await H(pg,'timers');ok(await doneN()===2&&t.filter(x=>/^job:mill/.test(x.id)).length===1,'[別々の時刻] 2つ目が完了：ログ 2行・動いているジョブ 1つ');
  await pg.clock.runFor(js[2].readyAt-js[1].readyAt+500);await pg.waitForTimeout(200);
  const L=await H(pg,'log'),mill=L.filter(e=>/製粉所で小麦粉ができた/.test(e.text));
  ok(mill.length===3&&mill.every((e,i)=>!i||e.at>mill[i-1].at)&&Math.abs(mill[0].at-js[0].readyAt)<1&&Math.abs(mill[2].at-js[2].readyAt)<1,'[別々の時刻] 3つ目も完了：出来事ログに1行ずつ（3行・それぞれのジョブの完了時刻）');
  await pg.context().close();
}
{ // 留守のあいだ：別々の時刻に終わったジョブを、1件ずつ数える
  const T=T0(),seen=T-3600000;
  const pg=await boot(base({kitchen:built({lv:3,jobs:[{recipe:'juice',startedAt:T-2400000,readyAt:T-1800000},{recipe:'fries',startedAt:T-2400000,readyAt:T-900000},{recipe:'tsauce',startedAt:T-2400000,readyAt:T+600000}]})},{seenAt:seen}));
  await pg.waitForTimeout(300);const L=await H(pg,'log'),toast=await pg.innerText('#toast').catch(()=>'');
  const ks=L.filter(e=>/キッチンで/.test(e.text));
  ok(ks.length===2&&ks[0].text==='キッチンでにんじんジュースができた'&&ks[1].text==='キッチンでポテトフライができた'&&ks.every(e=>e.away)&&ks[0].at<ks[1].at,'[留守中] 終わった2つを1件ずつ数える（古い順・「留守中」の印）',ks.map(e=>e.text).join('／'));
  ok(/留守のあいだに 2件/.test(toast),'[留守中] お知らせ「'+toast.slice(0,24)+'…」');
  await pg.context().close();
  // 配達ねこ：完了したジョブをすべて倉庫へ
  const g=clone(FRESH.gacha);g.items.hp02=1;g.dex.hp02=1;
  const pg2=await boot(base({kitchen:built({lv:3,jobs:[{recipe:'juice',startedAt:T-2400000,readyAt:T-1800000},{recipe:'fries',startedAt:T-2400000,readyAt:T-900000},{recipe:'tsauce',startedAt:T-2400000,readyAt:T+600000}]})},{gacha:g}));
  await pg2.waitForTimeout(900);const s=await st(pg2);
  ok(s.buildings.kitchen.jobs.length===1&&s.buildings.kitchen.jobs[0].recipe==='tsauce'&&s.storage.juice===1&&s.storage.fries===1,'[配達ねこ] 完了した2つを倉庫へ運ぶ（動いている1つは残る）',JSON.stringify({juice:s.storage.juice,fries:s.storage.fries,left:s.buildings.kitchen.jobs.length}));
  await pg2.context().close();
}

// ===== ④ 時短はジョブごと =====
log('--- 時短はジョブごと ---');
const skipCost=(R,orig,cut,eff=1)=>{const normal=Math.max(0,Math.min(cut,R-orig*C.SKIP_RUSH));return Math.ceil(((normal+2*(cut-normal))/eff)/1000-1e-9);};   // 式（段階5.5から変わらない）をこのテストに別に書いた
{
  const T=T0();const mk=(i,len)=>({recipe:'flour',startedAt:T-1000,readyAt:T-1000+len});
  const pg=await boot(base({mill:built({lv:3,jobs:[mk(0,900000),mk(1,1100000),mk(2,1300000)]})},{drill:Object.assign(clone(FRESH.drill),{stock:3600})}));
  const before=await jobsOf(pg,'mill'),stock0=(await st(pg)).drill.stock;
  await openFac(pg,'mill');await pg.locator('#facSkip_1').click();await pg.waitForTimeout(250);
  const rows=await pg.locator('#skipList .srow').count();const ids=await pg.$$eval('#skipList .srow',r=>r.map(x=>x.dataset.id));
  ok(rows===3&&['job:mill','job:mill:1','job:mill:2'].every(i=>ids.includes(i)),'[時短] スキップのパネルに3つのジョブが別々の行で出る（'+ids.join(',')+'）');
  const R=before[1].readyAt-await pg.evaluate(()=>Date.now()),orig=before[1].readyAt-before[1].startedAt;
  await pg.locator('.srow[data-id="job:mill:1"] button',{hasText:'−10分'}).click();await pg.waitForTimeout(200);
  const after=await jobsOf(pg,'mill'),s1=await st(pg);
  ok(after[0].readyAt===before[0].readyAt&&after[2].readyAt===before[2].readyAt&&after[1].readyAt===before[1].readyAt-600000&&after[1].skipMs===600000&&!after[0].skipMs&&!after[2].skipMs,'[時短] 2つ目のジョブだけが10分縮む（1つ目・3つ目は動かない）');
  const used=stock0-s1.drill.stock,wantC=skipCost(R,orig,600000);
  ok(Math.abs(used-wantC)<=1,'[時短] ストックの消費は式どおり（'+used+'秒・式 '+wantC+'秒。追い込み区間を含む）');
  // 別のジョブへ：「最大まで」は、そのジョブの分だけ
  await pg.locator('.srow[data-id="job:mill"] button',{hasText:'最大まで'}).click();await pg.waitForTimeout(200);
  const a2=await jobsOf(pg,'mill');ok(a2[0].readyAt<before[0].readyAt&&a2[1].readyAt===after[1].readyAt&&a2[2].readyAt===after[2].readyAt,'[時短] 1つ目に「最大まで」：1つ目だけが縮む（2つ目・3つ目は変わらない）');
  await pg.context().close();
  // 即完了チケット：指定したジョブだけ
  const s=base({mill:built({lv:3,jobs:[mk(0,900000),mk(1,1100000),mk(2,1300000)]})},{drill:Object.assign(clone(FRESH.drill),{tickets:2,stock:0})});
  const p2=await boot(s);await openFac(p2,'mill');await p2.locator('#facSkip_2').click();await p2.waitForTimeout(250);
  await p2.locator('.srow[data-id="job:mill:2"] button',{hasText:'チケット'}).click();await p2.waitForTimeout(250);
  const j3=await jobsOf(p2,'mill'),n=await p2.evaluate(()=>Date.now());
  ok(j3.length===3&&j3[2].readyAt<=n&&j3[0].readyAt>n&&j3[1].readyAt>n&&(await st(p2)).drill.tickets===1,'[時短] チケットも指定した3つ目だけを即完了（1つ目・2つ目は動かず・チケット 2→1）');
  await p2.context().close();
}
{ // お手伝い（見習いパン職人）の効率も、そのジョブの分だけ・施設の進化は据え置き
  const T=T0(),g=clone(FRESH.gacha);g.items.hp03=1;g.dex.hp03=1;
  const mk=(len)=>({recipe:'bread',startedAt:T-1000,readyAt:T-1000+len});
  const pg=await boot(base({bakery:built({lv:2,jobs:[mk(400000),mk(500000)]})},{gacha:g,drill:Object.assign(clone(FRESH.drill),{stock:3600})}));
  const before=await jobsOf(pg,'bakery'),stock0=(await st(pg)).drill.stock;const R=before[1].readyAt-await pg.evaluate(()=>Date.now()),orig=before[1].readyAt-before[1].startedAt;
  await openFac(pg,'bakery');await pg.locator('#facSkip_1').click();await pg.waitForTimeout(250);
  await pg.locator('.srow[data-id="job:bakery:1"] button',{hasText:'−1分'}).click();await pg.waitForTimeout(200);
  const after=await jobsOf(pg,'bakery'),used=stock0-(await st(pg)).drill.stock,want=skipCost(R,orig,60000,1.1);
  ok(after[0].readyAt===before[0].readyAt&&after[1].readyAt===before[1].readyAt-60000&&Math.abs(used-want)<=1,'[時短] パン屋の2つ目：見習いパン職人の効率 +10%（−1分の消費 '+used+'秒・式 '+want+'秒）。1つ目は動かない');
  await pg.context().close();
}

// ===== ⑤ 移行（v14 → v15） =====
log('--- 移行 v14 → v15 ---');
{
  const T=T0();
  const v14=clone(FRESH);v14.saveVersion=14;v14.tutorial.done=true;v14.tutorial.step=10;v14.townExp=LV[7];v14.gold=4321;v14.storage.wheat=17;v14.storage.carrot=9;
  v14.buildings=none();
  v14.buildings.mill={startedAt:T-9e6,builtAt:T-8e6,job:{recipe:'flour',startedAt:T-30000,readyAt:T+90000,skipMs:7000},lv:2};          // 加工中・Lv2
  v14.buildings.kitchen={startedAt:T-9e6,builtAt:T-8e6,job:{recipe:'juice',startedAt:T-400000,readyAt:T-100000},lv:1};                  // 完了済み（受け取り前）
  v14.buildings.bakery={startedAt:T-9e6,builtAt:T-8e6,job:null,lv:3};                                                                   // 加工なし
  const pg=await boot(v14);
  let s=await st(pg);const m=s.buildings.mill,k=s.buildings.kitchen;
  ok(s.saveVersion===FRESH.saveVersion&&s.saveVersion>=15,'[移行] saveVersion 14 → '+FRESH.saveVersion+'（段階10で15、拡張3で16）',s.saveVersion);
  ok(m.jobs.length===1&&JSON.stringify(m.jobs[0])===JSON.stringify({recipe:'flour',startedAt:T-30000,readyAt:T+90000,skipMs:7000})&&m.job===undefined,'[移行] 加工中のジョブが1枠目のジョブとして、そのまま引き継がれる（品・開始・終了・時短の量が同じ。古い job は消える）');
  ok(k.jobs.length===1&&k.jobs[0].recipe==='juice'&&k.jobs[0].readyAt===T-100000&&s.buildings.bakery.jobs.length===0,'[移行] 完了済み（受け取り前）のジョブも引き継ぐ／加工なしの施設は空');
  const bk=await pg.evaluate(()=>localStorage.getItem('clockseed.save.v14.backup'));
  ok(!!bk&&JSON.parse(bk).saveVersion===14&&!!JSON.parse(bk).buildings.mill.job,'[移行] 元のセーブは clockseed.save.v14.backup に退避');
  const tm=(await H(pg,'timers')).find(x=>x.id==='job:mill');
  ok(tm&&Math.abs(tm.remaining-90000)<3000&&Math.abs(tm.dur-127000)<=1,'[移行] 残り時間はそのまま（約90秒・元の所要時間は時短の7秒を足した127秒 '+(tm&&tm.dur/1000)+'秒）');
  await openFac(pg,'mill');
  ok((await pg.innerText('#slotUsed'))==='1/2'&&(await pg.innerText('#slotFree'))==='あと1枠 作れる'&&(await pg.locator('.jrow').count())===1,'[移行] 製粉所 Lv2：1/2・「あと1枠 作れる」・引き継いだジョブが1行');
  await pg.locator('#facJob_flour').click();await pg.waitForTimeout(150);
  s=await st(pg);ok(s.buildings.mill.jobs.length===2&&JSON.stringify(s.buildings.mill.jobs[0])===JSON.stringify(m.jobs[0]),'[移行] 引き継いだジョブはそのままで、2つ目を始められる');
  await pg.locator('#facClose').click();
  // 保存し直しても壊れない：音の設定を切り替えて保存 → 再読み込み → 同じ
  await pg.locator('#seBtn').click();await pg.waitForTimeout(150);await pg.locator('#seBtn').click();await pg.waitForTimeout(150);
  const s2=await st(pg);await pg.context().addInitScript(r=>{try{localStorage.setItem('clockseed.save',r);}catch(e){}},JSON.stringify(s2));await pg.reload();await pg.waitForTimeout(500);const s3=await st(pg);   // 再読み込みで種（v14）を入れ直されないよう、直前の保存を確実に読ませる
  ok(JSON.stringify(s2.buildings)===JSON.stringify(s3.buildings)&&s3.saveVersion===FRESH.saveVersion&&s3.buildings.mill.jobs.length===2&&s3.buildings.kitchen.jobs.length===1,'[移行] 保存し直して再読み込みしても、ジョブは同じ（壊れない・版は今の版のまま）',JSON.stringify({v2:s2.saveVersion,v3:s3.saveVersion,m2:s2.buildings.mill.jobs.length,m3:s3.buildings.mill.jobs.length,k3:s3.buildings.kitchen.jobs.length,same:JSON.stringify(s2.buildings)===JSON.stringify(s3.buildings)}));
  const bk2=await pg.evaluate(()=>localStorage.getItem('clockseed.save.v14.backup'));ok(bk2===bk,'[移行] 再読み込みでバックアップは書き換わらない');
  // 受け取り：完了済みの引き継ぎジョブ
  await openFac(pg,'kitchen');await pg.locator('#facCollect_0').click();await pg.waitForTimeout(150);
  s=await st(pg);ok(s.buildings.kitchen.jobs.length===0&&s.storage.juice===1,'[移行] 完了済みの引き継ぎジョブは受け取れる（にんじんジュース+1）');
  await pg.context().close();
}
{ // 世代をまたぐ：v15 の保存で、進化Lvより多いジョブは持ち込まない（壊れた保存への備え）
  const T=T0(),mk=i=>({recipe:'flour',startedAt:T-1000*i,readyAt:T+60000+i});
  const pg=await boot(base({mill:built({lv:1,jobs:[mk(1),mk(2),mk(3)]})}));const s=await st(pg);
  ok(s.buildings.mill.jobs.length===1,'[読み込み] Lv1 の製粉所に3つのジョブが入った保存は、1つだけ残す（'+s.buildings.mill.jobs.length+'）');await pg.context().close();
}

// ===== ⑥ 町の表示：一番早く終わるジョブ＋他にも動いている印 =====
log('--- 町の表示 ---');
{
  const T=T0();
  const pg=await boot(base({mill:built({lv:3,jobs:[{recipe:'flour',startedAt:T-10000,readyAt:T+300000},{recipe:'flour',startedAt:T-40000,readyAt:T+80000},{recipe:'flour',startedAt:T-5000,readyAt:T+500000}]}),kitchen:built({lv:1,jobs:[{recipe:'juice',startedAt:T-10000,readyAt:T+170000}]})}));
  await pg.waitForTimeout(300);
  const chips=await H(pg,'chips'),mc=chips.find(c=>c.k==='mill'&&c.kind==='job'),kc=chips.find(c=>c.k==='kitchen'&&c.kind==='job');
  ok(!!mc&&mc.more===2&&mc.icon&&Math.abs(mc.frac-40000/120000)<.05,'[町の表示] 製粉所：一番早く終わるジョブの進み具合（'+Math.round((mc&&mc.frac||0)*100)+'%・残り '+(mc&&mc.text)+'）と、他に2つ動いている印「+2」');
  ok(!!kc&&kc.more===0,'[町の表示] 動いているジョブが1つだけの施設は、印なし');
  // 一番早く終わるジョブが完了したら、次に早いものへ
  const pg2=await boot(base({mill:built({lv:3,jobs:[{recipe:'flour',startedAt:T-100000,readyAt:T-1000},{recipe:'flour',startedAt:T-10000,readyAt:T+300000},{recipe:'flour',startedAt:T-5000,readyAt:T+500000}]})}));
  await pg2.waitForTimeout(300);const c2=(await H(pg2,'chips')).find(c=>c.k==='mill'&&c.kind==='job');
  ok(c2&&c2.more===1,'[町の表示] 完了したジョブは数えず、残りの動いているジョブから（「+1」）');
  await pg2.context().close();
  await openFac(pg,'mill');await pg.waitForTimeout(150);
  const rows=await pg.$$eval('.jrow',r=>r.map(x=>({name:x.querySelector('.jname').textContent,time:x.querySelector('.jtime')&&x.querySelector('.jtime').textContent,w:x.querySelector('.jfill')&&x.querySelector('.jfill').style.width})));
  ok(rows.length===3&&rows.every(r=>/小麦粉/.test(r.name)&&/^あと \d+:\d\d$/.test(r.time||'')&&parseFloat(r.w)>0),'[パネル] 動いているジョブが1行ずつ（品名・進み具合・残り時間）：'+rows.map(r=>r.time+'/'+r.w).join('　'));
  ok(/あと0枠|枠がいっぱい/.test(await pg.innerText('#slotFree')),'[パネル] 3つ動いている Lv3：「'+await pg.innerText('#slotFree')+'」');
  await pg.context().close();
}
{ // スクリーンショット：2つ同時に作っている施設のパネル（製粉所 Lv2・1つは半分まで進んでいる）
  const T=T0(),pg=await boot(base({mill:built({lv:2,jobs:[{recipe:'flour',startedAt:T-51000,readyAt:T+51000},{recipe:'flour',startedAt:T-12000,readyAt:T+90000}]})}),{dsf:2});
  await openFac(pg,'mill');await pg.waitForTimeout(500);
  await pg.locator('#facPanel .box').screenshot({path:O+'121_facility_two_jobs_panel.png'});
  await pg.screenshot({path:O+'122_facility_two_jobs_town.png'});
  const pp=await boot(base({mill:built({lv:2,jobs:[{recipe:'flour',startedAt:T-51000,readyAt:T+51000},{recipe:'flour',startedAt:T-12000,readyAt:T+90000}]})}),{vp:{width:390,height:844},dsf:2});
  await openFac(pp,'mill');await pp.waitForTimeout(500);
  const fits=await pp.evaluate(()=>{const r=document.querySelector('#facPanel .box').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&document.documentElement.scrollWidth<=innerWidth;});
  ok(fits,'[パネル] スマホ縦でも画面に収まる');
  await pp.locator('#facPanel .box').screenshot({path:O+'121_facility_two_jobs_panel_phone.png'});
  await pp.context().close();await pg.context().close();
}

// ===== ⑦ 壊しテスト：仕組みをわざと壊したコピーで、同じ確認が不合格になる（検査の感度） =====
log('--- 壊しテスト ---');
{
  const fs=require('fs');const SRC=fs.readFileSync('/home/user/clockseed/index.html','utf8');
  async function probe(file){   // 5つの要点を短く確かめて、{名前:合格か} を返す
    const u='file://'+file+'?debug=1&intro=0',r={};
    const mk=async(save)=>{const ctx=await b.newContext({viewport:{width:1180,height:820}});await ctx.addInitScript(x=>{if(!sessionStorage.getItem('__booted')){sessionStorage.setItem('__booted','1');localStorage.clear();localStorage.setItem('clockseed.save',x);}},JSON.stringify(save));const p=await ctx.newPage();await p.goto(u);await p.waitForTimeout(450);return p;};
    const T=T0();
    let p=await mk(base({mill:built({lv:2})}));await openFac(p,'mill');await p.locator('#facJob_flour').click();await p.waitForTimeout(80);await p.locator('#facJob_flour').click();await p.waitForTimeout(80);await p.locator('#facJob_flour').click({force:true}).catch(()=>{});await p.waitForTimeout(80);
    let js=(await st(p)).buildings.mill.jobs;r.slots=js.length===2;
    r.dur=js.length===2&&js.every(j=>Math.abs((j.readyAt-j.startedAt)-exp('flour',2,false))<1);await p.context().close();
    p=await mk(base({mill:built({lv:3,jobs:[0,1,2].map(i=>({recipe:'flour',startedAt:T-1000,readyAt:T+900000+i*200000}))})},{drill:Object.assign(clone(FRESH.drill),{stock:3600})}));
    const b0=(await st(p)).buildings.mill.jobs;await openFac(p,'mill');await p.locator('#facSkip_1').click();await p.waitForTimeout(250);await p.locator('.srow[data-id="job:mill:1"] button',{hasText:'−10分'}).click();await p.waitForTimeout(200);
    const a0=(await st(p)).buildings.mill.jobs;r.skip=a0[0].readyAt===b0[0].readyAt&&a0[1].readyAt===b0[1].readyAt-600000&&a0[2].readyAt===b0[2].readyAt;await p.context().close();
    const Tn=T0();   // この確認だけ、直前の確認で時間がたったあとの現在時刻で作る（進み具合の判定がずれないように）
    p=await mk(base({mill:built({lv:3,jobs:[{recipe:'flour',startedAt:Tn-10000,readyAt:Tn+300000},{recipe:'flour',startedAt:Tn-40000,readyAt:Tn+80000},{recipe:'flour',startedAt:Tn-5000,readyAt:Tn+500000}]})}));let c=null;for(let n=0;n<30&&!c;n++){await p.waitForTimeout(100);c=(await H(p,'chips')).find(x=>x.k==='mill'&&x.kind==='job');}
    r.chip=!!c&&c.more===2&&Math.abs(c.frac-1/3)<.05;await p.context().close();
    const v14=clone(FRESH);v14.saveVersion=14;v14.tutorial.done=true;v14.tutorial.step=10;v14.townExp=LV[7];v14.buildings=none();v14.buildings.mill={startedAt:T-9e6,builtAt:T-8e6,job:{recipe:'flour',startedAt:T-30000,readyAt:T+90000},lv:1};
    p=await mk(v14);const m=(await st(p)).buildings.mill;r.migrate=!!m.jobs&&m.jobs.length===1&&m.jobs[0].readyAt===T+90000;await p.context().close();
    return r;}
  fs.copyFileSync('/home/user/clockseed/title-logo.webp','/tmp/title-logo.webp');
  const real='/tmp/clockseed_stage10_real.html';fs.writeFileSync(real,SRC);
  const R0=await probe(real);ok(Object.values(R0).every(Boolean)&&Object.keys(R0).length===5,'[壊しテスト] 本物は5つの要点（枠の数・ジョブごとの時間・時短の対象・町の進み具合・v14の移行）すべて合格',JSON.stringify(R0));
  const MUT=[
    ['枠が進化Lvに関係なく1つだけ','const slotsOf = (k, t = now()) => facLv(k, t);','const slotsOf = (k, t = now()) => Math.min(1, facLv(k, t));','slots'],
    ['2つ目以降のジョブに進化の時間短縮が効かない','b.jobs.push(prem ? { recipe: rk, startedAt: t, readyAt: t + ms, premium: true } : { recipe: rk, startedAt: t, readyAt: t + ms });','b.jobs.push({ recipe: rk, startedAt: t, readyAt: t + (b.jobs.length ? RECIPES[rk].ms / FAST : ms) });','dur'],
    ['時短が1つ目のジョブに効いてしまう','kind: \'job\', ref: j,','kind: \'job\', ref: b.jobs[0],','skip'],
    ['町の進み具合が一番遅く終わるジョブになる','.sort((a, b) => a.readyAt - b.readyAt);   // 動いているジョブ','.sort((a, b) => b.readyAt - a.readyAt);   // 動いているジョブ','chip'],
    ['v14 の加工中ジョブが引き継がれず消える','(b.job ? [b.job] : [])','[]','migrate'],
  ];
  for(const [name,from,to,key] of MUT){
    if(!SRC.includes(from)){ok(false,'[壊しテスト] '+name+'：壊す場所が見つからない');continue;}
    const f='/tmp/clockseed_stage10_mut_'+key+'.html';fs.writeFileSync(f,SRC.replace(from,to));
    const R=await probe(f);ok(R[key]===false,'[壊しテスト] '+name+' → 「'+key+'」の確認が不合格になる（検出）',JSON.stringify(R));
  }
}

ok(errs.length===0,'[JS エラー] '+errs.length+'件',errs.slice(0,3));
log(fail?'=> 不合格 '+fail+'件':'=> 全て合格');
await b.close();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
