// Public deployment guard: hides internal treasury/facility views and marks the lab as a pilot environment.
(function(){
  var HIDE=['bankportal','realvault','warroom','lending'];
  function apply(){
    HIDE.forEach(function(v){
      var b=document.querySelector('.nav-btn[data-view="'+v+'"]'); if(b&&b.parentElement) b.parentElement.remove();
      var s=document.getElementById('view-'+v); if(s) s.remove();
    });
    var first=document.querySelector('.nav-btn[data-view="jurisdictions"]'), panel=document.getElementById('view-jurisdictions');
    document.querySelectorAll('.nav-btn.active,.view-panel.active').forEach(function(e){e.classList.remove('active')});
    if(first) first.classList.add('active'); if(panel) panel.classList.add('active');
    if(!document.getElementById('pilot-banner')){
      var d=document.createElement('div'); d.id='pilot-banner';
      d.style.cssText='position:fixed;left:0;right:0;bottom:0;z-index:9999;background:rgba(255,255,255,.78);-webkit-backdrop-filter:blur(18px) saturate(170%);backdrop-filter:blur(18px) saturate(170%);border-top:1px solid rgba(255,255,255,.9);box-shadow:0 -10px 30px -18px rgba(20,50,110,.4);color:#0B1B33;font:13px/1.4 system-ui,sans-serif;padding:9px 16px;display:flex;gap:16px;justify-content:center;flex-wrap:wrap';
      d.innerHTML='<span><strong>Settlement Lab</strong> · Educational simulation environment. Sandbox balances are simulated; nothing here is a live financial product.</span><a href="/" style="color:#1553B8;font-weight:700">← Back to UnyKorn Stablecoins</a>';
      document.body.appendChild(d);
    }
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',apply); else apply();
})();
