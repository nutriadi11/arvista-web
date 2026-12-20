(()=>{
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const fine=matchMedia('(hover:hover) and (pointer:fine)');
 const figure=document.querySelector('.hero-figure');
 if(!figure)return;
 const frame=figure.querySelector('.frame');
 const toggle=figure.querySelector('button');
 toggle.hidden=false;
 function reset(){
   frame.style.removeProperty('--x');
   frame.style.removeProperty('--y');
 }
 toggle.onclick=()=>{
   const paused=figure.classList.toggle('paused');
   toggle.textContent=paused?'Play motion':'Pause motion';
   reset();
 };
 frame.onpointermove=e=>{
   if(reduced.matches||!fine.matches||figure.classList.contains('paused'))return;
   const r=frame.getBoundingClientRect();
   frame.style.setProperty('--x',((e.clientX-r.left)/r.width-.5)*-10+'px');
   frame.style.setProperty('--y',((e.clientY-r.top)/r.height-.5)*-8+'px');
 };
 frame.onpointerleave=reset;
 if(!window.IntersectionObserver||!Element.prototype.animate)return;
 const active=new Set();
 const observer=new IntersectionObserver(entries=>{
   for(const {target:el,isIntersecting} of entries){
     if(!isIntersecting)continue;
     observer.unobserve(el);
     if(reduced.matches||el.matches(':focus-within'))continue;
     const delay=el.matches('.fact,.package-card')?[...el.parentElement.children].indexOf(el)*85:0;
     const a=el.animate([{opacity:0,transform:'translateY(24px) scale(.99)'},{opacity:1,transform:'none'}],{duration:620,delay,easing:'cubic-bezier(.2,.75,.25,1)',fill:'backwards'});
     active.add(a);
     a.onfinish=a.oncancel=()=>active.delete(a);
     const n=el.querySelector('[data-count]');
     if(n){
       const end=Number(n.dataset.count), start=performance.now();
       function tick(now){
         const t=reduced.matches?1:Math.min(1,Math.max(0,(now-start-delay)/650));
         n.textContent=Math.round(end*(1-(1-t)**3));
         if(t<1)requestAnimationFrame(tick);
       }
       requestAnimationFrame(tick);
     }
   }
 },{threshold:0});
 document.querySelectorAll('.fact,.section>div:not(.package-grid),.package-card,.service-list li,.steps li,.project-preview').forEach(el=>observer.observe(el));
 reduced.onchange=()=>{reset();for(const a of active)a.cancel()};
 document.addEventListener('focusin',e=>{for(const a of active)if(a.effect.target.contains(e.target))a.cancel()});
})();

(() => {
 const scene = document.querySelector('.journey');
 if (!scene) return;
 const switcher = scene.querySelector('button');
 switcher.hidden = false;
 function play() {
   scene.classList.add('running');
 }
 scene.addEventListener('animationend', event => {
   if (event.animationName === 'cruise') scene.classList.remove('running');
 });
 switcher.onclick = () => {
   const night = scene.classList.toggle('night');
   switcher.setAttribute('aria-pressed', String(night));
   play();
 };
 if ('IntersectionObserver' in window) {
   const observer = new IntersectionObserver(([entry]) => {
     if (!entry.isIntersecting) return;
     observer.disconnect();
     play();
   }, { threshold: .4 });
   observer.observe(scene);
 }
})();
