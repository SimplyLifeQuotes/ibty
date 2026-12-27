/* On-device Spanish listener: opens the mic itself and recognizes speech inside the page (Vosk, small Spanish model).
   Nothing recorded leaves the phone. Three passes hear each answer: open vocabulary, lesson words only, and whole lesson phrases. */
const Ears=(()=>{
  const MODEL="model/vosk-model-small-es-0.3.tar.gz";
  let ctx=null, stream=null, node=null, model=null, loading=null, recs=null, cur=null, idle=0; const E={onStatus(){},onLevel(){},hold:false,ok:!!(navigator.mediaDevices?.getUserMedia&&window.WebAssembly)};
  const norm=s=>s.toLowerCase().replace(/[^a-záéíóúüñ ]/g,"").replace(/\s+/g," ").trim();
  const script=u=>new Promise((r,j)=>{const s=document.createElement("script");s.src=u;s.onload=r;s.onerror=()=>j("load");document.head.append(s)});
  E.load=()=>loading||=(async()=>{ E.onStatus("Getting the Spanish listener ready. The first time is a 40 MB download, so use Wi-Fi if you can.");
    if(!window.Vosk)await script("vosk.js");
    model=await new Promise((r,j)=>{const m=new Vosk.Model(new URL(MODEL,location.href).href,-1),t=setTimeout(()=>j("load"),3e5);m.on("load",x=>{clearTimeout(t);x.result?r(m):j("load")});m.on("error",()=>{if(!m.ready){clearTimeout(t);j("load")}})});
    E.onStatus(""); return model })().catch(e=>{loading=null;E.onStatus("");throw e});
  /* call straight from a tap the first time */
  E.open=async()=>{ if(!E.ok)throw "off"; clearTimeout(idle); ctx||=new (window.AudioContext||window.webkitAudioContext)(); const run=ctx.resume().catch(()=>{});
    if(!stream||stream.getAudioTracks()[0]?.readyState!=="live"){ E.close();
      try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})}catch(e){E.why=e.name;throw "off"}
      node=ctx.createScriptProcessor(4096,1,1); const src=ctx.createMediaStreamSource(stream), mute=ctx.createGain(); mute.gain.value=0; node.src=src; src.connect(node); node.connect(mute); mute.connect(ctx.destination);
      node.onaudioprocess=e=>{ const d=e.inputBuffer.getChannelData(0); if(!cur)return; let s=0;for(let i=0;i<d.length;i+=8)s+=d[i]*d[i]; E.onLevel(Math.min(1,Math.sqrt(s*8/d.length)*7)); cur.feed(new Float32Array(d)) } }
    await Promise.race([run,new Promise(r=>setTimeout(r,800))]) };
  E.close=()=>{ try{node&&(node.onaudioprocess=null,node.src.disconnect(),node.disconnect())}catch{} stream?.getTracks().forEach(t=>t.stop()); stream=node=null };
  E.cancel=()=>cur?.end("stop");
  const build=(phrases,extra)=>{ const P=[...new Set(phrases.map(norm).filter(Boolean))], W=[...new Set(P.flatMap(p=>p.split(" ")))], sr=ctx.sampleRate;
    recs=[undefined,JSON.stringify([...W,...extra,"[unk]"]),JSON.stringify([...P,...extra,"[unk]"])].map(g=>{const r=new model.KaldiRecognizer(sr,g),o={r,n:0,text:"",part:"",done:null}; const got=t=>{o.n--;if(t)o.text+=" "+t;if(o.n===0&&o.done){const f=o.done;o.done=null;f()}};
      r.on("result",m=>{o.part="";got(m.result.text)}); r.on("partialresult",m=>{o.part=m.result.partial||"";got()}); return o}) };
  /* → {free,words,phrase}; throws "silent", "off", "load" or "stop" */
  E.listen=async({phrases,extra=[],expect=3,wait=8000,max=13000})=>{ await E.open(); await E.load(); if(!recs)build(phrases,extra); await new Promise(r=>setTimeout(r,120));
    for(const o of recs){o.text="";o.part="";o.n=0}
    const why=await new Promise(done=>{ const t0=Date.now(); let last="",at=t0,heard=0; const fin=w=>{if(!cur)return;clearInterval(tick);cur=null;E.onLevel(0);done(w)};
      cur={end:fin,feed:d=>{for(const o of recs){o.n++;o.r.acceptWaveformFloat(d,ctx.sampleRate)}heard++}};
      const tick=setInterval(()=>{ const now=Date.now(), s=recs.map(o=>(o.text+" "+o.part).trim()).join("|"); if(s!==last){last=s;at=now}
        const best=Math.max(...recs.map(o=>(o.text+" "+o.part).replace(/\[unk\]/g,"").trim().split(/\s+/).filter(Boolean).length));
        if(best&&now-at>(best>=expect?800:1500))fin("ok"); else if(!best&&now-t0>wait)fin(heard?"silent":"dead"); else if(now-t0>max)fin("ok") },80) });
    await Promise.all(recs.map(o=>new Promise(r=>{o.done=r;o.n++;o.r.retrieveFinalResult();setTimeout(r,5000)})));
    if(!E.hold)idle=setTimeout(()=>{if(!E.hold&&!cur)E.close()},2e4);
    if(why==="dead"){E.close();E.why="no audio from mic";throw "off"} if(why!=="ok")throw why;
    const [free,words,phrase]=recs.map(o=>o.text.replace(/\[unk\]/g,"").replace(/\s+/g," ").trim()); if(!words&&!phrase)throw "silent"; return {free,words,phrase} };
  E.norm=norm; return E })();
