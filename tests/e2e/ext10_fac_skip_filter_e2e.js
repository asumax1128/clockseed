// 拡張10「加工場からの時短は、その加工場だけに絞って表示」の通しテスト
//  ① 製粉所（ジョブ3つ）のパネルから時短 → 製粉所の3行だけ＋「製粉所の時短だけを表示中」＋「全部の時短を見る」
//  ② 「全部の時短を見る」→ パン屋のジョブ・畑の行も出て、案内行が消える
//  ③ パン屋のパネルから時短 → パン屋の1行だけ
//  ④ 時計塔（ドリルパネル）から時短 → 絞り込みなし（全部・案内行なし）
//  ⑤ 絞り込み中に最後のジョブが終わる → 「○○で進行中のタイマーはありません」＋案内行と「全部の時短を見る」が残る（行き止まりにしない）
const {chromium}=require('playwright');
(async()=>{
const b=await chromium.launch();
const url='file:///home/user/clockseed/index.html?debug=1&intro=0';
const log=(...a)=>console.log(...a);let fail=0;const ok=(c,msg,...x)=>{log((c?'合格 ':'不合格 ')+msg,...x);if(!c)fail++;};
const errs=[];
async function boot(save){
  const ctx=await b.newContext({viewport:{width:1180,height:820}});
  if(save)await ctx.addInitScript(s=>{if(!sessionStorage.getItem('__booted')){sessionStorage.setItem('__booted','1');localStorage.clear();localStorage.setItem('clockseed.save',s);}},JSON.stringify(save));
  const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await pg.goto(url);await pg.waitForTimeout(500);return pg;}
const H=(pg,f,...a)=>pg.evaluate(([f,a])=>window.__clockseed[f](...a),[f,a]);
const st=pg=>pg.evaluate(()=>JSON.parse(localStorage.getItem('clockseed.save')));
const clone=x=>JSON.parse(JSON.stringify(x));
const LV=[0,40,180,520,870,1550,2160,2770];
const BKEYS=['mill','kitchen','bakery','ranch','dairy','jam','restaurant','cake'];
let pg0=await boot(null);const FRESH=await st(pg0);await pg0.context().close();
const T0=()=>Date.now();
const none=()=>Object.fromEntries(BKEYS.map(k=>[k,null]));
const built=(o={})=>Object.assign({startedAt:T0()-9e6,builtAt:T0()-8e6,jobs:[],lv:1},o);
const base=(blds,o={})=>{const s=clone(FRESH);s.tutorial.done=true;s.tutorial.step=10;s.townExp=LV[7];s.gold=99999;
  s.buildings=Object.assign(none(),blds);return Object.assign(s,o);};
const openFac=async(pg,k)=>{for(let i=0;i<6&&await pg.locator('#zoomOut').isEnabled();i++){await pg.locator('#zoomOut').click();await pg.waitForTimeout(80);}await pg.waitForTimeout(700);const c=await H(pg,'facCenter',k);await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(250);};
const ids=pg=>pg.$$eval('#skipList .srow',r=>r.map(x=>x.dataset.id));

const T=T0();const mk=(recipe,len)=>({recipe,startedAt:T-1000,readyAt:T-1000+len});
const save=base({mill:built({lv:3,jobs:[mk('flour',900000),mk('flour',1100000),mk('flour',1300000)]}),bakery:built({lv:1,jobs:[mk('bread',600000)]}),ranch:built({})},{drill:Object.assign(clone(FRESH.drill),{stock:3600})});
save.plots[0]={crop:'wheat',plantedAt:T-1000,readyAt:T+119000};

const pg=await boot(save);
// ① 製粉所から
await openFac(pg,'mill');await pg.locator('#facSkip_0').click();await pg.waitForTimeout(250);
let list=await ids(pg);
ok(list.length===3&&list.every(i=>i.startsWith('job:mill')),'[製粉所] 行は製粉所のジョブ3行だけ',list.join(','));
ok(await pg.locator('#skipList .sfilter span').innerText()==='製粉所の時短だけを表示中','[製粉所] 案内行「製粉所の時短だけを表示中」');
ok(await pg.locator('#skipAllBtn').count()===1,'[製粉所] 「全部の時短を見る」ボタンがある');
// ② 全部見る
await pg.locator('#skipAllBtn').click();await pg.waitForTimeout(250);
list=await ids(pg);
ok(list.some(i=>i==='job:bakery')&&list.some(i=>i.startsWith('plot:'))&&list.filter(i=>i.startsWith('job:mill')).length===3,'[全部] パン屋・畑・製粉所が全部出る',list.join(','));
ok(await pg.locator('#skipList .sfilter').count()===0,'[全部] 案内行が消える');
await pg.locator('#skipClose').click();await pg.waitForTimeout(150);
// ③ パン屋から
await openFac(pg,'bakery');await pg.locator('#facSkip_0').click();await pg.waitForTimeout(250);
list=await ids(pg);
ok(list.length===1&&list[0]==='job:bakery','[パン屋] 行はパン屋の1行だけ',list.join(','));
await pg.locator('#skipClose').click();await pg.waitForTimeout(150);
// ⑤ 絞り込み中にパン屋のジョブを終わらせる → 空の案内＋逃げ道が残る
await openFac(pg,'bakery');await pg.locator('#facSkip_0').click();await pg.waitForTimeout(250);
await pg.locator('.srow[data-id="job:bakery"] button',{hasText:'最大まで'}).click();await pg.waitForTimeout(600);
ok((await pg.locator('#skipList .sempty').innerText()).includes('パン屋で進行中のタイマーはありません'),'[空] 絞り込みが空になったらパン屋専用の文');
ok(await pg.locator('#skipAllBtn').count()===1&&await pg.locator('#skipList .sfilter').count()===1,'[空] 空でも案内行と「全部の時短を見る」が残る');
await pg.locator('#skipAllBtn').click();await pg.waitForTimeout(250);
list=await ids(pg);ok(list.length>=4,'[空→全部] 全体の行が出る',list.join(','));
await pg.locator('#skipClose').click();await pg.waitForTimeout(150);
// ④ 時計塔から
{const c=await H(pg,'towerCenter');await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(200);await pg.locator('#drillSkipBtn').click();await pg.waitForTimeout(250);
 list=await ids(pg);
 ok(list.filter(i=>i.startsWith('job:mill')).length===3&&list.some(i=>i.startsWith('plot:'))&&await pg.locator('#skipList .sfilter').count()===0,'[時計塔] 絞り込みなしで全部（案内行なし。パン屋は⑤で完了済み）',list.join(','));}
await pg.context().close();
ok(errs.length===0,'[JS エラー] 0件',errs.slice(0,3));
log(fail?'\n=> 不合格 '+fail+'件':'\n=> 全て合格');
await b.close();process.exit(fail?1:0);
})();
