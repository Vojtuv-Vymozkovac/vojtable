'use strict';
const base=new URL('./',location.href);
// iOS chooses the status bar when it adds a Home Screen icon. Existing
// translucent icons and new system-bar icons must keep different layouts.
// Google still returns to the one registered callback at the site root.
const systemPage=new URL('iphone.html',base);
const systemBar=location.pathname===systemPage.pathname ||
  (sessionStorage.getItem('vt.systemBar')==='1' && /[?&](code|error)=/.test(location.search));
const launchPage=systemBar?systemPage:base;
const origin='https://khaxylayopctmjkizonj.supabase.co', apikey='sb_publishable_ADMF8D1US9kO9ACPW0bnlA_Hty7GGh3';
const el=id=>document.getElementById(id);
const statusLine=message=>{el('status').textContent=message};
let session, renewal, profile, frame, release, checking=false;
const actions=(...buttons)=>el('actions').replaceChildren(...buttons);
function button(label,onClick,second=false){
  const b=document.createElement('button');b.textContent=label;b.onclick=onClick;
  if(second)b.className='secondary';return b;
}
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const digest=async bytes=>new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
const bytes=str=>{
  const raw=atob(str), out=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);
  return out;
};
const safeError=msg=>{throw new Error(msg)};
async function exchange(grant,values){
  const res=await fetch(origin+'/auth/v1/token?grant_type='+grant,{method:'POST',headers:{apikey,'Content-Type':'application/json'},body:JSON.stringify(values),cache:'no-store',redirect:'error'});
  if(!res.ok){
    if(res.status===400||res.status===401) localStorage.removeItem('vt.session');
    safeError('Google sign-in expired. Sign in again.');
  }
  const {access_token,refresh_token,expires_in}=await res.json();
  if(!access_token||!refresh_token) safeError('Please sign in again.');
  session={access_token,refresh_token,expiry:Date.now()+expires_in*1000};
  localStorage.setItem('vt.session',JSON.stringify(session));
}
async function token(){
  if(!session)safeError('Sign in to continue.');
  if(Date.now()>session.expiry-120000){
    renewal??=exchange('refresh_token',{refresh_token:session.refresh_token}).finally(()=>renewal=null);
    await renewal;
  }
  return session.access_token;
}
async function api(path,method='GET'){
  const auth={apikey,Authorization:'Bearer '+await token()};
  const options=method==='POST'?{body:'{}',headers:{...auth,'Content-Type':'application/json'}}:{headers:auth};
  const res=await fetch(origin+path,{method,...options,cache:'no-store',referrerPolicy:'no-referrer',redirect:'error'});
  if(res.status===401||res.status===403) safeError('Please sign in with your approved personal Google account.');
  if(!res.ok)safeError('Your workspace is not available yet. Try again shortly.');
  return res;
}
async function login(){
  const verifier=encode(crypto.getRandomValues(new Uint8Array(48)));
  sessionStorage.setItem('vt.systemBar',systemBar?'1':'0');
  localStorage.setItem('vt.verifier',verifier);
  const challenge=encode(await digest(new TextEncoder().encode(verifier)));
  const url=new URL(origin+'/auth/v1/authorize');
  url.search=new URLSearchParams({provider:'google',redirect_to:base.href,code_challenge:challenge,code_challenge_method:'s256',prompt:'select_account'});
  landing('Continue with Google. If you get a one-time code, paste it here.');
  location.assign(url);
}
async function logout(){
  if(frame?.contentWindow.phonePending?.()){el('health').textContent='Finish saving before signing out.';return}
  if(session)try{await Promise.race([api('/auth/v1/logout?scope=local','POST'),new Promise(r=>setTimeout(r,2200))])}catch{}
  frame?.remove();session=null;
  for(const key of Object.keys(localStorage))if(key.startsWith('vt.')||key.startsWith('vojtable.'))localStorage.removeItem(key);
  if('caches' in self)for(const key of await caches.keys())if(key.startsWith('vt-app-'))await caches.delete(key);
  location.replace(launchPage.href);
}
function landing(message){
  el('welcome').hidden=false;
  statusLine(message||'Open your shared planner with your personal Google account.');
  const buttons=[button('Sign in with Google',login)];
  if(localStorage.getItem('vt.verifier'))buttons.push(button('Finish sign-in with a code',finish,true));
  if(session)buttons.push(button('Try again',()=>location.reload(),true),button('Sign out',logout,true));
  actions(...buttons);
}
function finish(){
  const entry=document.createElement('input');entry.autocomplete='off';entry.placeholder='Paste your one-time code';
  actions(entry,button('Continue',()=>start(entry.value.trim())),button('Back',()=>landing(),true));entry.focus();
}
async function start(code){
  try{
    if(self!==top) safeError('Open Vojtable directly on your phone.');
    if(code){
      const verifier=localStorage.getItem('vt.verifier');
      if(!verifier){
        statusLine('Return to the Vojtable icon and choose Finish sign-in. This one-time code expires in five minutes.');
        actions(button('Copy sign-in code',async e=>{await navigator.clipboard.writeText(code);e.target.textContent='Copied'}));return;
      }
      await exchange('pkce',{auth_code:code,code_verifier:verifier});localStorage.removeItem('vt.verifier');
    }else session=JSON.parse(localStorage.getItem('vt.session')||'null');
    if(!session)return landing();
    statusLine('Checking your planner access…');actions();
    profile=await (await api('/rest/v1/rpc/vojtable_role','POST')).json();
    if(!['vojta','melissa'].includes(profile))safeError('Use the personal Google account invited to this planner.');
    if(!('serviceWorker' in navigator)) safeError('Open in a normal Safari or Chrome window and add Vojtable to your Home Screen.');
    await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
    await navigator.serviceWorker.ready;
    if(!navigator.serviceWorker.controller){location.reload();return}
    statusLine('Loading your planner…');
    await openApp();
  }catch(error){landing(error instanceof TypeError?'Check your connection, then try again.':error.message);}
}
const query=new URLSearchParams(location.search);
if(location.search||location.hash)history.replaceState(null,'',launchPage.href);
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
if(query.has('error')) landing('Sign-in was cancelled or the account is not on this planner.');
else start(query.get('code'));
if(!matchMedia('(display-mode: standalone)').matches&&!navigator.standalone){
  el('how').open=true;
  // Install from the dedicated page so an existing icon can stay in place.
  if(!systemBar && /iPhone/.test(navigator.userAgent) && !query.size && !session && !localStorage.getItem('vt.verifier')){
    location.replace(systemPage.href);
  }
}else el('how').hidden=true;
const unpack=async hash=>{
  if(!/^[a-f0-9]{64}$/.test(hash))safeError('Please update Vojtable on your Mac.');
  const cache=await caches.open('vt-app-'+hash);
  const root=new URL('app/'+hash+'/',base);
  if(await cache.match(new URL('index.html',root)))return root;
  statusLine('Installing the latest Vojtable…');
  const res=await api('/storage/v1/object/authenticated/vojtable/Files/'+hash);
  const data=await res.arrayBuffer();
  if(hex(await digest(data))!==hash)safeError('The app download was incomplete. Please retry.');
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
  const pack=await new Response(stream).json();
  const types={html:'text/html; charset=utf-8',js:'application/javascript; charset=utf-8',css:'text/css; charset=utf-8',png:'image/png',jpg:'image/jpeg',webp:'image/webp',svg:'image/svg+xml'};
  async function put(name){
    const type=types[name.split('.').pop()];
    if(!type || !/^(?:atlas-assets\/)?[a-zA-Z0-9_-]+\.[a-z]+$/.test(name))safeError('Invalid app package.');
    const body=bytes(pack[name]);
    await cache.put(new URL(name,root),new Response(body,{headers:{'Content-Type':type,'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer'}}));
  }
  for(const name of Object.keys(pack))if(name!=='index.html')await put(name);
  await put('index.html');return root;
};
async function latest(){
  const [info]=await (await api('/rest/v1/vojtable_release?id=eq.1&select=digest,build')).json();
  if(!info)safeError('Open the updated Vojtable on your Mac once to finish setup.');
  return info;
}
// Only the top window reliably knows the device cutouts and the keyboard.
// The same-origin planner applies the safe margins once, inside its full frame.
function phoneDisplay(host){
  const style=getComputedStyle(host);
  const edges={};
  for(const side of ['t','r','b','l']){
    edges[side]=parseFloat(style.getPropertyValue('--edge-'+side))||0;
  }
  let fullHeight=0;
  // Only an installed iPhone spans the physical display. Browser tabs,
  // multi-window tablets and Android should keep their own viewport.
  if(/iPhone/.test(navigator.userAgent) &&
     (navigator.standalone || matchMedia('(display-mode: standalone)').matches)){
    const short=Math.min(screen.width,screen.height),long=Math.max(screen.width,screen.height);
    if(short && long/short>2){
      const portrait=matchMedia('(orientation: portrait)').matches;
      const width=document.documentElement.clientWidth;
      const ratio=width/(portrait?short:long);
      const points=n=>Math.ceil(n*ratio);
      if(portrait){
        // Some iPhones report device-point insets even when the layout
        // width is reduced by page zoom. Convert to CSS pixels just once.
        const island=short===393 && long===852;
        const scaledIsland=(width===314||width===315) && short===width && Math.abs(long-682)<=2;
        if(island||scaledIsland){
          const zoom=width/393;
          const inset=edges.t||59;
          edges.t=Math.ceil(Math.max(59*zoom,zoom<1 && inset>=59?inset*zoom:inset));
        }else if(!edges.t)edges.t=points(59);
      }else{
        if(!edges.l)edges.l=points(59);
        if(!edges.r)edges.r=points(59);
      }
      if(!edges.b)edges.b=points(portrait?34:21);
      const display=Math.round((portrait?long:short)*ratio);
      const usable=Math.max(innerHeight,document.documentElement.clientHeight);
      if(portrait && Math.abs(display-innerHeight)<=points(80)){
        // On some releases WebKit reports a short viewport but still paints
        // the whole display. Never put buttons beyond the hit-test boundary.
        fullHeight=display>usable && document.elementFromPoint(width/2,display-1)?display:usable;
        const lost=display-fullHeight;
        if(lost>=points(36) && lost<=points(80)){
          // A system bar occupies this space *above* the page. A legacy
          // translucent icon can lose it below the page (WebKit 313800).
          // In either case don't also reserve the same space inside it.
          if(systemBar)edges.t=0;
          else edges.b=Math.max(0,edges.b-lost);
        }
      }
    }
  }
  return {edges,fullHeight};
}
window.phoneViewport=()=>{
  if(!frame)return;
  // Match the system chrome to the current tab on both types of icon.
  const tint=()=>{
    const tabs=frame.contentDocument?.getElementById('phone-tabs');
    if(!tabs)return;
    const color=frame.contentWindow.getComputedStyle(tabs).backgroundColor;
    if(!color || color==='rgba(0, 0, 0, 0)')return;
    document.documentElement.style.backgroundColor=color;
    document.body.style.background=color;
    const theme=document.querySelector('meta[name="theme-color"]');
    if(theme && theme.content!==color)theme.content=color;
  };
  const vv=window.visualViewport;
  const fit=()=>{
    const root=frame?.contentDocument?.documentElement;
    if(!root)return;
    const {edges,fullHeight}=phoneDisplay(frame);
    for(const side of Object.keys(edges)){
      const key='--edge-'+side,value=edges[side]+'px';
      if(root.style.getPropertyValue(key)!==value)root.style.setProperty(key,value);
    }
    // A non-1 scale alone can be page zoom. Only suspend keyboard sizing
    // during an actual pinch, and never skip the cutout calculation.
    if(vv && vv.width+2<document.documentElement.clientWidth)return;
    const wasOpen=frame.dataset.keyboard==='true';
    const keyboard=!!vv && vv.height+90<innerHeight;
    const height=keyboard?vv.height+'px':fullHeight?fullHeight+'px':'';
    const top=keyboard?vv.offsetTop+'px':'';
    if(frame.style.height!==height)frame.style.height=height;
    if(frame.style.top!==top)frame.style.top=top;
    frame.dataset.keyboard=String(keyboard);
    if(wasOpen!==keyboard)frame.contentWindow.dispatchEvent(new Event('resize'));
  };
  if(!frame.dataset.viewport){
    frame.dataset.viewport='true';
    vv?.addEventListener('resize',fit);
    vv?.addEventListener('scroll',fit);
    window.addEventListener('resize',fit);
    window.addEventListener('pageshow',fit);
    window.addEventListener('orientationchange',()=>requestAnimationFrame(fit));
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)fit()});
    frame.addEventListener('load',fit);
    const art=frame.contentDocument.getElementById('page-art');
    if(art)new MutationObserver(tint).observe(art,{attributes:true,attributeFilter:['data-page']});
    frame.addEventListener('load',tint);
    tint();

    // Desktop Close restores focus to its text search. On a phone return
    // focus to the launcher button instead, so the keyboard can dismiss.
    const doc=frame.contentDocument, close=doc.getElementById('ask-close');
    if(close){
      close.style.minWidth=close.style.minHeight='44px';
      close.style.background='var(--selected)';
      close.style.borderRadius='50%';
      doc.addEventListener('click',event=>{
        if(close.contains(event.target) && doc.getElementById('ask-panel')?.hidden){
          doc.getElementById('ask-toggle')?.focus({preventScroll:true});
        }
      });
    }
  }
  fit();
};
async function openApp(){
  release=await latest();const root=await unpack(release.digest);
  await Promise.all((await caches.keys()).filter(k=>k.startsWith('vt-app-')&&k!=='vt-app-'+release.digest).map(k=>caches.delete(k)));
  el('identity').textContent=(profile==='vojta'?'Vojta':'Melissa')+' · Build '+release.build;
  el('leave').onclick=logout;
  el('reload').onclick=()=>checkRelease(true);
  frame=document.createElement('iframe');frame.title='Vojtable';frame.onload=()=>report();frame.src=new URL('index.html',root).href;
  document.body.append(frame);el('welcome').hidden=true;
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){
    if(socket?.readyState===WebSocket.OPEN&&Date.now()-lastSeen>50000){joined=false;report();socket.close()}
    connect();checkRelease();frame.contentWindow.phoneRefresh?.()}});
  window.addEventListener('online',()=>{connect();checkRelease();frame.contentWindow.phoneRefresh?.()});
  setInterval(()=>{if(!document.hidden)checkRelease()},60000);
  connect();
}
function busy(){
  const app=frame?.contentWindow;
  return !app||!app.vojtableEditing||app.vojtableEditing()||app.phonePending?.()||
    app.document.querySelector('dialog[open],textarea:focus,input:focus,[contenteditable=true]:focus')||outstanding.size;
}
async function checkRelease(manual=false){
  if(checking)return;
  checking=true;
  try{
    const next=await latest();
    if(next.digest!==release.digest||next.build!==release.build){
      if(busy()){el('health').textContent='Update ready. Finish editing to apply it.';return}
      await unpack(next.digest);
      if(!busy())location.reload();
    }else if(manual){
      await frame.contentWindow.phoneRefresh?.();
      el('health').textContent='Vojtable is up to date. '+health();
    }
  }catch{if(manual)el('health').textContent='Unable to check for updates. Try again when online.'}
  finally{checking=false}
}
const health=()=>frame?.contentWindow.phoneSummary?.()||(joined?'Your Mac is connected.':'Your planner works online while your Mac is off.');
window.phoneSettings=()=>{const app=frame?.contentWindow;
  if(app?.phoneHistory&&!el('view-history')){
    const history=button('Sync history & backups',()=>{el('settings').close();app.phoneHistory()});
    history.id='view-history';el('reload').before(history);
  }
  el('health').textContent=health();el('settings').showModal()};
let lastReported,lastSeen=0,socket,joined=false,ref=0,connecting=false,heartbeat,reconnect,liveToken;
const outstanding=new Map();
const topic=()=> 'realtime:vt-phone-'+profile;
const send=(event,payload)=>socket.send(JSON.stringify({topic:topic(),event,payload,ref:String(++ref)}));
const blast=payload=>send('broadcast',{type:'broadcast',event:'phone',payload});
function report(){
  const win=frame?.contentWindow;
  if(win?.phoneStatus){win.phoneStatus();return}
  const label=win?.document.getElementById('phone-sync-status');
  if(label)label.textContent=joined?'Mac connected · Live':'Synced view · Mac needed for edits';
  if(win?.vojtableReceive&&lastReported!==joined){lastReported=joined;win.vojtableReceive({syncConnected:true,syncStatus:joined?'Mac connected':'Synced view'});}
}
function message(event){
  const m=JSON.parse(event.data);
  if(m.topic!==topic())return;
  if(m.event==='phx_reply'&&m.ref==='1'){
    if(m.payload.status!=='ok'){socket.close();return}
    blast({type:'ping'});return;
  }
  if(m.event==='phx_error'||m.event==='phx_close'){socket.close();return}
  if(m.event!=='broadcast'||m.payload.event!=='phone')return;
  const p=m.payload.payload;
  if(p.type==='ready'||p.type==='changed'){
    joined=true;lastSeen=Date.now();report();
    if(p.type==='changed'){frame?.contentWindow.phoneRefresh?.();checkRelease()}
    return;
  }
  const task=outstanding.get(p.id);
  if(!task||p.type!=='response'||!Number.isInteger(p.i)||p.i<0||p.i>=p.n||!Number.isInteger(p.n)||p.n>128||typeof p.data!=='string'||p.data.length>190000)return;
  task.parts.set(p.i,p.data);
  if(task.parts.size===p.n){
    outstanding.delete(p.id);clearTimeout(task.timeout);
    try{
      const payload=Array.from({length:p.n},(_,i)=>task.parts.get(i)).join('');
      task.resolve(JSON.parse(new TextDecoder().decode(bytes(payload))));
    }catch{task.reject(new Error('The transfer was incomplete. Refresh to check your changes.'))}
  }
}
async function connect(){
  if(connecting||!session||socket?.readyState===WebSocket.OPEN||socket?.readyState===WebSocket.CONNECTING)return;
  connecting=true;clearTimeout(reconnect);
  try{
    liveToken=await token();
    const ws=new WebSocket(origin.replace('https:','wss:')+'/realtime/v1/websocket?apikey='+encodeURIComponent(apikey)+'&vsn=1.0.0');
    socket=ws;ref=0;
    ws.onopen=()=>{
      if(socket!==ws)return;
      send('phx_join',{access_token:liveToken,config:{private:true,broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:[]}});
      heartbeat=setInterval(async()=>{
        if(socket!==ws)return;
        try{
          if(liveToken!==await token()){ws.close();return}
          ws.send(JSON.stringify({topic:'phoenix',event:'heartbeat',payload:{},ref:String(++ref)}));
          if(joined&&Date.now()-lastSeen>55000){joined=false;report()}
          if(!document.hidden)blast({type:'ping'});
        }catch{ws.close()}
      },22000);
    };
    ws.onmessage=e=>{if(socket===ws)message(e)};
    ws.onclose=()=>{
      if(socket!==ws)return;
      clearInterval(heartbeat);joined=false;report();
      if(session)reconnect=setTimeout(connect,5000);
    };
  }catch{reconnect=setTimeout(connect,10000)}
  finally{connecting=false}
}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function remote(input){
  if(joined&&Date.now()-lastSeen>50000){joined=false;report();if(socket?.readyState===WebSocket.OPEN)blast({type:'ping'})}
  if(!joined){await connect();for(let i=0;i<32&&!joined;i++)await pause(125)}
  if(!joined||socket?.readyState!==WebSocket.OPEN)safeError('Open Vojtable on your Mac and check its connection, then try again.');
  const id=crypto.randomUUID();
  const data=new TextEncoder().encode(JSON.stringify(input));
  if(data.length>12000000)safeError('Choose a smaller file.');
  let str='';for(let i=0;i<data.length;i+=16000)str+=String.fromCharCode(...data.subarray(i,i+16000));
  const body=btoa(str),size=160000,n=Math.ceil(body.length/size);
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>{outstanding.delete(id);joined=false;report();reject(new Error('No reply from this Mac. Check for saved changes before retrying.'))},45000);
    outstanding.set(id,{resolve,reject,timeout,parts:new Map()});
    try{
      const ws=socket;
      (async()=>{
        for(let i=0;i<n;i++){
          if(i)await pause(30);
          if(socket!==ws||!outstanding.has(id))throw Error('Disconnected');
          blast({type:'request',id,i,n,data:body.slice(i*size,(i+1)*size)});
        }
      })().catch(()=>{outstanding.delete(id);clearTimeout(timeout);reject(new Error('Transfer interrupted. Refresh to check your changes.'))});
    }catch{outstanding.delete(id);clearTimeout(timeout);reject(new Error('Connection interrupted. Refresh to check your changes.'))}
  });
}
const priorVersions=new Map();
let newest;
const fileLists=new Map();
function rememberFiles(state){
  if(!state?.version||!Array.isArray(state.cloudFiles))return;
  fileLists.set(state.version,state.cloudFiles);
  if(fileLists.size>4)fileLists.delete(fileLists.keys().next().value);
}
async function cloudDownload(input){
  const files=fileLists.get(input.baseVersion);
  if(!files)return null;
  const file=files.find(entry=>entry.id===input.id&&
    (input.action==='openProject'?!Object.hasOwn(entry,'index'):
    Number.isInteger(input.index)&&input.index===entry.index));
  if(!file||!/^[a-f0-9]{64}$/.test(file.digest))return null;
  // Immutable assets are fetched directly from private storage, never cached
  // by the service worker. Never use a caller-supplied path, URL or MIME.
  const response=await api('/storage/v1/object/authenticated/vojtable/Files/'+file.digest);
  const maxBytes=8*1024*1024;
  if(+response.headers.get('content-length')>maxBytes)safeError('This document is too large for the phone.');
  const raw=new Uint8Array(await response.arrayBuffer());
  if(!raw.length||raw.length>maxBytes||hex(await digest(raw))!==file.digest)safeError('Incomplete document. Please try again.');
  let str='';
  for(let i=0;i<raw.length;i+=16000)str+=String.fromCharCode(...raw.subarray(i,i+16000));
  return {phoneFile:{name:file.name,mime:file.mime,base64:btoa(str)}};
}
window.phoneRPC=async input=>{
  if(['load','version'].includes(input.action)){
    const full=input.action==='load';
    const [state]=await (await api('/rest/v1/vojtable_phone?role=eq.'+profile+'&select=version,refreshed_at'+(full?',snapshot':''))).json();
    if(state&&priorVersions.get(state.version)>Date.now()){
      if(!full)return {version:newest};
      if(joined)return remote({action:'load'});
      safeError('Waiting for your last edit to sync.');
    }
    if(!state)safeError('Start Vojtable on your Mac to share the first planner update.');
    if(full)rememberFiles(state.snapshot);
    return {...(full?state.snapshot:{}),version:state.version,profile,master:profile==='vojta',syncConnected:true,syncStatus:joined?'Mac connected':'Synced view'};
  }
  if(input.action==='attachment'||input.action==='openProject'){
    try{
      const answer=await cloudDownload(input);
      if(answer)return answer;
    }catch(error){if(!joined)throw error}
  }
  const result=await remote(input);
  rememberFiles(result);
  if(result.version&&!result.error&&input.baseVersion&&input.baseVersion!==result.version){
    // The local Mac can acknowledge an edit before its HTTPS snapshot arrives.
    // Avoid rolling the client's version back to the previous snapshot on poll.
    priorVersions.set(input.baseVersion,Date.now()+90000);
    newest=result.version;
  }
  return result;
};

// Authenticated infrastructure for current builds. Only the installed
// private interface knows planner fields and how to interpret changes.
async function procedure(name,data){
  const res=await fetch(origin+'/rest/v1/rpc/'+name,{method:'POST',
    headers:{apikey,Authorization:'Bearer '+await token(),'Content-Type':'application/json'},
    body:JSON.stringify(data),cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
  if(!res.ok)safeError(res.status===401?'Sign in again before saving.':'The workspace did not accept this change. Check the fields and try again.');
  return res.status===204?null:res.json();
}
const journal='/rest/v1/vojtable_actions?';
window.phoneService={
  get profile(){return profile},
  get connected(){return joined},
  async snapshot(full){
    const path='/rest/v1/vojtable_phone?role=eq.'+profile+'&select=version,applied_seq,refreshed_at'+(full?',snapshot':'');
    const read=async()=> (await (await api(path)).json())[0];
    let row=await read();
    if(!row){
      await procedure('vojtable_start_phone',{});
      row=await read();
    }
    if(!row)safeError('This planner has no published records yet.');
    return row;
  },
  async latest(){return (await (await api(journal+'select=seq&order=seq.desc&limit=1')).json())[0]?.seq||0},
  async after(seq){
    if(!Number.isSafeInteger(seq)||seq<0)throw Error('Refresh the planner.');
    return (await api(journal+'seq=gt.'+seq+'&order=seq.asc&limit=50')).json();
  },
  async recent(){return (await api(journal+'order=seq.desc&limit=30')).json()},
  async backups(id){
    if(id!==undefined&&!Number.isSafeInteger(id))throw Error('Unknown backup.');
    return (await api('/rest/v1/vojtable_history?select='+(id===undefined?'id,saved_at,applied_seq&order=id.desc&limit=10':'id,saved_at,snapshot&id=eq.'+id))).json();
  },
  async commit(data){
    const result=await procedure('vojtable_commit',data);
    if(!result.stale&&socket?.readyState===WebSocket.OPEN)try{blast({type:'pending'})}catch{}
    return result;
  },
  async putFile(raw){
    if(!(ArrayBuffer.isView(raw)&&raw.byteLength>0&&raw.byteLength<=8388608))safeError('Choose a file up to 8 MB.');
    const hash=hex(await digest(raw));
    const r=await fetch(origin+'/storage/v1/object/vojtable/Files/'+hash,{method:'POST',
      headers:{apikey,Authorization:'Bearer '+await token(),'Content-Type':'application/octet-stream'},
      body:raw,cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
    if(!r.ok&&r.status!==409)safeError('File upload failed. Try again before leaving this card.');
    const saved=await api('/storage/v1/object/authenticated/vojtable/Files/'+hash);
    if(hex(await digest(await saved.arrayBuffer()))!==hash)safeError('File upload incomplete. Retry.');
    return hash;
  },
  files(state){rememberFiles(state)},
  readFile:cloudDownload
};
