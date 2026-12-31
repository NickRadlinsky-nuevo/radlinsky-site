/* Ролики на сторінках: до натискання нічого не завантажується, ролик відкривається поверх сторінки.
   На телефоні вертикальна версія (data-v), на комп'ютері горизонтальна (href). Без JavaScript посилання просто відкриє файл. */
(function(){
  var L=document.querySelectorAll('a[data-v]'); if(!L.length||!document.createElement('dialog').showModal) return;
  var d,v,go,name,seen;
  function stat(e){ if(window.gtag) gtag('event',e,{video_title:name,video_provider:'site',video_url:v.currentSrc}); }
  function make(){
    d=document.createElement('dialog'); d.className='vd-d';
    d.innerHTML='<div class="vd-in"><video controls playsinline></video><div class="vd-f"><a></a><button type="button">Закрити</button></div></div>';
    document.body.appendChild(d); v=d.querySelector('video'); go=d.querySelector('a');
    d.querySelector('button').onclick=go.onclick=function(){d.close()};
    d.onclick=function(e){ if(e.target===d||e.target===d.firstChild) d.close() };
    d.addEventListener('close',function(){ if(d.open) return; /* подія закриття приходить із запізненням: ролик уже могли відкрити знову */ v.pause(); v.removeAttribute('src'); v.load(); document.documentElement.classList.remove('vd-on') });
    v.addEventListener('playing',function(){ if(!seen){seen=1;stat('video_start')} });
    v.addEventListener('ended',function(){ stat('video_complete') });
  }
  function open(a){
    if(!d) make();
    var up=matchMedia('(max-width:760px) and (orientation:portrait)').matches, im=a.querySelector('img'), s=(a.closest('[data-go]')||a).getAttribute('data-go');
    name=a.getAttribute('data-n'); seen=0; d.classList.toggle('vd-v',up); d.setAttribute('aria-label',name);
    if(s){ s=s.split('|'); go.href=s[0]; go.textContent=s[1]; } go.style.display=s?'':'none';
    if(im&&im.naturalWidth&&(im.naturalHeight>im.naturalWidth)===up) v.poster=im.currentSrc; else v.removeAttribute('poster');
    v.src=up?a.getAttribute('data-v'):a.href;
    d.showModal(); document.documentElement.classList.add('vd-on'); v.focus({preventScroll:true});
    var p=v.play(); if(p&&p.catch) p.catch(function(){});
  }
  [].forEach.call(L,function(a){ a.addEventListener('click',function(e){ if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey) return; e.preventDefault(); open(a) }) });
})();
