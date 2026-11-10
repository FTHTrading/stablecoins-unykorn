(function(){
  const path = location.pathname.replace(/index\.html$/,'');
  document.querySelectorAll('nav.main a[data-nav]').forEach(a=>{
    const t=a.getAttribute('href'); if(t!=='/' && path.startsWith(t.replace(/\.html$/,''))) a.classList.add('active'); if(t==='/'&&path==='/') a.classList.add('active');
  });
  const tg=document.querySelector('.menu-toggle'), nav=document.querySelector('nav.main');
  if(tg&&nav) tg.addEventListener('click',()=>nav.classList.toggle('open'));
  const tt=document.querySelector('.theme-toggle');
  try{const s=localStorage.getItem('theme'); if(s) document.documentElement.setAttribute('data-theme',s);}catch(e){}
  if(tt) tt.addEventListener('click',()=>{
    const cur=document.documentElement.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
    const next=cur==='dark'?'light':'dark'; document.documentElement.setAttribute('data-theme',next);
    try{localStorage.setItem('theme',next)}catch(e){}
  });
  // live pilot telemetry
  document.querySelectorAll('[data-live]').forEach(async el=>{
    try{
      const r=await fetch('/api/pilot'); const d=await r.json();
      const key=el.getAttribute('data-live'); const v=key.split('.').reduce((o,k)=>o&&o[k],d);
      if(v!==undefined&&v!==null) el.textContent=typeof v==='number'?v.toLocaleString('en-US',{maximumFractionDigits:6}):v;
    }catch(e){ el.textContent='unavailable'; }
  });
})();
