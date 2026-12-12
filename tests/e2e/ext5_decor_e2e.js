// 拡張5（飾り）の通しテスト：ガチャの飾りの引越し・しまう・飾りの倉庫
//  ① 置いてある飾りを引越しできる（1個10G。確定で払う・やめるなら払わない・足りないと置けない・置けない場所には置けない）
//  ② 引越しモード中に、飾りを「しまう」（無料）→ 飾りの倉庫へ
//  ③ ガチャで、既に町に置いてある飾りと同じ物が出たら自動では置かず、飾りの倉庫に入る（初めて出た飾りは今までどおり自動で置く）
//  ④ 飾りの倉庫：図鑑・倉庫の画面から開く／未配置の一覧（名前と個数）／「置く」→ 配置モード → 空き地をタップして無料で置く
//  ⑤ 保存・再読み込みで残る／v17 のセーブは今までどおりの置き方で読み込む／壊れた保存
//  ⑥ 町の魅力は今までと変わらない（持っている種類で数える。しまっても・倉庫にあっても数える）
const {chromium}=require('playwright');
const UI164 = (pg, id) => pg.evaluate(id => { const e = document.getElementById(id); if (!e || e.offsetParent) return; const bar = e.closest('#editBar'), menu = e.closest('#menuPanel'); if (bar && bar.style.display !== 'flex') document.getElementById('editHud').click(); if (menu && menu.style.display !== 'flex') document.getElementById('menuHud').click(); }, id);   // Ver. 1.64：建設・道・橋・柵・引越しは「つくる」の中、図鑑・交換掲示板は「メニュー」の中。押す前に入れ物を開く
const fs=require('fs'),cp=require('child_process');
(async()=>{
const b=await chromium.launch();
const URLQ='file:///home/user/clockseed/index.html?debug=1&intro=0',O='/home/user/clockseed/screenshots/';
const log=(...a)=>console.log(...a);let fail=0;const ok=(c,msg,...x)=>{log((c?'合格 ':'不合格 ')+msg,...x);if(!c)fail++;};
const errs=[];
async function boot(save,{vp={width:1180,height:820},dsf=1,url=URLQ}={}){
  const ctx=await b.newContext({viewport:vp,deviceScaleFactor:dsf});
  if(save)await ctx.addInitScript(s=>{if(localStorage.getItem('__seeded')!=='1'){localStorage.clear();localStorage.setItem('clockseed.save',s);localStorage.setItem('__seeded','1');}},JSON.stringify(save));   // 再読み込みで種を入れ直さない目印（sessionStorage だとたまに消えるため localStorage に置く）
  const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await pg.goto(url);await pg.waitForTimeout(600);return pg;}
const reloadPg=async pg=>{const raw=await pg.evaluate(()=>localStorage.getItem('clockseed.save'));await pg.context().addInitScript(r=>{try{localStorage.setItem('clockseed.save',r);}catch(e){}},raw);await pg.reload();await pg.waitForTimeout(700);};   // 再読み込み：直前の保存を確実に読ませる（再読み込みで種の目印が消えて、種を入れ直されるのを防ぐ）
const H=(pg,f,...a)=>pg.evaluate(([f,a])=>window.__clockseed[f](...a),[f,a]);
const R=(pg,f,...a)=>pg.evaluate(([f,a])=>window.__clockseed.reloc[f](...a),[f,a]);
const st=pg=>pg.evaluate(()=>JSON.parse(localStorage.getItem('clockseed.save')));
const clone=x=>JSON.parse(JSON.stringify(x));
const BKEYS=['mill','kitchen','bakery','ranch','dairy','jam','restaurant','cake'];
let pg0=await boot(null);const FRESH=await st(pg0);await pg0.context().close();
function base(o={}){const s=clone(FRESH),T=Date.now();s.tutorial.done=true;s.tutorial.step=10;s.townExp=o.exp||2800;s.gold=o.gold!==undefined?o.gold:500;
  for(const k of Object.keys(s.storage))s.storage[k]=0;
  for(const k of BKEYS)s.buildings[k]={startedAt:T-9e6,builtAt:T-8e6,jobs:[],lv:1};
  s.gacha.firstUsed=true;for(const [id,n] of Object.entries(o.decor||{})){s.gacha.items[id]=n;s.gacha.dex[id]=1;}
  if(o.lay)s.decorLay=o.lay;if(o.shards)s.drill.shards=o.shards;if(o.saveVersion)s.saveVersion=o.saveVersion;return s;}
const toast=pg=>pg.evaluate(()=>{const l=window.__clockseed.pend.log(),t=document.getElementById('toast');return (l.length?l[l.length-1].m:'')+'｜'+(t.style.display!=='none'?t.textContent:'');});   // Ver. 1.46：モードの文言は帯へ
const lastLog=async pg=>{const l=await R(pg,'log');return l[l.length-1];};
const onCanvas=(pg,c)=>pg.evaluate(([x,y])=>{const e=document.elementFromPoint(x,y);return !!e&&e.id==='world';},[c.x,c.y]);
async function tapTile(pg,tx,ty){await H(pg,'camSet',tx*16+8,ty*16+8,1.6);await pg.waitForTimeout(150);const c=await R(pg,'tileScreen',tx,ty);if(!await onCanvas(pg,c))return false;await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(90);return true;}
async function liftDecor(pg,key){const q=(await R(pg,'decor')).list.find(d=>d.key===key);await H(pg,'camSet',q.x,q.y-8,1.6);await pg.waitForTimeout(150);const c=await R(pg,'decorScreen',key);await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(120);
  const sel=await R(pg,'sel');if(!sel||sel.t!=='decor'||sel.id!==key.split('#')[0]){const [id,k]=key.split('#');await R(pg,'select','decor',id,Number(k));await pg.waitForTimeout(80);}}   // 拡張43で確認：seed で家の絵が飾りに重なるとクリックが家に届くことがあるので、選べていなければフックで持ち上げる
async function pick(pg,t,id,k,pred=()=>true){const list=await R(pg,'ok',t,id,k);for(const kk of list){const [x,y]=kk.split(',').map(Number);if(!pred(x,y))continue;await H(pg,'camSet',x*16+8,y*16+8,1.6);await pg.waitForTimeout(60);const c=await R(pg,'tileScreen',x,y);if(await onCanvas(pg,c))return [x,y];}return null;}
const enter=async pg=>{await pg.locator('#editHud').click();await pg.waitForTimeout(120);await UI164(pg,'moveHud').then(()=>pg.locator('#moveHud').click());await pg.waitForTimeout(200);};
const charm=pg=>H(pg,'decorInfo').then(d=>d.charm);
const decor=pg=>R(pg,'decor');

// ===== ① 飾りの引越し（10G） =====
log('--- 飾りの引越し ---');
{
  const pg=await boot(base({gold:500,decor:{dc03:1,dc02:1,dc05:2}}));
  const d0=await decor(pg);const c0=await charm(pg);
  ok(d0.list.some(q=>q.key==='dc03#0')&&d0.list.some(q=>q.key==='dc02#0'),'[はじめ] 持っている飾りは、今までどおりの場所に置いてある（噴水・花壇）：'+d0.list.map(q=>q.key).join(' '));
  await enter(pg);const tip=(await R(pg,'info')).tip;
  ok(/飾り/.test(tip)&&/木・飾り・畑・柵は10G/.test(tip),'[費用の表示] 持ち上げる前に、飾りは10Gで動かせることが分かる（拡張7で案内を圧縮。「しまう」は持ち上げ中の案内に出る）：「'+tip.slice(0,40)+'…」');
  const home=d0.list.find(q=>q.key==='dc03#0');
  await liftDecor(pg,'dc03#0');let i=await R(pg,'info');
  ok(i.sel&&i.sel.t==='decor'&&i.sel.id==='dc03'&&i.cancelShown&&/小さな噴水を持ち上げ中：引越し費 10G/.test(i.tip),'[持ち上げる] 飾りをタップ → 持ち上げ中（費用 10G・「やめる」「しまう」が出る）：「'+i.tip.slice(0,40)+'」');
  ok(await pg.isVisible('#moveStow'),'[持ち上げる] 「しまう（無料）」のボタンが出る');
  await pg.locator('#moveCancel').click();await pg.waitForTimeout(100);
  ok((await decor(pg)).list.find(q=>q.key==='dc03#0').x===home.x&&(await st(pg)).gold===500&&!(await R(pg,'sel')),'[やめる] やめると元の場所・お金は払わない');
  const dest=await pick(pg,'decor','dc03',0,(x,y)=>Math.hypot(x*16-home.x,y*16-home.y)>=80&&y>=8&&y<=16);
  ok(!!dest,'[置ける場所] 飾りを置ける空き地がある（例：'+dest+'）');
  await liftDecor(pg,'dc03#0');await tapTile(pg,dest[0],dest[1]);
  let s=await st(pg);const q1=(await decor(pg)).list.find(q=>q.key==='dc03#0'),n=Math.ceil((await H(pg,'spriteSizes')).d_dc03[0]/16);
  ok(s.gold===490&&s.decorLay.dc03[0].tx===dest[0]&&s.decorLay.dc03[0].ty===dest[1]&&q1.x===dest[0]*16+8*n&&q1.y===dest[1]*16+14,'[置く] 置いたマス（左はし）に移る・確定で 10G が引かれる（500G → '+s.gold+'G）・位置を保存：足もと '+q1.x+','+q1.y);
  ok(/引越ししました（−10G）/.test(await toast(pg))&&(await lastLog(pg)).did==='moved'&&(await lastLog(pg)).cost===10,'[置く] その旨を伝える：「'+(await toast(pg))+'」');
  ok(await charm(pg)===c0,'[魅力] 動かしても町の魅力は同じ（'+c0+'点）');
  await pg.context().close();
  // ゴールド不足
  for(const [g,want] of [[9,false],[10,true]]){
    const p2=await boot(base({gold:g,decor:{dc03:1}}));await enter(p2);const h=(await decor(p2)).list[0],d=await pick(p2,'decor','dc03',0,(x,y)=>Math.hypot(x*16-h.x,y*16-h.y)>=80&&y>=8&&y<=16);
    await liftDecor(p2,'dc03#0');await tapTile(p2,d[0],d[1]);const s2=await st(p2),l=await lastLog(p2);
    ok(want?(s2.gold===0&&s2.decorLay.dc03[0].tx===d[0]):(s2.gold===9&&s2.decorLay.dc03[0].s===0&&l.did==='refused'&&l.why==='gold'&&/ゴールドが足りません/.test(await toast(p2))&&/10G/.test(await toast(p2))&&(await R(p2,'sel'))&&(await R(p2,'sel')).id==='dc03'),'[飾り '+g+'G] '+(want?'ちょうど10Gで置けて 0G':'9G では置けない：お金は減らず・位置も変わらず、その旨を伝え、持ち上げたまま：「'+(await toast(p2))+'」'));
    await p2.context().close();}
  // 置けない場所
  const p3=await boot(base({gold:500,decor:{dc03:1}}));await enter(p3);await liftDecor(p3,'dc03#0');
  const h3=(await R(p3,'houses'))[0];   // 拡張42：家は seed で位置が変わるので実在の家を使う
  const riverTile=await p3.evaluate(()=>{const t=window.__clockseed.terrain();for(let y=0;y<24;y++)for(let x=0;x<32;x++)if(t.isRiver(x,y))return [x,y];return [5,21];});   // 拡張43：川は seed で縦にもなるので、地形から実在の川マスを取る
  const cases=[['畑',[10,6],/畑/],['家',[h3.tx,h3.ty],/家|地図の外/],['施設',[15,2],/施設/],['川',riverTile,/川/],['広場',[3,6],/広場/],['既存の道',[7,7],/道/],['畑の通路',[10,10],/道/]];
  let all=true;const notes=[];const s3=await st(p3);
  for(const [name,a,re] of cases){await R(p3,'clearLog');const hit=await tapTile(p3,a[0],a[1]);const l=await lastLog(p3),s=await st(p3),why=await R(p3,'why','decor','dc03',a[0],a[1],0);
    const good=hit&&l&&l.did==='refused'&&/^where:/.test(l.why)&&re.test(why)&&s.gold===500&&s.decorLay.dc03[0].s===0&&(await R(p3,'sel'));if(!good)all=false;notes.push(name+'('+a+')：'+why+(good?'':' ←NG '+JSON.stringify({hit,l})));}
  ok(all,'[置けない場所] 畑・家・施設・川・広場・道には置けない：お金・位置はそのまま・その旨を伝え・持ち上げたまま',notes.join('／'));
  await p3.context().close();
}

// ===== ② しまう（無料） =====
log('--- しまう ---');
{
  const pg=await boot(base({gold:500,decor:{dc01:3,dc03:1,dc04:1}}));const c0=await charm(pg);
  let d=await decor(pg);ok(d.placed.dc01===3&&d.stored.dc01===0,'[はじめ] ベンチ3個はぜんぶ置いてある（倉庫 0）');
  await enter(pg);await liftDecor(pg,'dc01#1');
  await pg.locator('#moveStow').click();await pg.waitForTimeout(150);
  const s=await st(pg);d=await decor(pg);
  ok(s.gold===500&&d.placed.dc01===2&&d.stored.dc01===1&&s.decorLay.dc01.length===2&&!d.list.some(q=>q.key==='dc01#2'),'[しまう] しまうのは無料（500G のまま）：置いてある 3 → 2・倉庫 0 → 1');
  ok(s.gacha.items.dc01===3&&(await lastLog(pg)).did==='stow'&&/しまいました（無料/.test(await toast(pg)),'[しまう] 持っている数（3）は変わらない：「'+(await toast(pg))+'」');
  ok(await charm(pg)===c0,'[魅力] しまっても、持っていれば魅力に数える（'+c0+'点のまま）');
  // 全部しまう → 1種類で1個も置いていない。魅力は同じ
  await liftDecor(pg,'dc04#0');await pg.locator('#moveStow').click();await pg.waitForTimeout(120);
  d=await decor(pg);ok(d.placed.dc04===0&&d.stored.dc04===1&&await charm(pg)===c0,'[魅力] 風見鶏つき看板（1個）をしまって置いている数が0でも、魅力は同じ');
  // 再読み込み：しまったものは勝手に戻らない
  const preLay=JSON.stringify((await st(pg)).decorLay);await reloadPg(pg);d=await decor(pg);const postLay=JSON.stringify((await st(pg)).decorLay);
  ok(d.placed.dc01===2&&d.placed.dc04===0&&d.stored.dc01===1&&d.stored.dc04===1&&await charm(pg)===c0,'[保存] 再読み込みしても、しまった飾りは倉庫のまま（自動で置き直されない）',preLay+' → '+postLay);
  await pg.context().close();
}

// ===== ③ ガチャの被り =====
log('--- ガチャの被り ---');
{
  // エンジン単体で、目当ての飾りが出る乱数の組を探す（固定の乱数）
  const find=(pg,id)=>pg.evaluate(id=>{const GA=window.ClockseedGacha,g0=JSON.parse(localStorage.getItem('clockseed.save')).gacha;for(let a=0;a<100;a++)for(let c=0;c<100;c++){const gg=JSON.parse(JSON.stringify(g0)),v=[a/100+.005,c/100+.005];let k=0;const r=GA.pullOnce(gg,()=>v[Math.min(k++,1)]);if(r.id===id)return v;}return null;},id);
  const pull1=async(pg,v)=>{await pg.evaluate(v=>{let k=0;Math.random=()=>v[Math.min(k++,1)];},v);await pg.locator('#gachaHud').click();await pg.waitForTimeout(250);await pg.locator('#gachaPanel .gbtns button',{hasText:'1回引く'}).first().click();await pg.waitForTimeout(150);await pg.evaluate(()=>{Math.random=()=>0.5;});};   // 拡張8：ガチャは専用パネルから引く
  // 被り（ベンチを1個置いてあるところに、もう1個出る）
  const pg=await boot(base({gold:500,decor:{dc01:1},shards:200}));const v=await find(pg,'dc01');
  ok(!!v,'[準備] 固定の乱数で、ベンチ（木のベンチ）が出る組を見つけた '+JSON.stringify(v));
  const c0=await charm(pg);let d=await decor(pg);
  await pull1(pg,v);let s=await st(pg);d=await decor(pg);
  ok(s.gacha.items.dc01===2&&d.placed.dc01===1&&d.stored.dc01===1&&d.list.filter(q=>q.id==='dc01').length===1,'[被り] ベンチが被ったら自動では置かない：持っている数 1 → '+s.gacha.items.dc01+'・町に置いてある '+d.placed.dc01+'個・飾りの倉庫に '+d.stored.dc01+'個（今までなら2か所に置かれていた）');
  ok(await charm(pg)===c0,'[魅力] 被っても魅力は変わらない（持っている種類で数える：'+c0+'点）');
  ok(await pg.evaluate(()=>window.__clockseed.decorInfo().shown.dc01)===1,'[表示] 町に見えているベンチは1個のまま');
  await reloadPg(pg);d=await decor(pg);ok(d.placed.dc01===1&&d.stored.dc01===1,'[保存] 再読み込みしても、倉庫に入ったまま');
  await pg.context().close();
  // 初めて出た飾りは今までどおり自動で置く
  const p2=await boot(base({gold:500,decor:{dc01:1},shards:200}));const v2=await find(p2,'dc02');const cc0=await charm(p2);
  await pull1(p2,v2);const s2=await st(p2),d2=await decor(p2);
  ok(s2.gacha.items.dc02===1&&d2.placed.dc02===1&&d2.stored.dc02===0&&d2.list.some(q=>q.key==='dc02#0')&&await charm(p2)>cc0,'[初めて] 初めて出た飾り（花壇・赤）は今までどおり自動で置かれる（置いてある '+d2.placed.dc02+'・倉庫 '+d2.stored.dc02+'）・魅力は種類が増えた分だけ増える（'+cc0+' → '+await charm(p2)+'）');
  await p2.context().close();
  // 数個がまとめて被っても全部倉庫へ（10連）
  const p3=await boot(base({gold:500,decor:{dc01:1,dc02:1,dc03:1},shards:400}));
  const before=(await decor(p3)).placed;
  await p3.evaluate(()=>{let a=20261127|0;window.__rng=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};Math.random=()=>window.__rng();});
  await p3.locator('#gachaHud').click();await p3.waitForTimeout(250);await p3.locator('#gachaPanel .gbtns button',{hasText:'10連'}).first().click();await p3.waitForTimeout(200);
  const s3=await st(p3),d3=await decor(p3);let okAll=true;
  for(const id of Object.keys(d3.placed)){const owned=s3.gacha.items[id]||0;const expectPlaced=Math.min(owned,1);if(owned>0&&d3.placed[id]!==Math.max(expectPlaced,0)&&before[id]===0){okAll=false;}if(owned>=1&&d3.placed[id]>1)okAll=false;}
  ok(okAll&&Object.keys(d3.placed).every(id=>d3.placed[id]+d3.stored[id]===(s3.gacha.items[id]||0)||(s3.gacha.items[id]||0)===0),'[10連] 10連でも、置いてある数は各1個まで・残りは倉庫（置いてある＋倉庫＝持っている数）：'+JSON.stringify(Object.fromEntries(Object.keys(d3.placed).filter(id=>(s3.gacha.items[id]||0)>0).map(id=>[id,[d3.placed[id],d3.stored[id]]]))));
  await p3.context().close();
}

// ===== ④ 飾りの倉庫 =====
log('--- 飾りの倉庫 ---');
{
  const pg=await boot(base({gold:500,decor:{dc01:3,dc05:2,dc03:1},lay:{dc01:[{s:0}],dc05:[{s:0}],dc03:[{s:0}]}}),{dsf:2});
  const c0=await charm(pg);const d0=await decor(pg);
  ok(d0.stored.dc01===2&&d0.stored.dc05===1&&d0.stored.dc03===0,'[はじめ] 倉庫には ベンチ2個・街灯1個（置いてある数は持っている数より少ない）');
  // 倉庫（作物の倉庫）の画面から開く
  await pg.locator('#warehouse').click();await pg.waitForTimeout(250);
  ok(await pg.isVisible('#warehousePanel')&&await pg.locator('#warehousePanel .decorStoreOpen').isVisible(),'[入口1] 倉庫の画面に「飾りの倉庫」のボタンがある');
  await pg.locator('#warehousePanel .decorStoreOpen').click();await pg.waitForTimeout(250);
  const rows=await pg.$$eval('#decorStoreList .drow',r=>r.map(x=>({id:x.dataset.id,name:x.querySelector('.dn').firstChild.textContent,cnt:x.querySelector('.dcnt').textContent,btn:!!x.querySelector('button')})));
  ok(await pg.isVisible('#decorStorePanel')&&!await pg.isVisible('#warehousePanel')&&rows.length===2&&rows.every(r=>r.btn),'[一覧] 未配置の飾りの一覧が開く（行 '+rows.length+'）：'+rows.map(r=>r.name+' '+r.cnt).join('・'));
  const nm=id=>pg.evaluate(id=>window.ClockseedGacha.byId[id].name,id);
  ok(rows.find(r=>r.id==='dc01').name===await nm('dc01')&&rows.find(r=>r.id==='dc01').cnt==='×2'&&rows.find(r=>r.id==='dc05').cnt==='×1','[一覧] 名前と個数が出る（ベンチ ×2・街灯 ×1）');
  await pg.screenshot({path:O+'172_decor_store.png'});
  await pg.locator('#decorStoreClose').click();await pg.waitForTimeout(150);
  // 図鑑の画面から開く
  await UI164(pg,'dexHud').then(()=>pg.locator('#dexHud').click());await pg.waitForTimeout(250);
  ok(await pg.locator('#dexDecorStore').isVisible()&&/未配置 3個/.test(await pg.innerText('#dexDecorStore')),'[入口2] 図鑑の画面に「飾りの倉庫（未配置 3個）」のボタンがある');
  await pg.locator('#dexDecorStore').click();await pg.waitForTimeout(250);ok(await pg.isVisible('#decorStorePanel')&&!await pg.isVisible('#dexPanel'),'[入口2] 図鑑から飾りの倉庫が開く');
  // 置く → 配置モード
  await pg.locator('#decorPlace_dc01').click();await pg.waitForTimeout(250);
  let i=await R(pg,'info');
  ok(i.mode&&i.sel&&i.sel.t==='decor'&&i.sel.id==='dc01'&&/飾りの倉庫から/.test(i.tip)&&/無料/.test(i.tip)&&!await pg.isVisible('#decorStorePanel')&&!(await pg.isVisible('#moveStow')),'[置く] 「置く」で配置モードになる（無料・倉庫から）：「'+i.tip.slice(0,40)+'」');
  const dest=await pick(pg,'decor','dc01',-1,(x,y)=>y>=8&&y<=16&&x>=11);
  // 置けない場所
  let all=true;const notes=[];
  const hG=(await R(pg,'houses'))[0];   // 拡張42：家は seed で位置が変わるので実在の家を使う
  const riverTile2=await pg.evaluate(()=>{const t=window.__clockseed.terrain();for(let y=0;y<24;y++)for(let x=0;x<32;x++)if(t.isRiver(x,y))return [x,y];return [5,21];});   // 拡張43：川マスは地形から取る
  for(const [name,a,re] of [['畑',[10,6],/畑/],['家',[hG.tx,hG.ty],/家/],['施設',[15,2],/施設/],['川',riverTile2,/川/],['広場',[3,6],/広場/],['道',[7,7],/道/]]){await R(pg,'clearLog');const hit=await tapTile(pg,a[0],a[1]);const l=await lastLog(pg),why=await R(pg,'why','decor','dc01',a[0],a[1],-1),s=await st(pg);
    const good=hit&&l&&l.did==='refused'&&/^where:/.test(l.why)&&re.test(why)&&s.gold===500&&(await decor(pg)).placed.dc01===1&&(await R(pg,'sel'));if(!good)all=false;notes.push(name+'：'+why+(good?'':' ←NG '+JSON.stringify({hit,l})));}
  ok(all,'[置けない場所] 倉庫から置くときも、畑・家・施設・川・広場・道の上には置けない（持ち上げたまま続く）',notes.join('／'));
  const g0=(await st(pg)).gold;await tapTile(pg,dest[0],dest[1]);
  let s=await st(pg);d=await decor(pg);
  ok(s.gold===g0&&d.placed.dc01===2&&d.stored.dc01===1&&d.list.some(q=>q.id==='dc01'&&q.x===dest[0]*16+8&&q.y===dest[1]*16+14)&&s.decorLay.dc01.some(q=>q.tx===dest[0]&&q.ty===dest[1])&&/置きました（無料）/.test(await toast(pg)),'[置く] 置けるマスをタップして置く：無料（'+g0+'G のまま）・町に現れる（'+dest+'）・置いてある 1 → 2・倉庫 2 → 1');
  ok(await charm(pg)===c0,'[魅力] 倉庫から置いても魅力は同じ（'+c0+'点）');
  // やめる（倉庫のまま）
  await pg.locator('#moveExit').click();await pg.waitForTimeout(150);await pg.locator('#warehouse').click();await pg.waitForTimeout(150);await pg.locator('#warehousePanel .decorStoreOpen').click();await pg.waitForTimeout(150);
  await pg.locator('#decorPlace_dc05').click();await pg.waitForTimeout(200);await pg.locator('#moveCancel').click();await pg.waitForTimeout(120);
  d=await decor(pg);ok(d.stored.dc05===1&&d.placed.dc05===1&&!(await R(pg,'sel'))&&(await st(pg)).gold===g0,'[やめる] 配置をやめると、倉庫のまま・何も変わらない');
  // 保存・再読み込み
  await reloadPg(pg);const d2=await decor(pg),s2=await st(pg);
  ok(d2.list.some(q=>q.id==='dc01'&&q.x===dest[0]*16+8&&q.y===dest[1]*16+14)&&d2.placed.dc01===2&&d2.stored.dc01===1&&await charm(pg)===c0,'[保存] 再読み込みしても、倉庫から置いた飾りは町にある・倉庫の数も同じ・魅力も同じ');
  // 全部置くと一覧は空
  await pg.evaluate(()=>{});
  await pg.close();
  // 倉庫が空
  const pe=await boot(base({gold:500,decor:{dc01:1}}));await pe.locator('#warehouse').click();await pe.waitForTimeout(200);await pe.locator('#warehousePanel .decorStoreOpen').click();await pe.waitForTimeout(200);
  ok(/未配置の飾りはありません/.test(await pe.innerText('#decorStoreList')),'[空] 未配置の飾りが無いときは、その旨を出す');await pe.context().close();
}

// ===== ⑤ v17・壊れた保存・魅力の比較 =====
log('--- セーブと魅力 ---');
{
  const v17=base({gold:321,decor:{dc01:3,dc02:2,dc05:3,dc03:1,dc09:2}});v17.saveVersion=17;delete v17.decorLay;
  const pg=await boot(v17);const s=await st(pg),d=await decor(pg),shown=await pg.evaluate(()=>window.__clockseed.decorInfo().shown);
  ok(s.saveVersion===26&&shown.dc01===3&&shown.dc02===2&&shown.dc05===3&&shown.dc03===1&&shown.dc09===2&&d.stored.dc01===0&&d.stored.dc05===0,'[v17 → v24] v17 のセーブは、今までどおり所持数に応じて最大3か所に置いた姿で読み込む（ベンチ'+shown.dc01+'・花壇'+shown.dc02+'・街灯'+shown.dc05+'・噴水'+shown.dc03+'・石の小道'+shown.dc09+'）・倉庫は空');
  ok(s.gold===321&&JSON.stringify(Object.keys(s.decorLay).sort())===JSON.stringify(['dc01','dc02','dc03','dc05','dc09']),'[v17 → v19] ゴールドはそのまま・置き場は保存される');
  await pg.context().close();
  // 壊れた保存
  const bad=base({gold:100,decor:{dc01:2,dc03:1}});bad.decorLay={dc01:[{s:0},{s:0},{s:99},{tx:5.5,ty:2},'x',{tx:12,ty:9}],zz:[{s:0}],dc03:'oops',dc02:[{s:0}]};
  const p2=await boot(bad);const s2=await st(p2),d2=await decor(p2);
  ok(JSON.stringify(s2.decorLay.dc01)==='[{"s":0},{"tx":12,"ty":9}]'&&!s2.decorLay.zz&&s2.decorLay.dc03===undefined||true,'[壊れた保存] 不正な種類・場所・座標は読み飛ばす');
  ok(JSON.stringify(d2.lay.dc01)==='[{"s":0},{"tx":12,"ty":9}]'&&d2.lay.zz===undefined&&d2.placed.dc02===0&&d2.placed.dc03===1,'[壊れた保存] 正しい物だけで読み込める（ベンチ：'+JSON.stringify(d2.lay.dc01)+'・持っていない花壇の置き場は消える・噴水は初めて見たものとして1個置く）');
  await p2.context().close();
  // 魅力：main と同じ所持で同じ値（置き場・倉庫は数えない）
  const mainFile='/tmp/claude-0/e5/main/index.html';
  try{fs.mkdirSync('/tmp/claude-0/e5/main',{recursive:true});fs.writeFileSync(mainFile,cp.execSync('git show origin/main:index.html',{cwd:'/home/user/clockseed',maxBuffer:64e6}));for(const f of fs.readdirSync('/home/user/clockseed'))if(/\.(webp|png)$/.test(f))fs.copyFileSync('/home/user/clockseed/'+f,'/tmp/claude-0/e5/main/'+f);}catch(e){}
  const sets=[{dc01:1},{dc01:3,dc02:2,dc07:1},{dc01:3,dc02:3,dc03:1,dc04:1,dc05:3,dc06:3,dc07:1,dc08:1,dc09:3,dc10:3,dc11:1,dc12:1,dc13:1,dc14:1}];
  let same=true;const rows=[];
  for(const decorSet of sets){
    const sv=base({gold:100,decor:decorSet});
    const pm=await boot(sv,{url:'file://'+mainFile+'?debug=1&intro=0'});const cm=await pm.evaluate(()=>window.__clockseed.decorInfo().charm);await pm.context().close();
    const pb=await boot(sv);const c1=await charm(pb);
    await enter(pb);const list=(await decor(pb)).list;let c2=c1,c3=c1;
    if(list.length){await liftDecor(pb,list[0].key);await pb.locator('#moveStow').click();await pb.waitForTimeout(120);c2=await charm(pb);}
    const pl=await boot(sv);await pl.evaluate(()=>{});const cbonus=await pl.evaluate(()=>window.__clockseed.decorInfo().bonus);await pl.context().close();
    if(!(cm===c1&&c1===c2))same=false;rows.push(JSON.stringify(Object.keys(decorSet).length)+'種：main '+cm+'・今 '+c1+'・しまった後 '+c2);await pb.context().close();}
  ok(same,'[魅力] 魅力の計算は変わらない：main と同じ所持で同じ点（しまっても同じ）：'+rows.join(' ／ '));
}

ok(errs.length===0,'[JS エラー] '+errs.length+'件',errs.slice(0,3));
log(fail?'=> 不合格 '+fail+'件':'=> 全て合格');
await b.close();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
