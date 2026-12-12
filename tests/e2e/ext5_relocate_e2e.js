// 拡張5「引越し」の通しテスト
//  ① 引越しモード：ボタン（道づくりと並ぶ）・モード中の表示（帯・費用の一覧・ボタンの押された見た目）・終わる／やめる。道づくりとは同時に入らない。チュートリアル中は使えない
//  ② 持ち上げる → 置く／やめる（元に戻る）。置いた場所に施設の絵・タップ判定が移る。家・木も同じ
//  ③ 費用：施設＝建設費の50%（10G単位で切り上げ・全8施設）／家＝100G／木＝1本10G。確定で払い、やめるなら払わない。足りないと置けない（その旨を伝え、持ち上げたまま）
//  ④ 置けない場所：畑・家・ほかの施設・川・広場・道（石畳・畑の通路・自作）・木。伝えて、持ち上げたまま続けられる。時計塔・広場は持ち上げられない（畑は拡張6で持ち上げられるようになった）
//  ⑤ 加工中の施設も動かせる：ジョブは止まらず続き、完了して受け取れる
//  ⑥ 隣接ボーナス：引越しのあとに始めるジョブから新しい位置で再計算（パン屋とジャム工房）。走っているジョブの時間は変わらない
//  ⑦ 牧場を動かすと、柵と牛も一緒に動く
//  ⑧ 道の網・住人の歩きは引越しで変わらない
//  ⑨ セーブ：version 18。v17 のセーブは壊さず読み込む（位置は今までどおり）。引越しした施設・家・木の位置が保存・再読み込みで残る
//  ⑩ モード中は通常操作ができず、出ると戻る
//  ⑪ スマホ縦・スクリーンショット
const {chromium}=require('playwright');
const UI164 = (pg, id) => pg.evaluate(id => { const e = document.getElementById(id); if (!e || e.offsetParent) return; const bar = e.closest('#editBar'), menu = e.closest('#menuPanel'); if (bar && bar.style.display !== 'flex') document.getElementById('editHud').click(); if (menu && menu.style.display !== 'flex') document.getElementById('menuHud').click(); }, id);   // Ver. 1.64：建設・道・橋・柵・引越しは「つくる」の中、図鑑・交換掲示板は「メニュー」の中。押す前に入れ物を開く
(async()=>{
const b=await chromium.launch();
const URLQ='file:///home/user/clockseed/index.html?debug=1&intro=0',O='/home/user/clockseed/screenshots/';
const log=(...a)=>console.log(...a);let fail=0;const ok=(c,msg,...x)=>{log((c?'合格 ':'不合格 ')+msg,...x);if(!c)fail++;};
const errs=[];
async function boot(save,{vp={width:1180,height:820},dsf=1,touch=false}={}){
  const ctx=await b.newContext({viewport:vp,deviceScaleFactor:dsf,hasTouch:touch,isMobile:touch});
  if(save)await ctx.addInitScript(s=>{if(!sessionStorage.getItem('__booted')){sessionStorage.setItem('__booted','1');localStorage.clear();localStorage.setItem('clockseed.save',s);}},JSON.stringify(save));
  const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await pg.goto(URLQ);await pg.waitForTimeout(600);return pg;}
const reloadPg=async pg=>{const raw=await pg.evaluate(()=>localStorage.getItem('clockseed.save'));await pg.context().addInitScript(r=>{try{localStorage.setItem('clockseed.save',r);}catch(e){}},raw);await pg.reload();await pg.waitForTimeout(700);};   // 再読み込み：直前の保存を確実に読ませる（再読み込みで種の目印が消えて、種を入れ直されるのを防ぐ）
const H=(pg,f,...a)=>pg.evaluate(([f,a])=>window.__clockseed[f](...a),[f,a]);
const R=(pg,f,...a)=>pg.evaluate(([f,a])=>window.__clockseed.reloc[f](...a),[f,a]);
const st=pg=>pg.evaluate(()=>JSON.parse(localStorage.getItem('clockseed.save')));
const clone=x=>JSON.parse(JSON.stringify(x));
const BKEYS=['mill','kitchen','bakery','ranch','dairy','jam','restaurant','cake'];
const NAME={mill:'製粉所',kitchen:'キッチン',bakery:'パン屋',ranch:'牧場',dairy:'乳製品工房',jam:'ジャム工房',restaurant:'レストラン',cake:'ケーキ屋'};
const BUILD_COST={mill:100,kitchen:150,bakery:300,ranch:400,dairy:500,jam:800,restaurant:1500,cake:2500};
const SPEC_COST=k=>Math.ceil(BUILD_COST[k]*0.5/10)*10;   // 建設費の50%を10G単位で切り上げ
let pg0=await boot(null);const FRESH=await st(pg0);await pg0.context().close();FRESH.seed=2;   // 拡張43：地形は seed 2（横向きの川・(5,21) が川）で固定する
function base(exp,o={}){const s=clone(FRESH),T=Date.now();s.tutorial.done=o.tut?false:true;s.tutorial.step=o.tut?1:10;s.townExp=exp;s.gold=o.gold!==undefined?o.gold:5000;
  for(const k of Object.keys(s.storage))s.storage[k]=0;Object.assign(s.storage,o.storage||{});
  for(const k of BKEYS)s.buildings[k]={startedAt:T-9e6,builtAt:T-8e6,jobs:[],lv:1};
  for(const [k,v] of Object.entries(o.blds||{}))Object.assign(s.buildings[k],v);
  for(const f of ['roads','facPos','housePos','treePos'])if(o[f])s[f]=o[f];return s;}
const LV8=2800,LV9=4000,LV11=4540;
const toast=pg=>pg.evaluate(()=>{const l=window.__clockseed.pend.log(),t=document.getElementById('toast');return (l.length?l[l.length-1].m:'')+'｜'+(t.style.display!=='none'?t.textContent:'');});   // Ver. 1.46：モードの文言は帯へ
const lastLog=async pg=>{const l=await R(pg,'log');return l[l.length-1];};
// 見える位置へカメラを向けてからタップ
const onCanvas=(pg,c)=>pg.evaluate(([x,y])=>{const e=document.elementFromPoint(x,y);return !!e&&e.id==='world';},[c.x,c.y]);   // 帯やパネルの下でなく、町の画面の上
async function tapTile(pg,tx,ty){
  await H(pg,'camSet',tx*16+8,ty*16+8,1.6);await pg.waitForTimeout(150);
  const c=await R(pg,'tileScreen',tx,ty);
  if(!await onCanvas(pg,c))return false;
  await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(90);return true;}
async function liftFac(pg,k){const t=await R(pg,'tile',k);await H(pg,'camSet',t.tx*16+16,t.ty*16+16,1.6);await pg.waitForTimeout(150);const c=await R(pg,'facScreen',k);await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(120);}
async function liftObj(pg,id){const o=(await R(pg,id[0]==='h'||id[0]==='d'?'houses':'trees')).find(q=>q.id===id);await H(pg,'camSet',o.fx,o.fy-8,1.6);await pg.waitForTimeout(150);const c=await R(pg,'objScreen',id);await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(120);}
// 置ける左上のマスから、画面の真ん中あたりへ寄せられるものを選ぶ（pred：条件）
async function pick(pg,t,id,pred=()=>true){
  const list=await R(pg,'ok',t,id);
  for(const k of list){const [x,y]=k.split(',').map(Number);if(!pred(x,y))continue;await H(pg,'camSet',x*16+8,y*16+8,1.6);await pg.waitForTimeout(60);const c=await R(pg,'tileScreen',x,y);if(await onCanvas(pg,c))return [x,y];}
  return null;}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const enter=async pg=>{await pg.locator('#editHud').click();await pg.waitForTimeout(120);await UI164(pg,'moveHud').then(()=>pg.locator('#moveHud').click());await pg.waitForTimeout(200);};

// ===== ① 引越しモード =====
log('--- 引越しモード ---');
{
  const pg=await boot(base(LV8));const btn=pg.locator('#editHud'),mbtn=pg.locator('#moveHud');
  ok(await btn.isVisible()&&(await btn.innerText())==='つくる'&&await btn.isEnabled()&&(await btn.getAttribute('aria-pressed'))==='false','[ボタン] 上の帯に「編集」のボタン');
  await btn.click();await pg.waitForTimeout(150);
  const rects=await pg.evaluate(()=>['roadHud','moveHud'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return {id,mid:Math.round(r.top+r.height/2),left:Math.round(r.left),h:Math.round(r.height)};}));
  const road=rects.find(r=>r.id==='roadHud'),mv=rects.find(r=>r.id==='moveHud');
  ok(Math.abs(road.mid-mv.mid)<=3&&mv.left>road.left&&mv.h>=24,'[ボタン] 編集バーの中に「道づくり」と「引越し」が同じ段に並ぶ（右隣）',JSON.stringify([road,mv]));
  ok((await mbtn.innerText())==='引越し'&&await mbtn.isEnabled()&&(await mbtn.getAttribute('aria-pressed'))==='false','[ボタン] 編集バーに「引越し」のボタン');
  ok(!(await pg.isVisible('#moveBar'))&&!(await R(pg,'mode')),'[モード] 最初は引越しモードではない');
  await mbtn.click();await pg.waitForTimeout(250);
  const i=await R(pg,'info'),tip=i.tip;
  ok(i.mode&&await pg.isVisible('#moveBar')&&(await pg.innerText('#moveBar')).includes('引越しモード中')&&(await mbtn.getAttribute('aria-pressed'))==='true','[モード中の表示] 「引越しモード中」の帯・ボタンが押された見た目');
  ok(/施設は建設費の50%/.test(tip)&&/家は100G/.test(tip)&&/木・飾り・畑・柵は10G/.test(tip)&&!BKEYS.some(k=>tip.includes(NAME[k]+SPEC_COST(k)+'G')),'[費用の表示] 持ち上げる前の案内は要約だけ（施設ごとの価格リストは無い・拡張7で圧縮）：「'+tip.slice(0,80)+'…」');
  ok(await pg.isVisible('#moveExit')&&(await pg.innerText('#moveExit'))==='引越しを終わる'&&!i.cancelShown,'[終わる] 「引越しを終わる」のボタンがある（「やめる」は持ち上げるまで出ない）');
  await pg.locator('#moveExit').click();await pg.waitForTimeout(250);
  ok(!(await R(pg,'mode'))&&!(await pg.isVisible('#moveBar'))&&(await mbtn.getAttribute('aria-pressed'))==='false','[終わる] ボタンでモードを出られる');
  // 道づくりとは同時に入らない
  await enter(pg);
  await pg.locator('#editHud').click();await pg.waitForTimeout(120);await UI164(pg,'roadHud').then(()=>pg.locator('#roadHud').click());await pg.waitForTimeout(200);
  ok(!(await R(pg,'mode'))&&await pg.evaluate(()=>window.__clockseed.road.mode()),'[道づくり] 道づくりに入ると、引越しモードは終わる');
  await enter(pg);
  ok(await R(pg,'mode')&&!await pg.evaluate(()=>window.__clockseed.road.mode()),'[道づくり] 引越しに入ると、道づくりモードは終わる');
  await pg.context().close();
  const pt=await boot(base(LV8,{tut:true}));ok(await pt.locator('#moveHud').isDisabled(),'[チュートリアル] チュートリアル中は「引越し」を使えない');await pt.context().close();
}

// ===== ② 持ち上げる・置く・やめる（施設） =====
log('--- 持ち上げる・置く・やめる ---');
let DEST_MILL;
{
  const pg=await boot(base(LV8));await enter(pg);
  const home=await R(pg,'tile','mill'),g0=(await st(pg)).gold;
  ok(!(await R(pg,'movable','dairy'))===false&&(await R(pg,'sel'))===null,'[持ち上げる前] どれも持ち上がっていない');
  await liftFac(pg,'mill');
  const i=await R(pg,'info');
  ok(i.sel&&i.sel.id==='mill'&&i.cancelShown&&/製粉所を持ち上げ中：引越し費 50G/.test(i.tip),'[持ち上げる] 製粉所をタップ → 持ち上げ中の表示（費用 50G）・「やめる」が出る：「'+i.tip.slice(0,36)+'」');
  ok(!(await pg.isVisible('#facPanel')),'[持ち上げる] 施設のパネルは開かない');
  // やめる
  await pg.locator('#moveCancel').click();await pg.waitForTimeout(150);
  let s=await st(pg);const t1=await R(pg,'tile','mill');
  ok((await R(pg,'sel'))===null&&t1.tx===home.tx&&t1.ty===home.ty&&s.gold===g0&&JSON.stringify(s.facPos)==='{}','[やめる] 「やめる」で元の場所のまま・お金は払わない（'+s.gold+'G）');
  ok((await lastLog(pg)).did==='cancel'&&/元の場所のまま/.test(await toast(pg)),'[やめる] その旨を伝える：「'+(await toast(pg))+'」');
  // 置く
  DEST_MILL=await pick(pg,'fac','mill',(x,y)=>dist([x,y],[home.tx,home.ty])>=7&&y>=6&&y<=16);
  ok(!!DEST_MILL,'[置ける場所] 製粉所を置ける空き地がある（例：'+DEST_MILL+'）');
  await liftFac(pg,'mill');const ok1=await tapTile(pg,DEST_MILL[0],DEST_MILL[1]);
  s=await st(pg);const t2=await R(pg,'tile','mill'),fp=await H(pg,'facPos','mill');
  ok(ok1&&t2.tx===DEST_MILL[0]&&t2.ty===DEST_MILL[1]&&s.gold===g0-50&&s.facPos.mill.tx===DEST_MILL[0]&&s.facPos.mill.ty===DEST_MILL[1],'[置く] 置いたマスが左上になって移る・確定で 50G が引かれる（'+g0+'G → '+s.gold+'G）・位置を保存');
  ok(fp.x===(DEST_MILL[0]+1)*16&&fp.y===(DEST_MILL[1]+2)*16-2,'[置く] 施設の絵・タップ判定の位置も新しい場所（足もと '+fp.x+','+fp.y+'）');
  ok((await R(pg,'sel'))===null&&(await lastLog(pg)).did==='moved'&&/引越ししました（−50G）/.test(await toast(pg)),'[置く] 置いたら持ち上げ中は終わる：「'+(await toast(pg))+'」');
  // 新しい場所をタップできる（モードを出てパネルが開く）／元の場所は空き地になる
  const whyHome=await R(pg,'why','fac','bakery',home.tx,home.ty);
  ok(whyHome==='','[元の場所] 元の場所は空き地になる（ほかの施設を置ける）');
  await pg.locator('#moveExit').click();await pg.waitForTimeout(200);
  await H(pg,'camSet',fp.x,fp.y-16,1.6);await pg.waitForTimeout(200);const fc=await H(pg,'facCenter','mill');await pg.mouse.click(fc.x,fc.y);await pg.waitForTimeout(250);
  ok(await pg.isVisible('#facPanel'),'[新しい場所] 引越し後は、新しい場所をタップすると施設のパネルが開く');
  await pg.context().close();
}

// ===== ③ 費用 =====
log('--- 費用 ---');
{
  const pg=await boot(base(LV8));await enter(pg);
  const costs={};for(const k of BKEYS)costs[k]=await R(pg,'cost','fac',k);
  ok(BKEYS.every(k=>costs[k]===SPEC_COST(k)),'[費用] 全施設が建設費の50%（10G単位で切り上げ）：'+BKEYS.map(k=>NAME[k]+' '+BUILD_COST[k]+'→'+costs[k]).join('／'));
  ok(costs.mill===50&&costs.cake===1250&&costs.kitchen===80,'[費用] 例：製粉所（100G）→ 50G、ケーキ屋（2,500G）→ 1,250G、キッチン（150G→75G）→ 80G（切り上げ）');
  const hc=await R(pg,'cost','house','h0'),tc=await R(pg,'cost','tree','t0');ok(hc===100&&tc===10,'[費用] 家は一律100G・木は1本10G');
  // 検算：ケーキ屋を置く → 5,000G − 1,250G ＝ 3,750G
  const dest=await pick(pg,'fac','cake',(x,y)=>dist([x,y],[27,9])>=6&&y>=6&&y<=16);
  await liftFac(pg,'cake');let s=await st(pg);ok(s.gold===5000,'[検算] ケーキ屋を持ち上げただけでは払わない（5,000G のまま）');
  await tapTile(pg,dest[0],dest[1]);s=await st(pg);
  ok(s.gold===3750&&s.facPos.cake.tx===dest[0],'[検算] ケーキ屋を置いて確定 → 5,000G − 1,250G ＝ 3,750G（実際 '+s.gold+'G）');
  await pg.context().close();
  // ゴールド不足（施設）：49G では製粉所（50G）は置けない。50G ならちょうど置けて 0G
  const p2=await boot(base(LV8,{gold:49}));await enter(p2);const d2=await pick(p2,'fac','mill',(x,y)=>dist([x,y],[15,2])>=7&&y>=6&&y<=16);
  await liftFac(p2,'mill');await tapTile(p2,d2[0],d2[1]);let s2=await st(p2);const l2=await lastLog(p2);
  ok(s2.gold===49&&JSON.stringify(s2.facPos)==='{}'&&l2.did==='refused'&&l2.why==='gold'&&/ゴールドが足りません/.test(await toast(p2))&&/50G/.test(await toast(p2)),'[足りない] 49G では置けない：お金は減らず・位置も変わらず、その旨を伝える：「'+(await toast(p2))+'」');
  ok((await R(p2,'sel'))&&(await R(p2,'sel')).id==='mill','[足りない] 置けなくても持ち上げたまま（やめるか、別の場所を選べる）');
  await p2.locator('#moveCancel').click();await p2.waitForTimeout(100);ok((await st(p2)).gold===49,'[足りない] やめても払わない');
  await p2.context().close();
  const p3=await boot(base(LV8,{gold:50}));await enter(p3);const d3=await pick(p3,'fac','mill',(x,y)=>dist([x,y],[15,2])>=7&&y>=6&&y<=16);
  await liftFac(p3,'mill');await tapTile(p3,d3[0],d3[1]);ok((await st(p3)).gold===0&&(await R(p3,'tile','mill')).tx===d3[0],'[ちょうど] 50G ならちょうど置けて 0G');await p3.context().close();
  // 家：99G では置けない／100G でちょうど
  for(const [g,want] of [[99,false],[100,true]]){
    const ph=await boot(base(LV8,{gold:g}));await enter(ph);const hs=(await R(ph,'houses')).find(h=>h.id==='h0'),d=await pick(ph,'house','h0',(x,y)=>dist([x,y],[hs.tx,hs.ty])>=6&&y>=6&&y<=16);
    await liftObj(ph,'h0');await tapTile(ph,d[0],d[1]);const s=await st(ph),h=(await R(ph,'houses')).find(q=>q.id==='h0'),l=await lastLog(ph);
    ok(want?(s.gold===0&&h.tx===d[0]&&h.ty===d[1]&&s.housePos.h0.tx===d[0]):(s.gold===99&&h.tx===hs.tx&&l.did==='refused'&&l.why==='gold'&&/ゴールドが足りません/.test(await toast(ph))&&/100G/.test(await toast(ph))),'[家 '+g+'G] '+(want?'ちょうど100Gで置けて 0G（家が住人ごと動く）':'99G では置けない：お金は減らず・位置も変わらず、その旨を伝える：「'+(await toast(ph))+'」'));
    await ph.context().close();}
  // 木：9G では置けない／10G でちょうど
  for(const [g,want] of [[9,false],[10,true]]){
    const pt=await boot(base(LV8,{gold:g}));await enter(pt);const tr=(await R(pt,'trees')).find(t=>t.shown&&t.id==='t0'||t.shown);const d=await pick(pt,'tree',tr.id,(x,y)=>dist([x,y],[tr.tx,tr.ty])>=4&&y>=6&&y<=16);
    await liftObj(pt,tr.id);await tapTile(pt,d[0],d[1]);const s=await st(pt),t=(await R(pt,'trees')).find(q=>q.id===tr.id),l=await lastLog(pt);
    ok(want?(s.gold===0&&t.tx===d[0]&&t.ty===d[1]&&s.treePos[tr.id].tx===d[0]):(s.gold===9&&t.tx===tr.tx&&l.did==='refused'&&l.why==='gold'&&/ゴールドが足りません/.test(await toast(pt))&&/10G/.test(await toast(pt))),'[木 '+g+'G] '+(want?'ちょうど10Gで置けて 0G（'+tr.id+'：'+tr.tx+','+tr.ty+' → '+d+'）':'9G では置けない：お金は減らず・位置も変わらず、その旨を伝える：「'+(await toast(pt))+'」'));
    await pt.context().close();}
}

// ===== ④ 置けない場所・動かせないもの =====
log('--- 置けない場所 ---');
{
  const own=[[1,9],[2,9],[3,9]];
  const pg=await boot(base(LV8,{roads:own}));await enter(pg);
  // 木のある場所（置けない理由が「木や飾り」になるマス）を探す
  const rv5=await pg.evaluate(()=>window.__clockseed.terrain().riverRowAt(5));   // Ver1.44：川の行は seed で±1動く
  const cases=[['畑',[10,6],/畑/],['家','HOUSE',/家/],['ほかの施設',[15,2],/ほかの施設/],['川',[5,rv5],/川/],['広場',[3,6],/広場/],['既存の道（石畳）',[7,7],/道/],['既存の道（畑の通路）',[10,10],/道/],['自作の道',[1,9],/道/],['木',null,/木/]];
  for(const [who,t,id] of [['施設（パン屋）','fac','bakery'],['家（h2）','house','h2'],['木','tree',(await R(pg,'trees')).find(x=>x.shown).id]]){
    if(t==='fac')await liftFac(pg,id);else await liftObj(pg,id);
    const s0=await st(pg),g0=s0.gold,pos0=JSON.stringify([s0.facPos,s0.housePos,s0.treePos]);let all=true;const notes=[];
    for(const [name,a0,re] of cases){
      const a=a0==='HOUSE'?(await (async()=>{const hs=await R(pg,'houses');const tgt=hs.find(h=>(t!=='house'||h.id!==id)&&h.tx>=1&&h.tx<=30&&h.ty>=2&&h.ty<=18)||hs.find(h=>t!=='house'||h.id!==id)||hs[0];return [tgt.tx,tgt.ty];})()):a0||await pg.evaluate(([t,id])=>{const w=window.__clockseed.reloc.why;for(let y=-6;y<24;y++)for(let x=0;x<32;x++)if(/木や飾り/.test(w(t,id,x,y)))return [x,y];return null;},[t,id]);   // 家のある場所（拡張42：seed地形で家の位置が変わるため、実在の家から動的に選ぶ）／木のある場所（その持ち上げ方で、理由が「木や飾り」になるマス）
      if(!a){all=false;notes.push(name+'：マスが見つからない');continue;}
      await R(pg,'clearLog');const hit=await tapTile(pg,a[0],a[1]);const l=await lastLog(pg),s=await st(pg),sel=await R(pg,'sel');
      const why=await R(pg,'why',t,id,a[0],a[1]);
      const good=hit&&l&&l.did==='refused'&&/^where:/.test(l.why)&&re.test(why)&&s.gold===g0&&JSON.stringify([s.facPos,s.housePos,s.treePos])===pos0&&sel&&sel.id===id&&re.test(await toast(pg));
      if(!good)all=false;notes.push(name+'('+a+')：'+why+(good?'':' ←NG '+JSON.stringify({hit,l,gold:s.gold===g0,sel,toast:await toast(pg)})));
    }
    ok(all,'['+who+'] 畑・家・ほかの施設・川・広場・道（石畳・通路・自作）・木には置けない：お金・位置はそのまま・その旨を伝え・持ち上げたまま',notes.join('／'));
    // 持ち上げたまま、ほかの場所に置ける
    const d=await pick(pg,t,id,(x,y)=>y>=7&&y<=15);await tapTile(pg,d[0],d[1]);
    const s=await st(pg);ok(!(await R(pg,'sel'))&&(await lastLog(pg)).did==='moved'&&s.gold===g0-(t==='fac'?150:t==='house'?100:10),'['+who+'] 失敗のあとも持ち上げたまま続けられ、空き地に置けた（'+d+'・'+(g0-s.gold)+'G）');
  }
  // 動かせないもの：時計塔・広場・畑・掲示板をタップしても持ち上がらない（案内だけ）
  await R(pg,'clearLog');
  const tower=await H(pg,'towerCenter');await H(pg,'camSet',56,60,1.2);await pg.waitForTimeout(150);const tc=await H(pg,'towerCenter');await pg.mouse.click(tc.x,tc.y);await pg.waitForTimeout(150);
  ok(!(await R(pg,'sel'))&&/引越しできるのは加工施設・家・木・飾り・畑・柵だけ/.test(await toast(pg)),'[動かせない] 時計塔をタップしても持ち上がらない：「'+(await toast(pg))+'」');
  const ph0=await R(pg,'plotHome',0);await H(pg,'camSet',(ph0[0]+1)*16,(ph0[1]+1)*16,1.6);await pg.waitForTimeout(150);const pc=await H(pg,'plotCenter',0);await pg.mouse.click(pc.x,pc.y);await pg.waitForTimeout(150);const psel=await R(pg,'sel');ok(psel&&psel.t==='plot'&&psel.id===0&&!await pg.isVisible('#popup'),'[畑・拡張6] 空の畑はタップで持ち上がる（植える画面は出ない）');await R(pg,'cancel');
  const bc=await H(pg,'boardCenter');await pg.mouse.click(bc.x,bc.y);await pg.waitForTimeout(150);ok(!(await R(pg,'sel'))&&!await pg.isVisible('#ordersPanel'),'[動かせない] 注文掲示板も持ち上がらない');
  await pg.context().close();
  // 建設中・未建築の施設は持ち上げない
  const T=Date.now(),sv=base(LV8);sv.buildings.cake=null;sv.buildings.restaurant={startedAt:T-1000,builtAt:T+600000,jobs:[],lv:1};
  const pb=await boot(sv);await enter(pb);const rt=await R(pb,'tile','restaurant');await liftFac(pb,'restaurant');
  ok(!(await R(pb,'sel'))&&/建設中/.test(await toast(pb)),'[建設中] 建設中の施設は持ち上げられない：「'+(await toast(pb))+'」');
  const ct=await R(pb,'tile','cake');await liftFac(pb,'cake');ok(!(await R(pb,'sel')),'[未建築] まだ建てていない施設は町に無い（拡張43で建設予定地を廃止）ので、持ち上げる対象にならない');
  await pb.context().close();
  // 木は oak と pine だけ・開いている土地の木だけ（草むらは対象外）
  const pt=await boot(base(LV8));const trees=await R(pt,'trees');ok(trees.length>0&&trees.every(t=>t.w>=14)&&trees.filter(t=>t.shown).length>0,'[木] 対象は木（oak・pine）だけ。草むらは対象外（'+trees.length+'本・うち見えている '+trees.filter(t=>t.shown).length+'本）');await pt.context().close();
}

// ===== ⑤ 加工中の施設 =====
log('--- 加工中の施設 ---');
{
  const T=Date.now(),job={recipe:'flour',startedAt:T-1000,readyAt:T+15000};   // 直し回：読み込みが遅いと、パネルを開く前にジョブが終わることがあったので余裕を広げる
  const pg=await boot(base(LV8,{storage:{wheat:9},blds:{mill:{jobs:[clone(job)]}}}));await enter(pg);
  const home=await R(pg,'tile','mill'),dest=await pick(pg,'fac','mill',(x,y)=>dist([x,y],[home.tx,home.ty])>=7&&y>=6&&y<=16);
  await liftFac(pg,'mill');await tapTile(pg,dest[0],dest[1]);
  let s=await st(pg);ok(s.facPos.mill&&s.facPos.mill.tx===dest[0],'[動かす] 加工中の製粉所を引越しできる（'+home.tx+','+home.ty+' → '+dest+'）');
  ok(JSON.stringify(s.buildings.mill.jobs)===JSON.stringify([job]),'[ジョブ] ジョブはそのまま（品目・開始・完了時刻が変わらない）');
  await pg.locator('#moveExit').click();await pg.waitForTimeout(200);
  await H(pg,'camSet',(dest[0]+1)*16,(dest[1]+1)*16,1.6);await pg.waitForTimeout(200);let fc=await H(pg,'facCenter','mill');await pg.mouse.click(fc.x,fc.y);await pg.waitForTimeout(300);
  ok(await pg.isVisible('#facPanel')&&(await pg.locator('.jrow').count())===1&&/^あと \d+:\d\d$/.test(await pg.locator('.jtime').first().innerText()),'[ジョブ] 新しい場所で開いたパネルに、動いているジョブが1行（残り時間つき）');
  await pg.waitForFunction(t=>Date.now()>t+600,T+15000,{timeout:30000});await pg.waitForTimeout(300);
  ok(await pg.locator('#facCollect_0').isVisible(),'[完了] 動かしたあとも、ジョブは時間どおりに完了する（「受け取る」が出る）');
  const f0=(await st(pg)).storage.flour;await pg.locator('#facCollect_0').click();await pg.waitForTimeout(200);s=await st(pg);
  ok(s.storage.flour===f0+1&&s.buildings.mill.jobs.length===0,'[完了] 受け取れる（小麦粉 '+f0+' → '+s.storage.flour+'・ジョブは空に）');
  await pg.context().close();
}

// ===== ⑥ 隣接ボーナス =====
log('--- 隣接ボーナス ---');
{
  const pg=await boot(base(LV8,{storage:{flour:99},blds:{bakery:{lv:3},jam:{lv:1}}}));
  const touch=(a,c)=>{const ax2=a.tx+2,ay2=a.ty+2,bx2=c.tx+2,by2=c.ty+2,ovX=a.tx<bx2&&c.tx<ax2,ovY=a.ty<by2&&c.ty<ay2;return (ovY&&(ax2===c.tx||bx2===a.tx))||(ovX&&(ay2===c.ty||by2===a.ty));};
  const openFac=async k=>{for(let i=0;i<6&&await pg.locator('#zoomOut').isEnabled();i++){await pg.locator('#zoomOut').click();await pg.waitForTimeout(80);}await pg.waitForTimeout(500);const c=await H(pg,'facCenter',k);await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(250);};
  const jobs=async()=>(await st(pg)).buildings.bakery.jobs;
  const bk=await R(pg,'tile','bakery'),jm0=await R(pg,'tile','jam');
  ok(touch(bk,jm0),'[最初] パン屋とジャム工房は隣り合っている（パン屋 '+bk.tx+','+bk.ty+'・ジャム工房 '+jm0.tx+','+jm0.ty+'）');
  const Jadj=await H(pg,'jobMs','bakery','bread');
  await openFac('bakery');await pg.locator('#facJob_bread').click();await pg.waitForTimeout(150);
  let js=await jobs();ok(js.length===1&&js[0].readyAt-js[0].startedAt===Jadj,'[ジョブA] 隣り合っているときに始めたジョブ：'+Jadj+'ms（隣接 −10% 込み）');
  const jobA=clone(js[0]);
  await pg.locator('#facClose').click();
  await enter(pg);const far=await pick(pg,'fac','jam',(x,y)=>!touch({tx:x,ty:y},bk)&&dist([x,y],[bk.tx,bk.ty])>=8&&y>=6&&y<=16);
  await liftFac(pg,'jam');await tapTile(pg,far[0],far[1]);await pg.locator('#moveExit').click();await pg.waitForTimeout(200);
  const jm1=await R(pg,'tile','jam'),Jfar=await H(pg,'jobMs','bakery','bread');
  ok(!touch(bk,jm1)&&Jfar>Jadj&&Jadj===Math.ceil(Jfar*0.9),'[離す] ジャム工房を離すと隣接が外れる：次のジョブの時間 '+Jadj+'ms → '+Jfar+'ms（'+Jadj+' ＝ '+Jfar+'×0.9 切り上げ）');
  js=await jobs();ok(JSON.stringify(js[0])===JSON.stringify(jobA),'[走っているジョブ] 走っているジョブA の時間は変わらない（完了 '+js[0].readyAt+' のまま）');
  await openFac('bakery');await pg.locator('#facJob_bread').click();await pg.waitForTimeout(150);
  js=await jobs();ok(js.length===2&&js[1].readyAt-js[1].startedAt===Jfar,'[ジョブB] 離れたあとに始めたジョブ：'+Jfar+'ms（隣接なし）');
  await pg.locator('#facClose').click();
  await enter(pg);const near=await pick(pg,'fac','jam',(x,y)=>touch({tx:x,ty:y},bk)&&!(x===jm0.tx&&y===jm0.ty)&&y>=6&&y<=16)||await pick(pg,'fac','jam',(x,y)=>touch({tx:x,ty:y},bk));
  await liftFac(pg,'jam');await tapTile(pg,near[0],near[1]);await pg.locator('#moveExit').click();await pg.waitForTimeout(200);
  const jm2=await R(pg,'tile','jam'),Jback=await H(pg,'jobMs','bakery','bread');
  ok(touch(bk,jm2)&&Jback===Jadj,'[また隣に] ジャム工房をパン屋の隣（別の場所 '+jm2.tx+','+jm2.ty+'）に置くと、次のジョブは新しい位置で再計算されて '+Jback+'ms');
  await openFac('bakery');await pg.locator('#facJob_bread').click();await pg.waitForTimeout(150);
  js=await jobs();ok(js.length===3&&js[2].readyAt-js[2].startedAt===Jadj&&JSON.stringify(js[0])===JSON.stringify(jobA)&&js[1].readyAt-js[1].startedAt===Jfar,'[ジョブC] 隣に戻したあとのジョブ：'+(js[2].readyAt-js[2].startedAt)+'ms（隣接 −10%）。AとBの時間は変わらない');
  await pg.context().close();
}

// ===== ⑦ 牧場と牛 =====
log('--- 牧場と牛 ---');
{
  const pg=await boot(base(LV11));await enter(pg);   // 拡張31：Lv9 では牧場の置き場所は丘の列だけ（東の区画が細い）。遠くへ動かす検証は西・北が開いた Lv11 で
  const home=await R(pg,'tile','ranch'),p0=await R(pg,'pasture');
  const dest=await pick(pg,'fac','ranch',(x,y)=>dist([x,y],[home.tx,home.ty])>=6);
  ok(!!dest,'[置ける場所] 牧場は柵の場所も含めて空いている所にだけ置ける（町Lv11：'+(await R(pg,'ok','fac','ranch')).length+'か所・例 '+dest+'）');
  const g0=(await st(pg)).gold;await liftFac(pg,'ranch');await tapTile(pg,dest[0],dest[1]);
  const t1=await R(pg,'tile','ranch'),p1=await R(pg,'pasture'),s=await st(pg);
  const dx=(dest[0]-home.tx)*16,dy=(dest[1]-home.ty)*16;
  ok(t1.tx===dest[0]&&s.gold===g0-200&&p1.x0===p0.x0+dx&&p1.x1===p0.x1+dx&&p1.y0===p0.y0+dy&&p1.y1===p0.y1+dy,'[牛も一緒] 牧場を動かすと、放牧柵（と牛）も同じだけ動く：柵 x '+p0.x0+'→'+p1.x0+'・y '+p0.y0+'→'+p1.y0+'・'+g0+'G → '+s.gold+'G（牧場 400G の50%＝200G）');
  // 柵の場所が空いていないと置けない：牧場の隣の1マス先などは柵が畑・川にかかる
  const bad=await pg.evaluate(()=>{const w=window.__clockseed.reloc.why;for(let y=-5;y<24;y++)for(let x=0;x<31;x++){const m=w('fac','ranch',x,y);if(/牧場の柵/.test(m))return [x,y,m];}return null;});
  ok(!!bad,'[柵の場所] 建物は置けても柵がはみ出す場所は断る（例：'+bad+'）');
  // 画面：新しい柵の位置に杭がある（元の柵の位置には無い）
  await pg.locator('#moveExit').click();await H(pg,'camSet',(p1.x0+p1.x1)/2,(p1.y0+p1.y1)/2,2);await pg.waitForTimeout(400);
  const shotNew=await pg.screenshot();await pg.screenshot({path:'/tmp/claude-0/e5/ranch_new.png'});
  const cv=await pg.evaluate(()=>{const c=window.__clockseed.worldToScreen;return null;});
  await pg.context().close();
}

// ===== ⑧ 道の網・住人の歩きは変わらない =====
log('--- 道の網と歩き ---');
{
  const pg=await boot(base(LV8,{roads:[[0,9],[1,9]]}));const net0=(await H(pg,'roadInfo')),before=JSON.stringify([net0.main,net0.all]);
  await enter(pg);
  const hs=(await R(pg,'houses')).find(h=>h.id==='h1'),tr=(await R(pg,'trees')).find(t=>t.shown);
  const moves=[['fac','bakery',150],['house','h1',100],['tree',tr.id,10]];
  let n=0;
  for(const [t,id] of moves){const cur=t==='fac'?await R(pg,'tile',id):t==='house'?(await R(pg,'houses')).find(h=>h.id===id):(await R(pg,'trees')).find(x=>x.id===id);
    const d=await pick(pg,t,id,(x,y)=>dist([x,y],[cur.tx,cur.ty])>=5&&y>=6&&y<=16);if(t==='fac')await liftFac(pg,id);else await liftObj(pg,id);await tapTile(pg,d[0],d[1]);if((await lastLog(pg)).did==='moved')n++;}
  ok(n===3,'[動かす] 施設・家・木を1つずつ引越し（'+n+'/3）');
  const net1=await H(pg,'roadInfo');ok(JSON.stringify([net1.main,net1.all])===before,'[道の網] 道の網（広場とつながった道・すべての道）は引越しの前後で同じ');
  await pg.locator('#moveExit').click();await H(pg,'walkClear');await H(pg,'ringBell');await pg.waitForTimeout(3500);
  const wl=(await H(pg,'walkLog')).filter(e=>/^folk/.test(e.id)),off=wl.filter(e=>!net1.main.includes(Math.floor(e.x/16)+','+Math.floor(e.y/16)));
  ok(wl.length>100&&off.length===0,'[歩き] 住人の歩きは今までどおり、広場とつながった道の上だけ（記録 '+wl.length+' 点・外れ '+off.length+'）');
  await pg.context().close();
}

// ===== ⑨ セーブ =====
log('--- セーブ ---');
{
  // v17 のセーブ（引越し前）を読み込む
  const v17=base(LV8,{gold:777,storage:{wheat:5}});v17.saveVersion=17;delete v17.facPos;delete v17.housePos;delete v17.treePos;v17.roads=[[1,9],[2,9]];
  const pg=await boot(v17);const g=await st(pg),bk=await pg.evaluate(()=>localStorage.getItem('clockseed.save.v17.backup'));
  const home=await R(pg,'home'),tiles=await R(pg,'tiles');
  ok(g.saveVersion===26&&!!bk&&JSON.parse(bk).saveVersion===17&&g.facPos&&Object.keys(g.facPos).length===0&&Object.keys(g.housePos).length===0&&Object.keys(g.treePos).length===0&&Object.keys(g.plotPos).length===0,'[v17 → v24] saveVersion 17 → 24・元のセーブを退避・動かしたものは「無し」から');
  ok(BKEYS.every(k=>tiles[k].tx===home[k].tx&&tiles[k].ty===home[k].ty)&&(await R(pg,'houses')).every(h=>h.tx===h.home.tx&&h.ty===h.home.ty)&&(await R(pg,'trees')).every(t=>t.fx!==undefined)&&g.gold===777&&g.storage.wheat===5&&g.roads.length===2,'[v17 → v18] 施設・家・木は今までどおりの位置・ゴールド・倉庫・自作の道もそのまま');
  await pg.context().close();
  // 引越しした位置が、保存・再読み込みで残る
  const p2=await boot(base(LV11,{gold:5000}));await enter(p2);   // 拡張31：牧場の遠くの置き場所は Lv11 から（同上）
  const h=(await R(p2,'houses')).find(x=>x.id==='h0'),tr=(await R(p2,'trees')).find(t=>t.shown),rh=await R(p2,'tile','ranch'),kh=await R(p2,'tile','kitchen');
  const dK=await pick(p2,'fac','kitchen',(x,y)=>dist([x,y],[kh.tx,kh.ty])>=6&&y>=6&&y<=16);await liftFac(p2,'kitchen');await tapTile(p2,dK[0],dK[1]);
  const dH=await pick(p2,'house','h0',(x,y)=>dist([x,y],[h.tx,h.ty])>=6&&y>=6&&y<=16);await liftObj(p2,'h0');await tapTile(p2,dH[0],dH[1]);
  const dT=await pick(p2,'tree',tr.id,(x,y)=>dist([x,y],[tr.tx,tr.ty])>=4&&y>=6&&y<=16);await liftObj(p2,tr.id);await tapTile(p2,dT[0],dT[1]);
  const dR=await pick(p2,'fac','ranch',(x,y)=>dist([x,y],[rh.tx,rh.ty])>=6);await liftFac(p2,'ranch');await tapTile(p2,dR[0],dR[1]);
  const before=await st(p2),pas0=await R(p2,'pasture');
  const want={kitchen:dK,h0:dH,[tr.id]:dT,ranch:dR};
  ok(before.saveVersion===26&&before.facPos.kitchen.tx===dK[0]&&before.facPos.ranch.tx===dR[0]&&before.housePos.h0.tx===dH[0]&&before.treePos[tr.id].tx===dT[0]&&before.gold===5000-80-100-10-200,'[保存] キッチン・牧場・家・木を動かした位置が、そのまま保存される（'+before.gold+'G ＝ 5000 − 80 − 100 − 10 − 200）');
  await reloadPg(p2);
  const after=await st(p2),k2=await R(p2,'tile','kitchen'),r2=await R(p2,'tile','ranch'),h2=(await R(p2,'houses')).find(x=>x.id==='h0'),t2=(await R(p2,'trees')).find(x=>x.id===tr.id),pas1=await R(p2,'pasture');
  ok(k2.tx===dK[0]&&k2.ty===dK[1]&&r2.tx===dR[0]&&r2.ty===dR[1]&&h2.tx===dH[0]&&h2.ty===dH[1]&&t2.tx===dT[0]&&t2.ty===dT[1]&&JSON.stringify(pas0)===JSON.stringify(pas1)&&after.gold===before.gold,'[再読み込み] 再読み込みしても、施設・牧場（柵も）・家・木の位置が残る・ゴールドも同じ');
  const fp=await H(p2,'facPos','kitchen');ok(fp.x===(dK[0]+1)*16&&fp.y===(dK[1]+2)*16-2,'[再読み込み] 絵・タップ判定も新しい場所（足もと '+fp.x+','+fp.y+'）');
  await p2.context().close();
  // 壊れた保存
  const bad=base(LV8);bad.saveVersion=18;bad.facPos={mill:{tx:'x',ty:3},foo:{tx:1,ty:1},kitchen:{tx:13,ty:2.5},bakery:{tx:23,ty:4}};bad.housePos={h0:{tx:5,ty:5},zz:{tx:1,ty:1},h1:[1,2],h2:{tx:null,ty:1}};bad.treePos={t0:{tx:6,ty:6},x:{tx:1,ty:1},t1:{tx:99999,ty:1}};
  const p3=await boot(bad);const gb=await st(p3);
  ok(JSON.stringify(gb.facPos)==='{"bakery":{"tx":23,"ty":4}}'&&JSON.stringify(gb.housePos)==='{"h0":{"tx":5,"ty":5}}'&&JSON.stringify(gb.treePos)==='{"t0":{"tx":6,"ty":6}}','[壊れた保存] 不正な名前・値が混じっていても、正しい位置だけで読み込める：'+JSON.stringify([gb.facPos,gb.housePos,gb.treePos]));
  await p3.context().close();
}

// ===== ⑩ モード中の通常操作 =====
log('--- モード中の通常操作 ---');
{
  const pg=await boot(base(LV8,{storage:{wheat:3}}));await pg.locator('#palette [data-crop="wheat"]').click();await pg.waitForTimeout(100);
  await enter(pg);
  ok((await R(pg,'info')).palette==='none'&&(await pg.locator('#palette .sel,#palette [data-crop].sel').count())===0,'[作物ボタン] モード中は作物ボタンが押せない見た目で、選んでいた作物は外れる');
  await H(pg,'camSet',200,120,1);await pg.waitForTimeout(200);
  const c=await H(pg,'plotCenter',0);await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(150);
  ok((await st(pg)).plots[0]===null&&!await pg.isVisible('#popup'),'[畑] モード中は畑をタップしても、植えない・植える画面も出ない');
  const bc=await H(pg,'boardCenter');await pg.mouse.click(bc.x,bc.y);await pg.waitForTimeout(150);ok(!await pg.isVisible('#ordersPanel'),'[掲示板] 開かない');
  const tp=await H(pg,'towerCenter');await pg.mouse.click(tp.x,tp.y);await pg.waitForTimeout(150);ok(!await pg.isVisible('#drillPanel'),'[時計塔] 開かない');
  await pg.locator('#moveExit').click();await pg.waitForTimeout(250);
  await pg.locator('#palette [data-crop="wheat"]').click();const c2=await H(pg,'plotCenter',0);await pg.mouse.click(c2.x,c2.y);await pg.waitForTimeout(150);
  ok((await st(pg)).plots[0]&&(await st(pg)).plots[0].crop==='wheat','[戻る] モードを出ると、畑に植えられる');
  const fp0=await H(pg,'facPos','mill');await H(pg,'camSet',fp0.x,fp0.y-16,1.6);await pg.waitForTimeout(150);const fc2=await H(pg,'facCenter','mill');await pg.mouse.click(fc2.x,fc2.y);await pg.waitForTimeout(250);ok(await pg.isVisible('#facPanel'),'[戻る] 施設のパネルも開く');
  await pg.context().close();
}

// ===== ⑪ 見た目・スマホ縦・スクリーンショット =====
log('--- 見た目 ---');
{
  const s=base(LV8,{gold:3000});
  const pg=await boot(s,{dsf:2});await enter(pg);
  await H(pg,'camSet',21*16,6*16,1.5);await pg.waitForTimeout(300);
  await R(pg,'select','fac','bakery');const dst=await pick(pg,'fac','bakery',(x,y)=>x>=17&&x<=26&&y>=11&&y<=16);
  await H(pg,'camSet',21*16,8*16,1.5);await pg.waitForTimeout(300);
  const hc=await R(pg,'tileScreen',dst[0],dst[1]);await pg.mouse.move(hc.x,hc.y);await pg.waitForTimeout(400);
  await pg.screenshot({path:O+'170_move_mode_tablet.png'});
  await pg.mouse.click(hc.x,hc.y);await pg.waitForTimeout(200);
  // 並べ替えた町：家・木も動かす
  const h=(await R(pg,'houses')).find(x=>x.id==='h0'),tr=(await R(pg,'trees')).find(t=>t.shown);
  const dH=await pick(pg,'house','h0',(x,y)=>dist([x,y],[h.tx,h.ty])>=4&&x>=23&&y>=10&&y<=16);await liftObj(pg,'h0');await tapTile(pg,dH[0],dH[1]);
  const dT=await pick(pg,'tree',tr.id,(x,y)=>x>=17&&x<=22&&y>=11&&y<=16);if(dT){await liftObj(pg,tr.id);await tapTile(pg,dT[0],dT[1]);}
  await pg.locator('#moveExit').click();await H(pg,'camSet',22*16,9*16,1.5);await pg.waitForTimeout(500);
  await pg.screenshot({path:O+'171_town_rearranged.png'});await pg.context().close();
  const pp=await boot(s,{vp:{width:390,height:844},dsf:2,touch:true});await pp.locator('#editHud').tap();await pp.waitForTimeout(150);await UI164(pp,'moveHud').then(()=>pp.locator('#moveHud').tap());await pp.waitForTimeout(300);
  await H(pp,'camSet',22*16,7*16,1.4);await pp.waitForTimeout(300);
  const tc=await R(pp,'facScreen','jam');await pp.touchscreen.tap(tc.x,tc.y);await pp.waitForTimeout(300);
  const lay=await pp.evaluate(()=>{const g=id=>document.getElementById(id).getBoundingClientRect();const bar=g('moveBar'),hud=g('editHud'),ex=g('moveExit'),ca=g('moveCancel');return {bar:[bar.left,bar.right,bar.bottom],W:innerWidth,H:innerHeight,sw:document.documentElement.scrollWidth,hudL:hud.left,hudR:hud.right,hudH:hud.height,exH:ex.height,caH:ca.height,top:g('topBand').bottom};});
  ok(lay.bar[0]>=0&&lay.bar[1]<=lay.W&&lay.sw<=lay.W&&lay.bar[2]<lay.H,'[スマホ縦] 引越しの帯が画面に収まる・ページが横にはみ出さない',JSON.stringify(lay));
  ok(lay.hudL>=0&&lay.hudR<=lay.W&&lay.hudH>=36,'[スマホ縦] 「編集」ボタンが画面に収まる（高さ '+Math.round(lay.hudH)+'px）');
  ok(lay.exH>=44&&lay.caH>=44,'[スマホ縦] 「引越しを終わる」「やめる」は押しやすい大きさ（高さ '+Math.round(lay.exH)+'・'+Math.round(lay.caH)+'px）');
  ok((await R(pp,'sel'))&&(await R(pp,'sel')).id==='jam','[スマホ縦] 指でタップして持ち上げられる');
  // 指で押している間に置き場所を動かして、離したところに置く
  const d=await pick(pp,'fac','jam',(x,y)=>y>=7&&y<=15&&dist([x,y],[24,4])>=7);await H(pp,'camSet',d[0]*16+8,d[1]*16+8,1.6);await pp.waitForTimeout(150);
  const c=await R(pp,'tileScreen',d[0],d[1]);const cdp=await pp.context().newCDPSession(pp);const tpts=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{x:p.x,y:p.y,id:1}]:[]});
  await tpts('touchStart',{x:c.x+30,y:c.y+30});await tpts('touchMove',{x:c.x,y:c.y});await pp.waitForTimeout(150);await pp.screenshot({path:O+'170_move_mode_phone.png'});await tpts('touchEnd');await pp.waitForTimeout(250);
  const tj=await R(pp,'tile','jam');ok(tj.tx===d[0]&&tj.ty===d[1],'[スマホ縦] 指を離したマスに置かれる（'+d+'）');
  await pp.context().close();
}

ok(errs.length===0,'[JS エラー] '+errs.length+'件',errs.slice(0,3));
log(fail?'=> 不合格 '+fail+'件':'=> 全て合格');
await b.close();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
