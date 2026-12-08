// 拡張32「畑は合計48＋施設用地」の通しテスト
//  ① 畑の上限：Lv9=28 … Lv15=48（区画ごと [4,4,4,2,4,2,4]）。Lv16でも増えない
//  ②③④ 施設用地は Ver1.44 で廃止：どのレベルでも0枚・パネル要素なし・元の用地マスで用地の理由が出ない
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
const NEED=[0,40,180,520,870,1550,2160,2770,3410,4100,4540,4910,5250,5630,6060,7470,7950,11420];   // Ver. 1.52
const need=lv=>{while(NEED.length<lv)NEED.push(Math.round(NEED[NEED.length-1]*(11490/8720)/10)*10);return NEED[lv-1];};
function base(exp,o={}){const s=clone(FRESH);s.tutorial.done=true;s.tutorial.step=10;s.townExp=exp;s.gold=o.gold||1000;
  
  for(const k of Object.keys(s.storage))s.storage[k]=0;Object.assign(s.storage,o.storage||{});return s;}

// ===== ① 畑の上限と ② 施設用地の数・位置 =====
log('--- 畑48と施設用地 ---');
{
  const pg=await boot(base(need(15)));
  const x=await H(pg,'ext3');
  ok(x.plots===48,'[畑] Lv15 の上限は48（基礎24＋区画24）：'+x.plots);
  ok(JSON.stringify(x.open.map(D=>D.plots.length))==='[4,4,4,2,4,2,4]','[畑] 区画ごと：'+x.open.map(D=>D.plots.length).join('・'));
  const lots=await H(pg,'lotInfo');
  ok(lots.length===0,'[施設用地] Ver1.44 で廃止：Lv15 でも0枚');
  await pg.context().close();
  const p9=await boot(base(need(9)));
  ok((await H(p9,'plotCap'))===28,'[畑] Lv9 の上限は28');
  ok((await H(p9,'lotInfo')).length===0,'[施設用地] Lv9 でも0枚（廃止）');
  await p9.context().close();
  const p8=await boot(base(need(8)));
  ok((await H(p8,'plotCap'))===24&&(await H(p8,'lotInfo')).length===0,'[施設用地] Lv8 では畑24・施設用地はまだ無い');
  await p8.context().close();
  const p16=await boot(base(need(16)));
  ok((await H(p16,'plotCap'))===48,'[畑] Lv16 でも上限は48のまま');
  await p16.context().close();
}

// ===== ③④ 施設用地の廃止（パネル・道/柵の禁止が無い） =====
log('--- 施設用地の廃止 ---');
{
  const pg=await boot(base(need(15)));
  ok(await pg.locator('#lotPanel').count()===0,'[廃止] 施設用地パネルの要素が無い');
  const lotTiles=[[33,9],[34,10],[30,-11],[-11,1],[40,0],[-33,5]];
  const whys=await pg.evaluate(ts=>ts.map(([x,y])=>window.__clockseed.reloc.fenceWhy(x,y)),lotTiles);
  ok(whys.every(w=>w!=='施設用地には置けません'),'[廃止] 元の用地マスで「施設用地には置けません」が出ない：'+whys.map(w=>w||'可').join('／'));
  const tiles=await pg.evaluate(()=>{const x=window.__clockseed.ext3(),m=window.__clockseed.mtn();let n=0;for(const D of x.open){const R=D.rect;for(let y=R.y0;y<R.y1;y++)for(let xx=R.x0;xx<R.x1;xx++)if(m.tile(xx,y)===13)n++;}return n;});
  ok(tiles===0,'[廃止] 地面に用地タイル（LOT）が無い：'+tiles);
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
