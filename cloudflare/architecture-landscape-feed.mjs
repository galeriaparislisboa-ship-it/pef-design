const phoneLandscape = '(orientation: landscape) and (hover: none) and (pointer: coarse) and (max-height: 600px)';

const style = `<style id="pef-architecture-landscape-feed">
@media ${phoneLandscape} {
 .app[data-pef-architecture-immersive]>:is(.top,#pefDiscovery,#categories,.nav) { display:none!important; }
 .app[data-pef-architecture-immersive]>#feed.feed {
   inset:0!important;width:100%!important;max-width:none!important;margin:0!important;
   background:#000!important;touch-action:pan-x pan-y pinch-zoom!important;
 }
 .app[data-pef-architecture-immersive]>#feed.feed>.item[data-pef-architecture] { background:#000!important; }
 .app[data-pef-architecture-immersive]>#feed.feed>.item[data-pef-architecture]::before,
 .app[data-pef-architecture-immersive]>#feed.feed>.item[data-pef-architecture]::after,
 .app[data-pef-architecture-immersive]>#feed.feed>.item[data-pef-architecture]>:is(.caption,.side,.pef-photo-dots,.pef-smart-backdrop),
 .app[data-pef-architecture-immersive]>#feed.feed .item[data-pef-architecture] .pef-photo-slide>.pef-photo-blur,
 .app[data-pef-architecture-immersive]>#feed.feed .item[data-pef-architecture] .pef-video-slide::before { display:none!important; }
 .app[data-pef-architecture-immersive]>#feed.feed>.item[data-pef-architecture] .pef-photo-carousel {
   background:#000!important;touch-action:pan-x pan-y pinch-zoom!important;
 }
 .app[data-pef-architecture-immersive]>#feed.feed>.item[data-pef-architecture] :is(.pef-photo-slide>img,.inspiration-image,video) {
   object-fit:contain!important;object-position:center!important;padding:0!important;background:transparent!important;
 }
 .app[data-pef-architecture-immersive]>#feed.feed>.item[data-pef-architecture] :is(.pef-photo-slide>img,.inspiration-image) {
   width:100%!important;height:100%!important;transform:none!important;scale:1!important;
 }
 .app[data-pef-architecture-immersive]>#feed.feed .pef-video-slide { background-image:none!important; }
}
</style>`;

const client = String.raw`(function pefAlignMobileFeed(){
 const feed = document.getElementById('feed');
 const app = feed.parentElement;
 const headers = [document.getElementById('pefDiscovery'), document.querySelector('.app>.top')];
 const phoneLandscape = matchMedia('${phoneLandscape}');
 let lastHeight = 0, lastWidth = 0, dragging = false, timer, restoreFrame = 0;
 let immersive = false, scene = null;

 function readScene() {
  const index = Math.round(feed.scrollTop / Math.max(1, lastHeight || feed.clientHeight));
  const card = feed.children[index];
  if (!card?.matches('.item[data-pef-architecture]')) return null;
  const carousel = card.querySelector('.pef-photo-carousel');
  const slide = carousel ? Math.round(carousel.scrollLeft / Math.max(1, carousel.clientWidth)) : 0;
  return { card, index, slide };
 }

 function rememberScene() {
  if (!restoreFrame && activeCategory === 'Architecture' && feed.clientWidth && feed.clientWidth === lastWidth) {
   scene = readScene();
  }
 }

 function restoreScene(saved) {
  cancelAnimationFrame(restoreFrame);
  const restore = () => {
   if (saved.card.parentElement !== feed) return;
   feed.scrollTop = saved.index * feed.clientHeight;
   const carousel = saved.card.querySelector('.pef-photo-carousel');
   if (carousel) carousel.scrollTo({ left: saved.slide * carousel.clientWidth, behavior: 'instant' });
  };
  restore();
  restoreFrame = requestAnimationFrame(() => { restore(); restoreFrame = 0; rememberScene(); });
 }

 function size() {
  const next = phoneLandscape.matches && activeCategory === 'Architecture' && !feed.classList.contains('hidden')
   && Boolean(feed.querySelector(':scope > .item[data-pef-architecture]'));
  const changed = next !== immersive;
  const saved = changed && (scene?.card.parentElement === feed ? scene : readScene());
  immersive = next;
  app.toggleAttribute('data-pef-architecture-immersive', immersive);
  if (!feed.clientWidth) return;

  const top = immersive ? 0 : Math.max(...headers.map(el => el.getBoundingClientRect().bottom));
  const height = Math.max(1, Math.round((window.visualViewport?.height || innerHeight) - top));
  const index = Math.round(feed.scrollTop / (lastHeight || feed.clientHeight || height));
  const resized = height !== lastHeight;
  lastHeight = height;
  lastWidth = feed.clientWidth;
  feed.style.setProperty('--pef-band-bottom', top + 'px');
  feed.style.setProperty('--pef-row-height', height + 'px');

  if (saved) restoreScene(saved);
  else if (resized && !dragging) feed.scrollTop = index * height;
  if (resized || changed) requestAnimationFrame(pefApplyVideoOrientations);
  rememberScene();
 }

 function align() {
  if (dragging || restoreFrame || !feed.clientHeight) return;
  const target = Math.round(feed.scrollTop / feed.clientHeight) * feed.clientHeight;
  if (Math.abs(target - feed.scrollTop) > 1) feed.scrollTo({ top: target, behavior: 'instant' });
 }
 function schedule() { clearTimeout(timer); if (!dragging) timer = setTimeout(align, 200); }
 feed.addEventListener('touchstart', () => { dragging = true; clearTimeout(timer); }, { passive: true });
 for (const type of ['touchend', 'touchcancel']) feed.addEventListener(type, () => { dragging = false; schedule(); }, { passive: true });
 feed.addEventListener('scroll', schedule, { passive: true });
 feed.addEventListener('scroll', rememberScene, { capture: true, passive: true });
 feed.addEventListener('scrollend', align);
 const observer = new ResizeObserver(size);
 for (const el of headers) observer.observe(el);
 new MutationObserver(size).observe(feed, { attributeFilter: ['class'], childList: true });
 phoneLandscape.addEventListener('change', size);
 window.addEventListener('resize', size);
 window.visualViewport?.addEventListener('resize', size);
 size();
})();`;

export function applyArchitectureLandscapeFeed(path, source) {
 if (path !== '/' && path !== '/index.html') return source;
 const anchor = '(function pefAlignMobileFeed(){';
 const start = source.indexOf(anchor);
 const end = source.indexOf('})();', start + anchor.length);
 if (start < 0 || end < 0) return source;

 return (source.slice(0, start) + client + source.slice(end + '})();'.length))
   .replace('function position(img){\n  if(img.dataset.pefFramed)return;', `function position(img){
  if(feed.parentElement?.hasAttribute('data-pef-architecture-immersive')&&img.closest('#feed>.item[data-pef-architecture]')){
   img.style.removeProperty('object-position');return;
  }
  if(img.dataset.pefFramed)return;`)
   .replace('</head>', () => style + '</head>');
}
