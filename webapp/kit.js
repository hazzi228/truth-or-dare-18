/* Общие вещи мини-игр для двоих на одном телефоне. */
"use strict";
const tg = window.Telegram?.WebApp;
function fitVh(){ const h=(tg?.viewportStableHeight)||window.visualViewport?.height||innerHeight; if(h) document.documentElement.style.setProperty("--vh",h+"px"); }
fitVh(); addEventListener("resize",fitVh); try{ tg?.onEvent?.("viewportChanged",fitVh); }catch(e){}
try{ tg?.ready(); tg?.expand(); tg?.setHeaderColor?.("#140a14"); tg?.setBackgroundColor?.("#140a14"); }catch(e){}
const $ = id => document.getElementById(id);
const store = {   // общий с «Правдой или действием»: имена и пол вводятся один раз
  get(k,d){ try{ const v=localStorage.getItem("tod18_"+k); return v?JSON.parse(v):d; }catch(e){ return d; } },
  set(k,v){ try{ localStorage.setItem("tod18_"+k, JSON.stringify(v)); }catch(e){} },
};
if(!store.get("adult",false)) location.replace("index.html");
if(tg?.BackButton){ tg.BackButton.show(); tg.BackButton.onClick(()=>{ if(confirm("Выйти из игры?")) location.href="index.html?menu=1"; }); }

/* ---------- мелочи ---------- */
function toast(m,ms=2200){ const t=$("toast"); t.textContent=m; t.classList.add("on"); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove("on"),ms); }
const VIB={light:15,medium:30,heavy:[40,30,60],soft:15,success:[30,60,30],warning:[60,40,60],error:[80,40,80]};
const hasTgHaptic=()=>!!(tg?.HapticFeedback && tg.isVersionAtLeast?.("6.1"));
const vib=p=>{ try{ if(navigator.userActivation?.hasBeenActive!==false) navigator.vibrate?.(p); }catch(e){} };
const haptic=(t="light")=>{ if(hasTgHaptic()){ try{ tg.HapticFeedback.impactOccurred(t); return; }catch(e){} } vib(VIB[t]||20); };
const notify=t=>{ if(hasTgHaptic()){ try{ tg.HapticFeedback.notificationOccurred(t); return; }catch(e){} } vib(VIB[t]||40); };
const shuffle=a=>{ for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
const pick=a=>a[Math.floor(Math.random()*a.length)];

/* ---------- звук ---------- */
let audio=null, sound=store.get("sound",true);
try{ if(navigator.audioSession) navigator.audioSession.type="playback"; }catch(e){}
const unlock=()=>{
  if(!audio){ try{ audio=new (window.AudioContext||window.webkitAudioContext)();
    const b=audio.createBuffer(1,1,22050), s=audio.createBufferSource(); s.buffer=b; s.connect(audio.destination); s.start(0); }catch(e){} }
  if(audio && audio.state!=="running") audio.resume().catch(()=>{});
};
["pointerdown","touchend","click"].forEach(t=>document.addEventListener(t,unlock,{passive:true}));
function tone(f,t0,dur,type="triangle",vol=.16,slide){
  if(!isFinite(f)) return;
  if(!audio||!sound) return; const t=audio.currentTime+t0, o=audio.createOscillator(), g=audio.createGain();
  o.type=type; o.frequency.setValueAtTime(f,t); if(slide) o.frequency.exponentialRampToValueAtTime(slide,t+dur);
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol,t+.015); g.gain.exponentialRampToValueAtTime(.001,t+dur);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t+dur+.05);
}
function noise(t0,dur,vol=.12){
  if(!audio||!sound) return; const n=audio.createBuffer(1,audio.sampleRate*dur,audio.sampleRate), d=n.getChannelData(0);
  for(let i=0;i<d.length;i++) d[i]=(Math.random()*2-1)*(1-i/d.length);
  const s=audio.createBufferSource(), g=audio.createGain(), f=audio.createBiquadFilter(); f.type="bandpass"; f.frequency.value=1800;
  s.buffer=n; g.gain.value=vol; s.connect(f).connect(g).connect(audio.destination); s.start(audio.currentTime+t0);
}
const sfx={
  dice:()=>{ for(let i=0;i<7;i++) noise(i*.07,.05,.1); },
  step:(i=0)=>tone(520+i*40,0,.09,"sine",.1),
  flip:()=>{ noise(0,.12,.14); tone(700,.02,.08,"sine",.06); },
  good:()=>{ tone(660,0,.12,"triangle",.16); tone(990,.1,.2,"triangle",.16); },
  bad:()=>{ tone(300,0,.25,"sine",.16,140); },
  fanfare:()=>[[523.25,0],[659.25,.12],[783.99,.24],[1046.5,.36],[783.99,.56],[1046.5,.68]].forEach(([f,s],i)=>tone(f,s,i>3?.5:.22,i<4?"triangle":"square",i<4?.18:.08)),
  sad:()=>[[392,0],[349.2,.18],[311.1,.36],[261.6,.56]].forEach(([f,s],i)=>tone(f,s,i===3?.6:.25,"triangle",.14)),
  win:()=>[[523.25,0],[659.25,.15],[783.99,.3],[1046.5,.45],[1318.5,.6],[1046.5,.8],[1318.5,.95],[1568,1.1]].forEach(([f,s],i)=>tone(f,s,i>5?.6:.25,"triangle",.16)),
  boost:()=>tone(400,0,.4,"sawtooth",.07,1200),
  drop:()=>tone(900,0,.45,"sawtooth",.07,200),
  beep:()=>tone(1200,0,.1,"square",.06),
  done:()=>{ tone(880,0,.15,"triangle",.16); tone(1320,.15,.3,"triangle",.16); },
};
function soundBtn(el){ el.classList.toggle("mute",!sound); el.onclick=()=>{ sound=!sound; store.set("sound",sound); el.classList.toggle("mute",!sound); }; }
function confetti(cols){
  cols=cols||["#ff2e7e","#ffd166","#3de0ff","#ff8a3d","#fff","#b79bff"];
  for(let i=0;i<44;i++){ const p=document.createElement("i"); p.className="cf";
    const a=Math.random()*Math.PI*2, r=110+Math.random()*190;
    p.style.cssText=`background:${cols[i%cols.length]};--x:${Math.cos(a)*r}px;--y:${Math.sin(a)*r+80}px;--r:${Math.random()*720}deg;animation-delay:${Math.random()*.15}s`;
    document.body.appendChild(p); setTimeout(()=>p.remove(),1900); }
}
function burst(){
  const cols=["#ffd166","#ff2e7e","#3de0ff","#fff","#ff8a3d"];
  const cx=innerWidth*(.15+Math.random()*.7), cy=innerHeight*(.12+Math.random()*.35), col=pick(cols);
  for(let i=0;i<24;i++){ const p=document.createElement("i"); p.className="fw"; const a=i/24*Math.PI*2, r=55+Math.random()*35;
    p.style.cssText=`left:${cx}px;top:${cy}px;background:${col};box-shadow:0 0 6px ${col};--x:${Math.cos(a)*r}px;--y:${Math.sin(a)*r}px`;
    document.body.appendChild(p); setTimeout(()=>p.remove(),1400); }
}

/* ---------- одежда ---------- */
const P={
  tee:'<path d="M16 8 L7 13 L3 22 L11 25 L13 21 V42 H35 V21 L37 25 L45 22 L41 13 L32 8 Q24 15 16 8 Z"/>',
  hoodie:'<path d="M16 9 Q24 1 32 9 L40 13 L45 39 L38 40 L35 25 V43 H13 V25 L10 40 L3 39 L8 13 Z"/><path d="M18 33 H30 V39 H18Z" fill="#0003"/><path d="M17 9 Q24 18 31 9" fill="none" stroke="#0004" stroke-width="2.5"/>',
  pants:'<path d="M11 5 H37 L39 44 H28 L24 17 L20 44 H9 Z"/><path d="M11 10 H37" stroke="#0004" stroke-width="2.5"/>',
  socks:'<path d="M15 4 H28 V25 L37 31 Q42 36 37 42 Q33 45 28 42 L17 35 Q13 32 14 28 Z"/><path d="M15 9 H28 M15 13.5 H28" stroke="#0004" stroke-width="2.5"/>',
  boxers:'<path d="M7 11 H41 L43 37 H28 L24 26 L20 37 H5 Z"/><path d="M7 16.5 H41" stroke="#0004" stroke-width="2.5"/>',
  panties:'<path d="M6 13 H42 Q39 24 30 30 L27 38 H21 L18 30 Q9 24 6 13 Z"/><path d="M6 13 Q24 21 42 13" fill="none" stroke="#0004" stroke-width="2.5"/>',
  bra:'<path d="M5 24 Q8 13 17 14 Q23 15 24 24 Q25 15 31 14 Q40 13 43 24 Q43 32 33 32 Q26 32 24 27 Q22 32 15 32 Q5 32 5 24 Z"/><path d="M12 15 L14 5 M36 15 L34 5" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>',
  cap:'<path d="M7 31 Q7 14 24 14 Q39 14 40 29 L46 33 Q44 37 37 36 L9 36 Q7 35 7 31Z"/><circle cx="24" cy="12.5" r="2.5"/>',
  watch:'<rect x="17" y="3" width="14" height="10" rx="3"/><rect x="17" y="35" width="14" height="10" rx="3"/><circle cx="24" cy="24" r="13"/><path d="M24 17 V24 L29 27" fill="none" stroke="#0005" stroke-width="2.5" stroke-linecap="round"/>',
  belt:'<rect x="3" y="18" width="42" height="12" rx="3"/><rect x="17" y="13" width="14" height="22" rx="3" fill="#0003" stroke="#fff" stroke-width="3"/><path d="M7 24 H13 M35 24 H41" stroke="#0004" stroke-width="2.5"/>',
  tank:'<path d="M15 5 H20 Q20 14 24 14 Q28 14 28 5 H33 Q33 14 38 18 V43 H10 V18 Q15 14 15 5 Z"/>',
  earrings:'<circle cx="14" cy="8" r="3.5"/><circle cx="34" cy="8" r="3.5"/><path d="M14 12 L7 28 Q14 40 21 28 Z M34 12 L27 28 Q34 40 41 28 Z"/>',
  top:'<path d="M15 8 L6 14 L9 22 L14 20 V34 Q24 38 34 34 V20 L39 22 L42 14 L33 8 Q24 16 15 8 Z"/>',
  stockings:'<path d="M14 3 H26 V30 L34 36 Q38 40 34 44 Q31 46 27 44 L16 37 Q13 35 13 31 Z"/><path d="M14 9 H26" stroke="#0004" stroke-width="3"/>',
};
P.jeans=P.pants;
const C={
  cap:["#e0a52a","#ffe08a","кепку","Кепка"], watch:["#7d8db8","#d6def5","часы","Часы"], socks:["#16b981","#7ff0be","носки","Носки"],
  hoodie:["#7b5cff","#b79bff","кофту","Кофта"], tee:["#ff8a3d","#ffc15e","футболку","Футболка"], pants:["#2f7bff","#62c6ff","штаны","Штаны"],
  belt:["#a0522d","#e0965a","ремень","Ремень"], tank:["#00a6c8","#7fe6ff","майку","Майка"], boxers:["#ff2e7e","#ff86b6","трусы","Трусы"],
  earrings:["#c06bff","#ecc2ff","серёжки","Серёжки"], top:["#ff8a3d","#ffc15e","топ","Топ"], jeans:["#2f7bff","#62c6ff","джинсы","Джинсы"],
  stockings:["#0ea5e9","#a5f3fc","чулки","Чулки"], bra:["#d92f86","#ff86a8","лифчик","Лифчик"], panties:["#ff2e7e","#ffa3cb","трусики","Трусики"],
};
const ORDER={m:["cap","watch","hoodie","belt","tee","socks","pants","tank","boxers"], f:["earrings","cap","hoodie","top","socks","jeans","stockings","bra","panties"]};
const LEVEL_SET={m:[["cap","watch","socks","hoodie"],["tee","pants","belt"],["tank","boxers"]], f:[["earrings","cap","socks","hoodie"],["top","jeans","stockings"],["bra","panties"]]};
const clothes=(g,l)=>{ const have=new Set(LEVEL_SET[g].slice(0,l).flat()); return ORDER[g].filter(k=>have.has(k)); };
const ico=k=>`<svg viewBox="0 0 48 48">${P[k]}</svg>`;
const vars=k=>`--i1:${C[k][0]};--i2:${C[k][1]}`;

/* ---------- имена и пол ---------- */
const FEM_SOFT=["нинель","адель","ассоль","рахиль","изабель","жизель","эсфирь","юдифь","любовь"];
function decline(name, c, fem=null){
  if(!c || !/^[А-Яа-яЁё]+$/.test(name)) return name;
  const low=name.toLowerCase(), last=low.slice(-1), prev=low.slice(-2,-1), st=name.slice(0,-1), hush="жшщчц";
  if(low.endsWith("ия")) return st+{р:"и",д:"и",в:"ю",т:"ей",п:"и"}[c];
  if(last==="а") return st+{р:"гкхжшщч".includes(prev)?"и":"ы",д:"е",в:"у",т:hush.includes(prev)?"ей":"ой",п:"е"}[c];
  if(last==="я") return st+{р:"и",д:"е",в:"ю",т:prev==="ь"?"ёй":"ей",п:"е"}[c];
  if(last==="й") return st+{р:"я",д:"ю",в:"я",т:"ем",п:low.endsWith("ий")?"и":"е"}[c];
  if(last==="ь"){
    if(fem===true || (fem==null && FEM_SOFT.includes(low))) return st+{р:"и",д:"и",в:"ь",т:"ью",п:"и"}[c];
    return st+{р:"я",д:"ю",в:"я",т:"ем",п:"е"}[c];
  }
  if(fem===true && "бвгджзклмнпрстфхцчшщ".includes(last)) return name;
  if("бвгджзклмнпрстфхцчшщ".includes(last)) return name+{р:"а",д:"у",в:"а",т:hush.includes(last)?"ем":"ом",п:"е"}[c];
  return name;
}
// «угадал(а)» → по полу
const gf=(w,g)=>w.replace(/(\S+?)\((а|ла|ась|на)\)/g,(_,b,suf)=> g==="f" ? (suf==="ась"?b.replace(/ся$/,"")+"ась":suf==="на"?b.replace(/ен$/,"")+"на":b+suf) : b);
// Текст задания: {P} имя партнёра, {P_в}/{P_д}/{P_р}/{P_т} — падежи; {его} {ему} {он} {него} {нему} {ним} {нём} — местоимения партнёра; слова(а) — по полу того, чей ход
function fill(text, me, partner){
  const f=partner.g==="f", nm=partner.name;
  const pr={"его":f?"её":"его","ему":f?"ей":"ему","он":f?"она":"он","него":f?"неё":"него","нему":f?"ней":"нему","ним":f?"ней":"ним","нём":f?"ней":"нём"};
  return gf(text.replace(/\{P(?:_(в|д|р|т))?\}/g,(_,c)=>c?decline(nm,c,f):nm).replace(/\{(его|ему|он|него|нему|ним|нём)\}/g,(_,k)=>pr[k]), me.g);
}
function initPlayers(){
  const names=store.get("names",["",""]), gs=store.get("genders",["",""]);
  const inputs=[$("n1"),$("n2")];
  inputs.forEach((e,i)=>e.value=names[i]||"");
  document.querySelectorAll(".sx2").forEach((box,i)=>{
    const draw=()=>box.querySelectorAll("button").forEach(b=>b.classList.toggle("on",b.dataset.g===gs[i]));
    box.querySelectorAll("button").forEach(b=>b.onclick=()=>{ gs[i]=b.dataset.g; store.set("genders",gs); haptic(); draw(); });
    draw();
  });
  return ()=>{
    const n=inputs.map(e=>e.value.trim());
    if(!n[0]||!n[1]){ toast("Впишите оба имени"); (n[0]?inputs[1]:inputs[0]).focus(); return null; }
    if(n[0].toLowerCase()===n[1].toLowerCase()){ toast("Имена должны быть разными"); return null; }
    if(!gs[0]||!gs[1]){ toast("Выберите пол обоим: ♂ или ♀"); return null; }
    store.set("names",n); unlock();
    return [{name:n[0],g:gs[0]},{name:n[1],g:gs[1]}];
  };
}

/* ---------- желания победителю ---------- */
const WISH={
  m:["Сделай мне минет — медленно, пока я не скажу «хватит»","Сядь мне на лицо","Встань на колени и возьми в рот","Оседлай меня — темп выбираю я","Поза 69 — до самого финала","Секс сзади — у зеркала","Медленный стриптиз для меня под музыку","Массаж всего тела с маслом — с продолжением"],
  f:["Сделай мне куни, пока я не кончу","Дай мне сесть тебе на лицо","Встань на колени и ласкай меня языком","Я сверху, а ты не двигаешься без разрешения","Поза 69 — до самого финала","Возьми меня сзади — у зеркала","Медленный стриптиз для меня под музыку","Массаж всего тела с маслом — с продолжением"],
};
function wishBox(el, winner, loser){
  let i=Math.floor(Math.random()*8);
  const draw=()=>{ const list=WISH[winner.g==="f"?"f":"m"].filter(w=>!(loser.g==="f"&&w.startsWith("Возьми меня сзади")));
    el.innerHTML=`<small>${winner.name} загадывает желание для ${decline(loser.name,"р",loser.g==="f")}. Например:</small>«${list[i%list.length]}»<button class="wnext">↻ Другое желание</button>`;
    el.querySelector(".wnext").onclick=()=>{ i++; haptic(); draw(); }; };
  draw();
}

/* ---------- карточка задания снизу ---------- */
// sheet({tag, who, text, s, zc, done:"Сделано ✓", skip:"Пропустить"|null}) → Promise<"done"|"skip">
let sheetTimer=0;
function sheet(o){
  let el=$("sheet");
  if(!el){ el=document.createElement("div"); el.className="sheet"; el.id="sheet";
    el.innerHTML='<div class="cd"><span class="tag" id="shTag"></span><h3 id="shWho"></h3><p id="shText"></p><button class="btn gh tm" id="shTimer" hidden></button><div class="tools" id="shTools"><button class="btn gh" id="shSkip"></button><button class="btn" id="shDone"></button></div></div>';
    document.body.appendChild(el); }
  el.style.setProperty("--zc",o.zc||"#ff2e7e");
  $("shTag").textContent=o.tag||""; $("shTag").hidden=!o.tag; $("shWho").textContent=o.who||""; $("shText").textContent=o.text;
  const tb=$("shTimer"); clearInterval(sheetTimer); tb.classList.remove("run"); tb.style.removeProperty("--p");
  if(o.s){ tb.hidden=false; tb.textContent=`▶ Запустить таймер · ${o.s} сек`;
    tb.onclick=()=>{ let left=o.s; tb.classList.add("run"); tb.onclick=null;
      const tick=()=>{ tb.textContent=left>0?`⏱ ${left} сек`:"⏰ Время!"; tb.style.setProperty("--p",((o.s-left)/o.s*100)+"%");
        if(left<=3&&left>0) sfx.beep(); if(left<=0){ clearInterval(sheetTimer); sfx.done(); notify("success"); } left--; };
      tick(); sheetTimer=setInterval(tick,1000); }; } else tb.hidden=true;
  $("shSkip").hidden=!o.skip; $("shSkip").textContent=o.skip||""; $("shTools").classList.toggle("one",!o.skip);
  $("shDone").textContent=o.done||"Сделано ✓";
  el.classList.add("on"); sfx.flip(); haptic("medium");
  return new Promise(res=>{
    const close=r=>{ clearInterval(sheetTimer); el.classList.remove("on"); haptic("light"); setTimeout(()=>res(r),250); };
    $("shDone").onclick=()=>close("done"); $("shSkip").onclick=()=>close("skip");
  });
}
// «снимай»-модалка (разметка .strip создаётся сама)
function stripShow(k, who, left, sad){
  let s=$("kstrip");
  if(!s){ s=document.createElement("div"); s.className="strip"; s.id="kstrip";
    s.innerHTML='<div class="rays"></div><div class="cd"><div class="big" id="ksBig"></div><div class="who" id="ksWho"></div><div class="what" id="ksWhat"></div><div class="left" id="ksLeft"></div><div class="tap">нажми, чтобы продолжить</div></div>';
    document.body.appendChild(s); }
  s.classList.toggle("sad",!!sad);
  $("ksBig").style.cssText=vars(k); $("ksBig").innerHTML=ico(k); $("ksWho").textContent=who; $("ksWhat").textContent=C[k][2]; $("ksLeft").textContent=left;
  s.classList.add("on"); sad?sfx.sad():sfx.fanfare(); notify(sad?"warning":"success"); confetti(sad?["#ff2e7e","#ff86b6","#b79bff","#fff"]:null);
  return new Promise(res=>{ let done=false; const close=()=>{ if(done) return; done=true; s.classList.remove("on"); setTimeout(res,300); }; s.onclick=close; setTimeout(close,3400); });
}
const TOKC=[["#3d6bff","#6fc3ff"],["#ff2e7e","#ff9ac8"]];
function whoHtml(PL,turn,sub){ return PL.map((p,i)=>`<div class="pc2${i===turn?" on":""}" style="--pc:${TOKC[i][1]}"><span class="av2" style="--t1:${TOKC[i][0]};--t2:${TOKC[i][1]}">${p.name[0].toUpperCase()}</span><div>${p.name}${sub?`<br><small>${sub(p,i)}</small>`:""}</div></div>`).join(""); }
function showScr(id){ document.querySelectorAll(".scr").forEach(s=>s.classList.toggle("on",s.id===id)); scrollTo(0,0); }
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let fwT=0;
function fireworks(){ burst(); clearInterval(fwT); fwT=setInterval(burst,900); setTimeout(()=>clearInterval(fwT),10000); }
const CROWN='<svg class="crown" viewBox="0 0 120 96"><defs><linearGradient id="gc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3b8"/><stop offset="1" stop-color="#ffb020"/></linearGradient></defs><path d="M10 80 L4 22 L34 46 L60 8 L86 46 L116 22 L110 80 Z" fill="url(#gc)" stroke="#e09a1a" stroke-width="3" stroke-linejoin="round"/><rect x="10" y="80" width="100" height="12" rx="4" fill="#ffb020"/><circle cx="60" cy="56" r="9" fill="#ff2e7e"/><circle cx="32" cy="62" r="6" fill="#3de0ff"/><circle cx="88" cy="62" r="6" fill="#3de0ff"/></svg>';
const SETUP_PLAYERS='<div class="pl"><input class="in" id="n1" maxlength="20" placeholder="Имя первого игрока"><div class="sx2"><button data-g="m">♂</button><button data-g="f">♀</button></div></div><div class="pl"><input class="in" id="n2" maxlength="20" placeholder="Имя второго игрока"><div class="sx2"><button data-g="m">♂</button><button data-g="f">♀</button></div></div>';
const SND_BTN='<button class="snd" id="snd" aria-label="Звук"><svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="#fff" stroke="none"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg></button>';
// уровни одежды для стрип-игр
const STRIP_LV=[["Лёгкий","кепка, носки, кофта…"],["Средний","до белья"],["Грязный","до полной наготы"]];
function levelPicker(el,key,labels=STRIP_LV){
  let lv=store.get(key,labels.length);
  const draw=()=>{ el.innerHTML=labels.map(([a,b],i)=>`<div class="lvl${lv===i+1?" on":""}" data-l="${i+1}"><div class="h">${a}<i>${b}</i></div></div>`).join("");
    el.querySelectorAll(".lvl").forEach(e=>e.onclick=()=>{ lv=+e.dataset.l; store.set(key,lv); haptic(); draw(); }); };
  draw(); return ()=>lv;
}
