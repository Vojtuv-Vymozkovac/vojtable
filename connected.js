'use strict';
(async()=>{
  const params=new URLSearchParams(location.search);
  history.replaceState(null,'',location.pathname);
  const el=document.getElementById('status'),button=document.getElementById('finish');
  button.onclick=()=>window.close();
  const code=params.get('code'),state=params.get('state');
  try{
    if(params.has('error')||!code||!state){
      el.textContent='Gmail was not connected. Return to Vojtable to try again.';
      return;
    }
    const result=await fetch('https://khaxylayopctmjkizonj.supabase.co/functions/v1/vojtable-mail',{
      method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'omit',
      redirect:'error',referrerPolicy:'no-referrer',body:JSON.stringify({action:'callback',code,state})});
    const reply=await result.json();
    if(result.ok && reply.ok){
      el.textContent='Gmail connected. Return to Vojtable. You can close this window.';
    }else if(reply.error==='account'){
      el.textContent='This address is not available for your profile. Return to Vojtable and choose your own planner email or an approved shared inbox.';
    }else if(reply.error==='permission'){
      el.textContent='Google did not grant ongoing Gmail access. Return to Vojtable and try again with the Gmail permission selected.';
    }else throw Error();
  }catch{
    el.textContent='Could not confirm access. Return to Vojtable and refresh accounts. If the inbox is missing, connect it again.';
  }finally{button.hidden=false;}
})();
