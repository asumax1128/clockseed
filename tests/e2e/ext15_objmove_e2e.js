// 拡張15「家・木・飾りのパネルに『引っ越す』＋Ver. 1.41」の通しテスト
//  ① タイトルに Ver. 1.41 と出る
//  ② 家をタップ → 小さなパネル（費用100G）→「引っ越す」で持ち上がり、置くと housePos と gold が変わる
//  ③ 木をタップ → パネル（費用10G）→ 持ち上がる
//  ④ 飾り（木のベンチ）をタップ → パネル → 持ち上がる
//  ⑤ 施設タップは従来どおり施設パネル（objPanel は出ない）、何もない草地ではパネルは出ない
const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch();
const log=(...a)=>console.log(...a);let fail=0;const ok=(c,msg,...x)=>{log((c?'合格 ':'不合格 ')+msg,...x);if(!c)fail++;};
const errs=[];
const ctx=await b.newContext({viewport:{width:1180,height:820}});
await ctx.addInitScript(()=>localStorage.setItem('clockseed.seedwish','2'));
const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const H=(f,...a)=>pg.evaluate(([f,a])=>window.__clockseed[f](...a),[f,a]);
const R=(f,...a)=>pg.evaluate(([f,a])=>window.__clockseed.reloc[f](...a),[f,a]);
const st=()=>pg.evaluate(()=>JSON.parse(localStorage.getItem('clockseed.save')));
await pg.goto('file:///home/user/clockseed/index.html?debug=1');await pg.waitForTimeout(500);
ok((await pg.locator('#titleScreen .tver').innerText())=== 'Ver. 1.59','[タイトル] Ver. 1.41 と出る');
{const s=await pg.evaluate(()=>JSON.parse(localStorage.getItem('clockseed.save')));s.tutorial.done=true;s.tutorial.step=10;
  s.gold=5000;s.townExp=870;s.gacha.items={dc01:1};s.gacha.dex={dc01:1};s.buildings.mill={startedAt:0,builtAt:1,jobs:[],lv:1};
  await ctx.addInitScript(v=>{if(sessionStorage.getItem('__mut')!=='1'){sessionStorage.setItem('__mut','1');localStorage.setItem('clockseed.save',v);}},JSON.stringify(s));}   // 離脱時の自動保存に上書きされないよう、次の読み込みの最初に入れる
await pg.goto('file:///home/user/clockseed/index.html?debug=1&intro=0');await pg.waitForTimeout(500);
async function tapObj(id){const o=(await R(id[0]==='h'?'houses':'trees')).find(q=>q.id===id);await H('camSet',o.fx,o.fy-8,1.6);await pg.waitForTimeout(150);const c=await R('objScreen',id);await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(150);
  if(await pg.isVisible('#questPanel')){await pg.locator('#qHouse').click();await pg.waitForTimeout(100);}}   // Ver. 1.49：住人のいる家は、まず住人の話のパネル →「家のこと（引越し）」から家のパネル
async function tapTile(tx,ty){await H('camSet',tx*16+8,ty*16+8,1.6);await pg.waitForTimeout(150);const c=await R('tileScreen',tx,ty);await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(120);}
// ② 家
await tapObj('h0');
ok(await pg.isVisible('#objPanel'),'[家] タップでパネルが出る');
ok((await pg.locator('#objTitle').innerText())==='家','[家] タイトルは「家」',(await pg.locator('#objTitle').innerText()));
ok((await pg.locator('#objBody').innerText()).includes('100G'),'[家] 費用100Gと出る');
await pg.locator('#objMoveBtn').click();await pg.waitForTimeout(150);
ok(!(await pg.isVisible('#objPanel')),'[家] 引っ越すでパネルが閉じる');
let sel=await R('sel');ok(await R('mode')&&sel&&sel.t==='house'&&sel.id==='h0','[家] 持ち上がった',JSON.stringify(sel));
const okTiles=await R('ok','house','h0');const dest=okTiles.map(s2=>s2.split(',').map(Number)).find(([x,y])=>Math.abs(x-2)+Math.abs(y-2)>6)||okTiles[0].split(',').map(Number);
const g0=(await st()).gold;await tapTile(dest[0],dest[1]);
let s=await st();ok(s.housePos&&s.housePos.h0&&s.gold===g0-100,'[家] 置けた（housePos記録・−100G）',JSON.stringify(s.housePos&&s.housePos.h0),s.gold);
await R('set',false);await pg.waitForTimeout(100);
// ③ 木
const trees=await R('trees');const hs0=await R('houses');const tr=trees.find(t=>t.shown&&!trees.some(q=>q!==t&&q.shown&&Math.abs(q.tx-t.tx)<=1&&Math.abs(q.ty-t.ty)<=2)&&!hs0.some(h=>h.shown&&Math.abs(h.tx-t.tx)<=2&&Math.abs(h.ty-t.ty)<=2))||trees.find(t=>t.shown);   // Ver1.44：林の中の木は手前の木に重なるので、離れて立つ木を選ぶ
await tapObj(tr.id);
ok(await pg.isVisible('#objPanel'),'[木] タップでパネルが出る');
ok((await pg.locator('#objBody').innerText()).includes('10G'),'[木] 費用10Gと出る');
await pg.locator('#objMoveBtn').click();await pg.waitForTimeout(150);
sel=await R('sel');ok(sel&&sel.t==='tree'&&sel.id===tr.id,'[木] 持ち上がった',JSON.stringify(sel));
await R('cancel');await R('set',false);await pg.waitForTimeout(100);
// ④ 飾り（木のベンチ dc01、既定の置き場所に表示されている）
const dpos=(await R('decor')).list.find(d=>d.key==='dc01#0');await H('camSet',dpos.x,dpos.y-10,1.6);await pg.waitForTimeout(150);
const dc=await pg.evaluate(()=>window.__clockseed.reloc.decorScreen('dc01#0'));await pg.mouse.click(dc.x,dc.y);await pg.waitForTimeout(150);
ok(await pg.isVisible('#objPanel'),'[飾り] タップでパネルが出る');
ok((await pg.locator('#objTitle').innerText()).includes('ベンチ'),'[飾り] タイトルは飾り名',(await pg.locator('#objTitle').innerText()));
await pg.locator('#objMoveBtn').click();await pg.waitForTimeout(150);
sel=await R('sel');ok(sel&&sel.t==='decor'&&sel.id==='dc01','[飾り] 持ち上がった',JSON.stringify(sel));
await R('cancel');await R('set',false);await pg.waitForTimeout(100);
// ⑤ 施設（建っている製粉所はタップでパネルが開く。objPanel は出ない）／草地では何も出ない
const mt=await R('tile','mill');await H('camSet',mt.tx*16+16,mt.ty*16+16,1.6);await pg.waitForTimeout(150);
const fc=await pg.evaluate(()=>window.__clockseed.facCenter('mill'));await pg.mouse.click(fc.x,fc.y);await pg.waitForTimeout(200);
ok(await pg.isVisible('#facPanel')&&!(await pg.isVisible('#objPanel')),'[施設] 従来どおり施設パネルだけ出る');
await pg.locator('#facClose').click();await pg.waitForTimeout(100);
const emp=await pg.evaluate(()=>{const H=window.__clockseed,tr=H.reloc.trees(),hs=H.reloc.houses();   // Ver1.44：木の配置が変わったので、まわりに木・家のない草地を探す
  for(let y=-4;y<16;y++)for(let x=1;x<30;x++){if(H.mtn().tile(x,y)!==0)continue;if(tr.some(t=>Math.abs(t.tx-x)<=2&&t.ty>=y-1&&t.ty<=y+2))continue;if(hs.some(h=>h.tx>=x-2&&h.tx<=x+1&&h.ty>=y-1&&h.ty<=y+2))continue;return [x,y];}return null;});
await H('camSet',emp[0]*16+8,emp[1]*16+8,1.6);await pg.waitForTimeout(150);
const ctr=await R('tileScreen',emp[0],emp[1]);await pg.mouse.click(ctr.x,ctr.y);await pg.waitForTimeout(150);
ok(!(await pg.isVisible('#objPanel')),'[草地] 何もない場所ではパネルは出ない');
ok(errs.length===0,'[JS エラー] 0件',errs.slice(0,3));
log(fail?'\n=> 不合格 '+fail+'件':'\n=> 全て合格');
await b.close();process.exit(fail?1:0);
})();
