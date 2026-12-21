(()=>{'use strict';
if(window.pefSoundsIntegration)return;window.pefSoundsIntegration=true;
const pageNonce=document.currentScript?.nonce;
const base='/sounds', tracksById=new Map(), lookupCache=new Map(), pendingIds=new Set();
let catalogPromise,preview,active,activeHost,activeControl,mutedVideos=new Map(),observer,scheduled=false,fetching=false;
const validTrack=id=>/^ps-(?:00[1-9]|0[1-9][0-9]|1[0-4][0-9]|150)$/.test(id||'');
const validPost=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(id)&&!id.startsWith('local-');
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
const link=(text,url)=>{const a=el('a','',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a};
const save=()=>{try{savePendingDraft()}catch{}};
function loadCatalog(){if(!catalogPromise)catalogPromise=fetch(base+'/catalogue.json').then(r=>{if(!r.ok)throw Error('Catalogue unavailable');return r.json()}).then(m=>{if(!Array.isArray(m.tracks))throw Error('Invalid catalogue');for(const t of m.tracks)if(validTrack(t.id))tracksById.set(t.id,t);return [...tracksById.values()]}).catch(e=>{catalogPromise=null;throw e});return catalogPromise}
const clamp=(v,min,max)=>Math.min(max,Math.max(min,Number.isFinite(Number(v))?Number(v):min));
const readConfig=v=>{if(validTrack(v))return {id:v,start:0,original:0,music:55,version:0};try{const p=typeof v==='string'?JSON.parse(v):v;if(validTrack(p?.id))return {id:p.id,start:clamp(p.start,0,20),original:clamp(p.original,0,100),music:clamp(p.music??55,0,100),version:p.version===1?1:0}}catch{}return null};
const fmt=v=>Math.floor(v/60)+':'+String(Math.floor(v%60)).padStart(2,'0');
let previewToken=0,activeToken=0,activeTimer=null,lastVideo=null,activeConfig=null,activeStart=0,activeDeadline=0,activeLoop=0;
function closeAudio(a){
 if(!a)return;
 if(a.element){
  a.element.pause();
  a.element.removeAttribute('src');
  a.element.load();
  a.element.remove();
  a.cleanup();
  return;
 }
 try{a.source?.stop()}catch{}
 try{a.ctx?.close().catch(()=>{})}catch{}
}
function stopPreview(){previewToken++;closeAudio(preview);preview=null;document.querySelectorAll('#pefSoundsPicker [data-preview]').forEach(b=>{b.setAttribute('aria-pressed','false');b.textContent=b.dataset.label})}

const musicIcon=(playing)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="'+(playing?'M16 9a5 5 0 0 1 0 6M18.5 6a9 9 0 0 1 0 12':'m17 9 5 6m0-6-5 6')+'"/></svg>';
function musicState(button,playing,label){
 button.setAttribute('aria-pressed',String(playing));
 button.setAttribute('aria-label',(label||(playing?'Pause music':'Play music'))+': '+button.dataset.trackLabel);
 button.innerHTML=musicIcon(playing);
}
function stop(){activeToken++;clearInterval(activeTimer);activeTimer=null;closeAudio(active);active=null;if(activeControl){musicState(activeControl,false)}for(const [v,old] of mutedVideos)if(v.isConnected){v.muted=old.muted;try{v.volume=old.volume}catch{}}mutedVideos.clear();activeHost=null;activeControl=null;activeConfig=null;lastVideo=null}
function newContext(){const C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error('Audio unavailable');const ctx=new C();ctx.resume().catch(()=>{});return ctx}
async function loadBuffer(ctx,id){const r=await fetch(base+'/audio/'+id+'.mp3');if(!r.ok)throw Error('Audio unavailable');return ctx.decodeAudioData(await r.arrayBuffer())}
function startLoop(a,offset,length,volume,duration){const ctx=a.ctx,raw=a.buffer;const from=clamp(offset,0,Math.max(0,raw.duration-.1)),span=Math.min(length,raw.duration-from);if(span<=0)throw Error('Invalid excerpt');
 // Short fades at the loop boundaries prevent clicks; a 10-second loop remains exactly 10 seconds.
 const n=Math.max(1,Math.floor(span*raw.sampleRate)),cut=ctx.createBuffer(raw.numberOfChannels,n,raw.sampleRate),at=Math.floor(from*raw.sampleRate),edge=Math.min(Math.floor(raw.sampleRate*.018),Math.floor(n/2));
 for(let c=0;c<raw.numberOfChannels;c++){const dest=cut.getChannelData(c),src=raw.getChannelData(c);dest.set(src.subarray(at,at+n));for(let i=0;i<edge;i++){const f=i/Math.max(1,edge);dest[i]*=f;dest[n-1-i]*=f}}
 const source=ctx.createBufferSource(),gain=ctx.createGain(),now=ctx.currentTime;source.buffer=cut;source.loop=true;source.loopStart=0;source.loopEnd=cut.duration;source.connect(gain);gain.connect(ctx.destination);gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(volume,now+.05);
 if(a.source){try{a.gain.gain.cancelScheduledValues(now);a.gain.gain.setTargetAtTime(0,now,.025);a.source.stop(now+.12)}catch{}}
 source.start(now);if(duration>0){gain.gain.setValueAtTime(volume,now+Math.max(.05,duration-.1));gain.gain.linearRampToValueAtTime(0,now+duration);source.stop(now+duration+.01)}
 a.source=source;a.gain=gain;return source
}
function visibleVideo(host){if(!host)return null;if(host.matches('#pefPublicObjectViewer,.pef-preview-card'))return host.querySelector('.pef-object-media > video,.media > video');const single=host.querySelector(':scope > video');if(single)return single;const carousel=host.querySelector('.pef-mixed-carousel');if(!carousel)return null;const bounds=carousel.getBoundingClientRect();for(const v of carousel.querySelectorAll('video')){const r=v.parentElement.getBoundingClientRect();if(Math.min(r.right,bounds.right)-Math.max(r.left,bounds.left)>Math.min(r.width,bounds.width)*.55)return v}return null}
function mixVideos(){if(!activeHost||!activeConfig||active?.element)return;const v=visibleVideo(activeHost);for(const n of activeHost.querySelectorAll('video')){if(!mutedVideos.has(n))mutedVideos.set(n,{muted:n.muted,volume:n.volume});const audible=n===v&&activeConfig.version===1&&activeConfig.original>0;n.muted=!audible;if(audible)try{n.volume=1}catch{}}
 if(v!==lastVideo){lastVideo=v;if(v&&active?.buffer&&activeLoop===10){const remaining=Math.max(10,activeDeadline-performance.now()/1000);activeDeadline=performance.now()/1000+remaining;startLoop(active,activeConfig.start,10,activeConfig.music/100,remaining)}}}
function playPhotoTrack(host,t,config,button,token){
 const player=el('audio','pef-post-audio');
 const duration=config.version===1?45:30;
 player.hidden=true;
 player.preload='none';
 player.loop=config.version===1;
 player.muted=config.music===0;
 try{player.volume=config.music/100}catch{}
 player.src=base+'/audio/'+t.id+'.mp3';
 const session=navigator.audioSession;
 const previousType=session?.type;
 try{if(previousType&&previousType!=='playback')session.type='playback'}catch{}
 let startupTimer,retryTimer,startedAt,attempt=0,retried=false;
 active={element:player,cleanup(){
  clearTimeout(startupTimer);
  clearTimeout(retryTimer);
  try{if(previousType&&session.type==='playback'&&previousType!=='playback')session.type=previousType}catch{}
 }};
 host.append(player);

 const isCurrent=()=>token===activeToken&&!document.hidden&&host.isConnected;
 const finish=()=>{if(token===activeToken)stop()};
 const fail=message=>{
  if(token!==activeToken)return;
  stop();
  musicState(button,false,'Retry music');
  window.pefNotice?.('info',message);
 };
 const interrupted='Audio was interrupted at startup. Tap the sound button to try again.';
 const markPlaying=()=>{
  clearTimeout(startupTimer);
  clearTimeout(retryTimer);
  retryTimer=null;
  musicState(button,true);
  if(startedAt===undefined){
   startedAt=performance.now();
   activeTimer=setInterval(()=>{
    if(!isCurrent()||performance.now()-startedAt>=duration*1000)finish();
   },250);
  }
 };
 const retry=()=>{
  if(!isCurrent()||retryTimer)return;
  if(retried){fail(interrupted);return}
  retried=true;
  musicState(button,true,'Loading music');
  retryTimer=setTimeout(()=>{
   retryTimer=null;
   if(isCurrent())start();
  },400);
 };
 function start(){
  const request=++attempt;
  player.play().then(()=>{
   if(!isCurrent()||request!==attempt)return;
   if(player.paused)retry();
   else markPlaying();
  }).catch(error=>{
   if(!isCurrent()||request!==attempt)return;
   if(error.name==='AbortError')retry();
   else fail('Unable to start audio. Tap the sound button to try again.');
  });
 }
 player.addEventListener('ended',finish,{once:true});
 player.addEventListener('pause',()=>{
  if(!isCurrent())return;
  if(startedAt===undefined||(performance.now()-startedAt<3000&&player.currentTime<0.5))retry();
  else finish();
 });
 player.addEventListener('error',()=>fail('The audio could not be loaded. Tap the sound button to try again.'),{once:true});
 startupTimer=setTimeout(()=>fail(interrupted),12000);
 start();
}

function play(host,t,config,button){
 if(activeHost===host){stop();return}
 stop();
 stopPreview();
 activeHost=host;
 activeControl=button;
 activeConfig=config;
 const token=++activeToken;
 musicState(button,true,'Loading music');
 const mixed=!!host.querySelector('video')||host.matches('#pefPublicObjectViewer')&&host.classList.contains('pef-viewer-video-active')||config.hasVideo;
 if(!mixed){playPhotoTrack(host,t,config,button,token);return}
 let ctx;
 try{ctx=newContext()}catch{stop();musicState(button,false,'Retry music');return}
 const a={ctx};
 active=a;
 const legacy=config.version!==1;activeLoop=legacy?30:10;const duration=legacy?30:45;activeDeadline=performance.now()/1000+duration;
 loadBuffer(ctx,t.id).then(buffer=>{if(token!==activeToken){closeAudio(a);return}a.buffer=buffer;activeDeadline=performance.now()/1000+duration;lastVideo=visibleVideo(host);startLoop(a,activeLoop===10?config.start:0,activeLoop,config.music/100,duration);musicState(button,true);mixVideos();activeTimer=setInterval(()=>{if(!activeHost?.isConnected||document.hidden||performance.now()/1000>=activeDeadline){stop();return}mixVideos()},120)}).catch(()=>{if(token===activeToken){stop();musicState(button,false,'Retry music')}})}
function credit(t){const c=el('span','pef-sounds-credit');c.append(link(t.title+' — '+t.artist,t.source_url),document.createTextNode(' · '),link(t.license,t.license_url),document.createTextNode(' · excerpt / loop, edited'));return c}
function mountPicker(){
 const field=document.getElementById('pefMusicTrack');if(!field||document.getElementById('pefSoundsPicker'))return;
 const box=el('div','pef-sounds-picker');box.id='pefSoundsPicker';
 const head=el('div','pef-sounds-head');head.append(el('strong','','Add music'),link('Catalogue ↗',base));box.append(head);
 const search=el('input');search.type='search';search.placeholder='Search music';search.setAttribute('aria-label','Search P. Sounds');
 const select=el('select');select.setAttribute('aria-label','Choose publication music');select.disabled=true;select.add(new Option('No music',''));
 const choice=el('div','pef-sounds-choice');choice.append(select);
 const controls=el('div','pef-sounds-controls'),timing=el('div','pef-sounds-timing'),timeHead=el('div','pef-sounds-split'),timeValue=el('output','','0:00 – 0:10');
 timeHead.append(el('strong','','Video excerpt · 10 sec'),timeValue);
 const timeline=el('div','pef-sounds-timeline'),bar=el('div','pef-sounds-window'),range=el('input');range.type='range';range.min='0';range.max='20';range.step='.5';range.value='0';range.setAttribute('aria-label','Start of 10-second music excerpt');timeline.append(bar,range);
 const ticks=el('div','pef-sounds-split');ticks.append(el('small','','0:00'),el('small','','0:30'));timing.append(timeHead,timeline,ticks);
 const original=el('input'),originalOut=el('output','','25%'),music=el('input'),musicOut=el('output','','55%');
 function volumeRow(n,title,out,value){n.type='range';n.min='0';n.max='100';n.step='5';n.value=String(value);n.setAttribute('aria-label',title);const row=el('label','pef-sounds-volume'),h=el('span','pef-sounds-split');h.append(el('span','',title),out);row.append(h,n);return row}
 const originalRow=volumeRow(original,'Original video sound',originalOut,25),musicRow=volumeRow(music,'Music volume',musicOut,55);
 const tip=el('div','pef-sounds-picker-credit','45-second photo loop');
 const row=el('div','pef-sounds-row'),button=el('button','','▶ Preview'),remove=el('button','','Remove');button.type=remove.type='button';button.id='pefSoundsPreview';button.dataset.preview='video';button.dataset.label='▶ Preview';button.setAttribute('aria-pressed','false');remove.disabled=true;row.append(button,remove);
 const label=el('div','pef-sounds-picker-credit'),error=el('div','pef-sounds-error');error.setAttribute('role','status');
 controls.append(timing,originalRow,musicRow,tip,row,label);box.append(search,choice,controls,error);field.before(box);
 const hasVideo=()=>!!document.getElementById('video')?.files?.length;
 let lastValue=null,config=null;
 function applyOriginal(){if(!config)return;try{selectedMusic='original';stopMusicPreview();document.querySelectorAll('#trimEditor .music-choice').forEach(b=>b.classList.toggle('selected',b.dataset.music==='original'));const m=document.getElementById('muteOriginal'),v=document.getElementById('originalVolume');if(m)m.checked=config.original===0;if(v)v.value=String(config.original);if(typeof updateAudioMix==='function')updateAudioMix()}catch{}}
 function write(){if(!config){field.value='';lastValue='';save();return}config.version=1;field.value=JSON.stringify(config);lastValue=field.value;save()}
 function sync(){if(lastValue!==field.value){config=readConfig(field.value);lastValue=field.value;if(config?.version===0){config={...config,version:1};}if(config)applyOriginal()}
  const t=config&&tracksById.get(config.id),vid=hasVideo();controls.hidden=!t;timing.hidden=!vid;originalRow.hidden=!vid;
  select.value=config?.id||'';range.value=String(config?.start||0);original.value=String(config?.original??25);music.value=String(config?.music??55);timeValue.textContent=fmt(+range.value)+' – '+fmt(+range.value+10);bar.style.left=(+range.value/30*100)+'%';originalOut.textContent=original.value+'%';musicOut.textContent=music.value+'%';
  tip.textContent=vid?'Same 10-second passage loops over photos for up to 45 seconds. Original sound is mixed into the video.':'45-second photo loop from the 30-second excerpt.';
  button.dataset.label=vid?'▶ Preview 10 sec':'▶ Preview 45 sec';if(!preview)button.textContent=button.dataset.label;button.disabled=!t;remove.disabled=!t;label.replaceChildren();if(t)label.append(credit(t));
  const legacy=document.querySelector('#trimEditor .music-picker');if(legacy)legacy.classList.toggle('pef-sounds-legacy-hidden',!!t);
 }
 function options(){const q=search.value.toLowerCase().trim(),selected=readConfig(field.value)?.id;select.replaceChildren(new Option('No music',''));for(const t of tracksById.values())if(t.id===selected||[t.title,t.artist,t.genre].join(' ').toLowerCase().includes(q))select.add(new Option(t.title+' — '+t.artist,t.id));sync()}
 function checkPrivate(){box.hidden=!!document.getElementById('pefPrivatePost')?.checked;if(box.hidden){stopPreview();if(field.value){config=null;write();sync()}}}
 search.oninput=options;select.onchange=()=>{stopPreview();config=validTrack(select.value)?{id:select.value,start:0,original:25,music:55,version:1}:null;write();if(config)applyOriginal();sync()};remove.onclick=()=>{stopPreview();config=null;search.value='';write();options()};
 range.oninput=()=>{if(config){stopPreview();config.start=+range.value;write();sync()}};original.oninput=()=>{if(config){config.original=+original.value;write();applyOriginal();sync()}};music.oninput=()=>{if(config){stopPreview();config.music=+music.value;write();sync()}};
 button.onclick=()=>{if(preview){stopPreview();sync();return}stop();stopPreview();if(!config)return;const token=++previewToken,t=tracksById.get(config.id);if(!t)return;let ctx;try{ctx=newContext()}catch{error.textContent='Audio not supported.';return}const a={ctx};preview=a;button.textContent='Loading…';button.setAttribute('aria-pressed','true');error.textContent='';const vid=hasVideo(),duration=vid?10:45;loadBuffer(ctx,t.id).then(buffer=>{if(token!==previewToken){closeAudio(a);return}a.buffer=buffer;button.textContent='Ⅱ Pause';const source=startLoop(a,vid?config.start:0,vid?10:30,config.music/100,duration);source.onended=()=>{if(token===previewToken){stopPreview();sync()}}}).catch(()=>{if(token===previewToken){stopPreview();sync();error.textContent='Preview unavailable. Try again.'}})};
 window.pefSoundsReset=()=>{config=null;field.value='';lastValue='';search.value='';stopPreview();options()};
 const priv=document.getElementById('pefPrivatePost');priv?.addEventListener('change',checkPrivate);checkPrivate();
 const load=()=>{error.textContent='Loading music…';loadCatalog().then(()=>{select.disabled=false;error.textContent='';options()}).catch(()=>{error.textContent='Catalogue unavailable. Tap to retry.';error.onclick=load})};
 search.addEventListener('focus',()=>{if(!tracksById.size)load()},{once:true});box.addEventListener('pointerdown',()=>{if(!tracksById.size&&!catalogPromise)load()},{passive:true});
 const create=document.getElementById('create');new MutationObserver(()=>{if(!create.classList.contains('hidden')){if(!tracksById.size&&!catalogPromise)load();sync()}else stopPreview()}).observe(create,{attributes:true,attributeFilter:['class']});
 const trim=document.getElementById('trimEditor');if(trim)new MutationObserver(()=>{stopPreview();sync()}).observe(trim,{attributes:true,attributeFilter:['class']});
 document.getElementById('video')?.addEventListener('change',()=>{stopPreview();sync()});
 create.addEventListener('click',e=>{if(e.target.closest('button[onclick="publish()"]')&&config){stopPreview();applyOriginal();write()}},true);
 if(!create.classList.contains('hidden'))load();
}

function mountTrack(host,value){
 const config=readConfig(value),track=config&&tracksById.get(config.id);
 if(!track||!host.isConnected||host.querySelector('.pef-sounds-post-button'))return;
 config.hasVideo=!!value?.hasVideo;
 const viewer=host.matches('#pefPublicObjectViewer');
 const side=host.querySelector(viewer?'.pef-object-feed-actions':'.side');
 const caption=viewer?host.lastElementChild:host.querySelector('.caption');
 if(!side||!caption)return;
 const button=el('button','pef-sounds-post-button');
 button.type='button';
 button.dataset.trackLabel=track.title+' by '+track.artist;
 musicState(button,false);
 button.onclick=event=>{event.preventDefault();event.stopPropagation();play(host,track,config,button)};
 const videoSound=viewer?[...side.querySelectorAll('button')].find(button=>button.getAttribute('aria-label')==='Mute video'):side.querySelector('.sound-toggle');
 if(videoSound){
  videoSound.classList.add('pef-sounds-original-hidden');
  videoSound.before(button);
 }else side.prepend(button);
 const credits=el('div','pef-sounds-post-credit');
 credits.append(credit(track));
 caption.insertBefore(credits,caption.querySelector(':scope > .pef-photo-dots'));
}
window.pefMountPostMusic=(host,value,hasVideo=false)=>{
 const config=readConfig(value);
 if(!config)return;
 const mount=()=>mountTrack(host,{...config,hasVideo});
 if(tracksById.has(config.id))mount();
 else void loadCatalog().then(mount).catch(()=>{});
};

function hosts(){const feed=document.getElementById('feed');const bounds=feed?.getBoundingClientRect();const result=feed&&!feed.classList.contains('hidden')&&bounds?.height?[...feed.querySelectorAll('.item[data-pef-id]')].filter(host=>{const r=host.getBoundingClientRect();return r.bottom>=bounds.top-bounds.height&&r.top<=bounds.bottom+bounds.height}).map(host=>[host,host.dataset.pefId]):[];const viewer=document.querySelector('#pefPublicObjectViewer[data-pef-sound-post]');if(viewer)result.push([viewer,viewer.dataset.pefSoundPost]);return result.filter(([,id])=>validPost(id))}
function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;scan()})}
async function scan(){if(activeHost&&(!activeHost.isConnected||activeHost.closest('.hidden')||document.hidden||activeHost.matches('#feed .item')&&document.querySelector('#pefPublicObjectViewer')))stop();if(activeHost)mixVideos();
 const h=hosts();for(const [host,id] of h){const v=lookupCache.get(id);if(v?.track){mountTrack(host,v.track)}else if(!v||Date.now()-v.time>90000)pendingIds.add(id)}
 if(fetching||!pendingIds.size)return;fetching=true;const ids=[...pendingIds].slice(0,40);for(const id of ids)pendingIds.delete(id);
 try{const r=await fetch(base+'/post-tracks?'+new URLSearchParams({ids:ids.join(',')}));if(!r.ok)throw Error('Unavailable');const m=await r.json();const values=m.tracks||{};if(Object.keys(values).length)await loadCatalog();for(const id of ids)lookupCache.set(id,{track:values[id]||null,time:Date.now()});for(const [host,id] of hosts()){const t=lookupCache.get(id)?.track;if(t)mountTrack(host,t)}}catch{for(const id of ids)lookupCache.set(id,{track:null,time:Date.now()})}finally{fetching=false;if(pendingIds.size)schedule()}}
function init(){mountPicker();const style=el('style');if(pageNonce)style.nonce=pageNonce;style.textContent=`
#create #pefSoundsPicker{box-sizing:border-box;width:100%;max-width:100%;min-width:0;margin:16px 0;padding:14px;border:1px solid #525256;border-radius:16px;display:grid;grid-template-columns:minmax(0,1fr);gap:10px;color:#f5f5f7;font:400 16px/1.35 -apple-system,BlinkMacSystemFont,system-ui,sans-serif}
#pefSoundsPicker[hidden],#pefSoundsPicker [hidden],#trimEditor .pef-sounds-legacy-hidden{display:none!important}
#pefSoundsPicker .pef-sounds-controls{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
#pefSoundsPicker .pef-sounds-timing,#pefSoundsPicker .pef-sounds-volume{display:grid;gap:7px;min-width:0;margin:0;padding:0}
#pefSoundsPicker .pef-sounds-split{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px;font-weight:500;flex-wrap:wrap}
#pefSoundsPicker .pef-sounds-split output{color:#acd0ed;font-variant-numeric:tabular-nums}
#pefSoundsPicker .pef-sounds-timeline{position:relative;height:48px;background:repeating-linear-gradient(90deg,#353539 0 2px,#242426 2px 6px);border:1px solid #525256;border-radius:10px;overflow:hidden}
#pefSoundsPicker .pef-sounds-window{position:absolute;height:100%;width:33.333%;background:#acd0ed55;border:2px solid #acd0ed;border-radius:8px;pointer-events:none}
#pefSoundsPicker input[type=range]{width:100%!important;max-width:100%;min-width:0;margin:0!important;padding:0!important;height:44px;background:transparent!important;border:0!important;accent-color:#acd0ed;cursor:pointer}
#pefSoundsPicker .pef-sounds-timeline input{position:absolute;inset:0;height:100%;opacity:.85}
#pefSoundsPicker .pef-sounds-volume{padding-top:2px}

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
.pef-sounds-original-hidden{display:none!important}.pef-sounds-post-button svg{width:24px;height:24px}.pef-sounds-post-button{color:inherit!important;background:transparent!important;border:0!important;font-size:12px!important;font-weight:600;min-width:44px;min-height:44px;white-space:nowrap;line-height:1!important;letter-spacing:-.03em}.pef-sounds-post-credit{font-size:10px!important;line-height:1.25;margin-top:5px;max-width:100%;overflow-wrap:anywhere}.pef-sounds-post-credit a{color:inherit}.pef-sounds-credit{color:inherit}
`;document.head.append(style);
 observer=new MutationObserver(schedule);observer.observe(document.body,{childList:true,subtree:true});for(const id of ['feed','sellerPublic']){const target=document.getElementById(id);if(target)observer.observe(target,{attributes:true,attributeFilter:['class'],childList:true,subtree:true})}
 const feed=document.getElementById('feed');
 let scrollTimer;
 feed?.addEventListener('scroll',()=>{
  schedule();
  if(!activeHost?.matches('#feed .item'))return;
  clearTimeout(scrollTimer);
  const host=activeHost, token=activeToken;
  scrollTimer=setTimeout(()=>{
   if(token!==activeToken)return;
   const card=host.getBoundingClientRect(), viewport=feed.getBoundingClientRect();
   if(Math.min(card.bottom,viewport.bottom)-Math.max(card.top,viewport.top)<Math.min(card.height,viewport.height)*.5)stop();
  },180);
 },{passive:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();stopPreview()}else schedule()});
 document.addEventListener('click',e=>{if(e.target.closest('.sound-toggle,.pef-object-feed-actions button:not(.pef-sounds-post-button),.nav button'))stop();if(e.target.closest('.nav button'))stopPreview()},true);
 document.addEventListener('play',e=>{if(e.target.tagName==='VIDEO'&&activeHost?.contains(e.target))mixVideos()},true);schedule()
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
