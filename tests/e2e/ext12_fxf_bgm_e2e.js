// 拡張12「FACTOR×FACTOR の BGM と正解音」の通しテスト（福山の指定 2026-12-01）
//  http で配信して：
//   ① 町では町の曲（のどかな村）が鳴る
//   ② FACTOR を開くと「えんかうんとっ」に切り替わる（長さ約71.6秒・ループ点 14.33→71.65秒）
//   ③ 正解すると fxkira（ド派手なキラキラ音）が鳴る
//   ④ FACTOR を閉じるとドリルのメニュー（Ver. 1.65：ドリルの曲）、ドリルも閉じると町の曲に戻る
//  file:// では：fx 曲は failed になり、生成BGMで代用され、落ちない
const {chromium}=require('playwright');
const {spawn}=require('child_process');
(async()=>{
const srv=spawn('python3',['-m','http.server','8931','--bind','127.0.0.1'],{cwd:'/home/user/clockseed',stdio:'ignore'});
await new Promise(r=>setTimeout(r,1200));
const b=await chromium.launch();
const log=(...a)=>console.log(...a);let fail=0;const ok=(c,msg,...x)=>{log((c?'合格 ':'不合格 ')+msg,...x);if(!c)fail++;};
const errs=[];
async function boot(url){
  const ctx=await b.newContext({viewport:{width:1180,height:820}});
  const pg=await ctx.newPage();pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await pg.goto(url);await pg.waitForTimeout(400);
  await pg.evaluate(()=>{const s=JSON.parse(localStorage.getItem('clockseed.save'));s.townExp=520;s.tutorial.done=true;s.tutorial.step=10;localStorage.setItem('clockseed.save',JSON.stringify(s));});
  await pg.reload();await pg.waitForTimeout(400);
  await pg.evaluate(()=>document.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})));
  return {ctx,pg};
}
const snd=pg=>pg.evaluate(()=>window.__clockseed.sound());
const fx=pg=>pg.evaluate(()=>window.__clockseed.fxf());
const openFx=async pg=>{const c=await pg.evaluate(()=>window.__clockseed.towerCenter());await pg.mouse.click(c.x,c.y);await pg.waitForTimeout(200);await pg.locator('[data-sp="FXF"]').click();await pg.waitForTimeout(300);};

// ===== http：曲の切り替えと正解音 =====
{
  const {ctx,pg}=await boot('http://127.0.0.1:8931/index.html?debug=1&intro=0');
  await pg.waitForFunction(()=>window.__clockseed.sound().bgmFile.state==='ready',null,{timeout:15000}).catch(()=>{});
  let s=await snd(pg);
  ok(s.bgmTrack==='town'&&s.bgmFile.playing,'[町] 町の曲が鳴っている',s.bgmTrack,s.bgmFile.state);
  await openFx(pg);
  await pg.waitForFunction(()=>window.__clockseed.sound().bgmFx.state==='ready',null,{timeout:15000}).catch(()=>{});
  await pg.waitForTimeout(600);
  s=await snd(pg);
  ok(s.bgmTrack==='fx',                       '[FACTOR] 曲が fx に切り替わる',s.bgmTrack);
  ok(s.bgmFx.playing&&!s.bgmFile.playing,     '[FACTOR] えんかうんとっが鳴り、町の曲は止まる');
  ok(Math.abs(s.bgmFx.dur-71.65)<0.4,         '[FACTOR] 曲の長さ 約71.6秒',s.bgmFx.dur.toFixed(2));
  ok(Math.abs(s.bgmFx.loopStart-631816/44100)<0.05&&Math.abs(s.bgmFx.loopEnd-(631816+2527835)/44100)<0.05,
                                              '[FACTOR] ループ点 14.33→71.65秒',s.bgmFx.loopStart.toFixed(2),s.bgmFx.loopEnd.toFixed(2));
  // 正解でキラキラ音
  await pg.locator('#fxfStart').click();
  await pg.waitForFunction(()=>{const f=window.__clockseed.fxf();return f&&f.stage==='play'&&f.pairs&&f.pairs.length;},null,{timeout:15000});
  const f=await fx(pg),[a,c]=f.pairs[0];
  const center=async id=>{const r=await pg.locator('#fxfGrid .fxf-tile[data-tile-id="'+id+'"]').boundingBox();return{x:r.x+r.width/2,y:r.y+r.height/2};};
  const A=await center(a),C=await center(c);
  await pg.mouse.move(A.x,A.y);await pg.mouse.down();await pg.mouse.move((A.x+C.x)/2,(A.y+C.y)/2,{steps:6});await pg.mouse.move(C.x,C.y,{steps:6});await pg.mouse.up();
  await pg.waitForTimeout(300);
  s=await snd(pg);
  ok(s.log.some(e=>e.name==='fxkira'&&e.played),'[正解音] fxkira が鳴った',JSON.stringify(s.log.slice(-4)));
  // 閉じるとドリルのメニュー（Ver. 1.65：ドリルの曲）→ ドリルも閉じると町の曲へ
  await pg.locator('#fxfClose').click();await pg.waitForTimeout(700);
  s=await snd(pg);
  ok(s.bgmTrack==='drill'&&!s.bgmFx.playing&&!s.bgmFile.playing&&s.gen==='drill','[閉じる] ドリルのメニューに戻り、ドリルの曲（Ver. 1.65）',s.bgmTrack,s.gen);
  await pg.locator('#drillClose').click();await pg.waitForTimeout(700);
  s=await snd(pg);
  ok(s.bgmTrack==='town'&&s.bgmFile.playing&&!s.bgmFx.playing,'[閉じる] ドリルも閉じると町の曲に戻る',s.bgmTrack);
  await ctx.close();
}
// ===== file://：読めない環境では生成BGMで代用 =====
{
  const {ctx,pg}=await boot('file:///home/user/clockseed/index.html?debug=1&intro=0');
  await pg.waitForTimeout(300);
  await openFx(pg);await pg.waitForTimeout(400);
  const s=await snd(pg);
  ok(s.bgmTrack==='fx'&&s.bgmFx.state==='failed'&&s.bgm,'[file] fx曲は failed・生成BGMで代用',s.bgmTrack,s.bgmFx.state,s.bgm);
  await pg.locator('#fxfClose').click();await pg.waitForTimeout(300);
  await pg.locator('#drillClose').click();await pg.waitForTimeout(300);
  const s2=await snd(pg);
  ok(s2.bgmTrack==='town'&&s2.bgm,'[file] ドリルまで閉じると町の曲（生成BGM）');
  await ctx.close();
}
ok(errs.length===0,'[JS エラー] 0件',errs.slice(0,3));
log(fail?'\n=> 不合格 '+fail+'件':'\n=> 全て合格');
srv.kill();
await b.close();process.exit(fail?1:0);
})();
