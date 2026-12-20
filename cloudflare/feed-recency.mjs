export function pefPublicationTime(item) {
 const timestamp = String(item.publishedAt || item.createdAt || '').trim().replace(' ', 'T');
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

const restartOnResume = `let pefFeedWasHidden = false;
let pefFeedRestartFrame = 0;
function pefScheduleFeedRestart() {
 if (pefFeedRestartFrame) return;
 pefFeedRestartFrame = requestAnimationFrame(() => {
  pefFeedRestartFrame = 0;
  const feed = document.getElementById('feed');
  if (document.hidden || !feed || feed.classList.contains('hidden')) return;
  pefRestartExploreFeed();
  pefLoadCloudflareFeed(false, true).catch(console.warn);
 });
}
document.addEventListener('visibilitychange', () => {
 if (document.hidden) {
  pefFeedWasHidden = true;
 } else if (pefFeedWasHidden) {
  pefFeedWasHidden = false;
  pefScheduleFeedRestart();
 }
});
window.addEventListener('pageshow', event => {
 if (event.persisted) pefScheduleFeedRestart();
});
`;

export function applyFeedRecency(html) {
 const helpers = pefPublicationTime.toString() + '\n' + pefPromoteRecentFeed.toString() + '\n' + restartOnResume;
 const existing = /let pefRecentFeedRotation=0,pefRecentFeedCount=0;[\s\S]*?(?=function orderedFeed\(\)\{)/;
 if (html.includes('function pefScheduleFeedRestart()')) return html;
 const source = existing.test(html)
   ? html.replace(existing, () => helpers)
   : html.replace('function orderedFeed(){', () => helpers + 'function orderedFeed(){');
 return source
   .replace(/^ const stamp=x=>Date\.parse[^\n]*;$/m, ' const stamp=pefPublicationTime;')
   .replace(/const listings=(?:pefRecentFeedOrder\()?orderedFeed\(\)\)?;pefPrioritizeShared\(listings\);/, 'const listings=pefPromoteRecentFeed(orderedFeed(),Date.now());pefPrioritizeShared(listings);')
   .replaceAll('reshuffleFeedAfterSignIn(', 'pefRestartExploreFeed(')
   .replace(/  pefFeedPositionId=null;\n(?:  if\(pefRecentFeedCount>2\)\{pefRecentFeedRotation\+=2;render\(\)\}\n)?  feed.scrollTo\(\{top:0,behavior:'instant'\}\);/, '  pefRestartExploreFeed();');
}
