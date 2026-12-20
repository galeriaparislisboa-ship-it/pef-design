const style = `<style id="pef-landscape-photo-framing">
:is(#feed,#pefProfileExploreFeed) .item[data-pef-photo-framing="landscape-backdrop"] .pef-photo-carousel>.pef-photo-slide[data-pef-landscape]>img {
  width:100%!important;height:100%!important;padding:0!important;object-fit:contain!important;
  object-position:center!important;background:transparent!important;transform:none!important;scale:1!important;
}
:is(#feed,#pefProfileExploreFeed) .item[data-pef-photo-framing="landscape-backdrop"] .pef-photo-carousel>.pef-photo-slide[data-pef-landscape]>.pef-photo-blur {
  display:block!important;inset:-48px!important;background-position:center!important;background-size:cover!important;
  filter:blur(38px) brightness(.56) saturate(.9)!important;pointer-events:none;
}

/* Immersive viewing only for 2m26 architecture posts on landscape phones. */
@media (orientation: landscape) and (hover: none) and (pointer: coarse) and (max-height: 600px) {
  :is(#feed,#pefProfileExploreFeed) .item[data-pef-architecture][data-pef-2m26-landscape] { --pef-caption-height:0px!important; --pef-media-footer:0px!important; }
  :is(#feed,#pefProfileExploreFeed) .item[data-pef-architecture][data-pef-2m26-landscape]>.caption { display:none!important; }
  :is(#feed,#pefProfileExploreFeed) .item[data-pef-architecture][data-pef-2m26-landscape] .pef-photo-carousel>.pef-photo-slide>img,
  :is(#feed,#pefProfileExploreFeed) .item[data-pef-architecture][data-pef-2m26-landscape]>.inspiration-image {
    width:100%!important;height:100%!important;padding:0!important;object-fit:contain!important;
    object-position:center!important;background:transparent!important;transform:none!important;scale:1!important;
  }
}
@media (hover: none) and (pointer: coarse) and (max-width: 600px), (hover: none) and (pointer: coarse) and (max-height: 600px) {
  :is(#feed,#pefProfileExploreFeed) .item .pef-photo-slide:has(>img[data-pef-photo]:not([src]))>.pef-photo-blur { display:none!important; }
}
</style>`;

const client = String.raw`
function pefIsPhoneViewport(){
 return matchMedia('(hover: none) and (pointer: coarse) and (max-width: 600px), (hover: none) and (pointer: coarse) and (max-height: 600px)').matches;
}
function pefNearbyPhotos(card,radius){
 if(!card)return [];
 const carousel=card.querySelector('.pef-photo-carousel');
 if(!carousel||!Number.isFinite(radius))return [...card.querySelectorAll('img[data-pef-photo]')];
 const slides=[...carousel.children],count=slides.length;
 if(!count)return [];
 const current=Math.max(0,Math.min(count-1,Math.round(carousel.scrollLeft/Math.max(1,carousel.clientWidth))));
 const indices=new Set();
 for(let offset=-radius;offset<=radius;offset++)indices.add((current+offset+count)%count);
 return [...indices].map(index=>slides[index]?.querySelector('img[data-pef-photo]')).filter(Boolean);
}
function pefReleasePhoto(img){
 if(img.hasAttribute('src'))img.removeAttribute('src');
 const slide=img.parentElement;
 slide?.querySelector('.pef-photo-blur')?.style.removeProperty('background-image');
 slide?.removeAttribute('data-pef-landscape');
 delete img.dataset.pefFramed;
}
function pefReconcilePhotos(loaded,wanted){
 for(const img of loaded)if(!wanted.has(img)){pefReleasePhoto(img);loaded.delete(img);}
 for(const img of wanted){
  if(!img.hasAttribute('src')&&img.dataset.pefPhoto)img.src=img.dataset.pefPhoto;
  loaded.add(img);
 }
}
function pefProfilePhotoBudget(card,signal){
 const loaded=new Set();let frame=0;
 const sync=()=>{
  frame=0;
  if(signal.aborted)return;
  const radius=pefIsPhoneViewport()?1:Infinity;
  pefReconcilePhotos(loaded,new Set(document.hidden&&radius!==Infinity?[]:pefNearbyPhotos(card,radius)));
 };
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(sync)};
 card.querySelector('.pef-photo-carousel')?.addEventListener('scroll',schedule,{passive:true,signal});
 window.addEventListener('resize',schedule,{passive:true,signal});
 document.addEventListener('visibilitychange',schedule,{signal});
 signal.addEventListener('abort',()=>{cancelAnimationFrame(frame);pefReconcilePhotos(loaded,new Set());},{once:true});
 sync();
}

const pefLandscapeObserved = new WeakSet();
function pefFitLandscapePhotos(card) {
  if (card.dataset.pefPhotoFraming !== 'landscape-backdrop') return;
  for (const image of card.querySelectorAll('.pef-photo-slide>img[data-pef-photo]')) {
    if (pefLandscapeObserved.has(image)) continue;
    const slide = image.parentElement;
    const background = slide.querySelector('.pef-photo-blur');
    if (!background) continue;
    pefLandscapeObserved.add(image);
    const update = () => {
      const source = image.hasAttribute('src') ? (image.currentSrc || image.src) : '';
      const landscape = Boolean(source && image.naturalWidth > image.naturalHeight && image.naturalHeight > 0);
      slide.toggleAttribute('data-pef-landscape', landscape);
      background.style.backgroundImage = landscape ? 'url(' + JSON.stringify(source) + ')' : '';
      if (landscape) {
        image.dataset.pefFramed = 'landscape-backdrop';
        image.style.removeProperty('object-position');
      } else if (image.dataset.pefFramed === 'landscape-backdrop') {
        delete image.dataset.pefFramed;
      }
    };
    image.addEventListener('load', update);
    image.addEventListener('error', update);
    if (image.complete) update();
  }
}
`;

function replace(source, anchor, next) {
  if (!source.includes(anchor) || source.indexOf(anchor) !== source.lastIndexOf(anchor)) {
    throw new Error('Missing or ambiguous photo-framing anchor: ' + anchor);
  }
  return source.replace(anchor, () => next);
}

export function applyLandscapePhotoFraming(path, source) {
  if (path === '/partner-pages.js') {
    const anchor = 'musicConfig:listing.music_config||listing.music_track_id,hasVideo:!!videoUrl';
    return source.includes(anchor) ? replace(source, anchor, 'photoFraming:listing.photo_framing,' + anchor) : source;
  }
  if ((path !== '/' && path !== '/index.html') || !source.includes('function pefExploreCard(x)')) return source;

  const frame = "${x.category==='Architecture'?' data-pef-architecture':''}>${pefFeedMedia(x)}";
  const dots = 'function pefPlaceExploreDots(card){';
  const remote = 'return {id:x.id,remote:true,marketplace:undefined,profileOnly:Boolean(Number(x.profile_only))';
  source = replace(source, frame, frame.replace('>${pefFeedMedia(x)}', "${x.photoFraming==='landscape-backdrop'?' data-pef-photo-framing=\"landscape-backdrop\"':''}${x.category==='Architecture'&&/^2m26(?:\\b|$)/i.test(pefArchitectureAttribution(x))?' data-pef-2m26-landscape':''}>${pefFeedMedia(x)}"));
  source = replace(source, dots, client + dots + '\n pefFitLandscapePhotos(card);');
  source = replace(source, remote, remote.replace('remote:true,', 'remote:true,photoFraming:x.photo_framing,'));

  // Keep the existing three-card lookahead, but bound decoded images per phone and release stale observers.
  source = replace(source, " const cards=new Set();\n let current=-1,tick=0;\n function sync(){\n  tick=0;\n  if(!feed.clientHeight)return;\n  const index=Math.max(0,Math.round(feed.scrollTop/feed.clientHeight));\n  if(current===index)return;\n  current=index;\n  const next=new Set([feed.children[index],feed.children[index+1],feed.children[index-1]].filter(Boolean));\n  for(const card of cards){\n   if(next.has(card))continue;\n   for(const img of card.querySelectorAll('img[data-pef-photo]')){\n    img.removeAttribute('src');img.previousElementSibling.style.backgroundImage='';\n   }\n   card.querySelector('.pef-photo-carousel')?.style.removeProperty('--pef-video-fill');\n   cards.delete(card);\n  }\n  for(const card of next){\n   if(cards.has(card))continue;\n   cards.add(card);\n   for(const img of card.querySelectorAll('img[data-pef-photo]'))img.src=img.dataset.pefPhoto;\n  }\n }\n function schedule(){if(!tick)tick=requestAnimationFrame(sync)}\n feed.addEventListener('scroll',schedule,{passive:true});\n new ResizeObserver(schedule).observe(feed);\n new MutationObserver(()=>{current=-1;cards.clear();sync()}).observe(feed,{childList:true});\n sync();", " const loaded=new Set();\n let tick=0;\n function sync(){\n  tick=0;\n  if(!feed.clientHeight||feed.classList.contains('hidden')||document.hidden){\n   pefReconcilePhotos(loaded,new Set());return;\n  }\n  const index=Math.max(0,Math.round(feed.scrollTop/feed.clientHeight));\n  const mobile=pefIsPhoneViewport();\n  const wanted=new Set();\n  for(const delta of [0,1,-1]){\n   const card=feed.children[index+delta];\n   for(const img of pefNearbyPhotos(card,mobile?(delta===0?1:0):Infinity))wanted.add(img);\n  }\n  pefReconcilePhotos(loaded,wanted);\n }\n function schedule(){if(!tick)tick=requestAnimationFrame(sync)}\n feed.addEventListener('scroll',schedule,{passive:true,capture:true});\n new ResizeObserver(schedule).observe(feed);\n new MutationObserver(schedule).observe(feed,{childList:true,attributes:true,attributeFilter:['class']});\n document.addEventListener('visibilitychange',schedule);\n window.addEventListener('resize',schedule,{passive:true});\n sync();");
  source = replace(source, " for(const img of card.querySelectorAll('img[data-pef-photo]')){\n  if(img.dataset.pefPhoto)img.src=img.dataset.pefPhoto;\n }", " pefProfilePhotoBudget(card,signal);");
  source = replace(source, " const observer=new ResizeObserver(entries=>{for(const entry of entries)position(entry.target)});\n function loaded(img){\n  if(!img.matches(selector)||!img.naturalWidth)return;\n  try{centers.set(img,focus(img))}catch{centers.delete(img)}\n  observer.observe(img);position(img);\n }", " const observed=new Set();\n const observer=new ResizeObserver(entries=>{for(const entry of entries)if(entry.target.isConnected&&entry.target.hasAttribute('src'))position(entry.target)});\n const prune=()=>{for(const img of observed)if(!img.isConnected||!img.hasAttribute('src')){observer.unobserve(img);observed.delete(img);centers.delete(img);}};\n new MutationObserver(prune).observe(feed,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});\n function loaded(img){\n  if(!img.matches(selector)||!img.naturalWidth||!img.hasAttribute('src'))return;\n  prune();\n  if(img.closest('[data-pef-photo-framing=\"landscape-backdrop\"]')&&img.naturalWidth>img.naturalHeight)return;\n  try{centers.set(img,focus(img))}catch{centers.delete(img)}\n  if(!observed.has(img)){observer.observe(img);observed.add(img);}position(img);\n }");
  source = replace(source, "const pixels=ctx.getImageData(0,0,n,n).data;", "const pixels=ctx.getImageData(0,0,n,n).data;canvas.width=0;canvas.height=0;");
  return source.replace('/partner-pages.js?v=gallery-audio-1', '/partner-pages.js?v=photo-framing-1')
    .replace('</head>', () => style + '</head>');
}
