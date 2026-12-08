// ドリルの段階再編（A〜F の6段階）の通しテスト
//  ① メニュー：A〜F の6ボタン（名前・1問の報酬）。タブレットは1段に6つ並ぶ・スマホ縦は3×2の大きなボタン（はみ出さない）
//  ② 報酬：F は 1問 +240秒・カケラ11（全問正解のセットで ×5）。ほかの段階は今までどおり
//  ③ 5問セット：全段階で、通常3＋復習1（間違えたタイプ）＋挑戦1（1つ上の段階の易しいタイプ。F は F の最も基本のタイプ）を本物の画面で解く
//  ④ セーブ：version 18 のタイプ別の成績を新しいIDへ付け替える（B6〜B8→C1〜C3、C→D、D→E、E→F。付け替え先のないものは捨てる）。version 19
//  ⑤ 見た目：メニュー（A〜F・タブレットとスマホ縦）と、新しいタイプの問題（B8 円の面積・C4 連立方程式・C7 展開と因数分解）
const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch();
const url='file:///home/user/clockseed/index.html?debug=1&intro=0';const O='/home/user/clockseed/screenshots/';
const log=(...a)=>console.log(...a);let fail=0;const ok=(c,msg,...x)=>{log((c?'合格 ':'不合格 ')+msg,...x);if(!c)fail++;};
const errs=[];
async function boot(w,h,save,{mobile=w<700,dsf=1}={}){
  const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:dsf,hasTouch:true,isMobile:mobile});
  if(save)await ctx.addInitScript(s=>{if(localStorage.getItem('__seeded')!=='1'){localStorage.clear();localStorage.setItem('clockseed.save',s);localStorage.setItem('__seeded','1');}},JSON.stringify(save));
  const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await pg.goto(url);await pg.waitForTimeout(700);return pg;}
const H=(pg,f,...a)=>pg.evaluate(([f,a])=>window.__clockseed[f](...a),[f,a]);
const st=pg=>pg.evaluate(()=>JSON.parse(localStorage.getItem('clockseed.save')));
const clone=x=>JSON.parse(JSON.stringify(x));
let pg0=await boot(1180,820,null);const FRESH=await st(pg0);const CONST=await H(pg0,'constants');
const DR=await pg0.evaluate(()=>({LEVELS:window.ClockseedDrill.LEVELS,CHALLENGE:window.ClockseedDrill.CHALLENGE,OLD_ID:window.ClockseedDrill.OLD_ID,names:Object.fromEntries(Object.entries(window.ClockseedDrill.TYPES).map(([k,v])=>[k,v.name]))}));
await pg0.context().close();
const today=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());};
function save(over={}){const s=clone(FRESH);s.tutorial.done=true;s.tutorial.step=10;s.townExp=2770;s.gold=5000;
  Object.assign(s.drill,{stock:0,shards:0,shardHalf:0,tickets:0,streak:0,day:today(),dayCount:0,stats:{}},over.drill||{});if(over.v)s.saveVersion=over.v;return s;}
const openMenu=async pg=>{const tp=await H(pg,'towerPos');await H(pg,'lookAt',tp.x,tp.y,1.2);const tc=await H(pg,'towerCenter');await pg.mouse.click(tc.x,tc.y);await pg.waitForTimeout(350);};
const LV='ABCDEF';
const LABEL={A:'算数（小3まで）',B:'算数（全学年）',C:'中学数学',D:'数学I・A',E:'数学II・B',F:'数学III・C'};

// ===== ① メニュー =====
log('--- メニュー ---');
{
  const pg=await boot(1180,820,save());await openMenu(pg);
  const btns=await pg.$$eval('.lvbtn',bs=>bs.map(b=>{const r=b.getBoundingClientRect();return {lv:b.dataset.lv,t:b.innerText.replace(/\s+/g,' '),x:r.left,y:r.top,w:r.width,h:r.height,dis:b.disabled};}));
  ok(btns.length===6&&btns.map(x=>x.lv).join('')===LV&&btns.every(x=>!x.dis),'[ボタン] A〜F の6つ（すべて押せる）：'+btns.map(x=>x.lv).join(''));
  ok(btns.every(x=>x.t.includes(LABEL[x.lv])),'[名前] '+btns.map(x=>x.lv+'「'+LABEL[x.lv]+'」').join('・'));
  ok(btns.every(x=>{const R=CONST.DRILL_REWARD[x.lv];return x.t.includes('+'+R.sec+'秒')&&x.t.includes('カケラ'+R.shards);})&&/240秒/.test(btns[5].t)&&/カケラ12/.test(btns[5].t),'[報酬の表示] F は「1問 +240秒・カケラ11」：'+btns[5].t);
  const box=await pg.evaluate(()=>{const r=document.querySelector('#drillPanel .box').getBoundingClientRect();return {l:r.left,r:r.right};});
  ok(btns.every(x=>Math.abs(x.y-btns[1].y)<8&&x.x>=box.l&&x.x+x.w<=box.r+0.5)&&btns.every((x,i)=>i===0||x.x>btns[i-1].x+btns[i-1].w-0.5),'[タブレット] 6つが1段に並び、パネルからはみ出さない（重ならない）');
  ok(JSON.stringify(CONST.DRILL_REWARD)===JSON.stringify({A:{sec:90,shards:4},B:{sec:120,shards:5},C:{sec:150,shards:6},D:{sec:180,shards:8},E:{sec:210,shards:10},F:{sec:240,shards:12}}),'[報酬] A〜E は今までどおり・F を追加（240秒・カケラ11）');
  // 段階ごとのタイプ一覧（成績の表）
  let allNames=true;for(const L of LV){await pg.locator('.lvbtn[data-lv="'+L+'"]').click();await pg.waitForTimeout(120);const t=await pg.locator('.tstats').innerText();if(!DR.LEVELS[L].types.every(id=>t.includes(DR.names[id])))allNames=false;}
  ok(allNames,'[成績の表] 各段階を選ぶと、その段階の8タイプの成績が並ぶ');
  await pg.locator('.lvbtn[data-lv="A"]').click();await pg.waitForTimeout(150);
  await pg.screenshot({path:O+'180_drill_menu_tablet.png'});
  await pg.context().close();
  for(const [w,h] of [[390,844],[360,740]]){
    const pp=await boot(w,h,save(),{dsf:w===390?2:1});await openMenu(pp);
    const m=await pp.$$eval('.lvbtn',bs=>bs.map(b=>{const r=b.getBoundingClientRect(),cs=getComputedStyle(b.querySelector('b'));return {lv:b.dataset.lv,x:r.left,y:r.top,w:r.width,h:r.height,fs:parseFloat(cs.fontSize),vis:r.width>0};}));
    const W=await pp.evaluate(()=>({W:innerWidth,sw:document.documentElement.scrollWidth}));
    const rows=[...new Set(m.map(x=>Math.round(x.y)))];
    ok(m.length===6&&rows.length===2&&m.every(x=>x.vis&&x.w>=80&&x.h>=80&&x.fs>=40&&x.x>=0&&x.x+x.w<=W.W)&&W.sw<=W.W,'[スマホ縦 '+w+'×'+h+'] A〜F の大きなボタンが3つずつ2段（はみ出さない・横スクロールなし）',JSON.stringify(m.map(x=>[x.lv,Math.round(x.w),Math.round(x.h)])));
    if(w===390)await pp.screenshot({path:O+'180_drill_menu_phone.png'});
    // スマホ：F をタップすると、そのまま5問セット
    await pp.locator('.lvbtn[data-lv="F"]').tap();await pp.waitForTimeout(300);const inf=await H(pp,'drillSetInfo');
    ok(inf&&inf.level==='F'&&inf.set.length===5,'[スマホ縦 '+w+'] F をタップすると、そのまま F の5問セットが始まる');
    await pp.context().close();
  }
}

// ===== ② F の報酬・③ 5問セット =====
log('--- 報酬と5問セット ---');
async function playSet(pg,level){
  await pg.locator('.lvbtn[data-lv="'+level+'"]').click();await pg.waitForTimeout(150);await pg.locator('#drillStartBtn').click();await pg.waitForTimeout(200);
  const info=await H(pg,'drillSetInfo');
  for(let i=0;i<5;i++){await pg.waitForSelector('.choice:not([disabled])',{timeout:6000});const k=await H(pg,'drillAnswerIndex');await pg.locator('.choice').nth(k).click();await pg.waitForTimeout(1150);}
  await pg.waitForSelector('.dres',{timeout:6000});return info;}
{
  for(const L of LV){
    const miss=Object.fromEntries(DR.LEVELS[L].types.slice(0,2).map((id,i)=>[id,{ok:0,n:2+i}]));   // 2番目のタイプが最多ミス
    const pg=await boot(1180,820,save({drill:{stats:miss}}));await openMenu(pg);
    const s0=(await st(pg)).drill;const info=await playSet(pg,L);const s1=(await st(pg)).drill;const R=CONST.DRILL_REWARD[L];
    const ty=info.set.map(p=>p.type),roles=info.set.map(p=>p.role),types=DR.LEVELS[L].types;
    const upL=L==='F'?'F':LV[LV.indexOf(L)+1];
    const setOk=ty.length===5&&new Set(ty).size===5&&roles.slice(0,3).every(r=>r==='normal')&&ty.slice(0,3).every(t=>types.includes(t))&&roles[3]==='review'&&ty[3]===types[1]&&roles[4]==='challenge'&&DR.CHALLENGE[L].includes(ty[4])&&ty[4][0]===upL;
    ok(setOk,'[5問セット '+L+'] 通常3（'+ty.slice(0,3).join('・')+'）＋復習1（最多ミスの '+ty[3]+'）＋挑戦1（'+ty[4]+'：'+(L==='F'?'F の基本':upL+' の易しいタイプ')+'）');
    ok(s1.stock-s0.stock===5*R.sec&&s1.shards-s0.shards===5*R.shards,'[報酬 '+L+'] 全問正解で 時短ストック +'+(s1.stock-s0.stock)+'秒（'+R.sec+'×5）・カケラ +'+(s1.shards-s0.shards)+'（'+R.shards+'×5）');
    if(L==='F')ok(s1.stock-s0.stock===1200&&s1.shards-s0.shards===60,'[報酬 F] 検算：240秒×5＝1,200秒（20分）・カケラ12×5＝60（Ver. 1.52）');
    await pg.context().close();
  }
  // F の挑戦は F の最も基本のタイプ（F6）。F6 を復習に出すときは F4
  const pg=await boot(1180,820,save({drill:{stats:{F6:{ok:0,n:5}}}}));await openMenu(pg);const info=await playSet(pg,'F');
  ok(info.set[3].type==='F6'&&info.set[3].role==='review'&&info.set[4].type==='F4'&&info.set[4].role==='challenge','[5問セット F] F6 を復習に出すときの挑戦は F4');
  await pg.context().close();
}

// ===== ④ セーブ =====
log('--- セーブ ---');
{
  const old={A3:{ok:4,n:5},B2:{ok:1,n:2},B6:{ok:3,n:7},B7:{ok:2,n:2},B8:{ok:0,n:5},C1:{ok:5,n:6},C8:{ok:1,n:1},D4:{ok:2,n:3},E6:{ok:0,n:3},E8:{ok:7,n:9},S4:{ok:3,n:3},S5:{ok:1,n:2},S1:{ok:1,n:1},Z9:{ok:1,n:1},F1:{ok:9,n:9}};
  const v18=save({v:18,drill:{stats:old,stock:500,shards:40}});
  const pg=await boot(1180,820,v18);const s=await st(pg),bk=await pg.evaluate(()=>localStorage.getItem('clockseed.save.v18.backup'));
  const want={A3:{ok:4,n:5},B2:{ok:1,n:2},C1:{ok:3,n:7},C2:{ok:2,n:2},C3:{ok:0,n:5},D1:{ok:5,n:6},D8:{ok:1,n:1},E4:{ok:2,n:3},F6:{ok:0,n:3},F8:{ok:7,n:9},S1:{ok:1,n:1},S4:{ok:3,n:3},S5:{ok:1,n:2}};
  const got=s.drill.stats,sortJ=o=>JSON.stringify(Object.keys(o).sort().map(k=>[k,o[k]]));
  ok(s.saveVersion===26&&!!bk&&JSON.parse(bk).saveVersion===18,'[v18 → v24] saveVersion 18 → 24・元のセーブを退避');
  ok(sortJ(got)===sortJ(want),'[付け替え] 旧 B6〜B8 → C1〜C3、旧 C → D、旧 D → E、旧 E → F（特殊ドリル S… は今までどおりそのまま。付け替え先のない Z9・旧 F1 は捨てる）：'+Object.keys(got).sort().join(' '));
  ok(s.drill.stock===500&&s.drill.shards===40,'[v18 → v19] 時短ストック・カケラはそのまま');
  await openMenu(pg);await pg.locator('.lvbtn[data-lv="C"]').click();await pg.waitForTimeout(150);
  const t=(await pg.locator('.tstats').innerText()).replace(/\s+/g,' ');
  ok(t.includes('正負の数 3 / 7')&&t.includes('一次式の計算 2 / 2')&&t.includes('一次方程式 0 / 5'),'[成績の表] C（中学数学）に、旧 B の「正負の数」などの成績が出る：'+t.slice(0,80));
  // 復習：付け替えた成績で、C の5問セットの復習は C3（一次方程式・5問ミス）
  await pg.locator('#drillStartBtn').click();await pg.waitForTimeout(200);const inf=await H(pg,'drillSetInfo');
  ok(inf.set[3].role==='review'&&inf.set[3].type==='C3','[復習] 付け替えた成績から、C の復習は最多ミスの C3（一次方程式）');
  await pg.context().close();
  // version 19 のセーブはそのまま（付け替えない）
  const v19=save({drill:{stats:{C1:{ok:1,n:2},F8:{ok:2,n:2},B6:{ok:3,n:3}}}});const p2=await boot(1180,820,v19);const s2=await st(p2);
  ok(JSON.stringify(s2.drill.stats)===JSON.stringify({C1:{ok:1,n:2},F8:{ok:2,n:2},B6:{ok:3,n:3}}),'[v19] 新しいIDのセーブは、そのまま読み込む（付け替えない）');await p2.context().close();
}

// ===== ⑤ 新しいタイプの問題（スクリーンショット） =====
log('--- 新しいタイプ ---');
{
  const pg=await boot(1180,820,save(),{dsf:2});await openMenu(pg);
  for(const [id,seed,name] of [['B8',3,'181_drill_new_B8_circle'],['C4',5,'182_drill_new_C4_simultaneous'],['C7',8,'183_drill_new_C7_factor']]){
    const q=await H(pg,'drillShow',id,seed);await pg.waitForTimeout(250);
    const shown=(await pg.locator('.dq-head').innerText()).replace(/\s+/g,' ');
    ok(shown.includes(DR.names[id])&&(await pg.locator('.choice').count())===4,'['+id+'] '+DR.names[id]+'：「'+q.prompt+'」'+q.labels.join('／'));
    await pg.locator('#drillPanel .box').screenshot({path:O+name+'.png'});}
  await pg.context().close();
}

ok(errs.length===0,'[JS エラー] '+errs.length+'件',errs.slice(0,3));
log(fail?'=> 不合格 '+fail+'件':'=> 全て合格');
await b.close();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
