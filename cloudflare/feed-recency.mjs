export function pefPublicationTime(item) {
 const timestamp = String(item.publishedAt || item.feedPublishedAt || item.createdAt || '').trim().replace(' ', 'T');
 const normalized = /T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(timestamp)
   ? timestamp + 'Z'
   : timestamp.replace(/(T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?[+-]\d{2})$/, '$1:00');
 return Date.parse(normalized) || 0;
}

export function pefPromoteRecentFeed(rows, now) {
 if (rows.length < 3) return rows;
 const [latest, ...tail] = rows;
 const cutoff = now - 72 * 60 * 60 * 1000;
 const recent = [], archive = [];
 for (const item of tail) {
   const published = pefPublicationTime(item);
   (item.remote && published >= cutoff && published <= now ? recent : archive).push(item);
 }
 if (!recent.length) return rows;

 const ranked = [latest];
 for (let r = 0, a = 0; r < recent.length || a < archive.length; r += 2, a++) {
   ranked.push(...recent.slice(r, r + 2), ...archive.slice(a, a + 1));
 }
 return ranked;
}

const refreshOnResume = `
// Reopen Explore with a fresh seed; do not reshuffle during data refreshes or scrolling.
let pefLastFeedReturn=0;
function pefResumeExploreFeed() {
 const feed=document.getElementById('feed');
 if(document.hidden||!feed||feed.classList.contains('hidden')||Date.now()-pefLastFeedReturn<500)return;
 pefLastFeedReturn=Date.now();
 pefRestartExploreFeed();
}
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden)pefResumeExploreFeed();
});
window.addEventListener('pageshow', event => {
 if(event.persisted && !document.hidden){
  pefResumeExploreFeed();
  pefLoadCloudflareFeed(false,true).catch(console.warn);
 }
});
`;

export function applyFeedRecency(html) {
 const helpers = pefPublicationTime.toString() + '\n' + pefPromoteRecentFeed.toString() + '\n' + refreshOnResume;
 const existing = /let pefRecentFeedRotation=0,pefRecentFeedCount=0;[\s\S]*?(?=function orderedFeed\(\)\{)/;
 if (html.includes('function pefResumeExploreFeed()')) return html;
 const source = existing.test(html)
   ? html.replace(existing, () => helpers)
   : html.replace('function orderedFeed(){', () => helpers + 'function orderedFeed(){');
 return source
   .replace(/^ const stamp=x=>Date\.parse[^\n]*;$/m, ' const stamp=pefPublicationTime;')
   .replace(/const listings=(?:pefRecentFeedOrder\()?orderedFeed\(\)\)?;pefPrioritizeShared\(listings\);/, 'const listings=pefPromoteRecentFeed(orderedFeed(),Date.now());pefPrioritizeShared(listings);')
   .replaceAll('reshuffleFeedAfterSignIn(', 'pefRestartExploreFeed(')
   .replace("pefFirstPassActive.clear();pefFeedPositionId=null;feed.scrollTop=0;if(!feed.children.length){render()}else{if(!playbackObserver)setupActiveVideoPlayback();requestAnimationFrame(pefCheckInfiniteFeed)}", "pefFirstPassActive.clear();pefRestartExploreFeed();requestAnimationFrame(pefCheckInfiniteFeed);")
   .replace(/  pefFeedPositionId=null;\n(?:  if\(pefRecentFeedCount>2\)\{pefRecentFeedRotation\+=2;render\(\)\}\n)?  feed.scrollTo\(\{top:0,behavior:'instant'\}\);/, '  pefRestartExploreFeed();');
}

