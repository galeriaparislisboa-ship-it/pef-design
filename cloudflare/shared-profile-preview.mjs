function section(source, start, end) {
  const first = source.indexOf(start);
  const last = first < 0 ? -1 : source.indexOf(end, first + start.length);
  if (last < 0) throw new Error('Missing profile template: ' + start);
  return source.slice(first, last);
}

export function sharedProfileCode(source) {
  const scripts = [...source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(match => match[1]);
  const app = scripts.find(code => code.includes('function renderPEFPublicSeller('));
  if (!app) throw new Error('Missing public profile renderer');
  return [
    section(app, 'const priceBasisText=', 'const DRAFT_KEY='),
    section(app, 'const pefLikeIcon=', 'function saveGuestFavorites('),
    section(app, 'function pefLikeButton(', 'function pefRefreshLikeButtons('),
    section(app, 'function setupFeedSlideshow(', 'function pefVideoPosterUrl('),
    section(app, 'function pefMobileMedia(', 'const pefFeedGalleryId'),
    section(app, 'const pefAvailabilityLabels=', 'function pefCenterCategorySubject('),
    section(app, 'function pefPriceLabel(', 'function render(){pefRenderDiscovery();'),
    section(app, 'function normalizeObjectDate(', 'function pPostUrl('),
    section(app, 'function renderPEFPublicSeller(', 'function pefPublicCardIndex('),
    section(app, 'function pefPreparePublicVideos(', 'const pefPreviewLikes='),
    section(app, 'function pefOpenProfileExploreCard(', 'function openPEFPublicObject('),
  ].join('\n');
}

export const profilePreviewController = String.raw`
const profileRoot = document.getElementById('pefPublicSellerContent');
const feedback = document.getElementById('pef-shared-profile-status');
const api = 'https://pef-design-api.galeriaparislisboa.workers.dev';
const items = [], pefPreviewLikes = new Set(), pefProfileListings = new Map(), previewMedia = new Map();
const pefSellerNames = Object.create(null), pefSellerBadges = Object.create(null), pefBadgeLabels = Object.create(null);
const feedSoundOn = false;
const pefIsLiked = id => pefPreviewLikes.has(String(id));
const pefFeedAvatarMarkup = () => '';
const pefCanPreviewPrivateFeed = () => false;
const pefRefreshPublicSellerDetails = () => {};
const pefLoadPublicInstagram = () => {};
const pefMountGalleryBlog = () => {};
const mountGalleryServices = () => {};
const pefPoster = () => '';
const show = id => { document.getElementById(id).classList.remove('hidden'); };
const pefTellPreview = text => { feedback.textContent = text; feedback.hidden = !text; };
window.pefNotice = (_kind, text) => pefTellPreview(text);

function safeWebLink(value) {
  try { const url = new URL(value); return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url.href : ''; }
  catch { return ''; }
}

window.pefPartners = { profileExtras(host, page) {
  const actions = document.createElement('div');
  actions.className = 'pef-seller-actions pef-partner-links';
  const website = safeWebLink(page.website);
  const instagram = /^[a-z0-9_.]{1,30}$/i.test(page.instagram || '') ? 'https://www.instagram.com/' + page.instagram + '/' : '';
  for (const [label, href] of [['Visit website', website], ['Instagram', instagram]]) {
    if (!href) continue;
    const link = document.createElement('a');
    link.textContent = label;
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    actions.append(link);
  }
  if (actions.childElementCount) host.append(actions);
} };

function previewToken(hash) {
  const raw = hash.slice(1);
  const hex = new URLSearchParams(raw).get('preview');
  if (/^[0-9a-f]{64}$/i.test(hex || '')) return hex.toLowerCase();
  if (!/^[a-zA-Z0-9_-]{43}$/.test(raw)) return '';
  return Array.from(atob(raw.replace(/-/g, '+').replace(/_/g, '/') + '='), c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
}

async function sharePreview() {
  const { href: url } = location;
  try {
    if (navigator.share) await navigator.share({ title: document.title, url });
    else { await navigator.clipboard.writeText(url); pefTellPreview('Private link copied.'); }
  } catch (error) {
    if (error.name !== 'AbortError') pefTellPreview('Copy the private link from the address bar to share it.');
  }
}

const pefShareGalleryPreview = sharePreview;
function pefPublicCardContact(_id, item) {
  const phone = profileRoot.dataset.pagePhone;
  if (phone) window.open('https://wa.me/' + phone + '?text=' + encodeURIComponent('Hi, I saw ' + item.name + ' on P.'), '_blank', 'noopener,noreferrer');
}

function previewAsset(value, listingId, token) {
  const href = safeWebLink(value);
  if (!href) return Promise.reject(Error('Media unavailable.'));
  const url = new URL(href);
  if (url.protocol !== 'https:') return Promise.reject(Error('Media unavailable.'));
  if (url.origin !== api) return Promise.resolve(href);
  if (!url.pathname.startsWith('/media/listings/' + listingId + '/') || url.search || url.hash)
    return Promise.reject(Error('Media unavailable.'));
  if (!previewMedia.has(href)) {
    const request = fetch(href, { headers: { Authorization: 'Preview ' + token }, cache: 'no-store', credentials: 'omit', redirect: 'error' })
      .then(response => { if (!response.ok) throw Error('Media unavailable.'); return response.blob(); })
      .then(blob => URL.createObjectURL(blob)).catch(error => { previewMedia.delete(href); throw error; });
    previewMedia.set(href, request);
  }
  return previewMedia.get(href);
}

function listingItem(row, page) {
  const photos = Array.isArray(row.photos) ? row.photos : [];
  const mediaOrder = Array.from({ length: Math.max(0, Math.min(20, (Number(row.video_position) || 2) - 1)) }, () => 'photo');
  mediaOrder.push('video');
  return {
    id: row.id, name: row.title, description: row.description, sellerName: page.name, photoFraming: row.photo_framing,
    category: row.category, city: row.city, country: row.country, price: row.price, priceBasis: row.price_basis,
    listingStatus: row.listing_status, negotiable: Boolean(Number(row.negotiable)), trade: Boolean(Number(row.trade)),
    architectureStudio: row.architecture_studio, year: row.object_date,
    trimStart: row.trim_start, trimEnd: row.trim_end, videoRotation: row.video_rotation,
    photos, videoUrl: row.video_url || '', mediaOrder, musicConfig: row.music_config || row.music_track_id,
  };
}

async function openPreviewPost(item, token, button) {
  button.setAttribute('aria-busy', 'true');
  pefTellPreview('');
  try {
    const photos = (await Promise.allSettled(item.photos.map(url => previewAsset(url, item.id, token))))
      .filter(result => result.status === 'fulfilled').map(result => result.value);
    const videoUrl = item.videoUrl ? await previewAsset(item.videoUrl, item.id, token).catch(() => '') : '';
    if (!photos.length && !videoUrl) throw Error('The media for this post is unavailable.');
    if (button.isConnected) pefOpenProfileExploreCard(item.id, { ...item, photos, videoUrl }, profileRoot, true);
  } catch (error) { pefTellPreview(error.message); }
  finally { button.removeAttribute('aria-busy'); }
}

async function openSharedProfile() {
  const token = previewToken(location.hash);
  if (!token) throw Error('Open the complete private preview link.');
  const response = await fetch('/api/partners/preview', { headers: { Authorization: 'Preview ' + token }, cache: 'no-store', credentials: 'omit', redirect: 'error' });
  if (!response.ok) throw Error('This private preview link has expired or is no longer available.');
  const { page, listings } = await response.json();
  if (!/^[a-z0-9_-]{1,160}$/i.test(page?.id || '') || !Array.isArray(listings)) throw Error('This private preview is unavailable.');
  const profile = { ...page, website: safeWebLink(page.website) };
  const posts = listings.filter(row => /^[a-z0-9_-]{1,160}$/i.test(row.id || '')).map(row => listingItem(row, profile));
  const placeholder = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const cards = posts.map(post => ({ ...post, photos: [placeholder], url: '' }));
  document.title = profile.name + ' · P.';
  pefSellerNames[profile.id] = profile.name;
  pefProfileListings.set(profile.id, cards);
  renderPEFPublicSeller(profile.id, { partner: profile, avatar: profile.logo || '', bio: profile.bio, publicProfile: profile });
  pefTellPreview('');
  const privateLabel = document.createElement('p');
  privateLabel.className = 'pef-shared-profile-label';
  privateLabel.textContent = 'Private preview';
  profileRoot.querySelector('.pef-public-heading').append(privateLabel);
  const share = profileRoot.querySelector('.pef-public-share');
  share.removeAttribute('onclick');
  share.addEventListener('click', sharePreview);
  const subscribe = profileRoot.querySelector('.pef-subscribe-button');
  subscribe.removeAttribute('onclick');
  subscribe.addEventListener('click', () => pefTellPreview('Subscriptions are available once the profile is public.'));

  const coverLoader = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      coverLoader.unobserve(target);
      const post = posts.find(item => item.id === target.closest('.pef-public-object').dataset.objectId);
      const image = target.querySelector('img');
      if (post?.photos[0]) previewAsset(post.photos[0], post.id, token).then(url => { image.src = url; }).catch(() => {});
    }
  }, { rootMargin: '400px' });
  for (const [index, card] of [...profileRoot.querySelectorAll('.pef-public-object')].entries()) {
    const item = posts[index];
    const cover = card.querySelector('.pef-public-cover');
    cover.removeAttribute('onclick');
    cover.querySelector('img')?.removeAttribute('onerror');
    cover.addEventListener('click', () => { if (cover.getAttribute('aria-busy') !== 'true') void openPreviewPost(item, token, cover); });
    coverLoader.observe(cover);
    const like = card.querySelector('[data-pef-like]');
    like.addEventListener('click', () => {
      if (pefPreviewLikes.has(item.id)) pefPreviewLikes.delete(item.id); else pefPreviewLikes.add(item.id);
      like.setAttribute('aria-pressed', String(pefPreviewLikes.has(item.id)));
    });
    const cardShare = card.querySelector('[aria-label="Share"]');
    cardShare.removeAttribute('onclick');
    cardShare.addEventListener('click', sharePreview);
    const contact = card.querySelector('[aria-label="Contact via WhatsApp"]');
    if (contact) {
      contact.removeAttribute('onclick');
      contact.addEventListener('click', () => pefPublicCardContact(item.id, item));
    }
  }
}

document.querySelector('[aria-label="Back"]')?.addEventListener('click', () => location.assign('/'));
document.querySelector('.pef-public-back')?.addEventListener('click', () => location.assign('/'));
for (const button of document.querySelectorAll('.nav button')) {
  button.addEventListener('click', () => {
    if (button.dataset.screen === 'feed') location.assign('/');
    else pefTellPreview('Open P. to post or visit your account.');
  });
}
void openSharedProfile().catch(error => pefTellPreview(error.message));
`;

export function renderSharedProfilePreview(source, request) {
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
  const markup = source.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  const style = [...markup.matchAll(/<style\b[^>]*>[\s\S]*?<\/style>|<link rel="stylesheet" href="\/[^"]+">/gi)].map(match => match[0]).join('\n');
  const withoutHandlers = html => html.replace(/ onclick="[^"]*"/g, '');
  const top = withoutHandlers(section(markup, '<header class="top">', '<div id="pefDiscovery"'));
  const profile = withoutHandlers(section(markup, '<section id="sellerPublic"', '</section>') + '</section>');
  const nav = withoutHandlers(section(markup, '<nav class="nav">', '</nav>') + '</nav>');
  const shell = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow,noarchive,noimageindex"><meta name="referrer" content="no-referrer"><title>Private Profile Preview · P.</title>${style}
<style>.pef-shared-profile-label{color:#aaa;font:12px system-ui}.pef-shared-profile-status{position:fixed;inset:auto 16px 75px;z-index:100005;width:max-content;max-width:calc(100vw - 32px);margin:auto;padding:10px 14px;border-radius:12px;background:#272727;color:#fff;font:14px system-ui}</style></head>
<body><div class="app">${top}${profile}${nav}</div><p id="pef-shared-profile-status" class="pef-shared-profile-status" role="status">Loading private preview…</p>
<script nonce="${nonce}" src="/sounds/integration.js?v=gallery-audio-1"></script><script nonce="${nonce}">${sharedProfileCode(source)}\n${profilePreviewController}</script></body></html>`;
  return new Response(request.method === 'HEAD' ? null : shell, { headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'private, no-store, max-age=0',
    'X-Robots-Tag': 'noindex, nofollow, noarchive, noimageindex',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'none'; script-src 'nonce-" + nonce + "'; style-src 'self' 'unsafe-inline'; img-src 'self' https: blob: data:; media-src 'self' https: blob:; connect-src 'self' https://pef-design-api.galeriaparislisboa.workers.dev; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  } });
}

export function redirectLegacyProfilePreview(html) {
  return html.replace('<head>', () => '<head><script>(function(){const value=new URLSearchParams(location.hash.slice(1)).get("preview");if(/^[0-9a-f]{64}$/i.test(value||""))location.replace("/view#preview="+value)})()</script>');
}

export function updatePartnerPreviewApi(source) {
  const fields = 'o.price_basis,o.listing_status,o.negotiable,o.music_track_id,o.music_config,';
  const projection = 'listings.map(({id,title,description,price,photos,is_hidden})=>({id,title,description,price,photos,is_hidden}))';
  if (!source.includes(fields) || !source.includes(projection)) throw new Error('Missing private profile API projection');
  return source.replace(fields, fields + 'o.trade,o.object_date,o.architecture_studio,o.trim_start,o.trim_end,o.video_rotation,')
    .replace(projection, `listings.map(row => Object.fromEntries([
      'id','title','description','price','photos','is_hidden','category','city','country','price_basis',
      'listing_status','negotiable','trade','video_url','video_position','video_rotation','trim_start','trim_end',
      'object_date','architecture_studio','music_track_id','music_config','photo_framing',
    ].map(key => [key,row[key]])))`);
}
