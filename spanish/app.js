{
const $=i=>document.getElementById(i), esc=s=>String(s??"").replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
const DAY=864e5, GAPS=[0,1,3,7,16,35], now=()=>Date.now(), plain=s=>s.replace(/[{}]/g,"");
const dkey=()=>new Date().toLocaleDateString("en-CA"), shuffle=a=>a.map(x=>[Math.random(),x]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
const MIC='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
$("tMic").innerHTML=$("aMic").innerHTML=MIC;
const use=n=>window.claude?.use?window.claude.use(n).catch(()=>null):Promise.resolve(null);

/* ---------- storage: one document each for a stop's cards, a custom stop, and meta; kept locally and synced ---------- */
const D={}; let col=null; const busy={}, again={};
try{Object.assign(D,JSON.parse(localStorage.camino||"{}"))}catch{}
D.meta||={goal:60,days:{},t:0};
const merge=(k,a,b)=>{ if(!a)return b; if(!b)return a; const n=(a.t||0)>=(b.t||0)?a:b,o=n===a?b:a, m={...o,...n};
  if(k==="meta"){m.days={...o.days};for(const d in n.days)m.days[d]=Math.max(m.days[d]||0,n.days[d])}
  if(k[0]==="c"){m.cards={...o.cards};for(const i in n.cards)if(!m.cards[i]||(n.cards[i].t||0)>=(m.cards[i].t||0))m.cards[i]=n.cards[i]}
  if(k==="x_mine"){m.p=[...o.p];for(const q of n.p)if(!m.p.some(z=>z.es===q.es))m.p.push(q)}
  return m};
const local=()=>{try{localStorage.camino=JSON.stringify(D)}catch{}};
async function push(k){ if(!col)return; if(busy[k]){again[k]=1;return} busy[k]=1;
  try{await col.doc(k).set(JSON.parse(JSON.stringify(D[k])))}catch(e){console.warn("save",k,e)}
  busy[k]=0; if(again[k]){again[k]=0;push(k)} }
const save=k=>{D[k].t=now();local();push(k)};
(async()=>{ const [db,user]=await Promise.all([use("db"),use("user")]); if(!db||!user)return;
  try{ const id=await user.id(); if(!id)return; const c=db.collection("data/users/"+id), s=await c.get(); if(s.metadata?.fromCache)return;
    const seen={}; s.docs.forEach(d=>{const r=JSON.parse(JSON.stringify(d.data()));seen[d.id]=JSON.stringify(r);D[d.id]=merge(d.id,D[d.id],r)});
    col=c; local(); for(const k in D)if(JSON.stringify(D[k])!==seen[k]&&D[k].t)push(k); draw();
  }catch(e){console.warn("sync",e)} })();

/* ---------- course state ---------- */
const stops=()=>[...COURSE,...Object.keys(D).filter(k=>k[0]==="x"&&!D[k].gone).map(k=>({...D[k],id:k,custom:1}))];
const card=(s,i)=>D["c_"+s.id]?.cards?.[i];
const pct=s=>Math.round(100*s.p.filter((_,i)=>card(s,i)?.b>0).length/s.p.length);
function mark(s,i,ok){ const k="c_"+s.id; D[k]||={cards:{}}; const c={...(D[k].cards[i]||{b:0,d:0})}; const due=!c.b||now()>=c.d;
  if(ok){if(due)c.b=Math.min(c.b+1,5)}else c.b=0;
  if(!ok||due){const x=new Date();x.setHours(0,0,0,0);c.d=ok?+x+GAPS[c.b]*DAY:now()}
  c.t=now(); D[k].cards[i]=c; save(k)}
const all=()=>stops().flatMap(s=>s.p.map((p,i)=>({s:s.id,i,c:card(s,i)})));
const due=()=>all().filter(x=>x.c&&now()>=x.c.d), stopOf=id=>stops().find(s=>s.id===id);
const next=()=>stops().find(s=>pct(s)<100)||null;
const known=()=>all().filter(x=>x.c?.b>0).map(x=>plain(stopOf(x.s).p[x.i].es));
const mins=()=>Object.values(D.meta.days||{}).reduce((a,b)=>a+b,0);

function draw(){ const n=next(), d=due().length;
  $("hTitle").textContent=n?"Next stop: "+n.title[0].toLowerCase()+n.title.slice(1):"Every stop at 100%";
  $("hSub").textContent=n?n.goal+".":"Keep up check-ups and conversations, or add your own scenario.";
  $("board").textContent=(n?.board||"FLUIDEZ").slice(0,20); $("bGo").hidden=!n; $("bGo").textContent=n&&pct(n)?"Continue lesson":"Start lesson";
  const any=all().some(x=>x.c?.b>0); $("bCheck").hidden=!any; $("bCheck").textContent=d?`Check-up: ${d} due`:"Mixed test";
  $("stops").innerHTML=stops().map(s=>{const p=pct(s);return `<button class="stop" data-s="${esc(s.id)}"><span class="ring" style="--p:${p}%;${p===100?"--c:var(--sun)":""}">${p}%</span><span class="grow"><b>${esc(s.title)}</b><span class="soft">${esc(s.goal)}</span></span></button>`}).join("");
  drawTime(); $("tList").innerHTML=stops().map(s=>`<button data-s="${esc(s.id)}">${esc(s.title)}</button>`).join("");
  const v=$("dSet").value; $("dSet").innerHTML=`<option value="">Mix: what I'm learning now</option>`+stops().map(s=>`<option value="${esc(s.id)}">${esc(s.title)}</option>`).join(""); $("dSet").value=v; if($("dSet").selectedIndex<0)$("dSet").value="";
  $("dScript").value=script(); }
const LV=[[95,"Get by: greetings, food, prices"],[190,"Simple chats about familiar things"],[375,"Talk about your day, ask questions, follow the answers"],[550,"Comfortable and quick on most topics"]];
function drawTime(){ const g=D.meta.goal||60, h=mins()/60; $("rMin").value=g; $("lMin").textContent=(g<60?g+" minutes":(g/60).toFixed(2).replace(/\.?0+$/,"")+(g===60?" hour":" hours"))+" a day";
  $("mile").innerHTML=LV.map(([n,t])=>{const days=Math.max(0,(n-h)*60/g), m=days/30.4; return `<div class="bar"><span>${t}<b>${days?(m<1.5?Math.max(1,Math.round(days/7))+" wks":Math.round(m)+" mo"):"Hours done"}</b></span><i style="width:${n/5.5}%"></i><small class="soft">about ${n} hours${days?", around "+new Date(now()+days*DAY).toLocaleDateString("en-US",{month:"short",year:"numeric"}):""}</small></div>`}).join("");
  $("logged").textContent=h<1?Math.round(h*60)+" minutes logged so far":h.toFixed(1)+" hours logged so far"; }
$("rMin").oninput=e=>{D.meta.goal=+e.target.value;drawTime()}; $("rMin").onchange=()=>save("meta");
const addMin=m=>{D.meta.days||={};const k=dkey();D.meta.days[k]=+((D.meta.days[k]||0)+m).toFixed(2)};
$("bLog").onclick=()=>{addMin(30);save("meta");drawTime()};
let touch=now(), ticks=0; for(const e of["pointerdown","keydown"])addEventListener(e,()=>touch=now(),true);
setInterval(()=>{ if(document.hidden||(!driving&&now()-touch>9e4))return; addMin(1/3); if(++ticks%6===0){save("meta");drawTime()} },2e4);

/* ---------- voice out: recorded clips first, then the phone's own voice, then Claude's ---------- */
const syn=window.speechSynthesis, IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
let tts=null, tok=0, synBad=false; use("tts").then(t=>tts=t); syn?.getVoices();
const player=new Audio(), packs={}; player.preload="auto";
const pack=n=>packs[n]||=fetch("audio/"+n+".mp3?v=2").then(r=>{if(!r.ok)throw r.status;return r.arrayBuffer()}).catch(e=>{delete packs[n];throw e});
const clip=async k=>{const [p,o,n]=AUDIO[k];return URL.createObjectURL(new Blob([(await pack(p)).slice(o,o+n)],{type:"audio/mpeg"}))};
/* phones only allow sound after a tap: the first tap plays a silent clip so later clips can start on their own */
const SILENT=(()=>{const b=new Uint8Array(44+800).fill(128),v=new DataView(b.buffer),w=(o,t)=>[...t].forEach((c,i)=>b[o+i]=c.charCodeAt(0));w(0,"RIFF");v.setUint32(4,836,true);w(8,"WAVEfmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,8000,true);v.setUint16(32,1,true);v.setUint16(34,8,true);w(36,"data");v.setUint32(40,800,true);return "data:audio/wav;base64,"+btoa(String.fromCharCode(...b))})();
let unlocked=false; addEventListener("click",()=>{ if(unlocked)return; unlocked=true; if(player.paused){player.src=SILENT;player.play().catch(()=>unlocked=false)} if(syn){const u=new SpeechSynthesisUtterance(" ");u.volume=0;syn.speak(u)} },true);
const voice=l=>{const v=(syn?.getVoices()||[]).filter(v=>v.lang.replace("_","-").toLowerCase().startsWith(l==="es"?"es":"en")); const pr=l==="es"?["es-MX","es-US","es-419","es"]:["en-US","en"]; for(const p of pr){const f=v.filter(x=>x.lang.replace("_","-").startsWith(p));if(f.length)return f.find(x=>/enhanced|premium|google|paulina|natural/i.test(x.name))||f[0]} return null};
let cut=0; function hush(){tok++;player.pause();try{if(syn&&(syn.speaking||syn.pending)){syn.cancel();cut=now()}}catch{}if(tts?.active?.())tts.stop().catch(()=>{})}
const wait_=ms=>new Promise(r=>setTimeout(r,ms));
async function playClip(k,my){ let url; try{url=await clip(k)}catch{return false} if(my!==tok)return true;
  return new Promise(r=>{ let fin=0; const end=ok=>{if(fin)return;fin=1;clearInterval(w);player.onended=player.onerror=null;URL.revokeObjectURL(url);r(ok)};
    player.onended=()=>end(true);player.onerror=()=>end(false);player.src=url;player.play().catch(()=>end(my!==tok)); const t0=now(),w=setInterval(()=>{if(my!==tok)end(true);else if(now()-t0>15e3)end(false)},100) }) }
async function synth(text,l,rate,my){ if(!syn||synBad)return false; const gap=now()-cut; if(gap<250)await wait_(250-gap); if(my!==tok)return true;
  return new Promise(r=>{ const u=new SpeechSynthesisUtterance(text); u.lang=l==="es"?"es-MX":"en-US"; const v=voice(l); if(v)u.voice=v; u.rate=rate; let fin=0,on=false; const t0=now(), end=ok=>{if(!fin){fin=1;clearInterval(w);r(ok)}};
    u.onstart=()=>on=true; u.onend=()=>end(true); u.onerror=()=>end(on||my!==tok); const w=setInterval(()=>{ if(my!==tok)end(true); else if(!on&&!syn.speaking&&now()-t0>2500){synBad=true;end(false)} else if(now()-t0>4000+text.length*170/rate)end(on) },150); syn.resume?.(); syn.speak(u); speak.u=u }) }
/* resolves true if it finished without being interrupted */
async function speak(text,l="es",rate=1,kind){ hush(); const my=tok; text=plain(text); if(!text)return true; kind||=l==="es"?(rate<.8?"slow":"es"):"en"; speak.heard=true;
  const k=kind+"|"+text; if(AUDIO[k]&&await playClip(k,my))return my===tok;
  if(await synth(text,l,rate,my))return my===tok;
  if(tts)try{await tts.speak(text,{language:l,rate:Math.max(.7,rate)});return my===tok}catch{} speak.heard=false; return my===tok }
const cue=n=>speak(n,"en",1,"sys");

/* ---------- voice in ---------- */
const SR=window.SpeechRecognition||window.webkitSpeechRecognition; const EARS=!window.claude&&typeof Ears!=="undefined"&&Ears.ok?Ears:null; let micOff=!SR&&!EARS, rec=null, micWhy=SR||EARS?"":"unsupported";
const INCLAUDE=!!window.claude, MICMSG=INCLAUDE?"The mic is blocked in this window. If you're in the Claude app, open this page in Safari or Chrome instead (see the Drive tab).":"The mic is blocked. Tap the site settings button beside the address, set Microphone to Allow, then reload.";
const CMD={repite:"again",repetir:"again",repeat:"again","otra vez":"again",siguiente:"skip",skip:"skip",next:"skip",alto:"stop",stop:"stop",repit:"again",ripit:"again",repita:"again",esquip:"skip",estop:"stop"};
/* Chrome's own recognizer copes better with accents, so use it there (it sends audio to Google). iPhones and other browsers use the on-device one. */
const CHROME=/Chrome\//.test(navigator.userAgent)&&!IOS, PHONE=/Android/.test(navigator.userAgent); let natOff=!SR||!CHROME, nat=null;
const natHear=()=>new Promise((res,rej)=>{ const r=nat=new SR(); let got=null,out=0; const fin=x=>{if(out)return;out=1;clearTimeout(t);if(nat===r)nat=null;x?rej(x):got?res(got):rej("no-speech")}, t=setTimeout(()=>{try{r.abort()}catch{}fin("deaf")},12e3);
  r.lang="es-US"; r.maxAlternatives=5; r.interimResults=false; r.onresult=e=>{got=[...e.results[e.results.length-1]].map(a=>a.transcript)}; r.onerror=e=>{if(/network|not-allowed|service|language/.test(e.error))natOff=true;fin(e.error)}; r.onend=()=>fin();
  if(PHONE){r.onspeechstart=()=>EARS.onLevel(.6);r.onspeechend=()=>EARS.onLevel(0)} try{r.start()}catch{fin("retry")} });
async function hearES(btn,target){ if(rec){try{nat?.abort()}catch{}EARS.cancel();throw "stop"} hush(); rec=EARS; btn?.classList.add("on");
  const own=async()=>{ const r=await EARS.listen({phrases:COURSE.flatMap(s=>s.p.map(p=>plain(p.es))),extra:["repite","siguiente","alto"],target:target?plain(target):"",expect:target?words(target).length:3}); const h=[r.words,r.free,r.phrase].filter(Boolean); h.ph=r.phrase; const c=[r.phrase,r.words].find(x=>CMD[x]); return c?[c]:h };
  const good=h=>h&&(CMD[words(h[0]).join(" ")]||(target&&grade(target,h).ok));
  try{ let h;
    if(natOff)h=await own();
    else if(PHONE)h=await natHear().catch(e=>{if(natOff)return own();throw e});
    else { const err=[]; const a=natHear().catch(e=>(err[0]=e,null)), b=own().catch(e=>(err[1]=e,null));
      h=await new Promise(r=>{let n=0,k=[null,null];[a,b].forEach((p,i)=>p.then(x=>{k[i]=x;n++;if(good(x)||n===2||(i===0&&x))r(good(k[1])?k[1]:k[0]||k[1])}))}); try{nat?.abort()}catch{} EARS.cancel(); await b; if(!h)throw err[1]==="silent"||!err[1]?"silent":err[1] }
    micOff=false; return h }
  catch(e){ if(e==="off"||e==="not-allowed"){micOff=true;micWhy=EARS.why||"blocked";throw "off"} throw e==="silent"?"no-speech":e }
  finally{ rec=null; btn?.classList.remove("on") } }
if(EARS){ EARS.onStatus=t=>{$("toast").textContent=t;$("toast").hidden=!t}; EARS.onLevel=v=>document.documentElement.style.setProperty("--lv",v.toFixed(2)) }
function listen(lang,btn,limit=0,target){ if(EARS&&lang[0]==="e"&&lang[1]==="s")return hearES(btn,target); return new Promise((res,rej)=>{ if(!SR)return rej("off"); if(rec){const r=rec;rec=null;r.stop?.();return rej("stop")} hush();
  const r=rec=new SR(); let got=null, fin_=0; r.lang=lang; r.maxAlternatives=5; r.interimResults=false; r.continuous=false; btn?.classList.add("on");
  r.onresult=e=>{got=[...e.results[e.results.length-1]].map(a=>a.transcript)};
  r.onerror=e=>{ micWhy=e.error; if(/not-allowed|service-not-allowed|audio-capture/.test(e.error)){micOff=true;got=null;fin("off")} else fin(e.error) };
  const fin=x=>{if(fin_)return;fin_=1;btn?.classList.remove("on");if(rec===r)rec=null;if(!x)micOff=false;x?rej(x):got?res(got):rej("no-speech")}; r.onend=()=>fin();
  if(limit)setTimeout(()=>got?fin():fin("deaf"),limit);
  try{r.start()}catch{fin("retry")} }) }
const micErr=e=>e==="off"?MICMSG:e==="load"?"The listener didn't finish downloading. Check your connection and tap the mic again.":e==="stop"?"":"I didn't catch that. Tap the mic and try again.";

/* ---------- grading ---------- */
const NUM={1:"uno",2:"dos",3:"tres",4:"cuatro",5:"cinco",6:"seis",7:"siete",8:"ocho",9:"nueve",10:"diez",11:"once",12:"doce",15:"quince",20:"veinte",30:"treinta",50:"cincuenta",100:"cien"};
const words=s=>s.toLowerCase().replace(/(\d+):00/g,"$1").replace(/ñ/g,"\u0001").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/\u0001/g,"ñ").replace(/[^a-zñ0-9\s]/g," ").split(/\s+/).filter(Boolean).map(w=>NUM[w]||w);
const lev=(a,b)=>{let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const q=[i];for(let j=1;j<=b.length;j++)q[j]=Math.min(p[j]+1,q[j-1]+1,p[j-1]+(a[i-1]!==b[j-1]));p=q}return p[b.length]};
function grade(target,heards){ const toks=target.split(/\s+/).map(t=>({t:plain(t),free:/[{}]/.test(t),w:words(plain(t))[0]})); let best=null;
  for(const h of heards){ const H=words(h),n=toks.length,m=H.length, sc=(a,b)=>!a.w?0:a.w===b?1:a.w.length>3&&lev(a.w,b)===1?.5:0;
    const T=Array.from({length:n+1},()=>Array(m+1).fill(0)); for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)T[i][j]=Math.max(T[i+1][j],T[i][j+1],T[i+1][j+1]+sc(toks[i],H[j]));
    let i=0,j=0;const out=toks.map(x=>({...x,s:0,h:""})); while(i<n&&j<m){const s=sc(toks[i],H[j]);if(s&&T[i][j]===T[i+1][j+1]+s){out[i].s=s;out[i].h=H[j];i++;j++}else if(T[i][j]===T[i+1][j])i++;else j++}
    const g=out.filter(x=>!x.free&&x.w), score=g.reduce((a,x)=>a+x.s,0)/(g.length||1); if(!best||score>best.score)best={score,out,h} }
  if(heards.ph&&best.score<.85){ const g=toks.filter(x=>!x.free&&x.w), H=words(heards.ph); let k=0,m=0; for(const x of g){const at=H.indexOf(x.w,k);if(at>=0){m++;k=at+1;x.hit=1}} const t=m/(g.length||1);
    if(t>=.8||(t>=.5&&best.score>0)){best.out.forEach((x,i)=>{if(toks[i].hit)x.s=1;else if(!x.s)x.s=.5});return {...best,h:t===1?heards.ph:best.h,ok:true,score:1}} }
  return {...best,ok:best.score>=.85} }
const TIPS=[[/ll/,"ll sounds like the y in yes"],[/ñ/,"ñ is the ny in canyon"],[/rr|^r/,"roll this r: flutter your tongue behind your top teeth"],[/j|g[ei]/,"j (and g before e or i) is a strong h from the throat"],[/^h/,"the h is silent"],[/qu/,"qu is just k, with no w sound"],[/z|c[ei]/,"z and soft c sound like s here"],[/v/,"v sounds close to a soft b"],[/r/,"this r is a quick tap, like the tt in butter"],[/d/,"d between vowels is soft, like th in this"],[/[aeiou]$/,"keep the last vowel short and pure, with no glide"]];
const tipNo=w=>{const i=TIPS.findIndex(t=>t[0].test(w));return i<0?11:i};
const tip=w=>TIPS[tipNo(w)]?.[1]||"say each vowel short and clear";

/* ---------- lesson and test sessions ---------- */
let Q=null;
const keep=()=>{try{sessionStorage.camino=JSON.stringify({at:now(),Q,T})}catch{}};
function begin(items,title){ Q={items,n:0,title,first:{}}; $("ses").hidden=false; document.body.style.overflow="hidden"; show() }
function lesson(s){ const todo=s.p.map((_,i)=>i).filter(i=>!(card(s,i)?.b>0)); if(!todo.length)return begin(shuffle(s.p.map((_,i)=>i)).map(i=>({s:s.id,i,m:"say"})),s.title);
  const items=[]; for(let a=0;a<Math.min(todo.length,6);a+=3){const g=todo.slice(a,a+3);if(a+3>=6)g.splice(3);items.push(...g.map(i=>({s:s.id,i,m:"meet"})),...shuffle(g).map(i=>({s:s.id,i,m:"hear"})),...shuffle(g).map(i=>({s:s.id,i,m:"say"})))} begin(items,s.title) }
function check(){ let a=shuffle(due()).slice(0,15); if(!a.length)a=shuffle(all().filter(x=>x.c?.b>0)).slice(0,12); begin(a.map((x,k)=>({s:x.s,i:x.i,m:k%3===2&&x.c.b>0?"hear":"say"})),"Check-up") }
$("bGo").onclick=()=>next()&&lesson(next()); $("bCheck").onclick=check;
$("stops").onclick=e=>{const b=e.target.closest("[data-s]");if(b)lesson(stopOf(b.dataset.s))};
const shut=()=>{Q=null;hush();(rec===EARS&&EARS?EARS.cancel():rec?.stop());$("ses").hidden=true;document.body.style.overflow="";keep();draw()}; $("sX").onclick=shut;
const adv=()=>{Q.n++;show()};
function result(ok){ const it=Q.items[Q.n], id=it.s+"/"+it.i; if(!(id in Q.first)||it.m==="say"&&!ok)Q.first[id]=ok; mark(stopOf(it.s),it.i,ok); if(!ok&&Q.items.length<60)Q.items.push({...it,m:"say"}) }
function show(){ keep(); const it=Q.items[Q.n], C=$("card"); $("sBar").style.width=100*Q.n/Q.items.length+"%";
  if(!it){ const v=Object.values(Q.first), g=v.filter(Boolean).length; hush(); C.innerHTML=`<h1>${g} of ${v.length} first try</h1><p>${g===v.length?"Clean run. These come back later to make sure they stuck.":"The ones you missed will be back in your next check-up."}</p><div class="row"><button class="go" id="k1">Done</button><button id="k2">Use them in a conversation</button></div>`; const s=Q.items[0]?.s; $("k1").onclick=shut; if(!INCLAUDE)$("k2").hidden=true; $("k2").onclick=()=>{shut();location.hash="talk";startTalk(s)}; return }
  const s=stopOf(it.s), p=s?.p[it.i]; if(!p)return adv();
  const play=`<div class="row"><button id="p1">Play</button><button id="p2">Slow</button></div>`, bind=()=>{$("p1").onclick=()=>speak(p.es);$("p2").onclick=()=>speak(p.es,"es",.6)};
  const input=`<button class="mic" id="mic" aria-label="Say it">${MIC}</button><form id="ty" class="row" style="flex-wrap:nowrap"><input type="text" id="tyi" autocomplete="off" autocapitalize="off" aria-label="Type the Spanish" placeholder="Or type it"><button>Check</button></form><p id="fb" class="soft sm" role="status">${micOff?MICMSG:"Tap the mic, then speak"}</p>`;
  const hook=cb=>{ $("mic").onclick=()=>{$("fb").textContent="Listening";listen("es-US",$("mic"),0,p.es).then(cb,e=>{if($("fb"))$("fb").textContent=micErr(e)})}; $("ty").onsubmit=e=>{e.preventDefault();const v=$("tyi").value.trim();if(v)cb([v])} };
  if(it.m==="meet"){ C.innerHTML=`<p class="soft">${esc(p.en)}</p><p class="big">${esc(plain(p.es))}</p><p>${esc(p.say||"")}</p>${p.note?`<p class="soft sm">${esc(p.note)}</p>`:""}${play}${input}<div id="res"></div><button class="go" id="nx">Next</button>`; bind(); speak(p.es); hook(h=>{const g=grade(p.es,h);$("fb").textContent="";$("res").innerHTML=feed(g)}); $("nx").onclick=adv }
  else if(it.m==="hear"){ const pool=stops().flatMap(z=>z.p).filter(z=>z.en!==p.en), near=s.p.filter(z=>z.en!==p.en), op=shuffle([p.en,...shuffle(near.length>1?near:pool).slice(0,2).map(z=>z.en)]);
    C.innerHTML=`<h2>What did they say?</h2>${play}${op.map((o,i)=>`<button class="opt" data-o="${i}">${esc(o)}</button>`).join("")}<div id="res" class="col"></div>`; bind(); speak(p.es);
    C.querySelectorAll(".opt").forEach(b=>b.onclick=()=>{const ok=op[b.dataset.o]===p.en; C.querySelectorAll(".opt").forEach(x=>{x.disabled=true;if(op[x.dataset.o]===p.en){x.style.cssText="background:var(--sun);color:#2a1c00;opacity:1"}}); const seen=card(s,it.i)?.b>0; if(seen||!ok){ if(seen)result(ok); else Q.items.push({...it}) }
      $("res").innerHTML=`<p><b class="${ok?"good":""}">${ok?"Yes.":"Not quite."}</b> ${esc(plain(p.es))}</p><button class="go" id="nx">Next</button>`;$("nx").onclick=adv;$("nx").focus()}) }
  else { C.innerHTML=`<p class="soft">Say this in Spanish</p><p class="big">${esc(p.en)}</p>${input}<button id="giv" class="mini">Show me</button>`;
    const reveal=g=>{ hush(); const ok=!!g?.ok; C.innerHTML=`${g?feed(g):""}<p class="soft">${esc(p.en)}</p>${g?"":`<p class="big">${esc(plain(p.es))}</p>`}<p>${esc(p.say||"")}</p>${play}<p id="co" role="status"></p><div class="row">${ok?"":`<button id="re">Try again</button>${g?`<button id="ov">I said it right</button>`:""}`}${g&&!ok?`<button id="ch"${INCLAUDE?"":" hidden"}>Explain my mistake</button>`:""}<button class="go" id="nx">Next</button></div>`;
      bind(); if(!ok)speak(p.es); $("nx").onclick=()=>{result(ok);adv()}; if($("re"))$("re").onclick=()=>show(); if($("ov"))$("ov").onclick=()=>{result(true);adv()};
      if($("ch"))$("ch").onclick=async()=>{$("ch").disabled=true;$("co").textContent="Thinking";try{const t=await claudeText(`An English-speaking beginner tried to say the Spanish phrase "${plain(p.es)}" (${p.en}). Speech recognition heard: "${g.h}". In at most 3 short plain-text sentences of English, no markdown, explain the likely pronunciation or word mistake and exactly how to shape the sound. If it could be a recognition slip, say so.`);if($("co"))$("co").textContent=t}catch(e){if($("co"))$("co").textContent=aiErr(e)}} };
    hook(h=>reveal(grade(p.es,h))); $("giv").onclick=()=>reveal(null) } }
function feed(g){ const miss=g.out.filter(x=>!x.free&&x.w&&x.s<1); return `<div class="col" style="gap:8px"><p class="big">${g.out.map(x=>`<span class="${x.free||!x.w?"":x.s===1?"good":x.s?"near":"bad"}">${esc(x.t)}</span>`).join(" ")}</p><p><b>${g.ok?"I understood you.":"Missed "+miss.length+(miss.length===1?" word.":" words.")}</b> ${g.score<1?`Heard: “${esc(g.h)}”`:""}</p>${miss.slice(0,2).map(x=>`<p class="sm"><b>${esc(x.t)}</b>: ${esc(tip(x.w))}.</p>`).join("")}</div>` }

/* ---------- Claude ---------- */
let samp=null; const sampP=use("sample").then(s=>samp=s);
const ai=async()=>samp||await Promise.race([sampP,new Promise((_,r)=>setTimeout(()=>r({code:"slow"}),2e4))])||Promise.reject({code:"none"});
const claudeText=async q=>(await (await ai())(q)).text.trim();
const claudeJson=async q=>(await ai()).json(q);
const aiErr=e=>({not_granted:"Claude is turned off for this page. Allow it in the page's permissions to use this.",rate_limited:"You've hit your Claude usage limit for now. Lessons and Drive still work.",none:"This needs you to be signed in to Claude. Lessons and Drive still work."})[e?.code]||"That didn't go through. Try again.";
const VAR="Use natural Guatemalan Spanish. Default to usted, and mention vos or tú only when it matters.";
const PF='{"es":"Spanish","en":"English meaning","say":"English-style pronunciation with STRESSED syllable in caps","note":"one short usage note in English, or empty"}';
const okP=a=>(Array.isArray(a)?a:[]).filter(p=>p&&typeof p.es==="string"&&typeof p.en==="string").map(p=>({es:p.es.replace(/[{}|]/g,"").slice(0,160),en:p.en.slice(0,200),say:String(p.say||"").slice(0,200),note:String(p.note||"").slice(0,300)}));
const mine=p=>{const k="x_mine";D[k]=D[k]&&!D[k].gone?D[k]:{title:"My phrases",board:"MIS FRASES",goal:"Phrases you saved",scene:"An everyday chat in Guatemala that naturally uses the learner's saved phrases.",p:[]};if(!D[k].p.some(x=>x.es===p.es)){D[k].p=[...D[k].p,p];save(k);draw()}};
function phrases(el,list){ list.forEach(p=>{const d=document.createElement("div");d.className="ph";d.innerHTML=`<b>${esc(p.es)}</b><span>${esc(p.en)}</span><span class="soft sm">${esc(p.say)}</span>${p.note?`<span class="sm">${esc(p.note)}</span>`:""}<div class="row"><button class="mini a">Play</button><button class="mini b">Slow</button><button class="mini c">Save to my lessons</button></div>`;
  d.querySelector(".a").onclick=()=>speak(p.es);d.querySelector(".b").onclick=()=>speak(p.es,"es",.6);const c=d.querySelector(".c");c.onclick=()=>{mine(p);c.textContent="Saved";c.disabled=true};el.append(d)}) }

$("fNew").onsubmit=async e=>{ e.preventDefault(); const v=$("iNew").value.trim(); if(!v)return; const b=e.target.querySelector("button"); b.disabled=true; $("nNew").textContent="Writing your scenario. This takes a few seconds.";
  try{ const r=await claudeJson(`Create a Spanish mini-lesson for an English-speaking beginner moving to Guatemala. Scenario: ${JSON.stringify(v)}. ${VAR} Return only JSON: {"title":"2-4 words in English","board":"1 Spanish word","goal":"what they'll be able to do, under 9 words, English","scene":"one-sentence role-play setup in English","p":[8 items like ${PF}]}. Phrases: 2 to 7 words, things the learner would really say, no blanks or placeholders.`);
    const p=okP(r.p); if(p.length<3)throw 0; D["x_"+now()]={title:String(r.title||v).slice(0,50),board:String(r.board||"NUEVO").toUpperCase().slice(0,16),goal:String(r.goal||"").slice(0,90),scene:String(r.scene||v).slice(0,300),p}; save(Object.keys(D).filter(k=>/^x_\d/.test(k)).pop()); $("iNew").value=""; $("nNew").textContent="Added to the end of your route."; draw();
  }catch(x){$("nNew").textContent=aiErr(x)} b.disabled=false };

/* ---------- Talk ---------- */
let T=null, lang="es-US", wait=false;
const rules=s=>`You are a warm, patient Spanish tutor doing a spoken role-play with an English-speaking beginner who is moving to Guatemala. Scenario: ${s.scene} Invent fresh details (names, place, a small twist) so it differs each time. ${VAR}
Target phrases: ${s.p.map(p=>plain(p.es)).join(" / ")}. Phrases they already know: ${known().slice(-60).join(" / ")||"none yet, so keep it extremely simple"}.
Rules: play the other person. Each turn: 1 or 2 short Spanish sentences at their level, ending with something to answer. All explaining is in English. Their messages come from speech recognition, so ignore punctuation and accents. If their Spanish has a real mistake, give the fix. If they write English or ask a question, answer it in "help" and give them the Spanish to try. If they're stuck, offer a line to say in "help".
Reply only with JSON: {"fix":null or {"better":"corrected Spanish","why":"short English reason"},"help":"English help or empty string","es":"your Spanish line","en":"its English meaning"}.`;
const msgs=()=>{const h=T.h.slice(-16);while(h[0]?.role==="assistant")h.shift();const s=stopOf(T.s);return [{role:"user",content:rules(s)+"\n\n"+(T.h.length>16?"Continue the role-play in progress.":"Begin when I say hello.")},{role:"assistant",content:'{"fix":null,"help":"","es":"","en":""}'},...h]};
const bubble=(m)=>{ const d=document.createElement("div"); if(m.role==="user"){d.className="msg me";d.textContent=m.show??m.content} else { let r={};try{r=JSON.parse(m.content)}catch{} d.className="col"; d.style.gap="8px";
  d.innerHTML=(r.fix?.better?`<div class="fix"><b>Better: ${esc(r.fix.better)}</b><p class="sm">${esc(r.fix.why)}</p></div>`:"")+(r.help?`<p>${esc(r.help)}</p>`:"")+`<div class="msg bot"><p class="es">${esc(r.es)}</p><p class="soft">${esc(r.en)}</p><div class="row" style="margin-top:8px"><button class="mini a">Play</button><button class="mini b">Slow</button></div></div>`;
  d.querySelector(".a").onclick=()=>speak(r.es);d.querySelector(".b").onclick=()=>speak(r.es,"es",.6)} $("log").append(d); return d };
function drawTalk(){ $("tPick").hidden=!!T; $("tRun").hidden=!T; $("log").textContent=""; if(T){$("tName").textContent=stopOf(T.s)?.title||"";T.h.forEach(m=>m.hide||bubble(m))} $("tNote").textContent=T&&micOff?MICMSG:"" }
function startTalk(id){ if(!stopOf(id))return; T={s:id,h:[]}; drawTalk(); say("Hola",true) }
async function say(text,hide){ if(wait||!T)return; wait=true; const run=T, m={role:"user",content:text}; if(hide)m.hide=1; T.h.push(m); if(!hide)bubble(m).scrollIntoView({block:"center"}); $("tNote").textContent="Your tutor is thinking"; $("tMic").disabled=true;
  let r=null; try{ r=await claudeJson(msgs().map(({role,content})=>({role,content}))); if(typeof r?.es!=="string")throw 0; if(run!==T)return;
    const a={role:"assistant",content:JSON.stringify({fix:r.fix?.better?{better:String(r.fix.better),why:String(r.fix.why||"")}:null,help:String(r.help||""),es:r.es,en:String(r.en||"")})}; T.h.push(a); bubble(a).scrollIntoView({block:"center"}); $("tNote").textContent=micOff?MICMSG:""; keep();
  }catch(e){ if(run===T){T.h.pop();$("tNote").textContent=aiErr(e);if(!hide)$("tIn").value=text;else{T=null;const n=aiErr(e);drawTalk();$("tNote").textContent=n}} return }
  finally{ wait=false; $("tMic").disabled=false }
  let live=true; if(r.fix?.why)live=await speak(r.fix.why,"en"); if(live&&r.fix?.better)live=await speak(r.fix.better); if(live&&r.help)live=await speak(r.help,"en"); if(live)live=await speak(r.es,"es",.9);
  if(live&&run===T&&$("tAuto").checked&&!micOff&&!$("talk").hidden)hear() }
let quiet=0; const hear=async()=>{ const run=T; $("tNote").textContent="Listening"; try{const h=await listen(lang,$("tMic"),$("tAuto").checked?12e3:0);quiet=0;say(h[0])}
  catch(e){ $("tNote").textContent=micErr(e); if(!$("tAuto").checked||e==="off"||e==="stop"||run!==T||!T)return; if(++quiet>6){quiet=0;$("tNote").textContent="Paused. Tap the mic to carry on.";return}
    const last=T.h.findLast(m=>m.role==="assistant"); if(last&&quiet%2===0)await speak(JSON.parse(last.content).es,"es",.9); else await wait_(400); if(run===T&&!$("talk").hidden&&!rec)hear() } };
$("tMic").onclick=hear; $("tForm").onsubmit=e=>{e.preventDefault();const v=$("tIn").value.trim();if(v&&!wait){$("tIn").value="";hush();say(v)}};
$("tList").onclick=e=>{const b=e.target.closest("[data-s]");if(b)startTalk(b.dataset.s)};
document.querySelector(".seg").onclick=e=>{const b=e.target.closest("[data-l]");if(b){lang=b.dataset.l;document.querySelectorAll(".seg button").forEach(x=>x.setAttribute("aria-pressed",x===b))}};
const leave=()=>{T=null;hush();(rec===EARS&&EARS?EARS.cancel():rec?.stop());drawTalk();keep()}; $("tQuit").onclick=leave;
$("tEnd").onclick=async()=>{ if(wait||!T)return; const run=T; if(T.h.filter(m=>m.role==="user"&&!m.hide).length<2)return $("tNote").textContent="Say a couple of things first, then finish."; wait=true; hush(); $("tEnd").disabled=true; $("tNote").textContent="Reviewing your conversation";
  try{ const r=await claudeJson(`Review this Spanish role-play by an English-speaking beginner. Transcript JSON: ${JSON.stringify(T.h.map(m=>[m.role,m.content]))}. Return only JSON: {"good":"one specific thing they did well, English","work":"the one thing to work on next, English","p":[3 to 5 items like ${PF}]}. The items are the corrected or most useful phrases to practice next, 2 to 8 words each, no placeholders.`);
    if(run!==T)return; T=null; drawTalk(); keep(); $("tPick").hidden=true; const L=$("log"); $("tRun").hidden=false; for(const c of $("tRun").children)if(c!==L)c.hidden=true;
    L.innerHTML=`<h2>How it went</h2><p><b>Good:</b> ${esc(r.good)}</p><p><b>Work on:</b> ${esc(r.work)}</p>`; phrases(L,okP(r.p)); const b=document.createElement("button");b.className="go";b.textContent="Pick another scenario";b.onclick=()=>{for(const c of $("tRun").children)c.hidden=false;drawTalk()};L.append(b); $("tNote").textContent=""; L.scrollIntoView();
  }catch(e){$("tNote").textContent=aiErr(e)} finally{wait=false;$("tEnd").disabled=false} };

/* ---------- Drive: one tap to start, then it runs by voice until told to stop ---------- */
let driving=0, lock=null; const nap=(ms,id)=>new Promise(r=>{const t=setTimeout(()=>{clearInterval(w);r()},ms),w=setInterval(()=>{if(id!==driving){clearTimeout(t);clearInterval(w);r()}},150)});
const gapLabel=()=>$("lGap").textContent=`${$("dGap").value} seconds to answer when the mic is off`; $("dGap").oninput=gapLabel; gapLabel();
const put=(c,t)=>{$("dCue").textContent=c;if(t!=null)$("dText").textContent=t};
const relock=async()=>{try{if(driving&&!document.hidden)lock=await navigator.wakeLock?.request("screen")}catch{}}; document.addEventListener("visibilitychange",relock);
function refill(seen){ const id=$("dSet").value, set=id&&stopOf(id), src=set?set.p.map((_,i)=>({s:set.id,i,c:card(set,i)})):all();
  const fresh=(set?src:(next()?next().p.map((_,i)=>({s:next().id,i,c:card(next(),i)})):[])).filter(x=>!(x.c?.b>0)&&!seen.has(x.s+x.i)).slice(0,3).map(x=>({s:x.s,i:x.i,m:"teach"}));
  const old=shuffle(src.filter(x=>x.c&&(x.c.b===0||now()>=x.c.d))).slice(0,4).map(x=>({s:x.s,i:x.i,m:"say"}));
  if(fresh.length||old.length)return [...old,...fresh];
  const k=src.filter(x=>x.c||seen.has(x.s+x.i)); return shuffle(k.length?k:src).slice(0,10).map(x=>({s:x.s,i:x.i,m:"say"})) }
async function drive(){ const id=driving=now(), on=()=>driving===id, seen=new Set(); let q=[], live=!!SR||!!EARS, deaf=0; $("dGo").textContent="Stop"; relock(); quietPacks(); if(EARS){hush();EARS.hold=true;put("Allow the microphone","Getting ready");try{await EARS.open();await EARS.load()}catch(e){live=false;micWhy=EARS.why||e;if(on())$("cOut").textContent=micErr(e)+" (code: "+micWhy+")"} if(!on())return;if(!live)await cue("nomic")}
  const answer=async p=>{ /* → array of transcripts, "silent", a command, or null when there is no mic */
    if(!live){put("Your turn");await nap($("dGap").value*1e3,id);return null}
    if(!EARS&&IOS&&syn&&!synBad){hush();await synth("Go","en",1.1,tok)} else await cue("ding"); if(!on())return null; put("Listening");
    try{ const h=await listen("es-US",null,11e3,p.es); deaf=0; const w=words(h[0]).join(" "); if(CMD[w]&&words(p.es).join(" ")!==w)return CMD[w]; put("Heard: "+h[0]); return h }
    catch(e){ if(!on())return null; if(e==="off"||e==="load"){live=false;await cue("nomic");return null} if(e==="deaf"&&++deaf>=3){live=false;await cue("nomic");return null} return "silent" } };
  const run=async(it,p)=>{ const es=plain(p.es), s=stopOf(it.s), was=pct(s);
    if(it.m==="teach"){ seen.add(it.s+it.i); put("New phrase",p.en); if(!await cue("newp")||!await speak(p.en,"en"))return; await nap(250,id); put("Listen",es); if(!on()||!await speak(es,"es",1))return; await nap(150,id); if(!on())return }
    else { put("How do you say",p.en); if(!await cue("how")||!await speak(p.en,"en"))return }
    for(let n=0;n<3&&on();n++){ const a=await answer(p); if(!on())return;
      if(a==="stop")return halt(true); if(a==="skip")return; 
      if(a==="again"){ put("Listen",es); await speak(es,"es",.6); if(!on())return; continue }
      if(a===null){ put("Listen",es); await speak(es); if(!on())return; put("Repeat it"); if(it.m==="teach")await cue("ding"); await nap($("dGap").value*700,id); if(it.m==="teach")q.splice(2,0,{...it,m:"say"}); return }
      if(a==="silent"){ put("Listen",es); await cue("silent"); if(!on())return; await speak(es); if(!on())return; await nap(300,id); if(it.m!=="teach"){mark(s,it.i,false);it.m="teach"} if(n===2)break; continue }
      const g=grade(p.es,a); put(g.ok?"Got it":"Heard: "+g.h,es);
      if(g.ok){ await cue("ok"); if(!on())return; if(it.m==="say"){mark(s,it.i,true);if(was<100&&pct(s)===100){await cue("full")}else if(n===0&&it.again)q.splice(6,0,{...it,again:0})} else q.splice(2,0,{s:it.s,i:it.i,m:"say",again:1}); return }
      if(it.m==="say"){mark(s,it.i,false);it.m="teach"}
      if(n===2)break;
      const x=g.out.find(o=>!o.free&&o.w&&o.s<1), w=x&&x.t.replace(/[¿?¡!.,]/g,"").toLowerCase();
      if(w){ if(!await cue("miss"))return; put("This word",w); if(!await speak(w,"es",1,"w"))return; if(!await cue("t"+tipNo(x.w)))return; await nap(200,id) }
      if(!on())return; put("Listen",es); if(!await speak(es,"es",.6))return; await nap(150,id); if(!on())return }
    if(on()){ await cue("later"); q.splice(3,0,{s:it.s,i:it.i,m:"say"}) } };
  if(live){put("Starting","Get ready");if(!await cue("intro")&&!on())return}
  while(on()){ if(!q.length)q=refill(seen); const it=q.shift(), p=it&&stopOf(it.s)?.p[it.i]; if(!p){await nap(500,id);continue} touch=now(); await run({...it},p); await nap(700,id) } }
const quietPacks=()=>{for(const n of["sys","words",...COURSE.map(s=>s.id)])pack(n).catch(()=>{})};
const halt=voice=>{if(!driving)return;driving=0;hush();if(EARS){EARS.hold=false;EARS.cancel();EARS.close()}lock?.release?.().catch(()=>{});lock=null;$("dGo").textContent="Start";put("Stopped","Press start and talk");save("meta");if(voice===true)cue("bye")};
$("dGo").onclick=()=>driving?halt():drive();
$("dTalk").onclick=()=>{halt();$("tAuto").checked=true;location.hash="talk";setTimeout(()=>startTalk($("dSet").value||(next()||COURSE[0]).id),50)};
$("cSnd").onclick=async()=>{$("cOut").textContent="Playing. You should hear a Spanish greeting.";await speak("Buenos días");$("cOut").textContent=speak.heard?"Sound played. If you heard nothing, turn the volume up, flip silent mode off, and check it isn't going to a Bluetooth device.":"Your browser refused to play sound here."};
$("cMic").onclick=async()=>{$("cOut").textContent="Say “buenos días” now. The bar should move when you talk.";try{const h=await listen("es-US",null,12e3,"buenos días");$("cOut").textContent="Mic works. I heard: "+h[0]}catch(e){$("cOut").textContent=(e==="off"||e==="load"?micErr(e):EARS?"The mic is on but I didn't hear Spanish words. Get closer and try again.":"The mic opened but sent back no words. Close the browser fully, reopen it, and try once more.")+" (code: "+(micWhy||e)+")"}};
$("cLink").onclick=async()=>{const u="";try{await navigator.clipboard.writeText(u);$("cOut").textContent="Copied. Paste it into Safari or Chrome."}catch{$("cOut").textContent=u}};
if(!INCLAUDE)document.querySelectorAll("[data-ai]").forEach(e=>e.hidden=true);
const script=()=>{const n=next()||COURSE[0], d=due().slice(0,10).map(x=>stopOf(x.s).p[x.i]); return `Be my hands-free Spanish tutor. I only speak English, I'm a beginner, and I'm moving to Guatemala. I'm driving, so keep every turn short, never ask me to look at the screen, and go quiet if I say "pause".

How to run it:
- Explain everything in English. Use Guatemalan Spanish with usted.
- First quiz me: say the English, wait for me to say the Spanish. If I'm wrong or unclear, tell me in English what was off, say it slowly, and have me repeat it.
- Then role-play this scene, one short line at a time: ${n.scene} Make up new details each time.
- If I ask "how do I say...", tell me, give one example of when I'd use it, and have me say it.
- End by retesting the ones I missed.

Phrases to work on: ${[...new Set([...d,...n.p])].map(p=>plain(p.es)+" = "+p.en).join("; ")}

Start now with the first phrase.`};
$("dCopy").onclick=async()=>{$("dScript").value=script();try{await navigator.clipboard.writeText($("dScript").value);$("dCopy").textContent="Copied"}catch{$("dScript").focus();$("dScript").select();$("dCopy").textContent="Press copy on the selected text"}setTimeout(()=>$("dCopy").textContent="Copy tutor script",3e3)};

/* ---------- Ask ---------- */
const EX=["How do I say I'm running late?","When do I use ser or estar?","How do I politely say no?"];
$("aEx").innerHTML=EX.map((x,i)=>`<button class="mini" data-x="${i}">${x}</button>`).join(""); $("aEx").onclick=e=>{const b=e.target.closest("[data-x]");if(b){$("aIn").value=EX[b.dataset.x];ask()}};
let asking=false; async function ask(){ const q=$("aIn").value.trim(); if(!q||asking)return; asking=true; $("aNote").textContent="Thinking";
  try{ const r=await claudeJson(`You are a Spanish tutor. The learner speaks only English, is a beginner, and is moving to Guatemala. Question: ${JSON.stringify(q)}. ${VAR} Return only JSON: {"answer":"clear English explanation, at most 4 short sentences, plain text","p":[1 to 4 items like ${PF}; vary by situation, such as formal vs friends, and say which in note],"talk":[4 short lines like {"who":"You or Them","es":"","en":""} showing it in a real conversation]}.`);
    const O=$("aOut"); O.innerHTML=`<h2>${esc(q)}</h2><p>${esc(r.answer)}</p>`; phrases(O,okP(r.p)); const t=(Array.isArray(r.talk)?r.talk:[]).filter(x=>x?.es); if(t.length){const d=document.createElement("div");d.className="col";d.innerHTML=`<h3>In a conversation</h3>`+t.map(x=>`<div class="msg ${x.who==="You"?"me":"bot"}"><b>${esc(x.es)}</b><br>${esc(x.en)}</div>`).join("")+`<button>Play the conversation</button>`;d.querySelector("button").onclick=async()=>{for(const x of t)if(!await speak(x.es,"es",.9))break};O.append(d)} $("aNote").textContent=""; $("aIn").value="";
  }catch(e){$("aNote").textContent=aiErr(e)} asking=false }
$("aForm").onsubmit=e=>{e.preventDefault();ask()}; $("aMic").onclick=()=>{$("aNote").textContent="Listening";listen("en-US",$("aMic")).then(h=>{$("aIn").value=h[0];ask()},e=>$("aNote").textContent=micErr(e))};

/* ---------- tabs and restore ---------- */
const tab=()=>{const h=(INCLAUDE?["route","talk","drive","ask"]:["route","drive"]).includes(location.hash.slice(1))?location.hash.slice(1):"route"; document.querySelectorAll(".tab").forEach(t=>t.hidden=t.id!==h); document.querySelectorAll("nav a").forEach(a=>a.hash==="#"+h?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current")); if(h!=="drive")halt(); hush(); if(h==="route"||h==="drive")draw(); scrollTo(0,0)};
addEventListener("hashchange",tab); draw(); tab();
try{const v=JSON.parse(sessionStorage.camino||"null"); if(v&&now()-v.at<9e5){ if(v.T&&stopOf(v.T.s)){T=v.T} if(v.Q&&v.Q.items.every(x=>stopOf(x.s))){Q=v.Q;$("ses").hidden=false;show()} }}catch{} drawTalk();
}
