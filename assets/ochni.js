/* Сторінка очного курсу: вибір дати, заявка з цією датою, перший екран, порівняння «до і після», смуга на телефоні */
(function(){
  var d=document, $=function(s,r){return (r||d).querySelector(s)}, all=function(s,r){return [].slice.call((r||d).querySelectorAll(s))};
  var root=$('.oc'); if(!root) return;

  /* ---------- дати: минулі зникають самі, обрана підставляється в кнопки й у заявку ---------- */
  var now=new Date(Date.now()), today=now.getFullYear()+'-'+('0'+(now.getMonth()+1)).slice(-2)+'-'+('0'+now.getDate()).slice(-2);
  var radios=all('.oc-dd input'), frame=$('#oc-tally'), base=frame&&frame.getAttribute('data-tally-src');
  radios.forEach(function(r){ if(r.getAttribute('data-s')<=today) r.parentNode.hidden=true });
  function pick(v,user){
    var r=radios.filter(function(x){return x.value===v})[0]; if(!r) return;
    radios.forEach(function(x){x.checked=x.value===v});
    all('[data-date]').forEach(function(e){e.textContent=v});
    if(frame){
      var u=base.replace(/([?&]course=)[^&]*/,function(m,a){return a+encodeURIComponent(root.getAttribute('data-nazva')+', '+v+' '+r.getAttribute('data-s').slice(0,4))});
      frame.setAttribute('data-tally-src',u); if(frame.getAttribute('src')&&frame.getAttribute('src')!=='about:blank') frame.src=u;
    }
    if(user) try{ history.replaceState(null,'',location.pathname+'?d='+r.getAttribute('data-s')+location.hash) }catch(e){}
  }
  radios.forEach(function(r){ r.addEventListener('change',function(){pick(r.value,true)}) });
  var open=radios.filter(function(r){return !r.parentNode.hidden});
  if(open.length){
    var q=/[?&]d=([\d-]+)/.exec(location.search), w=q&&open.filter(function(r){return r.getAttribute('data-s')===q[1]})[0];
    pick((w||open[0]).value);
  } else all('[data-nodates]').forEach(function(e){ e.hidden=false; var f=e.parentNode.querySelector('fieldset'); if(f) f.hidden=true });
  if(!open.length) all('[data-to]').forEach(function(e){e.textContent=e.getAttribute('data-none')||'Записатися'});

  /* ---------- відео на першому екрані: чотири відрізки, як чотири дні ---------- */
  var v=$('.oc-hv video'), pz=$('.oc-pz');
  if(v){
    var cut=(v.getAttribute('data-cut')||'').split(',').map(Number), bars=all('.oc-sg i'), caps=all('.oc-sl span'), calm=matchMedia('(prefers-reduced-motion:reduce)').matches, save=navigator.connection&&navigator.connection.saveData;
    var draw=function(){
      var t=v.currentTime, k=0; while(k<cut.length-1&&t>=cut[k]) k++;
      bars.forEach(function(b,i){ var a=i?cut[i-1]:0; b.style.setProperty('--p',t>=cut[i]?1:t<=a?0:((t-a)/(cut[i]-a)).toFixed(3)) });
      caps.forEach(function(c,i){ c.classList.toggle('off',i!==(k>1?1:0)) });
      if(!v.paused) requestAnimationFrame(draw);
    };
    v.muted=true; v.addEventListener('play',function(){pz.setAttribute('aria-pressed','false');draw()}); v.addEventListener('pause',function(){pz.setAttribute('aria-pressed','true')}); v.addEventListener('seeked',draw);
    var go=function(){ var p=v.play(); if(p&&p.catch) p.catch(function(){}) }, stop=calm||save;
    pz.hidden=false; pz.setAttribute('aria-pressed','true');
    pz.addEventListener('click',function(){ if(v.paused){stop=false;go()} else {stop=true;v.pause()} });
    if('IntersectionObserver' in window) new IntersectionObserver(function(x){ if(x[0].isIntersecting){ if(!stop) go() } else v.pause() },{threshold:.15}).observe(v); else if(!stop) go();
  }

  /* ---------- «до і після» ---------- */
  all('.oc-ba').forEach(function(b){
    var r=$('input',b), set=function(){ b.style.setProperty('--x',r.value+'%') }; r.addEventListener('input',set); set();
    /* перше знайомство: шторка сама трохи зсувається, щоб було видно, що її можна рухати */
    if('IntersectionObserver' in window&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
      var o=new IntersectionObserver(function(x){ if(!x[0].isIntersecting) return; o.disconnect(); var t0=performance.now(), from=+r.value, touched=false;
        r.addEventListener('pointerdown',function(){touched=true},{once:true});
        requestAnimationFrame(function f(t){ if(touched) return; var p=Math.min(1,(t-t0)/1500); r.value=from+Math.sin(p*Math.PI*2)*-14*(1-p*.35); set(); if(p<1) requestAnimationFrame(f); else {r.value=from;set()} }) },{threshold:.6}); o.observe(b); }
  });
  all('.oc-tb').forEach(function(t){
    var box=d.getElementById(t.getAttribute('data-for')), bt=all('button',t), lab=$('.l2',box), im=all('.t',box);
    bt.forEach(function(b,i){ b.addEventListener('click',function(){
      bt.forEach(function(x){x.setAttribute('aria-pressed',x===b?'true':'false')});
      im.forEach(function(x,j){x.classList.toggle('off',j!==i)}); lab.textContent=b.textContent;
    }) });
  });

  /* ---------- наочний блок: кроки міняють малюнок. На комп'ютері кроки йдуть самі до першого натискання, на телефоні їх веде прокручування ---------- */
  all('.oc-st').forEach(function(s){
    var it=all('.oc-sk li',s), k=0, hand=false, timer=null, vuzko=matchMedia('(max-width:1020px)'), calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
    var set=function(n){ if(n===k) return; k=n; s.setAttribute('data-k',n); it.forEach(function(x,i){ x.classList.toggle('on',i===n-1); $('button',x).setAttribute('aria-pressed',i===n-1?'true':'false') }) };
    var stop=function(){ clearInterval(timer); timer=null };
    set(1);
    it.forEach(function(x,i){ $('button',x).addEventListener('click',function(){ hand=true; stop(); set(i+1) }) });
    if(!('IntersectionObserver' in window)) return;
    var vis=false, tick=false;
    var scroll=function(){ if(tick||!vis||!vuzko.matches) return; tick=true; requestAnimationFrame(function(){ tick=false;
      var f=$('.oc-sf',s).getBoundingClientRect(), y=f.bottom+(innerHeight-f.bottom)*.34, b=0, m=1e9;
      it.forEach(function(x,i){ var r=x.getBoundingClientRect(), e=Math.max(r.top-y,y-r.bottom,0); if(e<m){m=e;b=i} }); set(b+1) }) };
    addEventListener('scroll',scroll,{passive:true});
    new IntersectionObserver(function(x){ vis=x[0].isIntersecting; stop();
      if(vis&&!hand&&!calm&&!vuzko.matches) timer=setInterval(function(){ set(k%it.length+1) },3200); scroll();
    },{threshold:.25}).observe(s);
  });

  /* ---------- відгук: ролик вантажиться лише після натискання ---------- */
  all('.oc-rv .v button').forEach(function(b){ b.addEventListener('click',function(){
    var x=d.createElement('video'); x.src=b.getAttribute('data-src'); x.controls=true; x.playsInline=true; x.autoplay=true; x.poster=$('img',b.parentNode).currentSrc; x.setAttribute('aria-label',b.textContent.trim());
    b.parentNode.replaceChildren(x); x.focus({preventScroll:true});
  }) });

  /* ---------- нижня смуга на телефоні ---------- */
  var bar=$('.oc-bar'), book=$('.oc-book'), en=$('#enroll');
  if(bar&&book&&en&&'IntersectionObserver' in window){
    /* видно завжди, крім місць, де кнопка запису й так перед очима */
    var near=true, vis=false, up=function(){ bar.classList.toggle('on',!near&&!vis) };
    new IntersectionObserver(function(x){ near=x[0].isIntersecting; up() },{rootMargin:'0px 0px -70px 0px'}).observe(book);
    new IntersectionObserver(function(x){ vis=x[0].isIntersecting; up() }).observe(en);
  }
})();
