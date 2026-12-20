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
</style>`;

const client = String.raw`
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
      const source = image.currentSrc || image.src;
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
  return source.replace('/partner-pages.js?v=gallery-audio-1', '/partner-pages.js?v=photo-framing-1')
    .replace('</head>', () => style + '</head>');
}
