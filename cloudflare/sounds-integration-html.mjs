export function applyPefSoundsHTML(html) {
 if(typeof html!=='string'||!html.includes('id="create"')||!html.includes('function openPEFPublicObject'))return html;
 const rules=[
 ['<button type="button" class="primary" onclick="publish()">Continue</button>','<input type="hidden" id="pefMusicTrack" value=""><button type="button" class="primary" onclick="publish()">Continue</button>'],
 ["const DRAFT_FIELDS=['postListingStatus'","const DRAFT_FIELDS=['pefMusicTrack','postListingStatus'"],
 ['draftId:pefPostDraftId,seller_profile:sellerProfile,title,description','draftId:pefPostDraftId,seller_profile:sellerProfile,music_track_id:fields.pefMusicTrack||null,title,description'],
 ["async function clearPendingDraft(){","async function clearPendingDraft(){\n window.pefSoundsReset?.();"],
 ["const wantsPrivate=document.getElementById('pefPrivatePost')?.checked;","const wantsPrivate=document.getElementById('pefPrivatePost')?.checked;\n if(wantsPrivate&&document.getElementById('pefMusicTrack')?.value){alert('Music is currently available for public posts only. Remove the soundtrack before saving a private post.');return}"],
 ["overlay.id='pefPublicObjectViewer';","overlay.id='pefPublicObjectViewer';if(!preview)overlay.dataset.pefSoundPost=String(id);"]
 ];
 if(rules.some(([a])=>html.split(a).length!==2)){console.warn('P. Sounds HTML integration skipped: template changed');return html}
 for(const [a,b] of rules)html=html.replace(a,()=>b);
 const pos=html.lastIndexOf('</body>');
 if(pos<0)return html;
 return html.slice(0,pos)+'<script src="/sounds/integration.js?v=1"></script>'+html.slice(pos);
}
