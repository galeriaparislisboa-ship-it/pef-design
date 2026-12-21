const phoneLandscape = '(orientation: landscape) and (hover: none) and (pointer: coarse) and (max-height: 600px)';
const phonePortrait = '(orientation: portrait) and (hover: none) and (pointer: coarse) and (max-width: 600px)';
const rotatePhoneIcon = encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="7" width="7" height="13" rx="1.5"/><path d="M6.5 17.5h1M13 13h6.5a1.5 1.5 0 0 1 1.5 1.5v4a1.5 1.5 0 0 1-1.5 1.5H13M18.5 16v1M11 3a7 7 0 0 1 8 6m-3-1 3.2 1.5L21 6.5"/></svg>');

const style = `<style id="pef-architecture-landscape-feed">
@media ${phonePortrait}, ${phoneLandscape} {
 #feed.feed>.item>.caption { -webkit-text-size-adjust:100%;text-size-adjust:100%; }
}
.app[data-pef-feed-restoring]>#feed.feed>.item>.caption { visibility:hidden!important; }
#feed.feed>.item>.side>.sound-toggle.pef-sounds-original-hidden { display:none!important; }
@media ${phonePortrait} {
 #feed.feed>.item>.side>button[data-pef-rotate-control] { font-size:0!important; }
 #feed.feed>.item>.side>button[data-pef-rotate-control]::after {
   content:"";width:25px;height:25px;flex:none;
   background:url("data:image/svg+xml,${rotatePhoneIcon}") center/contain no-repeat;
 }
 #feed.feed[data-pef-portrait-crop]>.item[data-pef-photo-framing="landscape-backdrop"] .pef-photo-carousel>.pef-photo-slide[data-pef-landscape]>img {
   padding:0 0 var(--pef-nav-overlap,0px)!important;
   object-fit:cover!important;
   object-position:center!important;
 }
 #feed.feed[data-pef-portrait-crop]>.item[data-pef-photo-framing="landscape-backdrop"] .pef-photo-carousel>.pef-photo-slide[data-pef-landscape]>.pef-photo-blur { display:none!important; }
}
@media ${phoneLandscape} {
 .app[data-pef-feed-immersive]>:is(.top,#pefDiscovery,#categories,.nav) { display:none!important; }
 .app[data-pef-feed-immersive]>#feed.feed {
   inset:0!important;width:100%!important;max-width:none!important;margin:0!important;
   background:#000!important;touch-action:pan-x pan-y pinch-zoom!important;
 }
 .app[data-pef-feed-immersive]>#feed.feed :is(.item,.pef-photo-carousel,.pef-photo-slide) { background:#000!important; }
 .app[data-pef-feed-immersive]>#feed.feed>.item::before,
 .app[data-pef-feed-immersive]>#feed.feed>.item::after,
 .app[data-pef-feed-immersive]>#feed.feed>.item>:is(.side,.pef-photo-dots,.pef-smart-backdrop,.pef-seller-top,.placeholder),
 .app[data-pef-feed-immersive]>#feed.feed .item :is(.video-loading,.pef-video-loading,.pef-video-slide button,.pef-photo-blur),
 .app[data-pef-feed-immersive]>#feed.feed>.item[data-pef-photo-framing] .pef-photo-slide[data-pef-landscape]>.pef-photo-blur,
 .app[data-pef-feed-immersive]>#feed.feed .item .pef-video-slide::before { display:none!important; }
 .app[data-pef-feed-immersive]>#feed.feed>.item>.caption {
   display:block!important;visibility:hidden!important;pointer-events:none!important;
 }
 .app[data-pef-feed-immersive]>#feed.feed>.item .pef-photo-carousel {
   touch-action:pan-x pan-y pinch-zoom!important;
 }
 .app[data-pef-feed-immersive]>#feed.feed>.item :is(.pef-photo-slide>img,.inspiration-image,video) {
   object-fit:contain!important;object-position:center!important;padding:0!important;background:transparent!important;
 }
 .app[data-pef-feed-immersive]>#feed.feed>.item :is(.pef-photo-slide>img,.inspiration-image) {
   width:100%!important;height:100%!important;transform:none!important;scale:1!important;
 }
 .app[data-pef-feed-immersive]>#feed.feed>.item>video.pef-rotate-landscape:is(:not([data-pef-rotation]),[data-pef-rotation="0"]) {
   inset:0!important;width:100%!important;height:100%!important;transform:none!important;
 }
 .app[data-pef-feed-immersive]>#feed.feed .pef-video-slide { background-image:none!important; }
}
</style>`;

const client = String.raw`function pefMeasureFeedCaption(item, caption) {
 const height = Math.ceil(caption.getBoundingClientRect().height);
 if (height) item.style.setProperty('--pef-caption-height', height + 'px');
}
(function pefAlignMobileFeed(){
 const feed = document.getElementById('feed');
 const app = feed.parentElement;
 const headers = [document.getElementById('pefDiscovery'), document.querySelector('.app>.top')];
 const phoneLandscape = matchMedia('${phoneLandscape}');
 const phonePortrait = matchMedia('${phonePortrait}');
 const portraitCaptionScroll = new WeakMap();
 let lastHeight = 0, lastWidth = 0, dragging = false, timer, restoreFrame = 0;
 let immersive = false, scene = null;
 let rotateControlsActive = false;
 const supportsLandscape = () => activeCategory === 'All' || activeCategory === 'Architecture';
 const rotateLabel = 'Turn your phone sideways for full screen';

 function updateRotateControls(next) {
  if (!next && !rotateControlsActive) return;
  rotateControlsActive = next;
  const selector = next ? '[data-pef-report-slot]:not([data-pef-rotate-control])' : '[data-pef-rotate-control]';
  const label = next ? rotateLabel : 'Report this listing';
  for (const button of feed.querySelectorAll(selector)) {
   button.toggleAttribute('data-pef-rotate-control', next);
   button.setAttribute('aria-label', label);
   button.title = label;
  }
 }

 feed.addEventListener('click', event => {
  if (!event.target.closest('button[data-pef-rotate-control]')) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  window.pefNotice('info', rotateLabel + '.');
 }, true);

 function readScene() {
  const index = Math.round(feed.scrollTop / Math.max(1, lastHeight || feed.clientHeight));
  const card = feed.children[index];
  if (!card?.matches('.item')) return null;
  const carousel = card.querySelector('.pef-photo-carousel');
  const slide = carousel ? Math.round(carousel.scrollLeft / Math.max(1, carousel.clientWidth)) : 0;
  return { card, index, slide };
 }

 function rememberScene() {
  if (!restoreFrame && supportsLandscape() && feed.clientWidth && feed.clientWidth === lastWidth) {
   scene = readScene();
   const caption = !immersive && scene?.card.querySelector(':scope > .caption');
   if (caption) portraitCaptionScroll.set(scene.card, caption.scrollTop);
  }
 }

 function restoreScene(saved) {
  cancelAnimationFrame(restoreFrame);
  const restore = () => {
   if (saved.card.parentElement !== feed) return;
   feed.scrollTop = saved.index * feed.clientHeight;
   const carousel = saved.card.querySelector('.pef-photo-carousel');
   if (carousel) carousel.scrollTo({ left: saved.slide * carousel.clientWidth, behavior: 'instant' });
   const caption = !immersive && saved.card.querySelector(':scope > .caption');
   if (caption) {
    pefMeasureFeedCaption(saved.card, caption);
    caption.scrollTop = portraitCaptionScroll.get(saved.card) ?? 0;
   }
  };
  restore();
  restoreFrame = requestAnimationFrame(() => {
   restore();
   app.removeAttribute('data-pef-feed-restoring');
   restoreFrame = 0;
   rememberScene();
  });
 }

 function size() {
  const canRotate = supportsLandscape() && !feed.classList.contains('hidden')
   && Boolean(feed.querySelector(':scope > .item'));
  const next = phoneLandscape.matches && canRotate;
  const portrait = canRotate && phonePortrait.matches;
  feed.toggleAttribute('data-pef-portrait-crop', portrait);
  updateRotateControls(portrait);
  const changed = next !== immersive;
  const saved = changed && (scene?.card.parentElement === feed ? scene : readScene());
  immersive = next;
  app.toggleAttribute('data-pef-feed-immersive', immersive);
  if (changed) app.toggleAttribute('data-pef-feed-restoring', Boolean(saved && !immersive && feed.clientWidth));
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
 phonePortrait.addEventListener('change', size);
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

 const attribution = 'const attribution=isArchitecture?pefArchitectureAttribution(x):x.creatorCredit;';
 const creditRow = 'attribution?`<div class="pef-seller-inline"><span class="pef-seller-inline-name">${escapeHTML(attribution)}</span></div>`';
 const sellerRowStart = source.indexOf(creditRow, source.indexOf('function pefExploreCard('));
 const sellerRowEnd = source.indexOf('<h2>', sellerRowStart);
 const sellerRow = sellerRowStart < 0 || sellerRowEnd < 0 ? '' : source.slice(sellerRowStart, sellerRowEnd);
 const profileItem = 'const item={...source,index:0,pefKey:String(id),phone,marketplace:null,';
 const captionHeight = "if(item)item.style.setProperty('--pef-caption-height',Math.ceil(entry.target.getBoundingClientRect().height)+'px')";
 let page = source.slice(0, start) + client + source.slice(end + '})();'.length);
 if (sellerRow) {
   const sharedSellerRow = sellerRow
     .replace('attribution?', 'attribution&&!architectureProfile?')
     .replace(':!isArchitecture&&x.sellerId&&', ':architectureProfile||!isArchitecture&&x.sellerId&&')
     .replace("${pefSellerBadges[x.sellerId]&&", "${!isArchitecture&&pefSellerBadges[x.sellerId]&&")
     .replaceAll("escapeHTML(pefSellerNames[x.sellerId]||", "escapeHTML(sellerProfileName||");
   page = page
     .replace(attribution, () => attribution + `
 const architectureProfile = isArchitecture && !x.profileViewer && Boolean(x.sellerId)
   && Boolean(x.sellerLogoPage || pefSellerNames[x.sellerId]);
 const sellerProfileName = architectureProfile ? attribution : pefSellerNames[x.sellerId];
 `)
     .replace(sellerRow, () => sharedSellerRow)
     .replace('.caption .pef-seller-inline-name{font-size:clamp(20px,4vw,25px)', '.caption .pef-seller-inline>.pef-seller-inline-name{font-size:clamp(20px,4vw,25px)')
     .replace('.feed>.item[data-pef-architecture] .side{bottom:calc(var(--pef-caption-height,100px) + 77px', '.feed>.item[data-pef-architecture]:not(:has(>.caption .pef-public-seller-link)) .side{bottom:calc(var(--pef-caption-height,100px) + 77px');
 }
 return page
   .replace('aria-label="Report this listing" title="Report this listing" onclick="pefReportListing(', 'data-pef-report-slot aria-label="Report this listing" title="Report this listing" onclick="pefReportListing(')
   .replace(profileItem, () => profileItem.replace('index:0,', 'index:0,profileViewer:true,'))
   .replace(captionHeight, () => "if(!item||feed.parentElement.hasAttribute('data-pef-feed-immersive'))continue;pefMeasureFeedCaption(item,entry.target)")
   .replace("v.style.setProperty('object-fit','cover','important');v.style.setProperty('transform','translate(-50%,-50%) rotate(", "v.style.setProperty('object-fit',v.closest('.app[data-pef-feed-immersive]>#feed')?'contain':'cover','important');v.style.setProperty('transform','translate(-50%,-50%) rotate(")
   .replace('function position(img){\n  if(img.dataset.pefFramed)return;', `function position(img){
  if(feed.parentElement?.hasAttribute('data-pef-feed-immersive')&&img.closest('#feed>.item')){
   img.style.removeProperty('object-position');return;
  }
  if(img.dataset.pefFramed)return;`)
   .replace('</head>', () => style + '</head>');
}
