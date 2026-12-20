(()=>{
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const fine=matchMedia('(hover:hover) and (pointer:fine)');
 const figure=document.querySelector('.hero-figure');
 if(!figure)return;
 const frame=figure.querySelector('.frame');
 const toggle=figure.querySelector('button');
 let pointerFrame = 0;
 function reset(){
   cancelAnimationFrame(pointerFrame);
   pointerFrame = 0;
   frame.style.removeProperty('--x');
   frame.style.removeProperty('--y');
 }
 function syncControl(){
   const paused = figure.classList.contains('paused');
   toggle.hidden = reduced.matches;
   toggle.textContent = paused ? 'Play motion' : 'Pause motion';
   toggle.setAttribute('aria-label', paused ? 'Play hero motion' : 'Pause hero motion');
   reset();
 }
 syncControl();
 toggle.onclick = () => {
   figure.classList.toggle('paused');
   syncControl();
 };
 frame.onpointermove = event => {
   if (reduced.matches || !fine.matches || figure.matches('.paused,.offstage')) return;
   cancelAnimationFrame(pointerFrame);
   pointerFrame = requestAnimationFrame(() => {
     const r = frame.getBoundingClientRect();
     frame.style.setProperty('--x', ((event.clientX-r.left)/r.width-.5)*-12+'px');
     frame.style.setProperty('--y', ((event.clientY-r.top)/r.height-.5)*-10+'px');
   });
 };
 frame.onpointerleave = reset;
 const active = new Set();
 reduced.addEventListener('change', () => {
   syncControl();
   for (const a of active) a.cancel();
 });
 if (!window.IntersectionObserver) return;
 const visibility = new IntersectionObserver(([entry]) => {
   figure.classList.toggle('offstage', !entry.isIntersecting);
   if (!entry.isIntersecting) reset();
 });
 visibility.observe(figure);
 if (!Element.prototype.animate) return;
 const observer=new IntersectionObserver(entries=>{
   for(const {target:el,isIntersecting} of entries){
     if(!isIntersecting)continue;
     observer.unobserve(el);
     if(reduced.matches||el.matches(':focus-within'))continue;
     const index = [...el.parentElement.children].indexOf(el);
     const delay = el.matches('.fact,.package-card,li') ? Math.min(index,3)*75 : 0;
     const a=el.animate([{opacity:0,translate:'0 20px',scale:'.985'},{opacity:1,translate:'0 0',scale:'1'}],{duration:540,delay,easing:'cubic-bezier(.2,.75,.25,1)',fill:'backwards'});
     active.add(a);
     a.onfinish=a.oncancel=()=>active.delete(a);
     const n=el.querySelector('[data-count]');
     if(n){
       const end=Number(n.dataset.count), start=performance.now();
       function tick(now){
         const t=reduced.matches?1:Math.min(1,Math.max(0,(now-start-delay)/650));
         const value = String(Math.round(end*(1-(1-t)**3)));
         if (value !== n.textContent) n.textContent = value;
         if(t<1)requestAnimationFrame(tick);
       }
       requestAnimationFrame(tick);
     }
   }
 },{threshold:0});
 document.querySelectorAll('.fact,.section>div:not(.package-grid),.package-card,.service-list li,.steps li,.project-preview,#lead').forEach(el=>observer.observe(el));

 document.addEventListener('focusin',e=>{for(const a of active)if(a.effect.target.contains(e.target))a.cancel()});
})();

(() => {
 const scene = document.querySelector('.journey');
 if (!scene) return;
 const switcher = scene.querySelector('button');
 switcher.hidden = false;
 const reduced = matchMedia('(prefers-reduced-motion: reduce)');
 reduced.addEventListener('change', () => scene.classList.remove('running'));
 function play() {
   if (!reduced.matches) scene.classList.add('running');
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
     if (entry.intersectionRatio < .4) return;
     observer.disconnect();
     play();
   }, { threshold: .4 });
   observer.observe(scene);
 }
})();
