// 拡張32「畑は合計48＋施設用地」の通しテスト
//  ① 畑の上限：Lv9=28 … Lv15=48（区画ごと [4,4,4,2,4,2,4]）。Lv16でも増えない
//  ② 施設用地：Lv8では0枚、Lv9で東の2枚、Lv15で全11枚（位置も照合）
//  ③ 施設用地をタップするとパネルが出る（名前・説明・閉じる）
//  ④ 施設用地には道も柵も置けない（road.ok に無い・fenceWhy が「施設用地には置けません」）
//  ⑤ 移行：48番以降に作ってあった畑は100Gずつ返金して取り除かれる（読み直しても二重に返らない）
//  ⑥ JS エラー 0
const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch();
const URL='file:///home/user/clockseed/index.html?debug=1&intro=0';
const log=(...a)=>console.log(...a);let fail=0;const ok=(c,msg,...x)=>{log((c?'合格 ':'不合格 ')+msg,...x);if(!c)fail++;};
const errs=[];
async function boot(save,{vp={width:1180,height:820},dsf=1}={}){
  const ctx=await b.newContext({viewport:vp,deviceScaleFactor:dsf});
  if(save)await ctx.addInitScript(s=>{if(!sessionStorage.getItem('__booted')){sessionStorage.setItem('__booted','1');localStorage.clear();localStorage.setItem('clockseed.save',s);}},JSON.stringify(save));
  const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await pg.goto(URL);await pg.waitForTimeout(600);return pg;}
const H=(pg,f,...a)=>pg.evaluate(([f,a])=>window.__clockseed[f](...a),[f,a]);
const st=pg=>pg.evaluate(()=>JSON.parse(localStorage.getItem('clockseed.save')));
const clone=x=>JSON.parse(JSON.stringify(x));
let pg0=await boot(null);const FRESH=await st(pg0);await pg0.context().close();
const NEED=[0,30,120,300,600,1100,1800,2800,4000,5600,7600,10200];
const need=lv=>{while(NEED.length<lv)NEED.push(Math.round(NEED[NEED.length-1]*1.35/100)*100);return NEED[lv-1];};
function base(exp,o={}){const s=clone(FRESH);s.tutorial.done=true;s.tutorial.step=10;s.townExp=exp;s.gold=o.gold||1000;s.terrainV=1;   // 拡張44：新しい町（terrainV=2）は西の奥2が岩山で用地が埋まる。区画の元の配置（用地11枚）を確かめるため、岩山のない町（terrainV=1）で見る
  
  for(const k of Object.keys(s.storage))s.storage[k]=0;Object.assign(s.storage,o.storage||{});return s;}

// ===== ① 畑の上限と ② 施設用地の数・位置 =====
log('--- 畑48と施設用地 ---');
{
  const pg=await boot(base(need(15)));
  const x=await H(pg,'ext3');
  ok(x.plots===48,'[畑] Lv15 の上限は48（基礎24＋区画24）：'+x.plots);
  ok(JSON.stringify(x.open.map(D=>D.plots.length))==='[4,4,4,2,4,2,4]','[畑] 区画ごと：'+x.open.map(D=>D.plots.length).join('・'));
  const lots=await H(pg,'lotInfo');
  const want=[[0,33,9],[0,33,13],[1,30,-11],[2,-11,1],[2,-11,5],[3,37,0],[4,-22,1],[4,-22,5],[5,40,0],[6,-33,1],[6,-33,5]];
  ok(lots.length===11&&want.every((w,i)=>lots[i]&&lots[i].d===w[0]&&lots[i].x===w[1]&&lots[i].y===w[2]),'[施設用地] Lv15 で11枚・位置も一致：'+lots.map(L=>L.x+','+L.y).join(' '));
  ok(lots[0].name==='東の施設用地1'&&lots[10].name==='西の奥2の施設用地2','[施設用地] 名前：'+lots[0].name+'／'+lots[10].name);
  await pg.context().close();
  const p9=await boot(base(need(9)));
  ok((await H(p9,'plotCap'))===28,'[畑] Lv9 の上限は28');
  const l9=await H(p9,'lotInfo');
  ok(l9.length===2&&l9.every(L=>L.d===0),'[施設用地] Lv9 では東の2枚だけ');
  await p9.context().close();
  const p8=await boot(base(need(8)));
  ok((await H(p8,'plotCap'))===24&&(await H(p8,'lotInfo')).length===0,'[施設用地] Lv8 では畑24・施設用地はまだ無い');
  await p8.context().close();
  const p16=await boot(base(need(16)));
  ok((await H(p16,'plotCap'))===48,'[畑] Lv16 でも上限は48のまま');
  await p16.context().close();
}

// ===== ③ タップでパネル =====
log('--- 施設用地のパネル ---');
{
  const pg=await boot(base(need(9)));
  const c=await H(pg,'lotCenter',0);
  await H(pg,'camSet',33*16+16,9*16+16,1);await pg.waitForTimeout(200);
  const c2=await H(pg,'lotCenter',0);
  await pg.mouse.click(c2.x,c2.y);await pg.waitForTimeout(250);
  ok(await pg.isVisible('#lotPanel'),'[パネル] 施設用地をタップするとパネルが出る');
  const title=await pg.innerText('#lotTitle'),body=await pg.innerText('#lotBody');
  ok(title==='東の施設用地1'&&/施設用地/.test(body),'[パネル] 「'+title+'」：'+body.slice(0,30)+'…');
  await pg.locator('#lotClose').click();await pg.waitForTimeout(150);
  ok(!(await pg.isVisible('#lotPanel')),'[パネル] ×で閉じる');
  await pg.context().close();
}

// ===== ④ 道・柵の禁止 =====
log('--- 道・柵は置けない ---');
{
  const pg=await boot(base(need(15)));
  const lotTiles=[[33,9],[34,10],[30,-11],[-11,1],[40,0],[-33,5]];
  const onRoad=await pg.evaluate(ts=>{const s=new Set(window.__clockseed.road.ok());return ts.filter(([x,y])=>s.has(x+','+y));},lotTiles);
  ok(onRoad.length===0,'[道] 施設用地のマスは road.ok に無い（'+lotTiles.length+'マス確認）');
  const why=await pg.evaluate(()=>window.__clockseed.reloc.fenceWhy(33,9));
  ok(why==='施設用地には置けません','[柵] fenceWhy：'+why);
  await pg.context().close();
}

// ===== ⑤ 移行（返金） =====
log('--- 移行 ---');
{
  const T=Date.now(),s=base(need(15),{gold:1000});
  s.plotBuilt=Array(104).fill(false);for(let i=0;i<56;i++)s.plotBuilt[i]=true;   // 48〜55 は拡張32で無くなる畑（8つ）
  s.plots=Array(104).fill(null);s.plots[0]={crop:'wheat',plantedAt:T-1000,readyAt:T+100000};
  s.plots[60]={crop:'wheat',plantedAt:T-1000,readyAt:T+100000};                  // 作物が植わっていた畑も返金（+1つ）
  const pg=await boot(s);let g=await st(pg);
  ok(g.gold===1000+9*100,'[移行] 無くなる畑9つ × 100G が返る：'+g.gold+'G');
  ok((await H(pg,'plotCap'))===48&&g.plots.length===48&&g.plots[0]&&g.plots[0].crop==='wheat','[移行] 畑は48まで・残る畑の中身はそのまま');
  ok(g.plotBuilt.slice(0,48).every(v=>v===true),'[移行] 残る48区画は作ってあるまま');
  await pg.reload();await pg.waitForTimeout(600);g=await st(pg);
  ok(g.gold===1900,'[移行] 読み直しても二重に返らない：'+g.gold+'G');
  await pg.context().close();
}

ok(errs.length===0,'[JS] エラー 0',errs.slice(0,3).join(' | '));
log(fail===0?'全て合格':'不合格 '+fail+' 件');
await b.close();process.exit(fail?1:0);
})();
