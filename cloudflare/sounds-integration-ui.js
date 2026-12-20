(()=>{'use strict';
if(window.pefSoundsIntegration)return;window.pefSoundsIntegration=true;
const base='/sounds', tracksById=new Map(), lookupCache=new Map(), pendingIds=new Set();
let catalogPromise,preview,active,activeHost,activeControl,mutedVideos=new Map(),observer,scheduled=false,fetching=false;
const validTrack=id=>/^ps-(?:00[1-9]|0[1-9][0-9]|1[0-4][0-9]|150)$/.test(id||'');
const validPost=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(id)&&!id.startsWith('local-');
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
const link=(text,url)=>{const a=el('a','',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a};
const save=()=>{try{savePendingDraft()}catch{}};
function loadCatalog(){if(!catalogPromise)catalogPromise=fetch(base+'/catalogue.json').then(r=>{if(!r.ok)throw Error('Catalogue unavailable');return r.json()}).then(m=>{if(!Array.isArray(m.tracks))throw Error('Invalid catalogue');for(const t of m.tracks)if(validTrack(t.id))tracksById.set(t.id,t);return [...tracksById.values()]}).catch(e=>{catalogPromise=null;throw e});return catalogPromise}
function stopPreview(){if(preview){preview.pause();preview.removeAttribute('src');preview.load();preview=null}document.querySelector('#pefSoundsPreview')?.setAttribute('aria-pressed','false');const b=document.querySelector('#pefSoundsPreview');if(b)b.textContent='▶ Preview'}
function stop(){if(active){active.pause();active.removeAttribute('src');active.load();active=null}if(activeControl){activeControl.setAttribute('aria-pressed','false');activeControl.textContent='♪ Play'}for(const [v,old] of mutedVideos)if(v.isConnected)v.muted=old;mutedVideos.clear();activeHost=null;activeControl=null}
function silenceVideos(){if(!activeHost)return;for(const v of activeHost.querySelectorAll('video')){if(!mutedVideos.has(v))mutedVideos.set(v,v.muted);v.muted=true}}
function play(host,t,button){if(activeHost===host&&active&&!active.paused){stop();return}stop();stopPreview();activeHost=host;activeControl=button;const a=new Audio(base+'/audio/'+t.id+'.mp3');active=a;a.preload='none';a.volume=.55;a.loop=false;silenceVideos();button.textContent='Ⅱ Pause';button.setAttribute('aria-pressed','true');a.onended=()=>{if(active===a)stop()};a.onerror=()=>{if(active===a)stop()};a.play().catch(()=>{if(active===a){stop();button.textContent='♪ Retry'}})}
function credit(t){const c=el('span','pef-sounds-credit');c.append(link(t.title+' — '+t.artist,t.source_url),document.createTextNode(' · '),link(t.license,t.license_url),document.createTextNode(' · 30s excerpt, edited'));return c}
function mountPicker(){
 const field=document.getElementById('pefMusicTrack');if(!field||document.getElementById('pefSoundsPicker'))return;
 const box=el('div','pef-sounds-picker');box.id='pefSoundsPicker';
 const head=el('div','pef-sounds-head');head.append(el('strong','','Add music'),link('Catalogue ↗',base));box.append(head);
 const search=el('input');search.type='search';search.placeholder='Search music';search.setAttribute('aria-label','Search P. Sounds');
 const select=el('select');select.setAttribute('aria-label','Choose publication music');select.disabled=true;select.add(new Option('No music',''));
 const choice=el('div','pef-sounds-choice');choice.append(select);const row=el('div','pef-sounds-row');const button=el('button','','▶ Preview');button.type='button';button.id='pefSoundsPreview';button.disabled=true;button.setAttribute('aria-pressed','false');
 const remove=el('button','','Remove');remove.type='button';remove.disabled=true;row.append(button,remove);
 const label=el('div','pef-sounds-picker-credit','Optional soundtrack for photos and videos · 30 seconds.');
 const error=el('div','pef-sounds-error');error.setAttribute('role','status');
 box.append(search,choice,row,label,error);field.before(box);
 function sync(){const t=tracksById.get(field.value);label.replaceChildren();if(t)label.append(credit(t));else label.textContent='Optional soundtrack for photos and videos · 30 seconds.';button.disabled=!t||box.hidden;remove.disabled=!field.value;select.value=field.value}
 function options(){const q=search.value.toLowerCase().trim();const selected=field.value;select.replaceChildren(new Option('No music',''));for(const t of tracksById.values()){if(t.id===selected||[t.title,t.artist,t.genre].join(' ').toLowerCase().includes(q))select.add(new Option(t.title+' — '+t.artist,t.id))}sync()}
 function checkPrivate(){const priv=document.getElementById('pefPrivatePost');box.hidden=!!priv?.checked;if(box.hidden){stopPreview();if(field.value){field.value='';save();sync()}}}
 search.oninput=options;select.onchange=()=>{stopPreview();field.value=select.value;save();sync()};remove.onclick=()=>{stopPreview();field.value='';search.value='';save();options()};button.onclick=()=>{if(preview&&!preview.paused){stopPreview();return}stop();stopPreview();const t=tracksById.get(field.value);if(!t)return;const a=new Audio(base+'/audio/'+t.id+'.mp3');preview=a;a.volume=.55;button.textContent='Ⅱ Pause';button.setAttribute('aria-pressed','true');a.onended=()=>{if(preview===a)stopPreview()};a.play().catch(()=>{if(preview===a){stopPreview();error.textContent='Preview unavailable. Try again.'}})};
 window.pefSoundsReset=()=>{field.value='';search.value='';stopPreview();options()};
 const priv=document.getElementById('pefPrivatePost');priv?.addEventListener('change',checkPrivate);checkPrivate();
 const load=()=>{error.textContent='Loading music…';loadCatalog().then(()=>{select.disabled=false;error.textContent='';options()}).catch(()=>{error.textContent='Catalogue unavailable. Tap to retry.';error.onclick=load})};
 search.addEventListener('focus',()=>{if(!tracksById.size)load()},{once:true});box.addEventListener('pointerdown',()=>{if(!tracksById.size&&!catalogPromise)load()},{passive:true});
 const create=document.getElementById('create');new MutationObserver(()=>{if(!create.classList.contains('hidden')&&!tracksById.size&&!catalogPromise)load();if(create.classList.contains('hidden'))stopPreview()}).observe(create,{attributes:true,attributeFilter:['class']});
 if(!create.classList.contains('hidden'))load();
}
function mountTrack(host,id){const t=tracksById.get(id);if(!t||host.querySelector(':scope .pef-sounds-post-credit'))return;const side=host.matches('#pefPublicObjectViewer')?host.querySelector('.pef-object-feed-actions'):host.querySelector('.side');const caption=host.matches('#pefPublicObjectViewer')?host.lastElementChild:host.querySelector('.caption');if(!side||!caption)return;const b=el('button','pef-sounds-post-button','♪ Play');b.type='button';b.setAttribute('aria-label','Play music: '+t.title+' by '+t.artist);b.setAttribute('aria-pressed','false');b.onclick=e=>{e.preventDefault();e.stopPropagation();play(host,t,b)};side.prepend(b);const c=el('div','pef-sounds-post-credit');c.append(credit(t));caption.append(c)}
function hosts(){const feed=document.getElementById('feed');const bounds=feed?.getBoundingClientRect();const result=feed&&!feed.classList.contains('hidden')&&bounds?.height?[...feed.querySelectorAll('.item[data-pef-id]')].filter(host=>{const r=host.getBoundingClientRect();return r.bottom>=bounds.top-bounds.height&&r.top<=bounds.bottom+bounds.height}).map(host=>[host,host.dataset.pefId]):[];const viewer=document.querySelector('#pefPublicObjectViewer[data-pef-sound-post]');if(viewer)result.push([viewer,viewer.dataset.pefSoundPost]);return result.filter(([,id])=>validPost(id))}
function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;scan()})}
async function scan(){if(activeHost&&(!activeHost.isConnected||activeHost.closest('.hidden')||document.hidden||activeHost.matches('#feed .item')&&document.querySelector('#pefPublicObjectViewer')))stop();if(activeHost)silenceVideos();
 const h=hosts();for(const [host,id] of h){const v=lookupCache.get(id);if(v?.track){mountTrack(host,v.track)}else if(!v||Date.now()-v.time>90000)pendingIds.add(id)}
 if(fetching||!pendingIds.size)return;fetching=true;const ids=[...pendingIds].slice(0,40);for(const id of ids)pendingIds.delete(id);
 try{const r=await fetch(base+'/post-tracks?'+new URLSearchParams({ids:ids.join(',')}));if(!r.ok)throw Error('Unavailable');const m=await r.json();const values=m.tracks||{};if(Object.keys(values).length)await loadCatalog();for(const id of ids)lookupCache.set(id,{track:values[id]||null,time:Date.now()});for(const [host,id] of hosts()){const t=lookupCache.get(id)?.track;if(t)mountTrack(host,t)}}catch{for(const id of ids)lookupCache.set(id,{track:null,time:Date.now()})}finally{fetching=false;if(pendingIds.size)schedule()}}
function init(){mountPicker();const style=el('style');style.textContent=`
#create #pefSoundsPicker{box-sizing:border-box;width:100%;max-width:100%;min-width:0;margin:16px 0;padding:14px;border:1px solid #525256;border-radius:16px;display:grid;grid-template-columns:minmax(0,1fr);gap:10px;color:#f5f5f7;font:400 16px/1.35 -apple-system,BlinkMacSystemFont,system-ui,sans-serif}
#pefSoundsPicker[hidden]{display:none!important}
#pefSoundsPicker *{box-sizing:border-box;min-width:0}
#pefSoundsPicker .pef-sounds-head{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
#pefSoundsPicker .pef-sounds-head strong{font-size:17px;font-weight:600}
#pefSoundsPicker .pef-sounds-head a{color:#acd0ed;font-size:13px;font-weight:500;display:inline-flex;align-items:center;min-height:44px;text-decoration:none}
#pefSoundsPicker .pef-sounds-credit a{color:inherit;text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere}
#pefSoundsPicker input[type=search],#pefSoundsPicker select{display:block;width:100%!important;max-width:100%!important;min-width:0!important;min-height:48px;margin:0!important;padding:12px 14px!important;border:1px solid #454548!important;border-radius:12px!important;background:#242426!important;color:#f5f5f7!important;font:400 16px/1.35 -apple-system,BlinkMacSystemFont,system-ui,sans-serif!important;color-scheme:dark;box-sizing:border-box!important}
#pefSoundsPicker input[type=search]::placeholder{color:#aaa}
#pefSoundsPicker .pef-sounds-choice{position:relative;width:100%;min-width:0}
#pefSoundsPicker .pef-sounds-choice::after{content:'';position:absolute;right:17px;top:50%;width:7px;height:7px;border:solid #c7c7cc;border-width:0 2px 2px 0;transform:translateY(-70%) rotate(45deg);pointer-events:none}
#pefSoundsPicker select{appearance:none;-webkit-appearance:none;padding-right:38px!important;text-overflow:ellipsis;overflow:hidden;white-space:nowrap;cursor:pointer}
#pefSoundsPicker .pef-sounds-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;align-items:stretch}
#pefSoundsPicker .pef-sounds-row button{display:block;width:100%;min-height:46px;margin:0!important;border:1px solid #525256;border-radius:12px;background:#242426;color:#f5f5f7;padding:9px 8px;font:600 15px/1.3 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;white-space:normal;cursor:pointer}
#pefSoundsPicker #pefSoundsPreview:not([disabled]){background:#acd0ed;color:#171719;border-color:#acd0ed}
#pefSoundsPicker .pef-sounds-row button[disabled]{opacity:.4;cursor:default}
#pefSoundsPicker :is(button,input,select,a):focus-visible{outline:2px solid #acd0ed;outline-offset:2px}
#pefSoundsPicker .pef-sounds-picker-credit,#pefSoundsPicker .pef-sounds-error{width:100%;min-width:0;font:400 12px/1.45 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;color:#c7c7cc;overflow-wrap:anywhere;white-space:normal}
#pefSoundsPicker .pef-sounds-error:empty{display:none}
.pef-sounds-post-button{color:inherit!important;background:transparent!important;border:0!important;font-size:12px!important;font-weight:600;min-width:44px;min-height:44px;white-space:nowrap;line-height:1!important;letter-spacing:-.03em}.pef-sounds-post-credit{font-size:10px!important;line-height:1.25;margin-top:5px;max-width:100%;overflow-wrap:anywhere}.pef-sounds-post-credit a{color:inherit}.pef-sounds-credit{color:inherit}
`;document.head.append(style);
 observer=new MutationObserver(schedule);observer.observe(document.body,{childList:true,subtree:true});for(const id of ['feed','sellerPublic']){const target=document.getElementById(id);if(target)observer.observe(target,{attributes:true,attributeFilter:['class'],childList:true,subtree:true})}
 const feed=document.getElementById('feed');feed?.addEventListener('scroll',()=>{schedule();if(activeHost?.matches('#feed .item')){const a=activeHost.getBoundingClientRect(),b=feed.getBoundingClientRect();if(Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)<Math.min(a.height,b.height)*.5)stop()}},{passive:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();stopPreview()}else schedule()});
 document.addEventListener('click',e=>{if(e.target.closest('.sound-toggle,.pef-object-feed-actions button:not(.pef-sounds-post-button),.nav button'))stop();if(e.target.closest('.nav button'))stopPreview()},true);
 document.addEventListener('play',e=>{if(e.target.tagName==='VIDEO'&&activeHost?.contains(e.target))silenceVideos()},true);schedule()
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
