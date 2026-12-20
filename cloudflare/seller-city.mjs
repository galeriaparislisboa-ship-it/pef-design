function replaceSellerCityAnchor(source, before, after) {
  if (!source.includes(before) || source.indexOf(before) !== source.lastIndexOf(before)) {
    throw new Error('Missing or ambiguous seller details anchor: ' + before.slice(0, 100));
  }
  return source.replace(before, () => after);
}

export function updateSellerCityFrontend(source) {
  const bio = "field(form,'bio','Description',{type:'textarea',value:page.bio,max:600,required:false});";
  const details = replaceSellerCityAnchor(source, bio, `if(admin&&!page.owner_id){
      const locationFields=element('div');
      locationFields.style.cssText='display:flex;flex-wrap:wrap;align-items:flex-start;gap:12px';
      field(locationFields,'bio','Description',{type:'textarea',value:page.bio,max:600,required:false})
        .parentElement.style.cssText='flex:2 1 220px;min-width:0';
      field(locationFields,'city','City',{value:page.city,max:60})
        .parentElement.style.cssText='flex:1 1 140px;min-width:0';
      form.append(locationFields);
    }else ${bio}`);
  const action = replaceSellerCityAnchor(details, 'function sellerDetails(path,headers,page,refresh) {',
    'function sellerDetails(path,headers,page,refresh,admin) {');
  return replaceSellerCityAnchor(action, 'sellerDetails(path,headers,page,()=>open(id))', 'sellerDetails(path,headers,page,()=>open(id),admin)');
}

export function updateSellerCityBackend(source) {
  const checkName = "if(name!==null&&(!name||name.length>120))return out({error:'Enter a seller name up to 120 characters'},400);";
  const update = 'UPDATE pef_partner_pages SET page_whatsapp=?,name=COALESCE(?,name) WHERE id=? AND COALESCE(owner_id,\'\')=?",whatsapp,name,id,owner)';
  const details = replaceSellerCityAnchor(source, checkName, checkName + `
      const city=admin&&!page.owner_id&&Object.hasOwn(data,'city')
        ? (typeof data.city==='string'?data.city.trim():'') : null;
      if(city!==null&&(!city||city.length>60))return out({error:'Enter a city up to 60 characters'},400);`);
  return replaceSellerCityAnchor(details, update,
    update.replace('name=COALESCE(?,name)', 'name=COALESCE(?,name),city=COALESCE(?,city)').replace('whatsapp,name,id,owner', 'whatsapp,name,city,id,owner'));
}

export function updateSellerCityAssetVersion(source) {
  return replaceSellerCityAnchor(source, '/partner-pages.js?v=photo-framing-1', '/partner-pages.js?v=seller-city-1');
}
