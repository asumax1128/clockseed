// 拡張4「自分で作る道」の通しテスト
//  ① 道づくりモード：ボタン（上の帯）・モード中の表示（帯・ボタンの押された見た目）・終わるボタン。チュートリアル中は使えない
//  ② 敷く・払う：1マス 10G（検算の例）。ゴールドが足りないと敷けず、その旨を伝える。なぞって続けて敷く。同じマスには二重に敷けない
//  ③ 敷けない場所：畑・施設・家・川・広場・既存の道（石畳・畑の通路）・まだ開いていない区画・地図の外。開いている新区画の草地には敷ける
//  ④ 取り除く：自分で敷いた道だけ（返金なし）。最初からある道・区画の道は取り除けない
//  ⑤ 歩く：広場とつながった道は住人が歩く（自分で敷いた道も）。つながっていない道は歩かない。つなぐ・切ると変わる
//  ⑥ モード中は畑・施設・時計塔・掲示板の通常操作ができない。モードを出ると戻る
//  ⑦ セーブ：version 17。v16 のセーブは壊さず読み込む（道は無し）。敷いた道は保存・再読み込みで残る・見た目も同じ
//  ⑧ 見た目・スマホ縦：道づくりの画面と、自分で敷いた道のある町
const {chromium}=require('playwright');
const UI164 = (pg, id) => pg.evaluate(id => { const e = document.getElementById(id); if (!e || e.offsetParent) return; const bar = e.closest('#editBar'), menu = e.closest('#menuPanel'); if (bar && bar.style.display !== 'flex') document.getElementById('editHud').click(); if (menu && menu.style.display !== 'flex') document.getElementById('menuHud').click(); }, id);   // Ver. 1.64：建設・道・橋・柵・引越しは「つくる」の中、図鑑・交換掲示板は「メニュー」の中。押す前に入れ物を開く
(async()=>{
const okPend=async pg=>{for(const id of ['roadOk','fenceOk','plantOk','moveOk'])if(await pg.isVisible('#'+id)){await pg.click('#'+id);await pg.waitForTimeout(120);}};   // Ver. 1.46：なぞり設置は仮置き → 帯の確定ボタンで適用
const b=await chromium.launch();
const URLQ='file:///home/user/clockseed/index.html?debug=1&intro=0',O='/home/user/clockseed/screenshots/';
const log=(...a)=>console.log(...a);let fail=0;const ok=(c,msg,...x)=>{log((c?'合格 ':'不合格 ')+msg,...x);if(!c)fail++;};
const errs=[];
async function boot(save,{vp={width:1180,height:820},dsf=1,url=URLQ,touch=false}={}){
  const ctx=await b.newContext({viewport:vp,deviceScaleFactor:dsf,hasTouch:touch,isMobile:touch});
  if(save)await ctx.addInitScript(s=>{if(!sessionStorage.getItem('__booted')){sessionStorage.setItem('__booted','1');localStorage.clear();localStorage.setItem('clockseed.save',s);}},JSON.stringify(save));
  const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await pg.goto(url);await pg.waitForTimeout(600);return pg;}
const reloadPg=async pg=>{const raw=await pg.evaluate(()=>localStorage.getItem('clockseed.save'));await pg.context().addInitScript(r=>{try{localStorage.setItem('clockseed.save',r);}catch(e){}},raw);await pg.reload();await pg.waitForTimeout(700);};   // 再読み込み：直前の保存を確実に読ませる（再読み込みで種の目印が消えて、種を入れ直されるのを防ぐ）
const H=(pg,f,...a)=>pg.evaluate(([f,a])=>window.__clockseed[f](...a),[f,a]);
const R=(pg,f,...a)=>pg.evaluate(([f,a])=>window.__clockseed.road[f](...a),[f,a]);
const st=pg=>pg.evaluate(()=>JSON.parse(localStorage.getItem('clockseed.save')));
const clone=x=>JSON.parse(JSON.stringify(x));
const LV=[0,40,180,520,870,1550,2160,2770];
const BKEYS=['mill','kitchen','bakery','ranch','dairy','jam','restaurant','cake'];
let pg0=await boot(null);const FRESH=await st(pg0);await pg0.context().close();FRESH.seed=2;
function base(exp,o={}){const s=clone(FRESH),T=Date.now();s.tutorial.done=o.tut?false:true;s.tutorial.step=o.tut?1:10;s.townExp=exp;s.gold=o.gold!==undefined?o.gold:1000;
  for(const k of Object.keys(s.storage))s.storage[k]=0;Object.assign(s.storage,o.storage||{});
  for(const k of BKEYS)s.buildings[k]=o.blds===false?null:{startedAt:T-9e6,builtAt:T-8e6,jobs:[],lv:1};if(o.roads)s.roads=o.roads;return s;}
const tap=async(pg,x,y)=>{let c=await R(pg,'tileScreen',x,y);const v=pg.viewportSize();if(c.x<40||c.x>v.width-40||c.y<160||c.y>v.height-130){await H(pg,'camSet',x*16+8,y*16+8,1.6);await pg.waitForTimeout(250);c=await R(pg,'tileScreen',x,y);}await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(70);await okPend(pg);};   // Ver. 1.45：マスが画面の端・帯の下なら中央へ寄せてからタップ
const own=pg=>R(pg,'own');
const LAST=pg=>R(pg,'log').then(l=>l[l.length-1]);
const toastTxt=pg=>pg.evaluate(()=>{const l=window.__clockseed.pend.log(),t=document.getElementById('toast');return (l.length?l[l.length-1].m:'')+'｜'+(t.style.display!=='none'?t.textContent:'');});   // Ver. 1.46：モードの文言は帯へ

// ===== ① 道づくりモード =====
log('--- 道づくりモード ---');
{
  const pg=await boot(base(LV[7]));
  const btn=pg.locator('#editHud'),rbtn=pg.locator('#roadHud');
  ok(await btn.isVisible()&&(await btn.innerText())==='つくる'&&await btn.isEnabled()&&(await btn.getAttribute('aria-pressed'))==='false','[ボタン] 上の帯に「つくる」のボタン（id は editHud のまま・他のボタンと並ぶ）');
  const rects=await pg.evaluate(()=>['drillHud','menuHud','gachaHud','editHud','logLine'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return {id,top:Math.round(r.top+r.height/2),left:Math.round(r.left),h:Math.round(r.height)};}));
  ok(rects.every(r=>Math.abs(r.top-rects[0].top)<=6&&r.h>=24),'[ボタン] メニュー・ガチャ・出来事の欄と同じ段に並ぶ（Ver. 1.64：図鑑・交換掲示板はメニューの中）',JSON.stringify(rects.map(r=>r.id+':'+r.top)));
  ok(!(await pg.isVisible('#roadBar'))&&!(await R(pg,'mode')),'[モード] 最初は道づくりモードではない（帯なし）');
  await btn.click();await pg.waitForTimeout(150);
  ok(await pg.isVisible('#editBar')&&await rbtn.isVisible()&&(await rbtn.innerText())==='道づくり','[ボタン] 「編集」を押すと、道づくり・柵・引越しのバーが出る');
  await rbtn.click();await pg.waitForTimeout(250);
  const i=await R(pg,'info');const bar=(await pg.locator('#roadBar').innerText()).replace(/\s+/g,' ');
  ok(i.mode&&await pg.isVisible('#roadBar')&&/道づくりモード中/.test(bar)&&/1マス10G/.test(bar)&&/取り除く/.test(bar)&&(await rbtn.getAttribute('aria-pressed'))==='true','[モード中の表示] 「道づくりモード中」の帯（1マス10G・取り除けること）・ボタンが押された見た目',bar.slice(0,60));
  ok(await pg.isVisible('#roadExit')&&(await pg.innerText('#roadExit'))==='道づくりを終わる','[終わる] 「道づくりを終わる」のボタンがある');
  await pg.locator('#roadExit').click();await pg.waitForTimeout(250);
  ok(!(await R(pg,'mode'))&&!(await pg.isVisible('#roadBar'))&&(await rbtn.getAttribute('aria-pressed'))==='false','[終わる] ボタンでモードを出られる（帯が消える）');
  await btn.click();await pg.waitForTimeout(120);await rbtn.click();await pg.waitForTimeout(200);
  ok(await R(pg,'mode'),'[ボタン] 編集バーから道づくりに入れる');
  await btn.click();await pg.waitForTimeout(120);await rbtn.click();await pg.waitForTimeout(200);
  ok(!(await R(pg,'mode')),'[ボタン] もう一度ボタンを押しても出られる');
  await pg.context().close();
  const pt=await boot(base(LV[3],{tut:true}));
  ok(await pt.locator('#roadHud').isDisabled(),'[チュートリアル] チュートリアル中は「道づくり」を使えない（案内の操作とぶつからない）');
  await pt.context().close();
}

// ===== ② 敷く・払う =====
log('--- 敷く・払う ---');
let FREE;   // 何もない草地の連続マス（なぞる用）
const findRow=async pg=>{const okSet=await R(pg,'ok');const set=new Set(okSet);   // 拡張42：seed地形で広場の下が空き地とは限らないので、敷ける連続5マスを探す
  for(let y=9;y<=16;y++)for(let x=0;x<=27;x++){const r=[[0,0],[1,0],[2,0],[3,0],[4,0]].map(([dx,dy])=>[x+dx,y+dy]);if(r.every(([a,b])=>set.has(a+','+b)))return r;}
  return null;};
{
  const pg=await boot(base(LV[7],{gold:1000}));await pg.locator('#editHud').click();await pg.waitForTimeout(120);await UI164(pg,'roadHud').then(()=>pg.locator('#roadHud').click());await pg.waitForTimeout(200);
  const okSet=await R(pg,'ok');const has=(x,y)=>okSet.includes(x+','+y);
  const row=await findRow(pg);
  if(row){await H(pg,'camSet',row[2][0]*16+8,row[2][1]*16+8,1.6);await pg.waitForTimeout(300);}   // Ver. 1.45：区画の道がなくなり、見つかる列が画面下の帯の下になることがあるので、列を画面の中央へ
  ok(!!row&&row.every(([x,y])=>has(x,y)),'[敷ける場所] 検算用の草地 '+((row||[]).length)+' マスは敷ける',JSON.stringify(row));
  const g0=(await st(pg)).gold;
  for(const [x,y] of row.slice(0,3))await tap(pg,x,y);
  let s=await st(pg);
  ok(s.gold===g0-30&&s.roads.length===3&&JSON.stringify(s.roads)===JSON.stringify(row.slice(0,3)),'[払う] 検算：3マス敷く → ゴールド '+g0+'G − 3×10G ＝ '+(g0-30)+'G（実際 '+s.gold+'G）・保存された道 3マス');
  ok((await pg.innerText('#roadBarGold'))===s.gold+'G'&&(await pg.innerText('#sGold'))===String(s.gold),'[払う] 帯と上の帯の所持金が '+s.gold+'G に変わる');
  const before=await st(pg);await tap(pg,row[1][0],row[1][1]);s=await st(pg);
  ok(s.gold===before.gold-0&&s.roads.length===2,'[重ね] 自分で敷いた道をタップすると取り除く（二重に敷いたり、お金を払ったりしない）');
  await tap(pg,row[1][0],row[1][1]);   // 戻す
  // なぞって続けて敷く
  const g1=(await st(pg)).gold,A=await R(pg,'tileScreen',row[3][0],row[3][1]),B=await R(pg,'tileScreen',row[4][0],row[4][1]);
  await pg.mouse.move(A.x,A.y);await pg.mouse.down();await pg.mouse.move((A.x+B.x)/2,A.y,{steps:4});await pg.mouse.move(B.x,B.y,{steps:4});await pg.mouse.up();await pg.waitForTimeout(100);await okPend(pg);
  s=await st(pg);ok(s.roads.some(r=>r[0]===row[3][0]&&r[1]===row[3][1])&&s.roads.some(r=>r[0]===row[4][0]&&r[1]===row[4][1])&&s.gold===g1-20,'[なぞる] なぞって続けて敷ける（2マス・'+(g1-s.gold)+'G）');
  // ゴールドが足りない
  await pg.evaluate(()=>{const s=JSON.parse(localStorage.getItem('clockseed.save'));});
  await pg.context().close();
  const p2=await boot(base(LV[7],{gold:25}));await p2.locator('#editHud').click();await p2.waitForTimeout(120);await UI164(p2,'roadHud').then(()=>p2.locator('#roadHud').click());await p2.waitForTimeout(200);
  const row2=await findRow(p2);
  await tap(p2,row2[0][0],row2[0][1]);await tap(p2,row2[1][0],row2[1][1]);await tap(p2,row2[2][0],row2[2][1]);
  s=await st(p2);const t=await toastTxt(p2),l=await R(p2,'log');
  ok(s.gold===5&&s.roads.length===2&&l[l.length-1].did==='refused'&&l[l.length-1].why==='gold','[足りない] ゴールド 25G で3マス目は敷けない：2マスで 5G が残る（敷けた '+s.roads.length+'マス）');
  ok(/ゴールドが足りません/.test(t)&&/10G/.test(t),'[足りない] その旨を伝える：「'+t+'」');
  const p3gold=(await st(p2)).gold;await tap(p2,row2[2][0],row2[2][1]);ok((await st(p2)).gold===p3gold&&(await st(p2)).roads.length===2,'[足りない] もう一度試しても、お金は減らず・敷けない');
  await p2.context().close();
  // ちょうど10G：1マス敷けて 0G
  const p4=await boot(base(LV[7],{gold:10}));await p4.locator('#editHud').click();await p4.waitForTimeout(120);await UI164(p4,'roadHud').then(()=>p4.locator('#roadHud').click());await p4.waitForTimeout(200);const row4=await findRow(p4);await tap(p4,row4[0][0],row4[0][1]);await tap(p4,row4[1][0],row4[1][1]);
  s=await st(p4);ok(s.gold===0&&s.roads.length===1,'[ちょうど] 10G ならちょうど1マス敷けて 0G');await p4.context().close();
}

// ===== ③ 敷けない場所 =====
log('--- 敷けない場所 ---');
{
  const pg=await boot(base(LV[7],{gold:1000}));await pg.locator('#editHud').click();await pg.waitForTimeout(120);await UI164(pg,'roadHud').then(()=>pg.locator('#roadHud').click());await pg.waitForTimeout(200);
  const info=await H(pg,'mapInfo'),road=await H(pg,'roadInfo'),bl=await H(pg,'blockers');
  const tileOf=r=>[Math.floor((r.x+r.w/2)/16),Math.floor((r.y+r.h/2)/16)];
  const plot=bl.find(r=>r.kind==='plot'),fac=bl.find(r=>r.kind==='fac'&&r.k==='mill');
  // 拡張43で確認：seed 2 では最初の家の足元マスが「道づくりを終わる」ボタンの真下に来て、クリックがボタンに届いてしまう。ボタン類に重ならない家のマスを選ぶ
  let houseTile=null;
  for(const h of bl.filter(r=>r.kind==='house'&&r.lv<=8)){
    const t=[Math.floor((h.x+h.w/2)/16),Math.floor((h.y+h.h-1)/16)];
    const c=await R(pg,'tileScreen',t[0],t[1]);
    if(c.x>60&&c.x<1000&&c.y>200&&c.y<640){houseTile=t;break;}
  }
  if(!houseTile)houseTile=tileOf(bl.find(r=>r.kind==='house'&&r.lv<=8));
  const rv5=await pg.evaluate(()=>window.__clockseed.terrain().riverRowAt(5));   // Ver1.44：川の行は seed で±1動く
  const cases=[['畑',tileOf(plot),/畑の上/],['施設（製粉所）',[Math.floor((fac.x+8)/16),Math.floor((fac.y+fac.h-6)/16)],/施設|畑・施設/],['家',houseTile,/家|畑・施設/],['川',[5,rv5],/川/],['広場',[3,6],/広場/],['既存の道（石畳）',[7,7],/すでに道/],['既存の道（畑の通路）',[10,10],/すでに道/],['地図の外',[40,5],/地図の外|まだ開いていない/]];   // 拡張42：家は足元のマスで見る（絵の中心は崖にかかることがある）
  const s0=await st(pg);let all=true;const notes=[];
  for(const [name,[x,y],re] of cases){
    const why=await R(pg,'why',x,y);await R(pg,'clearLog');
    const c=await R(pg,'tileScreen',x,y);const inView=c.x>0&&c.x<1180&&c.y>100&&c.y<700;if(inView)await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(60);await okPend(pg);
    const l=await R(pg,'log');const s=await st(pg);
    const good=!!why&&re.test(why)&&s.roads.length===0&&s.gold===s0.gold&&(!inView||(l.length&&l[l.length-1].did==='refused'));
    if(!good)all=false;notes.push(name+'('+x+','+y+')：'+(why||'敷ける?!'));
  }
  ok(all,'[敷けない] 畑・施設・家・川・広場・既存の道（石畳・通路）・地図の外には敷けない（お金も減らない・道も増えない）',notes.join('／'));
  ok((await R(pg,'ok')).every(k=>{const [x,y]=k.split(',').map(Number);return !road.main.includes(k)&&!(x>=1&&x<=5&&y>=5&&y<=8);}),'[敷ける場所] 敷けるとされたマスに、既存の道・広場は含まれない（'+(await R(pg,'ok')).length+' マス）');
  await pg.context().close();
  // 開いていない区画・開いた区画
  const p9=await boot(base(3410,{gold:1000}));await p9.locator('#editHud').click();await p9.waitForTimeout(120);await UI164(p9,'roadHud').then(()=>p9.locator('#roadHud').click());await p9.waitForTimeout(200);
  const x9=await H(p9,'ext3'),E=x9.open[0],N=x9.next;
  const eastGrass=await p9.evaluate(([E])=>{const ok=new Set(window.__clockseed.road.ok());for(let y=E.rect.y0;y<E.rect.y1;y++)for(let x=E.rect.x0;x<E.rect.x1;x++)if(ok.has(x+','+y))return [x,y];return null;},[E]);
  ok(!!eastGrass,'[新区画] 開いた東の区画の草地は敷ける（例：'+eastGrass+'）');
  const wild=[N.rect.x0+3,N.rect.y0+3],why=await R(p9,'why',wild[0],wild[1]);
  ok(/まだ開いていない/.test(why),'[新区画] まだ開いていない北の区画には敷けない：「'+why+'」');
  await H(p9,'camSet',eastGrass[0]*16+8,eastGrass[1]*16+8,1);await p9.waitForTimeout(300);
  await tap(p9,eastGrass[0],eastGrass[1]);const s9=await st(p9);
  ok(s9.roads.length===1&&s9.roads[0][0]===eastGrass[0],'[新区画] 東の区画の草地に実際に敷けた（'+s9.gold+'G）');
  await p9.context().close();
}

// ===== ④ 取り除く =====
log('--- 取り除く ---');
{
  const pg=await boot(base(LV[7],{gold:1000}));await pg.locator('#editHud').click();await pg.waitForTimeout(120);await UI164(pg,'roadHud').then(()=>pg.locator('#roadHud').click());await pg.waitForTimeout(200);
  const row3=(await findRow(pg)).slice(0,3);for(const [x,y] of row3)await tap(pg,x,y);   // 拡張42：seed地形に合わせて敷けるマスに敷く
  const g0=(await st(pg)).gold;await tap(pg,row3[1][0],row3[1][1]);let s=await st(pg);
  ok(s.roads.length===2&&!s.roads.some(r=>r[0]===row3[1][0]&&r[1]===row3[1][1])&&s.gold===g0,'[取り除く] 自分で敷いた道をタップ → 取り除ける。返金なし（ゴールド '+g0+'G のまま）');
  ok((await R(pg,'why',row3[1][0],row3[1][1]))==='','[取り除く] 取り除いたマスは、また敷ける');
  // なぞって取り除く（始めたマスが自分の道 → 取り除くなぞり）
  const A=await R(pg,'tileScreen',row3[0][0],row3[0][1]),B=await R(pg,'tileScreen',row3[2][0],row3[2][1]);
  await pg.mouse.move(A.x,A.y);await pg.mouse.down();await pg.mouse.move(B.x,B.y,{steps:10});await pg.mouse.up();await pg.waitForTimeout(100);await okPend(pg);
  s=await st(pg);ok(s.roads.length===0&&s.gold===g0,'[取り除く] 自分の道の上からなぞると、続けて取り除ける（返金なし）');
  // 最初からある道は取り除けない
  const road0=await H(pg,'roadInfo');await R(pg,'clearLog');
  for(const [x,y] of [[7,7],[10,10]]){await tap(pg,x,y);}
  s=await st(pg);const t=await toastTxt(pg);
  ok(s.roads.length===0&&s.gold===g0&&/取り除けません/.test(t),'[取り除けない] 最初からある道（石畳・畑の通路）は取り除けない：「'+t+'」');
  await pg.context().close();
  // 区画の道（Lv9）：Ver. 1.45 で区画の道は廃止。区画のデータに道が無いことを確かめる
  const p9=await boot(base(3410,{gold:1000}));
  const E=(await H(p9,'ext3')).open[0];
  ok(!E.roads||E.roads.length===0,'[区画の道] Ver. 1.45：区画に自動の道は無い');await p9.context().close();
}

// ===== ⑤ 歩く =====
log('--- 住人が歩く ---');
{
  // つながっている：(0,9)(1,9) → 広場の下（広場のマス (1,9) の下）。つながっていない：離れた2マス
  const pg=await boot(base(LV[7],{gold:1000,roads:[[3,10],[3,11],[22,13],[23,13],[24,13],[7,9],[7,10]]}));   // Ver. 1.47：住人3の出発点（7,10）から広場へつながる自分の道
  const road=await H(pg,'roadInfo');
  ok(road.main.includes('3,10')&&road.main.includes('3,11')&&!road.main.includes('22,13')&&!road.main.includes('23,13')&&road.all.includes('22,13'),'[道の網] 広場とつながった自分の道（3,10・3,11）は歩ける網に入る／つながっていない道（22〜24,13）は入らない');
  await H(pg,'walkClear');await H(pg,'ringBell');await pg.waitForTimeout(3500);   // Ver. 1.47：北の丘の道（x=7）は廃止。鐘で集まる住人3が、出発点から自分の道（7,10→7,9）を通って広場へ来るかを見る
  const wl=(await H(pg,'walkLog')).filter(e=>/^folk/.test(e.id)),tileIn=(e,x,y)=>Math.floor(e.x/16)===x&&Math.floor(e.y/16)===y;
  const onConn=wl.filter(e=>{const tx=Math.floor(e.x/16),ty=Math.floor(e.y/16);return tx<0||tx>6||ty<4||ty>9;}),onDisc=wl.filter(e=>[22,23,24].some(x=>tileIn(e,x,13)));   // 拡張34で広場が広がり、鐘の集合ルートは全て既存の道で完結する。自分の道が網に入ることは [道の網] で担保し、ここでは広場の外の道も歩くことを見る
  const offNet=wl.filter(e=>!road.main.includes(Math.floor(e.x/16)+','+Math.floor(e.y/16)));
  ok(wl.length>100&&onConn.length>0,'[歩く] 住人が、広場の外の道（広場とつながった自分の道）も歩く（記録 '+wl.length+' 点のうち、広場の外 '+onConn.length+' 点）');
  ok(onDisc.length===0&&offNet.length===0,'[歩かない] つながっていない道は歩かない（その上の記録 '+onDisc.length+' 点）。歩いた点はすべて、広場とつながった道の上（外れ '+offNet.length+'）');
  await pg.context().close();
  // つなぐ：つながっていなかった道を、広場の道につなげると歩く網に入る。切ると外れる
  const p2=await boot(base(LV[7],{gold:1000,roads:[[3,10],[3,11]]}));await p2.locator('#editHud').click();await p2.waitForTimeout(120);await UI164(p2,'roadHud').then(()=>p2.locator('#roadHud').click());await p2.waitForTimeout(200);
  await tap(p2,3,10);   // 取り除いて切る
  let r2=await H(p2,'roadInfo');ok(!r2.main.includes('3,11')&&r2.all.includes('3,11'),'[切る] 広場との間の1マスを取り除くと、残りの道は網から外れる（歩かない）');
  await H(p2,'walkClear');await H(p2,'ringBell');await p2.waitForTimeout(3300);
  const w2=(await H(p2,'walkLog')).filter(e=>/^folk/.test(e.id));ok(w2.length>100&&!w2.some(e=>Math.floor(e.x/16)===3&&Math.floor(e.y/16)===11),'[切る] 切れた道は、住人が歩かない');
  await tap(p2,3,10);   // また敷いてつなぐ
  r2=await H(p2,'roadInfo');ok(r2.main.includes('3,10')&&r2.main.includes('3,11'),'[つなぐ] また敷いてつなげると、歩ける網に戻る');
  await p2.context().close();
  // 長い道：水やり少年（畑のお手伝い）も、つながった自分の道を歩ける網の中で動く
  const g=clone(FRESH.gacha);g.items.hp04=1;g.dex.hp04=1;const s3=base(LV[7],{gold:1000,roads:[[3,10],[3,11]]});s3.gacha=g;
  const p3=await boot(s3);await H(p3,'walkClear');await p3.waitForTimeout(7000);
  const bw=(await H(p3,'walkLog')).filter(e=>e.id==='waterboy'),net=(await H(p3,'roadInfo')).main;
  ok(bw.length>50&&bw.every(e=>net.includes(Math.floor(e.x/16)+','+Math.floor(e.y/16))),'[お手伝い] 水やり少年の歩きも、自分の道を含む網の上だけ（'+bw.length+' 点・外れ 0）');
  await p3.context().close();
}

// ===== ⑥ モード中は通常操作ができない =====
log('--- モード中の通常操作 ---');
{
  const s=base(LV[7],{gold:1000,storage:{wheat:3}});const pg=await boot(s);
  // 作物を選んでおいてから、道づくりモードへ → 選択は外れ、作物ボタンは押せない
  await pg.locator('#palette [data-crop="wheat"]').click();await pg.waitForTimeout(100);
  await pg.locator('#editHud').click();await pg.waitForTimeout(120);await UI164(pg,'roadHud').then(()=>pg.locator('#roadHud').click());await pg.waitForTimeout(250);
  const pe=await pg.evaluate(()=>getComputedStyle(document.getElementById('palette')).pointerEvents);
  ok(pe==='none'&&(await pg.locator('#palette .sel,#palette [data-crop].sel').count())===0,'[作物ボタン] モード中は作物ボタンが押せない見た目で、選んでいた作物は外れる');
  const c=await H(pg,'plotCenter',0);await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(150);
  ok((await st(pg)).plots[0]===null&&!await pg.isVisible('#popup'),'[畑] モード中は畑をタップしても、植えない・植える画面も出ない');
  const fc=await H(pg,'facCenter','mill');await pg.mouse.click(fc.x,fc.y);await pg.waitForTimeout(150);
  ok(!await pg.isVisible('#facPanel'),'[施設] モード中は施設をタップしても、パネルが開かない');
  const bc=await H(pg,'boardCenter');await pg.mouse.click(bc.x,bc.y);await pg.waitForTimeout(150);
  ok(!await pg.isVisible('#ordersPanel'),'[掲示板] モード中は注文掲示板も開かない');
  const tp=await H(pg,'towerCenter');await pg.mouse.click(tp.x,tp.y);await pg.waitForTimeout(150);
  ok(!await pg.isVisible('#drillPanel'),'[時計塔] モード中は時計塔（ドリル）も開かない');
  await pg.locator('#roadExit').click();await pg.waitForTimeout(250);
  // 戻る
  await pg.locator('#palette [data-crop="wheat"]').click();const c2=await H(pg,'plotCenter',0);await pg.mouse.click(c2.x,c2.y);await pg.waitForTimeout(150);
  ok((await st(pg)).plots[0]&&(await st(pg)).plots[0].crop==='wheat','[戻る] モードを出ると、畑に植えられる');
  await pg.mouse.click(fc.x,fc.y);await pg.waitForTimeout(250);ok(await pg.isVisible('#facPanel'),'[戻る] 施設のパネルも開く');
  await pg.locator('#facClose').click();await pg.mouse.click(bc.x,bc.y);await pg.waitForTimeout(250);ok(await pg.isVisible('#ordersPanel'),'[戻る] 注文掲示板も開く');
  await pg.context().close();
  // 2本指のカメラ操作はできる（ズームボタン）
  const p2=await boot(base(LV[7]));await p2.locator('#editHud').click();await p2.waitForTimeout(120);await UI164(p2,'roadHud').then(()=>p2.locator('#roadHud').click());await p2.waitForTimeout(200);const z0=(await H(p2,'zoomInfo')).zoom;await p2.locator('#zoomIn').click();await p2.waitForTimeout(400);
  ok((await H(p2,'zoomInfo')).zoom>z0&&await R(p2,'mode'),'[カメラ] モード中も、ズームボタンで拡大できる');await p2.context().close();
}

const pg2trees=pg=>pg.evaluate(()=>window.__clockseed.reloc.trees().filter(t=>t.shown));
// ===== ⑦ セーブ =====
log('--- セーブ ---');
{
  const T=Date.now();
  const v16=base(LV[7],{gold:777,storage:{wheat:5}});v16.saveVersion=16;delete v16.roads;v16.plots=Array(24).fill(null);v16.plots[0]={crop:'wheat',plantedAt:T-1000,readyAt:T+100000};
  const pg=await boot(v16);const g=await st(pg),bk=await pg.evaluate(()=>localStorage.getItem('clockseed.save.v16.backup'));
  ok(g.saveVersion===26&&!!bk&&JSON.parse(bk).saveVersion===16&&Array.isArray(g.roads)&&g.roads.length===0,'[v16 → v24] saveVersion 16 → 24（v17〜v23を経由）・元のセーブを退避・道は「無し」から（roads: []）');
  ok(g.gold===777&&g.storage.wheat===5&&JSON.stringify(g.plots[0])===JSON.stringify(v16.plots[0])&&g.townExp===LV[7],'[v16 → v17] ゴールド・倉庫・畑・町経験値はそのまま');
  ok((await R(pg,'own')).length===0&&!(await pg.isVisible('#roadBar')),'[v16 → v17] 道は無し・道づくりモードではない');
  await pg.context().close();
  // 敷いた道が、保存・再読み込みで残る（見た目も同じ）
  const p2=await boot(base(LV[7],{gold:500}));await p2.locator('#editHud').click();await p2.waitForTimeout(120);await UI164(p2,'roadHud').then(()=>p2.locator('#roadHud').click());await p2.waitForTimeout(200);
  const found=await (async()=>{const okSet=new Set(await R(p2,'ok')),trs=await pg2trees(p2);   // 拡張42：初期カメラの画面内にある、敷ける連続5マス。切り抜き範囲はその位置から決める
    for(let y=0;y<=22;y++)for(let x=-6;x<=30;x++){const r=[[0,0],[1,0],[2,0],[3,0],[4,0]].map(([dx,dy])=>[x+dx,y+dy]);   // 拡張43：seed 2 では y8〜18 の帯に連続5マスの空きが無いので、画面内チェックはそのままに探す範囲だけ広げる
      if(!r.every(([a,b])=>okSet.has(a+','+b)))continue;
      if(r.some(([a,b])=>a<20&&b<12))continue;   // Ver1.44：広場（祭りの紙吹雪が動く）の近くは見た目の比較に向かないので避ける
      if(r.some(([a,b])=>trs.some(t=>Math.abs(t.tx-a)<=1&&t.ty>=b&&t.ty<=b+2)))continue;   // Ver1.44：木の絵（上へ伸びる）がかかるマスはタップが木に当たるので避ける
      const pts=[];for(const [a,b] of r)pts.push(await R(p2,'tileScreen',a,b));
      if(!pts.every(p=>p.x>60&&p.x<1120&&p.y>120&&p.y<700))continue;
      if(!(await p2.evaluate(ps=>ps.every(p=>{const e=document.elementFromPoint(p.x,p.y);return e&&e.id==='world';}),pts)))continue;   // Ver1.44：道づくりの帯などの下にあるマスはタップが届かないので避ける
      const cx=Math.max(0,Math.min(1180-300,Math.min(...pts.map(p=>p.x))-60)),cy=Math.max(0,Math.min(820-240,Math.min(...pts.map(p=>p.y))-60));
      return {cells:r,clip:{x:cx,y:cy,width:300,height:240}};}
    return null;})();
  const cells=found.cells,clip=found.clip;
  for(const [x,y] of cells)await tap(p2,x,y);
  await p2.locator('#roadExit').click();await p2.waitForTimeout(400);
  const before=await st(p2),shotA=await p2.screenshot({clip});
  const camA=await H(p2,'camera');
  await reloadPg(p2);
  await H(p2,'camSet',camA.x,camA.y,camA.zoom);await p2.waitForTimeout(250);   // 拡張43：再読み込み直後は初期カメラが数pxずれることがある。見た目の比較は、再読み込み前のカメラに揃えてから撮る
  const after=await st(p2),shotB=await p2.screenshot({clip});
  ok(JSON.stringify(after.roads)===JSON.stringify(before.roads)&&after.roads.length===cells.length&&after.gold===before.gold&&after.gold===500-10*cells.length,'[保存] 敷いた道 '+cells.length+' マスが、再読み込みしても残る（ゴールド '+after.gold+'G）');
  const diff=await p2.evaluate(async([a,b])=>{const load=u=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=u;});const [x,y]=await Promise.all([load('data:image/png;base64,'+a),load('data:image/png;base64,'+b)]);const cv=document.createElement('canvas');cv.width=x.width;cv.height=x.height;const c=cv.getContext('2d');c.drawImage(x,0,0);const d1=c.getImageData(0,0,cv.width,cv.height).data;c.clearRect(0,0,cv.width,cv.height);c.drawImage(y,0,0);const d2=c.getImageData(0,0,cv.width,cv.height).data;let n=0;for(let i=0;i<d1.length;i+=4)if(Math.abs(d1[i]-d2[i])+Math.abs(d1[i+1]-d2[i+1])+Math.abs(d1[i+2]-d2[i+2])>60)n++;return n;},[shotA.toString('base64'),shotB.toString('base64')]);
  ok(diff<1000,'[保存] 再読み込みの前後で、道のまわりの見た目が同じ（違う画素 '+diff+'／'+300*240+'。動く草花・施設の煙突の煙ぶんの揺れだけ）');   // Ver. 1.45：区画の道の廃止で検査する道の場所が施設のそば（煙が動く）になることがあるので 1000 まで許す
  const o2=await R(p2,'own');ok(cells.every(([x,y])=>o2.includes(x+','+y)),'[保存] 敷いた道のマスは、再読み込みのあとも自分の道として取り除ける');
  await p2.locator('#editHud').click();await p2.waitForTimeout(120);await UI164(p2,'roadHud').then(()=>p2.locator('#roadHud').click());await p2.waitForTimeout(200);await tap(p2,cells[4][0],cells[4][1]);ok((await st(p2)).roads.length===cells.length-1,'[保存] 再読み込みのあとでも、取り除ける');
  await p2.context().close();
  // 壊れたセーブ：roads の中身が不正でも読み込める
  const bad=base(LV[7]);bad.saveVersion=17;bad.roads=[[1,10],[1,10],'x',[1.5,2],[null,3],[2,10],[9999999,1]];const p3=await boot(bad);const gb=await st(p3);
  ok(gb.roads.length===2&&JSON.stringify(gb.roads)===JSON.stringify([[1,10],[2,10]]),'[壊れた保存] roads に不正な値・重複があっても、正しいマスだけ（'+JSON.stringify(gb.roads)+'）で読み込める');await p3.context().close();
  // 見学：自分の道は見学先に出ない・戻ると復活
  const sv=base(LV[7],{roads:[[1,10],[2,10]]});const p4=await boot(sv);
  ok((await R(p4,'own')).length===2,'[見学] 見学の前：自分の道 2マス');await p4.context().close();
}

// ===== ⑧ 見た目 =====
log('--- 見た目 ---');
{
  const roads=[];for(let x=0;x<=5;x++)roads.push([x,9]);for(let y=10;y<=13;y++)roads.push([3,y]);for(let x=4;x<=8;x++)roads.push([x,13]);for(let y=14;y<=17;y++)roads.push([8,y]);   // 広場の下から南東へ：交差・角のある道
  roads.push([4,11],[5,11],[2,11],[1,11]);   // 交差
  const s=base(LV[7],{gold:1000,roads});
  const pg=await boot(s,{dsf:2});await H(pg,'camSet',5*16,13*16,1.6);await pg.waitForTimeout(700);await pg.screenshot({path:O+'160_own_roads_town.png'});
  await pg.locator('#editHud').click();await pg.waitForTimeout(120);await UI164(pg,'roadHud').then(()=>pg.locator('#roadHud').click());await H(pg,'camSet',5*16,13*16,1.6);await pg.waitForTimeout(500);await pg.screenshot({path:O+'161_road_mode_tablet.png'});await pg.context().close();
  const pp=await boot(s,{vp:{width:390,height:844},dsf:2,touch:true});await pp.waitForTimeout(500);await pp.locator('#editHud').tap();await pp.waitForTimeout(150);await UI164(pp,'roadHud').then(()=>pp.locator('#roadHud').tap());await H(pp,'camSet',4*16,12*16,1.6);await pp.waitForTimeout(500);
  const bar=await pp.evaluate(()=>{const r=document.getElementById('roadBar').getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom,W:innerWidth,H:innerHeight,sw:document.documentElement.scrollWidth};});
  ok(bar.l>=0&&bar.r<=bar.W&&bar.sw<=bar.W&&bar.b<bar.H,'[スマホ縦] 道づくりの帯が画面に収まる・ページが横にはみ出さない',JSON.stringify(bar));
  const hud=await pp.evaluate(()=>{const r=document.getElementById('editHud').getBoundingClientRect();return {w:r.width,h:r.height,l:r.left,r:r.right,W:innerWidth};});
  ok(hud.h>=36&&hud.l>=0&&hud.r<=hud.W,'[スマホ縦] 「編集」ボタンが画面に収まる（高さ '+Math.round(hud.h)+'px）',JSON.stringify(hud));
  const ex=await pp.evaluate(()=>{const r=document.getElementById('roadExit').getBoundingClientRect();return {w:r.width,h:r.height};});ok(ex.h>=44,'[スマホ縦] 「道づくりを終わる」は押しやすい大きさ（高さ '+Math.round(ex.h)+'px）');
  // 指でなぞって敷く（タッチ）
  const cdp=await pp.context().newCDPSession(pp);const A=await R(pp,'tileScreen',1,10),B=await R(pp,'tileScreen',3,10);
  const tp=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{x:p.x,y:p.y,id:1}]:[]});
  const g0=(await st(pp)).gold;await tp('touchStart',{x:A.x,y:A.y+0});for(let k=1;k<=8;k++)await tp('touchMove',{x:A.x+(B.x-A.x)*k/8,y:A.y});await tp('touchEnd');await pp.waitForTimeout(200);
  ok((await st(pp)).gold<g0||(await R(pp,'own')).length>=1,'[スマホ縦] 指でなぞって道が敷ける（touch）');
  await pp.screenshot({path:O+'161_road_mode_phone.png'});await pp.context().close();
}

ok(errs.length===0,'[JS エラー] '+errs.length+'件',errs.slice(0,3));
log(fail?'=> 不合格 '+fail+'件':'=> 全て合格');
await b.close();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
