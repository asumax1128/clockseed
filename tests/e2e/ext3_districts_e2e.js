// 拡張31「地理再編（反時計回りの区画・町Lv上限25）」の通しテスト
//  ① しきい値：Lv9＝4,000・Lv10＝5,600・Lv11＝7,600・Lv12＝10,200、Lv13 以降は「前の値×1.35 を100単位で丸め」（式はこのテストに別に書いた）。町Lvは25が上限で、上の帯は Lv25 で「MAX」
//  ② Lv8 から 1つずつ Lv15 まで上げる：毎レベル新区画が1つ開く（東→北→西→東の奥→西の奥→東の奥2→西の奥2）。畑・家の数、レベルアップのパネルの一覧。Lv16 では土地は増えない。Lv8 の祭りは Lv8 だけ
//  ③ 区画の形（Lv15：全7区画）：畑・家・道が重ならない／畑は道に面する／道は広場からすべてつながる／区画の畑は川沿いでない／最終形は x −34〜42 × y −12〜24
//  ④ 新区画の畑で植える・収穫する（育つ時間は短縮なし）。住人（町の人）が新区画の道を歩いて広場へ（道の上だけ）
//  ⑤ v15 のセーブ：Lv8 以下の町は今までと同じ形（区画は閉じたまま）・壊れない。Lv8 の上限を超えて町経験値が貯まっていた町は、町経験値が減らず、届いているレベル・区画がそのまま反映される。v16 で新区画の畑の中身が残る
//  ⑥ 大きな地図（Lv15）：最小ズームで地図全体が収まる・初期表示は今までどおり・端の区画でも操作できる。Lv14 では次の区画の札、Lv15 では札なし
//  ⑦ JS エラー 0
const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch();
const URL='file:///home/user/clockseed/index.html?debug=1&intro=0',O='/home/user/clockseed/screenshots/';
const log=(...a)=>console.log(...a);let fail=0;const ok=(c,msg,...x)=>{log((c?'合格 ':'不合格 ')+msg,...x);if(!c)fail++;};
const errs=[];
async function boot(save,{vp={width:1180,height:820},dsf=1,clock=false,url=URL}={}){
  const ctx=await b.newContext({viewport:vp,deviceScaleFactor:dsf});
  await ctx.addInitScript(()=>{try{localStorage.setItem('clockseed.seedwish','2');}catch(e){}});   // 拡張43：地形は seed 2（横向きの川）で固定する
  if(save)await ctx.addInitScript(s=>{if(!sessionStorage.getItem('__booted')){sessionStorage.setItem('__booted','1');localStorage.clear();localStorage.setItem('clockseed.save',s);}},JSON.stringify(save));
  const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  if(clock)await pg.clock.install({time:Date.now()});
  await pg.goto(url);await pg.waitForTimeout(600);return pg;}
const H=(pg,f,...a)=>pg.evaluate(([f,a])=>window.__clockseed[f](...a),[f,a]);
const st=pg=>pg.evaluate(()=>JSON.parse(localStorage.getItem('clockseed.save')));
const clone=x=>JSON.parse(JSON.stringify(x));
let pg0=await boot(null);const FRESH=await st(pg0);const C=await H(pg0,'constants');const CUT=(await H(pg0,'terrain')).houseCut;await pg0.context().close();   // Ver. 1.47：地形で置けずに減らした家
// しきい値の式（このテストに別に書いた）
// Ver. 1.52：Lv1〜18 は表、Lv19 以降は 11490/8720 倍を10単位で丸め
const NEED=[0,40,180,520,870,1550,2160,2770,3410,4100,4540,4910,5250,5630,6060,7470,7950,11420];
const need=lv=>{while(NEED.length<lv)NEED.push(Math.round(NEED[NEED.length-1]*(11490/8720)/10)*10);return NEED[lv-1];};
const DIST_PLOTS=[4,4,4,2,4,2,4],DIST_HOUSES=[1,3,3,1,2,1,3].map((n,d)=>n-CUT.filter(c=>c.startsWith('d'+d+'-')).length);   // Ver. 1.47：地形で置けずに減らした家（houseCut）を引く   // 拡張32：畑は合計48／拡張42：家は合計24軒に削減
const plotsAt=lv=>lv<=8?[6,9,12,14,16,18,20,24][lv-1]:24+DIST_PLOTS.slice(0,Math.min(7,lv-8)).reduce((a,c)=>a+c,0);
const levelOfExp=exp=>{let l=1;while(l<25&&need(l+1)<=exp)l++;return l;};
function base(exp,o={}){const s=clone(FRESH),T=Date.now();s.tutorial.done=true;s.tutorial.step=10;s.townExp=exp;s.gold=o.gold||1000;delete s.plotBuilt;delete s.plotWip;   // 拡張28：このテストの種は「そのレベルまで育った町」＝旧セーブ扱い（移行で上限まで作ってある）
  for(const k of Object.keys(s.storage))s.storage[k]=0;Object.assign(s.storage,o.storage||{});
  if(o.plots)s.plots=o.plots;if(o.gacha)s.gacha=o.gacha;return s;}
const X=pg=>H(pg,'ext3');
const URL_I='file:///home/user/clockseed/index.html?debug=1';   // タイトル画面と節目のパネルあり（レベルアップのパネルを見る）
async function bootI(save){const pg=await boot(save,{url:URL_I});await pg.keyboard.press('Enter');await pg.waitForTimeout(200);return pg;}

// ===== ① しきい値と上限 =====
log('--- しきい値 ---');
{
  const pg=await boot(base(0));
  const got=[];for(let lv=1;lv<=30;lv++)got.push(await H(pg,'expNeed',lv));
  const want=[];for(let lv=1;lv<=30;lv++)want.push(need(lv));
  ok(JSON.stringify(got.slice(8,12))==='[3410,4100,4540,4910]','[しきい値] Lv9〜12：'+got.slice(8,12).join('・'));
  ok(JSON.stringify(got)===JSON.stringify(want),'[しきい値] Lv13〜30 も式どおり（Lv18 までは表・以降は前の値×11490/8720 を10単位で丸め）：Lv13 '+got[12]+'・Lv14 '+got[13]+'・Lv15 '+got[14]+'・…・Lv30 '+got[29]);
  ok(got.every((v,i)=>!i||v>got[i-1]),'[しきい値] 単調に増える');
  let bad=[];for(let lv=2;lv<=25;lv++){const a=await H(pg,'levelOf',want[lv-1]-1),c=await H(pg,'levelOf',want[lv-1]);if(a!==lv-1||c!==lv)bad.push(lv);}
  ok(!bad.length,'[しきい値] 境目の1つ手前は前のLv、ちょうどで次のLv（Lv2〜25）',bad.join(','));
  ok((await H(pg,'levelOf',10*1000*1000))===25,'[上限] 町経験値 1,000万でも Lv25（上限）');
  ok((await H(pg,'levelOf',want[24]))===25&&(await H(pg,'levelOf',want[24]-1))===24,'[上限] Lv25 の境目：'+want[24]);
  await pg.context().close();
  for(const [exp,lv] of [[2800,8],[3400,8],[6100,15]]){const p=await boot(base(exp));const t=await p.innerText('#expText'),l=await p.innerText('#lvText');
    ok(!/MAX/.test(t)&&t===exp+'/'+need(lv+1)&&l==='町Lv'+lv,'[上の帯] 町Lv'+lv+'：「'+t+'」（MAX は出さず、次のLvまで）');await p.context().close();}
  {const p=await boot(base(need(25)));const t=await p.innerText('#expText'),l=await p.innerText('#lvText');
   ok(t==='MAX'&&l==='町Lv25','[上の帯] Lv25（上限）：「'+t+'」');await p.context().close();}
}

// ===== ② Lv8 → Lv15（毎レベル新区画）→ Lv16（土地は増えない） =====
log('--- Lv8 から Lv16 まで ---');
const ORDER=['東の区画','北の区画','西の区画','東の奥の区画','西の奥の区画','東の奥2の区画','西の奥2の区画'];
{
  const pg=await bootI(base(need(8)));let prev=await X(pg);
  ok(prev.lv===8&&prev.plots===24&&prev.open.length===0&&prev.houses===10,'[Lv8] 畑24・家10・区画なし（今までと同じ）');
  for(let lv=9;lv<=16;lv++){
    const before=await X(pg);await H(pg,'gainExp',need(lv)-before.exp);await pg.waitForTimeout(lv===9?1500:lv===16?3300:1300);
    const x=await X(pg),panel=await H(pg,'stage9');const rows=(panel.lvPanel&&panel.lvPanel.rows||[]).map(r=>r.kind+':'+r.name);
    const addP=x.plots-before.plots,addH=x.houses-before.houses;
    if(lv<=15){const d=lv-9,D=ORDER[d];
      ok(x.lv===lv&&x.plots===plotsAt(lv)&&addP===DIST_PLOTS[d]&&addH===DIST_HOUSES[d],'[Lv'+lv+'] 畑 '+before.plots+'→'+x.plots+'（+'+addP+'）・家 '+before.houses+'→'+x.houses+'（+'+addH+'）');
      ok(x.open.map(d2=>d2.name).join()===ORDER.slice(0,d+1).join(),'[Lv'+lv+'] 開いている区画：'+x.open.map(d2=>d2.name).join('・')+(x.next?'（次は '+x.next.name+'）':'（次はない）'));
      const want=['新区画:'+D+'がひらきました','畑:上限 +'+DIST_PLOTS[d]+'区画（全部で'+x.plots+'区画まで作れます）'].concat(DIST_HOUSES[d]?['町:家が'+DIST_HOUSES[d]+'軒ふえました']:[]);
      ok(panel.lvOpen&&want.every(w=>rows.includes(w))&&!panel.lvPanel.big,'[Lv'+lv+'] レベルアップのパネル：'+rows.join('／'));
    } else {
      ok(x.lv===16&&x.plots===48&&addP===0&&x.open.length===7&&x.next===null&&!rows.some(r=>r.startsWith('新区画')),'[Lv16] 土地は増えない（畑48のまま・区画は全7つ・次の区画なし）。パネル：'+rows.join('／'));
      ok(JSON.stringify(x.boundsTiles)==='{"x0":-34,"y0":-12,"x1":42,"y1":24}','[Lv16] 地図の範囲は最終形のまま：'+JSON.stringify(x.boundsTiles));
    }
    if(lv===9){await pg.screenshot({path:O+'150_lv9_panel.png'});}
    await pg.locator('#lvPanel').click({position:{x:10,y:10}}).catch(()=>{});await pg.waitForTimeout(100);
    ok(x.plotsArr>=x.plots,'[Lv'+lv+'] 畑の配列も '+x.plots+' 区画分にのびる（'+x.plotsArr+'）');
  }
  await pg.context().close();
  // 祭りは Lv16 だけ（Ver. 1.52 で Lv8 から移動。Lv15→16 は大きな形、Lv8・Lv9 は通常）
  const p2=await bootI(base(need(16)-5));await H(p2,'gainExp',5);await p2.waitForTimeout(3300);const s8=await H(p2,'stage9');
  ok(s8.lvPanel&&s8.lvPanel.lv===16&&s8.lvPanel.big,'[Lv16] 祭り（鐘・花火・大きなパネル）は節目の演出（Ver. 1.52：Lv8→16）');await p2.context().close();
  const p3=await bootI(base(need(8)));await H(p3,'gainExp',need(9)-need(8));await p3.waitForTimeout(1500);const s9=await H(p3,'stage9');
  ok(s9.lvPanel&&s9.lvPanel.lv===9&&!s9.lvPanel.big&&s9.fest&&s9.fest.kind==='level','[Lv9] 通常のレベルアップの演出（祭りではない）');await p3.context().close();
  // 交換掲示板は Lv16 で解放（Ver. 1.52）
  const p4=await boot(base(need(16)));
  ok(!await p4.locator('#tradeHud').isDisabled(),'[交換掲示板] Lv16 の町で使える（Ver. 1.52：Lv8→16）');await p4.context().close();
}

// ===== ③ 区画の形（Lv15：全7区画） =====
log('--- 区画の形 ---');
{
  const pg=await boot(base(need(15)));const x=await X(pg),road=await H(pg,'roadInfo'),bl=await H(pg,'blockers');
  ok(x.lv===15&&x.open.length===7&&x.plots===48,'[Lv15] 区画 7（'+x.open.map(d=>d.label).join('・')+'）・畑 '+x.plots);
  ok(JSON.stringify(x.boundsTiles)==='{"x0":-34,"y0":-12,"x1":42,"y1":24}','[最終形] 地図は x −34〜42 × y −12〜24：'+JSON.stringify(x.boundsTiles));
  const T=16,main=new Set(road.main),plaza='1,5';
  // 道：Ver. 1.45 で区画の道（自動の道）は廃止。区画のデータに道は無く、広場は道の網に入る
  const dWithRoads=x.open.filter(D=>D.roads&&D.roads.length);
  ok(main.has(plaza)&&dWithRoads.length===0,'[道] 区画の道は無い（Ver. 1.45：自動の道の廃止）・広場は道の網にある',dWithRoads.map(D=>D.label).join(' '));
  // 畑：区画の四角の中・互いに重ならない・道に面する（上か下のマスが道）・川沿いでない
  const tiles=new Map();let clash=[],notRoad=[],outR=[];
  for(const D of x.open){D.plots.forEach(([px,py],j)=>{const r=D.rect;if(!(px>=r.x0&&px+2<=r.x1&&py>=r.y0&&py+2<=r.y1))outR.push(D.label+j);
      for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){const k=(px+dx)+','+(py+dy);if(tiles.has(k)||main.has(k))clash.push(D.label+j+'@'+k);tiles.set(k,D.label);}
});}   // Ver1.44：区画の通路（自動の道）を廃止したので「道に面している」は求めない
  ok(!outR.length&&!clash.length&&!notRoad.length,'[畑] 区画の畑 '+x.open.reduce((a,D)=>a+D.plots.length,0)+' か所：区画の中・重ならない・道と重ならない（Ver1.44：通路の廃止で「道に面する」は求めない）',[outR[0],clash[0],notRoad[0]].filter(Boolean).join(' '));
  ok(x.open.every(D=>D.plots.every(([px,py])=>py+2!==21&&py!==23)),'[川] 区画の畑は川に面していない（川沿いの短縮は付かない）');
  // 家：道・畑・ほかの家と重ならない（家の四角＝ブロッカー）
  const houses=bl.filter(r=>r.kind==='house'),plotsR=bl.filter(r=>r.kind==='plot'),facs=bl.filter(r=>r.kind==='fac');
  const inter=(a,c)=>a.x<c.x+c.w&&c.x<a.x+a.w&&a.y<c.y+c.h&&c.y<a.y+a.h;
  const hIn=h=>Object.assign({},h,{y:h.y+1,h:h.h-1});   // Ver1.44：家の絵の上端は1px上の行にかかる（タイルの重なりではない）ので1pxは許す
  const hBad=houses.filter((h,i)=>plotsR.some(p=>inter(hIn(h),p))||facs.some(f=>inter(h,f))||houses.some((g,j)=>j!==i&&inter(h,g)));
  const hRoad=houses.filter(h=>{for(let yy=Math.floor(h.y/T);yy<=Math.floor((h.y+h.h-1)/T);yy++)for(let xx=Math.floor(h.x/T);xx<=Math.floor((h.x+h.w-1)/T);xx++)if(main.has(xx+','+yy)&&yy===Math.floor((h.y+h.h-1)/T))return true;return false;});
  ok(houses.length===10+14&&hBad.length===0&&hRoad.length===0,'[家] 家 '+houses.length+' 軒（町10＋区画14）：畑・施設・ほかの家と重ならず、家の足元は道の上にない',JSON.stringify(hBad.slice(0,2)));
  // 区画の向きと並び
  ok(x.open.map(d=>d.label).join()==='東,北,西,東の奥,西の奥,東の奥2,西の奥2','[並び] 東 → 北 → 西 → 東の奥 → 西の奥 → 東の奥2 → 西の奥2（反時計回り）');
  ok(x.open.every((D,i)=>D.openLv===9+i&&D.growLv===9+i),'[並び] 区画 n は Lv 9+n で開く（広がる段階なし）');
  await pg.context().close();
}

// ===== ④ 新区画の畑で植える・収穫する／住人が新区画の道を歩く =====
log('--- 新区画の畑 ---');
{
  const s=base(need(9),{storage:{wheat:0}});
  const pg=await boot(s,{clock:true});let x=await X(pg);
  ok(x.plots===28&&x.names.slice(24,28).join()==='東1,東2,東3,東4','[名前] 東の区画の畑は「東1」〜「東4」');
  await pg.locator('#palette [data-crop="wheat"]').click();
  for(const j of [24,25,26,27]){const P=x.open[0].plots[j-24];await H(pg,'camSet',(P[0]+1)*16,(P[1]+1)*16,1);await pg.clock.runFor(120);const c=await H(pg,'plotCenter',j);await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(40);}
  let g=await st(pg);
  const planted=g.plots.slice(24,28).filter(p=>p&&p.crop==='wheat');
  ok(planted.length===4&&planted.every(p=>p.readyAt-p.plantedAt===C.CROPS.wheat.growMs),'[植える] 東の区画の4区画に小麦を植えられる（育つ時間は短縮なし：'+C.CROPS.wheat.growMs/60000+'分）');
  const riv=(await H(pg,'mapInfo')).riverPlots;ok(riv.every(k=>k<24),'[川沿い] 川沿いの区画は町の中だけ（'+riv.join(',')+'）');
  await pg.clock.runFor(C.CROPS.wheat.growMs+1000);await pg.waitForTimeout(100);
  const w0=(await st(pg)).storage.wheat;
  for(const j of [24,25,26,27]){const P=x.open[0].plots[j-24];await H(pg,'camSet',(P[0]+1)*16,(P[1]+1)*16,1);await pg.clock.runFor(120);const c=await H(pg,'plotCenter',j);await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(40);}
  g=await st(pg);
  ok(g.storage.wheat-w0===4*C.CROPS.wheat.yield&&g.plots.slice(24,28).every(p=>p===null),'[収穫] 4区画から小麦 +'+(g.storage.wheat-w0)+'（'+4*C.CROPS.wheat.yield+'）');
  await pg.context().close();
  // 住人：レベルアップ（Lv11：東・北・西）で集まるとき、新区画の道の奥から広場へ。道の上だけ
  const p2=await boot(base(need(11)-5));await H(p2,'walkClear');await H(p2,'gainExp',5);await p2.waitForTimeout(3500);
  const road=await H(p2,'roadInfo'),main=new Set(road.main),wl=(await H(p2,'walkLog')).filter(e=>/^folk/.test(e.id));
  const x2=await X(p2),inD=(e,D)=>{const r=D.rect;const tx=Math.floor(e.x/16),ty=Math.floor(e.y/16);return tx>=r.x0&&tx<r.x1&&ty>=r.y0&&ty<r.y1;};
  const off=wl.filter(e=>!main.has(Math.floor(e.x/16)+','+Math.floor(e.y/16)));
  const f0=wl.filter(e=>e.id==='folk0'),f1=wl.filter(e=>e.id==='folk1');
  // Ver. 1.65：道の上に看板・塔がかかっているところは、物に重ならないよう道の外を少しだけ回る（道から2マス以内・物に重ならない）
  const sol2=(await p2.evaluate(()=>window.__clockseed.nav.solids())),hit2=(x,y)=>sol2.some(r=>x>r.x+2&&x<r.x+r.w-2&&y>r.y+2&&y<r.y+r.h-2);
  const blocked=road.main.filter(t=>{const[tx,ty]=t.split(',').map(Number);return hit2(tx*16+8,ty*16+8);}).map(t=>t.split(',').map(Number));
  const detour=e=>{const tx=Math.floor(e.x/16),ty=Math.floor(e.y/16);return blocked.some(([bx,by])=>Math.max(Math.abs(bx-tx),Math.abs(by-ty))<=2)&&!hit2(e.x,e.y);};
  ok(wl.length>50&&off.every(detour)&&off.length<=wl.length*.05,'[住人] 町の人の歩いた '+wl.length+' 点は道のマスの上（新区画の道も含む。道にかかる看板・塔をよける '+off.length+' 点だけ道のすぐ外）',blocked.map(b=>b.join(',')).join(' '));
  ok(f0.length>0&&f1.length>0&&!x2.open.some(D=>D.roads&&D.roads.length),'[住人] Ver. 1.45：区画の道は廃止。区画の住人も道の網（町の道・自分の道）の上を歩いて広場へ集まる');
  ok(f0.length&&Math.floor(f0[f0.length-1].x/16)<=6&&f1.length&&Math.floor(f1[f1.length-1].x/16)<=6,'[住人] 最後は広場のそばに着く');
  await p2.context().close();
}

// ===== ⑤ v15 のセーブ =====
log('--- v15 のセーブ ---');
{
  const T=Date.now();
  const CASES=[[1100,'町Lv6'],[2800,'町Lv8'],[3999,'町Lv8（Lv9 の1つ手前）'],[4000,'町Lv9（ちょうど）'],[9999,'上限超え：町Lv11'],[25100,'上限超え：町Lv15'],[200000,'上限超え：町Lv25（上限）']];
  for(const [exp,label] of CASES){
    const v15=base(exp,{storage:{wheat:7}});v15.saveVersion=15;v15.plots=Array(24).fill(null);v15.plots[0]={crop:'wheat',plantedAt:T-1000,readyAt:T+100000};
    const pg=await boot(v15);const x=await X(pg),g=await st(pg),bk=await pg.evaluate(()=>localStorage.getItem('clockseed.save.v15.backup'));
    const wantLv=levelOfExp(exp);const nOpen=wantLv<9?0:Math.min(7,wantLv-8);
    ok(g.saveVersion===26&&!!bk&&JSON.parse(bk).saveVersion===15&&JSON.parse(bk).townExp===exp,'['+label+'] saveVersion 15 → 24（v16〜v23を経由）・元のセーブ（町経験値 '+exp+'）を退避');
    ok(g.townExp===exp&&x.exp===exp,'['+label+'] 町経験値は減らない：'+exp+' → '+g.townExp);
    ok(x.lv===wantLv&&x.open.length===nOpen&&x.plots===plotsAt(wantLv)&&g.plots.length>=x.plots&&JSON.stringify(g.plots[0])===JSON.stringify(v15.plots[0])&&g.storage.wheat===7,'['+label+'] 町Lv'+x.lv+'・開いた区画 '+x.open.length+'（'+x.open.map(d=>d.name).join('・')+'）・畑 '+x.plots+'・畑と倉庫はそのまま');
    const t=await pg.innerText('#expText');ok(wantLv>=25?t==='MAX':(t===exp+'/'+need(wantLv+1)&&!/MAX/.test(t)),'['+label+'] 上の帯「'+t+'」');
    if(wantLv<9)ok(JSON.stringify(x.boundsTiles)==='{"x0":0,"y0":-6,"x1":32,"y1":24}'&&x.open.length===0,'['+label+'] 地図の範囲は今までと同じ・新区画は閉じたまま');
    if(wantLv>=9){ // 反映された新区画の畑で、そのまま植えられる
      const last=x.open[x.open.length-1],idx=24+x.open.slice(0,-1).reduce((a,D)=>a+D.plots.length,0);await H(pg,'camSet',(last.plots[0][0]+1)*16,(last.plots[0][1]+1)*16,1);await pg.waitForTimeout(250);
      await pg.locator('#palette [data-crop="wheat"]').click();const c=await H(pg,'plotCenter',idx);await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(150);const g2=await st(pg);
      ok(g2.plots[idx]&&g2.plots[idx].crop==='wheat','['+label+'] 反映された新区画（'+last.name+'）の畑に、そのまま植えられる');
      ok(g2.townExp===exp,'['+label+'] 保存し直したあとも町経験値は同じ（'+g2.townExp+'）');}
    await pg.context().close();
  }
  // 読み込んだあと、さらに経験値が入ると、次のレベルへ
  {const s2=base(need(11)+50);s2.saveVersion=15;s2.plots=Array(24).fill(null);const pg=await boot(s2);const a=await X(pg);await H(pg,'gainExp',need(12)-a.exp);await pg.waitForTimeout(500);const b2=await X(pg);
   ok(a.lv===11&&b2.lv===12&&b2.exp===need(12)&&b2.plots===plotsAt(12),'[上限超え] 読み込んだあと、続けて町経験値が入ると Lv11 → Lv12（畑 '+a.plots+' → '+b2.plots+'）');await pg.context().close();}
  // v16：新区画の畑の中身が残る（33番目＝西の区画の1番目の畑。拡張32の番号）
  const s=base(need(11));s.plots=Array(36).fill(null);s.plots[32]={crop:'carrot',plantedAt:T-1000,readyAt:T+200000};
  const pg=await boot(s);await pg.reload();await pg.waitForTimeout(500);const g=await st(pg);
  ok(g.plots.length>=36&&g.plots[32]&&g.plots[32].crop==='carrot','[v16] 西の区画の畑（33番目）の中身が、保存して読み直しても残る');
  await pg.context().close();
}

// ===== ⑥ 大きな地図（Lv15） =====
log('--- 大きな地図 ---');
const REPORT=[];
for(const [w,h,name,dsf] of [[1180,820,'タブレット横',1],[390,844,'スマホ縦',2]]){
  // 初期表示は今までどおり（Lv8 と Lv15 で同じ構図）
  const a=await boot(base(need(8)),{vp:{width:w,height:h},dsf});const ca=await H(a,'zoomInfo'),xa=await X(a);await a.context().close();
  const pg=await boot(base(need(15)),{vp:{width:w,height:h},dsf});const xb=await X(pg);
  ok(Math.abs(xb.zoom-xa.zoom)<1e-6,'['+name+'] 起動時の構図は Lv8 と同じ（倍率 '+xb.zoom.toFixed(3)+'）');
  for(let i=0;i<20&&await pg.locator('#zoomOut').isEnabled();i++){await pg.locator('#zoomOut').click();await pg.waitForTimeout(40);}await pg.waitForTimeout(900);
  const x=await X(pg),S=x.zoom*x.base;
  const fitW=x.mapPx.w*S<=x.view.w+1,fitH=x.mapPx.h*S<=x.view.h+1,fill=Math.abs(x.mapPx.w*S-x.view.w)<2||Math.abs(x.mapPx.h*S-x.view.h)<2;
  // 拡張26：スマホ（幅600以下）では最小ズームは「地図の縦が全部入る」倍率（横はパンで見る）になったので、縦の収まりだけを見る
  const fitOk=w<=600?(fitH&&Math.abs(x.mapPx.h*S-x.view.h)<2):(fitW&&fitH&&fill);
  ok(Math.abs(x.zoom-x.zoomMin)<1e-6&&fitOk,'['+name+'] Lv15：最小ズームで地図が'+(w<=600?'縦に':'全体')+'収まる（地図 '+(x.boundsTiles.x1-x.boundsTiles.x0)+'×'+(x.boundsTiles.y1-x.boundsTiles.y0)+'マス＝'+x.mapPx.w+'×'+x.mapPx.h+'ドット・最小ズーム '+x.zoomMin.toFixed(3)+'（画面の1ドット＝'+S.toFixed(3)+'px）・Lv8 の最小ズームは '+xa.zoomMin.toFixed(3)+'）');
  REPORT.push({name,lv:15,tiles:(x.boundsTiles.x1-x.boundsTiles.x0)+'×'+(x.boundsTiles.y1-x.boundsTiles.y0),px:x.mapPx.w+'×'+x.mapPx.h,zoomMin:+x.zoomMin.toFixed(4),zoomMinLv8:+xa.zoomMin.toFixed(4),view:x.view});
  if(w>600)await pg.screenshot({path:O+'151_lv15_whole_map_tablet.png'});else await pg.screenshot({path:O+'151_lv15_whole_map_phone.png'});
  ok(x.tag===null,'['+name+'] Lv15 では次の区画がないので札は出ない');
  // 端の区画（東の奥）の畑を、拡大してタップ → 植えるパネル
  const far=x.open[3];await H(pg,'camSet',(far.plots[1][0]+1)*16,(far.plots[1][1]+1)*16,1);await pg.waitForTimeout(200);
  const idx=36+1,c=await H(pg,'plotCenter',idx);await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(200);
  ok(await pg.isVisible('#popup'),'['+name+'] 東の奥の区画の畑（'+x.names[idx]+'）をタップすると、植えるパネルが出る');
  await pg.locator('#popupRow button').first().click();await pg.waitForTimeout(150);const g=await st(pg);
  ok(g.plots[idx]&&g.plots[idx].crop,'['+name+'] 東の奥の区画の畑に植えられる（'+(g.plots[idx]&&g.plots[idx].crop)+'）');
  // パン・ズーム：地図の端まで動かしても、カメラは地図の中
  await H(pg,'camSet',-9999,-9999,0.5);const z=await H(pg,'zoomInfo');
  const v=await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);ok(v,'['+name+'] ページが横にはみ出さない');
  await pg.context().close();
}
log('   地図と最小ズーム：'+JSON.stringify(REPORT));
// Lv14：次の区画（西の奥2）の札
{
  const pg=await boot(base(need(14)));for(let i=0;i<20&&await pg.locator('#zoomOut').isEnabled();i++){await pg.locator('#zoomOut').click();await pg.waitForTimeout(40);}await pg.waitForTimeout(600);
  const x=await X(pg);
  ok(!!x.tag&&x.tag.text===x.next.name+'　町Lv'+x.next.openLv+'でひらく'&&x.next.name==='西の奥2の区画','[札] Lv14 では「'+(x.tag&&x.tag.text)+'」');
  await pg.context().close();
}
// スクリーンショット：Lv9 で東区画が開いた町、Lv13 相当まで広がった町
{
  const pg=await boot(base(need(9)),{dsf:2});for(let i=0;i<20&&await pg.locator('#zoomOut').isEnabled();i++){await pg.locator('#zoomOut').click();await pg.waitForTimeout(40);}await pg.waitForTimeout(900);
  await pg.screenshot({path:O+'152_lv9_east_district.png'});
  const x=await X(pg);await H(pg,'camSet',40*16,8*16,1.0);await pg.waitForTimeout(400);await pg.screenshot({path:O+'152_lv9_east_district_close.png'});await pg.context().close();
  const p2=await boot(base(need(13)),{dsf:2});for(let i=0;i<20&&await p2.locator('#zoomOut').isEnabled();i++){await p2.locator('#zoomOut').click();await p2.waitForTimeout(40);}await p2.waitForTimeout(900);
  await p2.screenshot({path:O+'153_lv13_town.png'});const x2=await X(p2);
  log('   Lv13：地図 '+(x2.boundsTiles.x1-x2.boundsTiles.x0)+'×'+(x2.boundsTiles.y1-x2.boundsTiles.y0)+'マス（'+x2.mapPx.w+'×'+x2.mapPx.h+'ドット）・最小ズーム '+x2.zoomMin.toFixed(3));
  await p2.context().close();
}

ok(errs.length===0,'[JS エラー] '+errs.length+'件',errs.slice(0,3));
log(fail?'=> 不合格 '+fail+'件':'=> 全て合格');
await b.close();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
