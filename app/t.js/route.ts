// The installable tracking snippet:
//   <script async src="https://YOUR-APP/t.js" data-site="SITE_KEY"></script>
// Sends page views (including single-page-app navigations) as text/plain beacons, which
// need no CORS preflight. Collects page URL, title, referrer and anonymous ids only.
const SCRIPT = String.raw`(function(){
  var s=document.currentScript; if(!s) return;
  var key=s.getAttribute('data-site'); var api=s.src.replace(/\/t\.js.*$/,'')+'/api/agent/ingest';
  function id(st,k){try{var v=st.getItem(k);if(!v){v=Math.random().toString(36).slice(2)+Date.now().toString(36);st.setItem(k,v)}return v}catch(e){return 'nostorage'}}
  var vid=id(localStorage,'bia_vid'), sid=id(sessionStorage,'bia_sid'), hint=null;
  try{var q=new URLSearchParams(location.search).get('bia_company'); if(q){localStorage.setItem('bia_company',q)} hint=localStorage.getItem('bia_company')}catch(e){}
  function send(){var b=JSON.stringify({site:key,vid:vid,sid:sid,url:location.href,path:location.pathname,title:document.title,ref:document.referrer,ts:Date.now(),hint:hint});
    try{ if(navigator.sendBeacon && navigator.sendBeacon(api,new Blob([b],{type:'text/plain'}))) return; }catch(e){}
    fetch(api,{method:'POST',body:b,keepalive:true,headers:{'content-type':'text/plain'}}).catch(function(){});}
  send(); var last=location.pathname;
  setInterval(function(){ if(location.pathname!==last){ last=location.pathname; setTimeout(send,300); } },800);
})();`;

export function GET() {
  return new Response(SCRIPT, {
    headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "public, max-age=300", "access-control-allow-origin": "*" },
  });
}
