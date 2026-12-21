const styles = `<style id="pef-feed-media-budget">
@media (hover:none) and (pointer:coarse) and (max-width:600px),
       (hover:none) and (pointer:coarse) and (max-height:600px) {
 #feed.feed>.item { content-visibility:auto }
}
</style>`;

const client = `const pefFeedBatchSize = 8;
let pefFeedRows = [], pefFeedRendered = 0, pefFeedAppendFrame = 0;
let pefRegisterFeedVideos, pefRegisterFeedSlides;

function pefFirstFeedCards(listings) {
 pefFeedRows = listings;
 const anchor = pefFeedPositionId ? listings.findIndex(row => row.pefKey === pefFeedPositionId) : -1;
 const count = pefIsPhoneViewport() ? Math.max(pefFeedBatchSize, anchor + 5) : listings.length;
 pefFeedRendered = Math.min(count, listings.length);
 return listings.slice(0, pefFeedRendered);
}

function pefAppendFeedCards() {
 const feed = document.getElementById('feed');
 if (document.hidden || feed.classList.contains('hidden') || pefFeedRendered >= pefFeedRows.length) return;
 const lastCard = feed.lastElementChild;
 const batch = pefFeedRows.slice(pefFeedRendered, pefFeedRendered + pefFeedBatchSize);
 feed.insertAdjacentHTML('beforeend', batch.map(pefExploreCard).join(''));
 pefFeedRendered += batch.length;
 const cards = [];
 for (let card = lastCard?.nextElementSibling; card; card = card.nextElementSibling) {
  cards.push(card);
  viewObserver?.observe(card);
  pefPlaceExploreDots(card);
  pefApplyVideoOrientations(card);
 }
 setupTrimPlayback(cards);
 setupFeedVideoLoading(cards.flatMap(card => [...card.querySelectorAll('video')]), false);
 pefRegisterFeedSlides?.(cards.flatMap(card => [...card.querySelectorAll('.pef-mixed-carousel')]));
}

document.getElementById('feed').addEventListener('scroll', () => {
 if (pefFeedAppendFrame || pefFeedRendered >= pefFeedRows.length) return;
 pefFeedAppendFrame = requestAnimationFrame(() => {
  pefFeedAppendFrame = 0;
  const feed = document.getElementById('feed');
  if (feed.clientHeight && feed.scrollHeight - feed.scrollTop <= 4 * feed.clientHeight) pefAppendFeedCards();
 });
}, { passive:true });
`;

export function applyFeedMediaBudget(html) {
 if (html.includes('id="pef-feed-media-budget"')) return html;
 const renderCards = ":listings.map(pefExploreCard).join('');viewObserver=";
 const videoRegistration = " videos.forEach(v=>v.closest('.pef-mixed-carousel')?.addEventListener('scroll',()=>requestAnimationFrame(syncAuto),{passive:true,signal:feedPlaybackAbort.signal}));";
 const observeVideos = " videos.forEach(v=>playbackObserver.observe(v.closest('.item')));";
 const slideshowLoop = ' for(const carousel of carousels){';
 const anchors = [
   renderCards, videoRegistration, observeVideos, slideshowLoop,
   'function setupFeedVideoLoading(){', "const videos=[...feed.querySelectorAll('.item video')];",
   "function setupTrimPlayback(){document.querySelectorAll('#feed .item').forEach",
   " const atEnd=()=>feed.children.length>1",
 ];
 if (!anchors.every(anchor => html.includes(anchor))) return html;

 return html
   .replace('</head>', () => styles + '</head>')
   .replace('function orderedFeed(){', () => client + 'function orderedFeed(){')
   .replace("document.getElementById('feed').innerHTML=activeCategory", "const visibleFeedCards=pefFirstFeedCards(listings);document.getElementById('feed').innerHTML=activeCategory")
   .replace(renderCards, ":visibleFeedCards.map(pefExploreCard).join('');viewObserver=")
   .replace('function setupFeedVideoLoading(){\n document.querySelectorAll(\'#feed .item video\').forEach(v=>{',
     "function setupFeedVideoLoading(videos=document.querySelectorAll('#feed .item video'), reconnect=true){\n videos.forEach(v=>{")
   .replace(' setupActiveVideoPlayback();\n}\nfunction setupActiveVideoPlayback(){',
     ' if(reconnect)setupActiveVideoPlayback();\n else pefRegisterFeedVideos?.(videos);\n}\nfunction setupActiveVideoPlayback(){')
   .replace("const videos=[...feed.querySelectorAll('.item video')];\n if(!videos.length)return;",
     "const initialVideos=[...feed.querySelectorAll('.item video')];\n const signal=feedPlaybackAbort.signal;\n const videos=[];")
   .replace(' videos.forEach(v=>{\n  v.pause();v.autoplay=false;',
     ' const configure = incoming => {\n incoming.forEach(v=>{\n  v.pause();v.autoplay=false;')
   .replace(" videos.filter(v=>v.classList.contains('pef-video-only')).forEach(v=>{",
     " incoming.filter(v=>v.classList.contains('pef-video-only')).forEach(v=>{")
   .replace('try{await v.play()}catch(error){if(active===v)active=null}\n  });\n });\n const isCurrentSlide=',
     'try{await v.play()}catch(error){if(active===v)active=null}\n  }, {signal});\n });\n };\n const isCurrentSlide=')
   .replace(' const syncAuto=()=>{\n  const target=videos.find',
     " const syncAuto=()=>{\n  if(signal.aborted)return;\n  if(document.hidden){if(active)stop(active);active=null;return}\n  const target=videos.find")
   .replace(videoRegistration, '')
   .replace(observeVideos, ` pefRegisterFeedVideos = incoming => {
  configure(incoming);
  for (const video of incoming) {
   videos.push(video);
   const card = video.closest('.item');
   playbackObserver.observe(card);
   video.closest('.pef-mixed-carousel')?.addEventListener('scroll',()=>requestAnimationFrame(syncAuto),{passive:true,signal});
  }
 };
 pefRegisterFeedVideos(initialVideos);
 document.addEventListener('visibilitychange',syncAuto,{signal});
 signal.addEventListener('abort',()=>{if(active)stop(active);active=null;pefRegisterFeedVideos=undefined},{once:true});`)
   .replace(slideshowLoop, ' const register = incoming => {\n for(const carousel of incoming){\n  if(carousel.children.length<2)continue;')
   .replace(' const release=()=>{touching=null;schedule()};', ' };\n register(carousels);\n if(!standalone)pefRegisterFeedSlides=register;\n const release=()=>{touching=null;schedule()};')
   .replace("function setupTrimPlayback(){document.querySelectorAll('#feed .item').forEach",
     "function setupTrimPlayback(cards=document.querySelectorAll('#feed .item')){cards.forEach")
   .replace(' const ready=()=>!feed.classList.contains(\'hidden\')&&!pefRemoteHasMore',
     " const ready=()=>pefFeedRendered>=pefFeedRows.length&&!feed.classList.contains('hidden')&&!pefRemoteHasMore")
   .replace('if(delta>35){if(pefRemoteHasMore&&atEnd()', 'if(delta>35){if(atEnd()&&pefFeedRendered<pefFeedRows.length)pefAppendFeedCards();else if(pefRemoteHasMore&&atEnd()')
   .replace("if(!pefRemoteRefreshBusy)loadRemote().catch(console.warn)}}", "if(!pefRemoteRefreshBusy)pefLoadCloudflareFeed(false,true).catch(console.warn)}}")
   .replace('  const rows=await pefFetchCloudflareListings();\n  const stamp=',
     '  const rows=await pefFetchCloudflareListings();\n  if(quiet&&document.hidden)return;\n  const stamp=')
   .replace("  if(!blur){blur=document.createElement('div');blur.className='pef-smart-backdrop';card.insertBefore(blur,card.firstChild)}",
     "  if(blur)return;\n  blur=document.createElement('div');blur.className='pef-smart-backdrop';card.insertBefore(blur,card.firstChild)");
}
