'use strict';
(()=>{
  const $=sel=>document.querySelector(sel);
  const scene=$('#scene'),card=$('#card'),form=$('#sender'),field=$('#name'),hint=$('#hint');
  const label=$('button span'),button=$('button'),link=$('#url'),status=$('output');
  const sensor=new CardMotion();
  const version=$('meta[name=version]').content;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),touch=matchMedia('(pointer:coarse)').matches;
  const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('fr',{granularity:'grapheme'}):null;
  function clean(raw){
    const text=raw.slice(0,512).normalize('NFC').replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'');
    return segmenter?[...segmenter.segment(text)].slice(0,24).map(v=>v.segment).join(''):[...text].slice(0,24).join('');
  }
  function recipient(){
    const hash=new URLSearchParams(location.hash.slice(1)),q=new URLSearchParams(location.search);
    return clean(hash.get('pour')||q.get('pour')||q.get('name')||'').trim();
  }
  const who=recipient();
  let name=who,simulation=null,copyTimer,typingTimer;
  if(!who){
    form.hidden=false;
    try{if(sessionStorage.getItem('menton-update')){
      field.value=clean(sessionStorage.getItem('menton-update'));name=field.value.trim();
      sessionStorage.removeItem('menton-update');
    }}catch{}
  }else{
    form.remove();
    scene.setAttribute('aria-label','Menton sous la neige, le Père Noël traverse le ciel en traîneau. Joyeux Noël, '+who+' !');
  }
  const ctx=scene.getContext('2d',{alpha:false});
  let W,H,angle=0,stamp=0,t=0,last=0,drag=null,virtual=null,quake=0,loading=0;
  let still=0,slowTime=0;
  const images={};
  async function loadImage(wide){
    const file=wide?'bay':'menton';
    if(images[file])return images[file];
    const img=new Image();
    img.src='assets/'+file+'.jpg?v='+encodeURIComponent(version);
    await img.decode();images[file]=img;return img;
  }
  function setHint(){
    hint.classList.toggle('touch',touch);
    $('#hint span').textContent=touch?(sensor.permission==='prompt'?'Touchez puis inclinez la carte':'Inclinez pour révéler le message'):'Glissez pour révéler le message';
  }
  setHint();
  function dismiss(){hint.classList.add('fade')}
  function applyName(){
    name=clean(field.value).trim();
    simulation?.land.setName(name);
  }
  function onInput(){
    if(field.value!==clean(field.value))field.value=clean(field.value);
    status.textContent='';field.setCustomValidity('');link.hidden=true;
    button.classList.remove('copied');label.textContent='Copier le lien';
    clearTimeout(typingTimer);typingTimer=setTimeout(applyName,125);
  }
  field.addEventListener('input',e=>{if(!e.isComposing)onInput()});
  field.addEventListener('compositionend',onInput);
  field.addEventListener('invalid',()=>{field.setCustomValidity('Indiquez un prénom.')});
  field.addEventListener('focus',dismiss);
  form.addEventListener('submit',async e=>{
    e.preventDefault();applyName();
    if(!name){field.setCustomValidity('Indiquez un prénom.');field.reportValidity();return}
    const url=new URL(location.href);
    url.search='';url.hash='pour='+encodeURIComponent(name);
    let ok=false;
    try{await navigator.clipboard.writeText(url.href);ok=true}catch{
      link.value=url.href;link.hidden=false;link.focus();link.select();link.setSelectionRange(0,link.value.length);
      try{ok=document.execCommand('copy')}catch{}
    }
    if(!ok)return;
    link.hidden=true;field.blur();button.blur();button.classList.add('copied');label.textContent='Lien copié !';
    clearTimeout(copyTimer);copyTimer=setTimeout(()=>{button.classList.remove('copied');label.textContent='Copier le lien'},2700);
  });
  link.addEventListener('click',()=>link.select());
  window.addEventListener('hashchange',()=>location.reload());
  function layout(){
    const sw=innerWidth,sh=innerHeight;
    const isHandset=touch&&Math.min(sw,sh)<800;
    sensor.portraitLocked=isHandset;
    angle=isHandset?sensor.screenAngle:0;
    const sideways=Math.abs(angle)%180===90;
    const w=sideways?sh:sw,h=sideways?sw:sh;
    if(document.activeElement===field&&simulation&&h<H*.84&&Math.abs(w-W)<3)return;
    Object.assign(card.style,{width:w+'px',height:h+'px',transform:'translate(-50%,-50%) rotate('+(-angle)+'deg)'});
    field.placeholder=w<480?'Prénom':'Prénom du destinataire';
    if(simulation&&Math.abs(w-W)<2&&Math.abs(h-H)<2)return;
    // Changes in mobile browser toolbars stretch the drawing surface slightly.
    // Preserve all particles across an OS auto-rotation or a keyboard resize.
    if(simulation&&isHandset&&Math.abs(w-W)<22&&Math.abs(h-H)<150)return;
    build(w,h);
  }
  async function build(w,h){
    const n=++loading,wide=w/h>=.8;
    let img;
    try{
      [img]=await Promise.all([loadImage(wide),document.fonts.load('700 56px Caveat').catch(()=>{})]);
    }catch{if(n===loading)setTimeout(()=>build(w,h),2200);return}
    if(n!==loading)return;
    W=w;H=h;
    const d=Math.min(devicePixelRatio||1,touch?2:1.55,Math.sqrt(2350000/(W*H)));
    scene.width=Math.ceil(W*d);scene.height=Math.ceil(H*d);
    ctx.setTransform(scene.width/W,0,0,scene.height/H,0,0);
    const level=H*(wide ? .505 : .477);
    const land=new Landscape(W,H,d,img,wide,level,name),fluid=new Fluid(W,H,level);
    const ice=new Ice(W,H,d,fluid,land),sea=new Sea(W,H,d,fluid,land),snow=new Snow(W,H,reduced.matches);
    simulation?.sea.lens?.dispose();
    simulation={land,fluid,ice,sea,snow,sleigh:new Sleigh(W,H)};
    still=0;last=0;
    if(!stamp){stamp=requestAnimationFrame(frame);setTimeout(dismiss,reduced.matches?4200:6700)}
  }
  function virtualGravity(x,y,ttl){
    const norm=Math.hypot(x,y)||1;
    virtual={gx:x/norm,gy:y/norm,until:t+ttl};
  }
  function motion(dt){
    const m=sensor.sample(dt);
    if(virtual&&!drag&&t>virtual.until)virtual=null;
    if(virtual){
      m.gx=m.x=virtual.gx;m.gy=m.y=virtual.gy;
    }
    if(quake>t){
      const gain=Math.min(1,(quake-t)*4)*(reduced.matches?1.1:3.3);
      m.shake=gain;m.x+=Math.cos(t*38)*gain;m.y+=Math.sin(t*31)*gain;
    }
    if(reduced.matches){
      m.x=m.gx*.64+(m.x-m.gx)*.21;
      m.y=m.gy*.64+(m.y-m.gy)*.21;
    }
    return m;
  }
  function point(e){
    const rect=card.getBoundingClientRect(),theta=angle*Math.PI/180;
    const x=e.clientX-(rect.left+rect.width*.5),y=e.clientY-(rect.top+rect.height*.5);
    return {x:W*.5+(x*Math.cos(theta)-y*Math.sin(theta))*W/card.clientWidth,
      y:H*.5+(x*Math.sin(theta)+y*Math.cos(theta))*H/card.clientHeight};
  }
  scene.addEventListener('pointerdown',e=>{
    if(!simulation||drag)return;
    scene.setPointerCapture(e.pointerId);
    dismiss();field.blur();
    const p=point(e),{ice,fluid}=simulation;
    drag={id:e.pointerId,x:p.x,y:p.y,px:p.x,py:p.y,last:e.timeStamp,moved:false};
    ice.breakAt(p.x,p.y,reduced.matches?.52:1);
    simulation.sea.ripple(p.x,p.y,reduced.matches?3:7);
    fluid.stir(p.x,p.y,25,-H*(reduced.matches?.23:.78),Math.min(W,H)*.23);still=0;
  });
  scene.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const p=point(e),x=p.x-drag.x,y=p.y-drag.y;
    const dt=Math.max(.012,(e.timeStamp-drag.last)*.001);
    const dx=p.x-drag.px,dy=p.y-drag.py;
    if(Math.hypot(x,y)>8){
      drag.moved=true;
      const rx=x/W*4.4,ry=1+Math.min(0,y/H)*7.2;
      if(Math.abs(rx)+Math.abs(ry)>.03)virtualGravity(rx,ry,1.3);
      const power=clamp(Math.hypot(dx,dy)/dt/H);
      const factor=reduced.matches?.14:.43;
      simulation.fluid.stir(p.x,p.y,clamp(factor*dx/dt,-H,H),clamp(factor*dy/dt,-H,H),Math.min(W,H)*.28);
      if(power>.9&&Math.sign(dx)!==Math.sign(drag.prevX)&&Math.abs(dx)>6&&drag.prevX)quake=t+.27;
      drag.prevX=dx;still=0;
    }
    drag.px=p.x;drag.py=p.y;drag.last=e.timeStamp;
  });
  function drop(e){
    if(!drag||e.pointerId!==drag.id)return;
    if(drag.moved&&virtual)virtual.until=t+2.35;
    drag=null;
  }
  scene.addEventListener('lostpointercapture',drop);
  scene.addEventListener('pointerup',drop);scene.addEventListener('pointercancel',drop);
  const keys={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
  addEventListener('keydown',e=>{
    if(form.contains(e.target)||e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.code==='Space'){quake=t+.68}
    else if(keys[e.key])virtualGravity(...keys[e.key],60);
    else return;
    still=0;dismiss();e.preventDefault();
  });
  addEventListener('keyup',e=>{if(virtual&&keys[e.key])virtual.until=t+2.6});
  addEventListener('blur',()=>{virtual=null;drag=null;last=0});
  function frame(now){
    stamp=requestAnimationFrame(frame);
    if(!simulation||document.hidden)return;
    const realTime=last?Math.min(.4,(now-last)/1000):1/60;
    const elapsed=Math.min(.10,realTime);
    const target=reduced.matches?24:(still>1?30:60);
    if(last&&elapsed<1/target-.0015)return;
    last=now;
    const {land,fluid,ice,sea,snow}=simulation;
    const m=motion(elapsed),oldEnergy=fluid.energy();
    const force=Math.hypot(m.x,m.y),change=Math.hypot(m.gx-(frame.x??0),m.gy-(frame.y??1));
    if(change>.0025||m.shake>.08||oldEnergy>.019||drag||ice.pieces.length)still=0;
    else still+=elapsed;
    if(still<1){frame.x=m.gx;frame.y=m.gy}
    // Avoid re-solving a stationary pressure field. The surface and all
    // advected effects remain active, and any change in force wakes it.
    if(still<1||Math.abs((frame.force??1)-force)>.1){
      frame.force=force; sea.maskReady=false;
      const count=Math.ceil(elapsed/.034);
      for(let j=0;j<count;j++)fluid.step(elapsed/count,m.x*2.4*H,m.y*2.4*H);
    }
    const season=still>.6?realTime:elapsed;
    const count=Math.ceil(season/.04),dt=season/count;
    for(let i=0;i<count;i++){
      t+=dt;
      sea.update(dt,m);ice.update(dt,t,m);snow.step(dt,t,m,fluid,ice,sea);
    }
    slowTime+=elapsed*(reduced.matches?.13:1);
    land.draw(ctx,t);simulation.sleigh.draw(ctx,t,reduced.matches);
    sea.draw(ctx,slowTime,m,still>1);ice.draw(ctx);snow.draw(ctx);
    if(!scene.style.visibility)scene.style.visibility="visible";
    if(!who)form.classList.toggle('quiet',!!drag?.moved||Math.abs(m.gx)>.45||m.gy<.65||m.shake>.36);
  }
  let resize;
  function schedule(){clearTimeout(resize);resize=setTimeout(layout,95)}
  window.addEventListener('resize',schedule);screen.orientation?.addEventListener?.('change',schedule);
  window.addEventListener('orientationchange',schedule);
  reduced.addEventListener?.('change',()=>{if(W&&H)build(W,H)});
  document.addEventListener('visibilitychange',()=>{last=0;if(!document.hidden)checkVersion()});
  layout();
  // GitHub Pages stamps the HTML with its commit. Use a fresh URL for the
  // document as well as assets to avoid a loop behind a stale HTTP cache.
  let checking=false;
  async function checkVersion(){
    if(checking||location.protocol==='file:'||!navigator.onLine||document.hidden||drag||document.activeElement===field)return;
    checking=true;
    try{
      const url=new URL(location.href);url.searchParams.set('_card',Date.now());url.hash='';
      const res=await fetch(url,{cache:'no-store',credentials:'same-origin'});
      if(!res.ok)return;
      const response=await res.text();
      const next=response.match(/<meta name="version" content="([a-zA-Z0-9._-]+)"/)?.[1];
      if(next&&next!==version&&!drag&&document.activeElement!==field){
        const target=new URL(location.href);
        if(next===target.searchParams.get('_v'))return;
        if(!who&&field.value)try{sessionStorage.setItem('menton-update',field.value)}catch{}
        target.searchParams.set('_v',next);
        location.replace(target.href);
      }
    }catch{}finally{checking=false}
  }
  setInterval(checkVersion,60000);
})();
