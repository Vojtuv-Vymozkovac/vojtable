// An access token stays in the URL fragment until this page consumes it.
// No query strings, network handoff, cookies or persistent browser storage.
(() => {
  'use strict';
  const params=new URLSearchParams(location.hash.slice(1));
  history.replaceState(null,'',location.pathname);
  const el=document.getElementById('status'),state=params.get('state');
  if(self!==top||!/^[a-f0-9-]{36}$/.test(state||'')){el.textContent='Start from Mail in Vojtable.';return}
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('vt-mail-'+state):null;
  const data={type:'mail-authorization',state,token:params.get('access_token'),scope:params.get('scope'),ttl:Number(params.get('expires_in'))};
  function deliver(){
    if(window.opener)window.opener.postMessage(data,location.origin);
    channel?.postMessage(data);
  }
  function finish(msg){
    if(msg?.state!==state||msg?.type!=='mail-received')return;
    clearTimeout(limit);clearInterval(retry);channel?.close();
    el.textContent='Return to the Vojtable app to continue.';
    window.close();
  }
  window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===window.opener)finish(e.data)});
  if(channel)channel.onmessage=e=>finish(e.data);
  const retry=setInterval(deliver,900);
  const limit=setTimeout(()=>{
    clearInterval(retry);channel?.close();
    el.textContent='Return to Vojtable. If Mail didn’t connect, open the Vojtable link in Safari or Chrome and connect Mail there.';
  },30000);
  deliver();
})();
