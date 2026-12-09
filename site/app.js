/* Public snapshot plus authenticated, same-origin decisions on /gallery/. */
const $ = id => document.getElementById(id);
const el = (tag, className = '', value) => {
  const node = document.createElement(tag);
  node.className = className;
  if (value !== undefined) node.textContent = String(value);
  return node;
};
const storageKey = 'a1-public-gallery-local-decisions-v1';
const viewStatus = {all:null, unprocessed:'pending', later:'reserve', adopted:'adopted', rejected:'rejected'};
const viewNames = {all:'全部素材', unprocessed:'未处理', later:'稍后采用', adopted:'已采用', rejected:'不采用'};
const statusNames = {pending:'未处理', reserve:'稍后采用', adopted:'已采用', rejected:'不采用'};
const categoryNames = {ai_image:'图片', human_ai_dance_video:'舞蹈类视频', other_ai_video:'情景类视频'};
const platformNames = {instagram:'Instagram',tiktok:'TikTok',youtube:'YouTube',facebook:'Facebook',threads:'Threads',other:'其他网站'};
const packagedSyncApi='https://a1-art-sync.cynthiazhong1534.workers.dev';
const state = {data:null, local:{}, legacy:{}, cloud:location.pathname.startsWith('/gallery/'),
  syncApi:packagedSyncApi.startsWith('https://') ? packagedSyncApi : '',
  password:'',counts:null,current:null,detailIndex:0,page:1,pages:1,saveQueue:new Map(),pendingSave:null};
try { state.legacy = JSON.parse(localStorage.getItem(storageKey) || '{}') || {}; } catch { state.legacy = {}; }
if (Object.keys(state.legacy).length)
  $('legacy-status').textContent=`本机有 ${Object.keys(state.legacy).length} 条旧操作可迁移。请先导出，再登录云端导入；重复导入不会覆盖。`;
try { state.password=sessionStorage.getItem('a1-sync-password')||''; } catch { /* Session storage unavailable. */ }
if (!state.cloud) state.local=state.legacy;
function apiFetch(path, options={}) {
  const headers={...(options.headers||{})};
  if (state.syncApi && state.password) headers['X-A1-Password']=state.password;
  return fetch((state.syncApi||'')+path,{...options,headers});
}
const decision = item => state.local[item.id] || {};
const status = item => statusNames[decision(item).status] ? decision(item).status :
  (state.cloud ? 'pending' : statusNames[item.review_status] ? item.review_status : 'pending');
const tag = (item, field) => {
  // All realistic AI dance videos use the fixed second title tag “舞蹈”.
  if (field === 'theme_tags' && category(item) === 'human_ai_dance_video') return '舞蹈';
  const key = field === 'audience_tags' ? 'audienceTag' : 'themeTag';
  const raw = Object.hasOwn(decision(item), key) ? (decision(item)[key] || '')
    : (field === 'audience_tags' ? item.audience_tag || '' : item.theme_tag || '');
  return field === 'theme_tags' ? normalizeTheme(item, raw) : raw;
};
const tags = (item, field) => tag(item, field) ? [tag(item, field)] : [];
const imageDescription = item => {
  const local = decision(item).imageDescription;
  return typeof local === 'string' ? local : item.image_description || '';
};
const category = item => item.material_kind === 'human_ai_dance_video' ? 'human_ai_dance_video'
  : item.material_kind === 'other_ai_video' ? 'other_ai_video'
  : item.material_kind === 'ai_image' || item.media?.[0]?.kind === 'image' ? 'ai_image' : 'unknown';
// Archived cloud/local selections may use the old fine-grained taxonomy.
// Convert for display only, without overwriting a past D1/human decision.
const legacyFestivals = new Set(["排灯节","克里希纳诞辰","象头神节","九夜节","十胜节","亡灵节","印度独立日"]);
const legacyNovel = new Set(["拼贴","多宫格","多重曝光","人与动物","海报","拍立得","锁屏"]);
const legacyThemes = new Set(["性感舞蹈","摇腿舞","花海","雪山","海边","80复古","拼贴","海报","锁屏","多宫格","耍帅","闪光灯","拍立得","人与动物","孕照","黑白摄影","多重曝光","剧情","纱丽","骑马","开车","拥抱","亲密互动","墨镜","棚拍","纯色暗调","排灯节","克里希纳诞辰","象头神节","九夜节","十胜节","亡灵节","印度独立日","舞蹈"]);
function normalizeTheme(item, theme) {
  if (category(item) === 'human_ai_dance_video') return '舞蹈';
  if (!theme) return '';
  if (state.data?.taxonomy.theme_tags.includes(theme)) return theme;
  if (!legacyThemes.has(theme)) return '';
  if (theme === '剧情' || category(item) === 'other_ai_video') return '短剧剧情';
  if (legacyFestivals.has(theme)) return '节庆';
  if (theme === '性感舞蹈' || theme === '摇腿舞') return '舞蹈';
  if (theme === '耍帅' || theme === '墨镜') return '耍帅';
  if (legacyNovel.has(theme)) return '新品类探索';
  const audience = decision(item).audienceTag || item.audience_tag;
  if (audience === '情侣') return '情侣写真';
  if (audience === '亲子家庭') return '亲子家庭写真';
  if (audience === '宝宝儿童') return '宝宝儿童写真';
  if (['单人男性','单人女性','单人通用'].includes(audience)) return '单人写真';
  return '新品类探索';
}
const titleMedia = item => ['图片','视频'].includes(decision(item).titleMedia)
  ? decision(item).titleMedia
  : item.media?.[0]?.kind === 'video_cover' || ['human_ai_dance_video','other_ai_video'].includes(category(item)) ? '视频' : '图片';
const titleFor = item => {
  const audience = tag(item, 'audience_tags');
  const theme = tag(item, 'theme_tags');
  const description = imageDescription(item);
  return audience && theme && description ? `${audience}+${theme}+${description}+${titleMedia(item)}+原` : '';
};
const duplicateTitle = (item, value) => Boolean(value) && state.data.materials.some(
  other => other.id !== item.id && titleFor(other) === value);
const label = (_field, value) => value;
const selectedTags = field => $(field === 'audience_tags' ? 'audience-filter' : 'theme-filter').value;
const date = value => value ? String(value).slice(0,10) : '日期待确认';
const captureDay = item => {
  const value = item.first_discovered_at;
  if (!value) return '日期待确认';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return date(value);
  const parts = new Intl.DateTimeFormat('en-US', {timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(parsed);
  const part = kind => parts.find(p => p.type === kind)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
};
const formatDay = value => /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${Number(value.slice(0,4))}年${Number(value.slice(5,7))}月${Number(value.slice(8,10))}日` : value;
const number = value => typeof value === 'number' ? value.toLocaleString('zh-CN') : '—';
const score = (item, kind) => item.scores?.[kind]?.score ?? null;
const view = () => Object.hasOwn(viewStatus, location.hash.slice(1)) ? location.hash.slice(1) : 'all';
const asset = (path,item) => {
  if (typeof path !== 'string') return null;
  if (/^assets\/[A-Za-z0-9_.-]+\.(jpg|png|webp)$/.test(path)) return new URL(path, document.baseURI).href;
  try {
    const url=new URL(path);
    if (item?.platform==='youtube' && url.protocol==='https:' &&
        ['i.ytimg.com','img.youtube.com'].includes(url.hostname) &&
        new RegExp(`^/vi/${item.id.split(':')[1]}/[A-Za-z0-9_-]+\\.(?:jpg|webp)$`).test(url.pathname)) return url.href;
  } catch { /* Invalid preview URLs remain unavailable. */ }
  return null;
};
const postURL = item => {
  try {
    const url = new URL(item.post_url);
    if (url.protocol !== 'https:') return null;
    const hosts = item.platform === 'instagram' ? ['instagram.com','www.instagram.com']
      : item.platform === 'youtube' ? ['youtube.com','www.youtube.com','youtu.be','www.youtu.be']
      : item.platform === 'facebook' ? ['facebook.com','www.facebook.com']
      : item.platform === 'threads' ? ['threads.com','www.threads.com','threads.net','www.threads.net']
      : item.platform === 'other' ? [url.hostname] : ['tiktok.com','www.tiktok.com'];
    const path = item.platform === 'instagram'
      ? /^\/(?:[A-Za-z0-9._]+\/)?(?:p|reel)\/[A-Za-z0-9_-]+\/?$/
      : item.platform === 'facebook' ? /^(?:\/reel\/\d+|\/[A-Za-z0-9._-]+\/(?:posts|videos)\/(?:pfbid[A-Za-z0-9]+|\d+)|\/groups\/[A-Za-z0-9][A-Za-z0-9._-]*\/(?:posts|permalink)\/[1-9]\d*)\/?$/
      : item.platform === 'threads' ? /^\/@[A-Za-z0-9._]+\/post\/[A-Za-z0-9_-]+\/?$/
      : item.platform === 'other' ? (url.hostname.replace(/^www\./,'')==='snapchat.com'
        ? /^\/@[A-Za-z0-9._-]+\/spotlight\/[A-Za-z0-9_-]+\/?$/
        : /^\/[A-Za-z0-9_./%-]+$/)
      : item.platform === 'youtube' ? null : /^\/@[^/]+\/(video|photo)\/\d+\/?$/;
    const youtube = item.platform === 'youtube' && (url.hostname.endsWith('youtu.be')
      ? /^\/[A-Za-z0-9_-]{11}\/?$/.test(url.pathname)
      : /^\/shorts\/[A-Za-z0-9_-]{11}\/?$/.test(url.pathname) ||
        (url.pathname === '/watch' && /^[A-Za-z0-9_-]{11}$/.test(url.searchParams.get('v') || '')));
    return hosts.includes(url.hostname) && (youtube || path?.test(url.pathname)) ? url.href : null;
  } catch { return null; }
};
let feedbackTimer;
function feedback(message, error=false) {
  const node = $('storage-feedback');
  node.textContent = message;
  node.classList.toggle('error', error);
  node.hidden = false;
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => { node.hidden = true; }, 3800);
}
async function save(item,patch,options={}) {
  const previous=state.saveQueue.get(item.id)||Promise.resolve();
  const current=previous.catch(()=>{}).then(()=>saveNow(item,patch,options));
  state.saveQueue.set(item.id,current);
  try { return await current; }
  finally { if (state.saveQueue.get(item.id)===current) state.saveQueue.delete(item.id); }
}
async function saveNow(item, patch, {rerender=true}={}) {
  if (state.syncApi && !state.cloud) {
    state.pendingSave={item,patch,options:{rerender}};
    $('sync-login').hidden=false;
    $('sync-login').scrollIntoView({behavior:'smooth',block:'center'});
    $('sync-password').focus({preventScroll:true});
    feedback('尚未连接云端：请在顶部输入工作区密码，连接后将自动继续本次操作。',true);
    return false;
  }
  const previous = decision(item);
  if (Object.hasOwn(patch, 'imageDescription') &&
      (typeof patch.imageDescription !== 'string' || [...patch.imageDescription].length > 15 ||
       patch.imageDescription.includes('+'))) {
    feedback('图片描述最多 15 字，且不能包含 +', true);
    return false;
  }
  for (const [key,field] of [['audienceTag','audience_tags'],['themeTag','theme_tags']]) {
    if (Object.hasOwn(patch,key) && patch[key] && !state.data.taxonomy[field].includes(patch[key])) {
      feedback('标签不在指定列表中', true); return false;
    }
  }
  if (Object.hasOwn(patch,'titleMedia') && !['图片','视频'].includes(patch.titleMedia)) {
    feedback('标题类型只能选择图片或视频',true);return false;
  }
  const nextAudience=Object.hasOwn(patch,'audienceTag') ? patch.audienceTag : tag(item,'audience_tags');
  const nextTheme=Object.hasOwn(patch,'themeTag') ? patch.themeTag : tag(item,'theme_tags');
  const nextDescription=Object.hasOwn(patch,'imageDescription') ? patch.imageDescription : imageDescription(item);
  const nextMedia=Object.hasOwn(patch,'titleMedia') ? patch.titleMedia : titleMedia(item);
  const nextTitle=nextAudience && nextTheme && nextDescription
    ? `${nextAudience}+${nextTheme}+${nextDescription}+${nextMedia}+原` : '';
  if (duplicateTitle(item,nextTitle)) {
    feedback('标题与另一条素材重复，请写入更具体的画面细节',true);
    return false;
  }
  if (Object.entries(patch).every(([key, value]) => (key === 'status' ? status(item) : previous[key]) === value)) {
    feedback(patch.status ? `当前已是「${statusNames[status(item)]}」` : '内容未变化');
    return true;
  }
  if (!state.cloud) {
    state.local[item.id]={...previous,...patch};
    try {
      localStorage.setItem(storageKey,JSON.stringify(state.local));
      state.legacy=state.local;
      feedback('仅此浏览器保存，尚未云端同步。请导出旧操作，待工作区上线后迁移。');
      if (rerender) render();
      return true;
    } catch (error) {
      if (Object.keys(previous).length) state.local[item.id]=previous;
      else delete state.local[item.id];
      feedback(`本机保存失败：${error.message}`,true);
      return false;
    }
  }
  try {
    const fields={status:'status',audienceTag:'audience_tag',themeTag:'theme_tag',
      imageDescription:'image_description',titleMedia:'title_media',note:'note'};
    const body=Object.fromEntries(Object.entries(patch).map(([key,value])=>[fields[key],value]));
    const response=await apiFetch(`/api/material-decisions/${item.id}`,{
      method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const payload=await response.json().catch(()=>({}));
    if (!response.ok || !payload.ok) throw new Error(payload.error||`HTTP ${response.status}`);
    const saved=payload.decision;
    state.local[item.id]={status:saved.status,audienceTag:saved.audience_tag,
      themeTag:saved.theme_tag,imageDescription:saved.image_description,
      titleMedia:saved.title_media,note:saved.note,updatedAt:saved.updated_at};
    state.counts=payload.counts;
    const newStatus = status(item);
    feedback(patch.status ? (newStatus === 'pending' ? '已恢复未处理，已云端同步' : `已加入${statusNames[newStatus]}，已云端同步`) : '已云端同步');
    if (rerender) render();
    return true;
  } catch (error) {
    feedback(`云端保存失败：${error.message}。输入已保留，可重试。`, true);
    return false;
  }
}
function fillOptions() {
  for (const [id,field] of [['audience-filter','audience_tags'],['theme-filter','theme_tags']]) {
    const select=$(id);select.length=1;
    for (const value of state.data.taxonomy[field]) select.add(new Option(value,value));
    if (field === 'theme_tags' && state.data.materials.some(item => category(item) === 'human_ai_dance_video') &&
        !state.data.taxonomy.theme_tags.includes('舞蹈')) select.add(new Option('舞蹈','舞蹈'));
  }
  const days = [...new Set(state.data.materials.map(captureDay))].sort().reverse();
  const daySelect = $('day');
  daySelect.length = 1;
  days.forEach(value => daySelect.add(new Option(formatDay(value), value)));
  const sourceSelect = $('source-account'); sourceSelect.length = 1;
  const sources = [...new Set(state.data.materials.filter(item=>item.creator)
    .map(item=>`${item.platform}:${item.creator}`))].sort();
  sources.forEach(value=>sourceSelect.add(new Option(`@${value.split(':')[1]} · ${value.split(':')[0]}`,value)));
}
function matches(item) {
  if (viewStatus[view()] && status(item) !== viewStatus[view()]) return false;
  if ($('platform').value && item.platform !== $('platform').value) return false;
  if ($('market-region').value && (item.market_region || 'unknown') !== $('market-region').value) return false;
  if ($('material-kind').value && category(item) !== $('material-kind').value) return false;
  if ($('discovery-origin').value && (item.discovery_origin || 'unknown') !== $('discovery-origin').value) return false;
  if ($('source-account').value && `${item.platform}:${item.creator}` !== $('source-account').value) return false;
  if ($('day').value && captureDay(item) !== $('day').value) return false;
  if ($('day-from').value && captureDay(item) < $('day-from').value) return false;
  if ($('day-to').value && captureDay(item) > $('day-to').value) return false;
  if ($('suitability').value && item.suitability !== $('suitability').value) return false;
  for (const field of ['audience_tags','theme_tags']) {
    const selected=selectedTags(field);
    if (selected && tag(item,field) !== selected) return false;
  }
  const query = $('search').value.trim().toLowerCase();
  if (!query) return true;
  const haystack = [item.description,imageDescription(item),titleFor(item),item.creator,item.caption,item.recommendation_reason,...['audience_tags','theme_tags'].map(field=>tag(item,field))].filter(Boolean).join(' ').toLowerCase();
  return haystack.includes(query);
}
function compareItems(a,b) {
  const sort = $('sort').value;
  const value = {
    discovered: item => item.first_discovered_at || '',
    published: item => item.published_at || item.published_date || '',
    engagement: item => item.metrics?.likes ?? -1,
    creative: item => score(item,'creative') ?? -1
  }[sort];
  const x = value(a), y = value(b);
  return x < y ? 1 : x > y ? -1 : a.id.localeCompare(b.id);
}
function activeFilters() {
  const area = $('active-filters');
  area.replaceChildren();
  for (const [id,name] of [['search','搜索'],['day','采集日期'],['market-region','市场地区'],['platform','平台'],['material-kind','素材类型'],['discovery-origin','素材来源'],['source-account','来源账号'],['day-from','起始'],['day-to','结束'],['suitability','内容审核'],['sort','排序'],['audience-filter','受众标签'],['theme-filter','主题标签']]) {
    const field = $(id);
    if (!field.value || (id === 'sort' && field.value === 'discovered')) continue;
    const value = id === 'material-kind' ? categoryNames[field.value] : field.selectedOptions?.[0]?.textContent || field.value;
    const chip = el('button','',`${name}：${value} ×`);
    chip.type = 'button';
    chip.addEventListener('click', () => { field.value = id === 'sort' ? 'discovered' : ''; state.page=1; render(); });
    area.append(chip);
  }
}
function mediaVisual(item,index,container) {
  container.replaceChildren();
  const src = asset(item.media?.[index]?.preview,item);
  if (!src) { container.append(el('span','','预览暂不可用')); return; }
  const img = el('img');
  img.src=src; img.loading='lazy'; img.alt=`${item.description||'素材'} · 第 ${index+1} 张真实预览`;
  img.addEventListener('error', () => container.replaceChildren(el('span','','预览加载失败')));
  container.append(img);
}

/* The picker resolves the original post on demand. Bundled thumbnails are never
   considered downloadable files, including when the original post is blocked. */
const picker={item:null,entries:[],selected:new Set(),active:0,busy:false,parsed:0,request:0};
const mediaErrors={unsupported_platform:'此平台暂不能从原帖解析文件',invalid_post_url:'原帖链接格式无效',
  unknown_material:'素材不在当前云端目录',post_login_or_access_restricted:'原帖需要登录或限制访问',
  post_rate_limited:'平台暂时限流，请稍后重试',post_not_found:'原帖不存在或已删除',
  post_media_not_exposed:'公开页面没有提供可解析的媒体',post_media_parse_failed:'原帖页面格式已变化',
  post_id_mismatch_or_login_required:'原帖需要登录或未返回该帖内容',
  no_accessible_original_media:'原帖媒体链接无法实际读取'};
async function resolvePicker() {
  if(!picker.item)return;
  const item=picker.item, request=++picker.request, url=postURL(item);
  picker.entries=[];picker.selected.clear();picker.active=0;picker.parsed=0;picker.busy=true;
  $('download-message').textContent='正在从原帖解析实际媒体…';drawPicker();
  try {
    if(!url)throw Error('invalid_post_url');
    if(!state.syncApi||!state.password)throw Error('请先登录云端工作区，再解析原帖媒体');
    const reply=await apiFetch('/api/media-resolve?post_url='+encodeURIComponent(url),{cache:'no-store'});
    const result=await reply.json();
    if(!reply.ok){
      const detail=result.error==='no_accessible_original_media'&&result.diagnostics?.includes('http_403')
        ?'原帖媒体服务拒绝读取（HTTP 403）'
        :mediaErrors[result.error]||result.error||`解析失败（HTTP ${reply.status}）`;
      throw Error(detail);
    }
    if(request!==picker.request)return;
    picker.parsed=result.parsed_count||result.items.length;
    picker.entries=result.items.map(media=>({
      index:media.position,video:media.kind==='video',preview:media.preview_url,
      file:media.download_url,originalURL:media.original_url,format:media.format,
      width:media.width,height:media.height,size:media.size_bytes
    }));
    picker.active=picker.entries[0]?.index ?? 0;
    $('download-message').textContent=result.unavailable_count
      ?`已取得 ${picker.entries.length} 项；${result.unavailable_count} 项媒体无法实际读取，未列为可下载。`
      :`已取得原帖中 ${picker.entries.length} 项实际媒体。`;
  }catch(error){
    if(request!==picker.request)return;
    $('download-message').textContent='解析失败：'+error.message+'。可打开原帖查看。';
  }finally{if(request===picker.request){picker.busy=false;drawPicker();}}
}
function drawPicker() {
  if(!picker.item)return;
  const item=picker.item;
  const count=picker.selected.size;
  $('download-title').textContent='选择下载 · '+(item.description||'素材');
  $('download-summary').textContent=picker.entries.length+' 个可下载原帖媒体 · 已选 '+count+' 个';
  $('download-count').textContent='已选择 '+count+' 个文件';
  $('download-selected').disabled=!count||picker.busy;
  $('download-selected').textContent=picker.busy?'正在准备…':count>1?'下载所选（ZIP）':'下载所选';
  $('download-select-all').disabled=picker.busy||!picker.entries.length;
  $('download-clear').disabled=picker.busy||!count;
  $('download-refresh').disabled=picker.busy;
  const link=$('download-source-link'),url=postURL(item);
  link.hidden=!url;
  if(url)link.href=url;
  const gallery=$('download-items');
  const list=[];
  for(const entry of picker.entries) {
    const card=el('div','download-item');
    if(entry.index===picker.active)card.classList.add('active');
    const previewButton=el('button','download-thumb');
    previewButton.type='button';
    previewButton.setAttribute('aria-label','查看第 '+(entry.index+1)+' 项预览');
    if(entry.preview){
      const img=el('img');img.src=entry.preview;img.alt='媒体 '+(entry.index+1);
      img.loading='lazy';previewButton.append(img);
    }else previewButton.append(el('span','','暂无预览'));
    previewButton.addEventListener('click',()=>{
      picker.active=entry.index;drawPicker();
    });
    const label=el('label','download-choice');
    const input=el('input');
    input.type='checkbox';input.disabled=picker.busy;
    input.checked=picker.selected.has(entry.index);
    input.addEventListener('change',()=>{
      if(input.checked)picker.selected.add(entry.index);
      else picker.selected.delete(entry.index);
      picker.active=entry.index;drawPicker();
    });
    const dimensions=entry.width&&entry.height?` · ${entry.width}×${entry.height}`:'';
    const size=entry.size?` · ${(entry.size/1024/1024).toFixed(1)}MB`:'';
    const caption=`第 ${entry.index+1} 项 · ${entry.video?'视频':'图片'} · ${entry.format.toUpperCase()}${dimensions}${size}`;
    label.append(input,el('span','',caption));
    const original=el('a','download-original','原文件链接 ↗');
    original.href=entry.originalURL;original.target='_blank';original.rel='noopener noreferrer';
    card.append(previewButton,label,original);
    list.push(card);
  }
  gallery.replaceChildren(...list);
  const active=picker.entries.find(entry=>entry.index===picker.active);
  const frame=$('download-large-preview');
  frame.replaceChildren();
  if(active){
    if(active.video){
      const video=el('video','download-video');
      video.src=active.file;video.controls=true;video.preload='metadata';video.playsInline=true;
      frame.append(video);
    }else if(active.preview){
      const image=el('img');image.src=active.preview;image.alt='选中媒体预览';
      frame.append(image);
    }else frame.append(el('span','','本项暂无可用预览'));
    $('download-media-note').textContent='这是原帖解析出的实际'+(active.video?'视频':'图片')+'文件；短期链接过期时请重新解析。';
  }else{
    frame.append(el('span','','尚无可下载媒体'));
    $('download-media-note').textContent='不会用素材库预览图代替原帖文件。';
  }
}
function openDownloadPicker(item) {
  picker.item=item;picker.entries=[];picker.selected=new Set();picker.active=0;picker.busy=false;
  $('download-message').textContent='';
  drawPicker();
  $('download-dialog').showModal();
  resolvePicker();
}
function pickerSave(blob,filename) {
  const url=URL.createObjectURL(blob);
  const a=el('a');a.href=url;a.download=filename;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function pickerCRC(bytes) {
  let crc=0xffffffff;
  for(const value of bytes) {
    crc^=value;
    for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return (crc^0xffffffff)>>>0;
}
function pickerZIP(entries) {
  const encoder=new TextEncoder();
  const records=[],central=[];
  let offset=0,centralSize=0;
  for(const entry of entries) {
    const name=encoder.encode(entry.name),bytes=entry.bytes,crc=pickerCRC(bytes);
    const local=new Uint8Array(30+name.length),lv=new DataView(local.buffer);
    lv.setUint32(0,0x04034b50,true);
    lv.setUint16(4,20,true);
    lv.setUint16(6,0x0800,true);
    lv.setUint16(8,0,true);
    lv.setUint32(14,crc,true);
    lv.setUint32(18,bytes.length,true);
    lv.setUint32(22,bytes.length,true);
    lv.setUint16(26,name.length,true);
    local.set(name,30);
    records.push(local,bytes);
    const header=new Uint8Array(46+name.length),hv=new DataView(header.buffer);
    hv.setUint32(0,0x02014b50,true);
    hv.setUint16(4,20,true);hv.setUint16(6,20,true);
    hv.setUint16(8,0x0800,true);
    hv.setUint32(16,crc,true);
    hv.setUint32(20,bytes.length,true);
    hv.setUint32(24,bytes.length,true);
    hv.setUint16(28,name.length,true);
    hv.setUint32(42,offset,true);
    header.set(name,46);
    central.push(header);
    offset+=local.length+bytes.length;
    centralSize+=header.length;
  }
  const end=new Uint8Array(22),v=new DataView(end.buffer);
  v.setUint32(0,0x06054b50,true);
  v.setUint16(8,entries.length,true);
  v.setUint16(10,entries.length,true);
  v.setUint32(12,centralSize,true);
  v.setUint32(16,offset,true);
  return new Blob([...records,...central,end],{type:'application/zip'});
}
async function downloadPicked() {
  if(picker.busy||!picker.item||!picker.selected.size)return;
  const item=picker.item;
  const chosen=picker.entries.filter(entry=>entry.file&&picker.selected.has(entry.index));
  if(!chosen.length)return;
  picker.busy=true;
  drawPicker();
  const notice=$('download-message');
  try {
    if(chosen.length===1){
      const link=el('a');
      link.href=chosen[0].file+'&download=1';
      link.target='_blank';
      link.rel='noopener noreferrer';
      document.body.append(link);link.click();link.remove();
      notice.textContent='已请求下载原文件。若链接过期，请点击重新解析。';
      return;
    }
    const files=[];
    let totalBytes=0;
    for(let i=0;i<chosen.length;i++){
      notice.textContent='正在读取 '+(i+1)+' / '+chosen.length+' 个文件…';
      const entry=chosen[i],response=await fetch(entry.file,{cache:'no-store'});
      if(!response.ok)throw Error(response.status===410?'媒体链接已过期，请点击重新解析':
        '文件读取失败（HTTP '+response.status+'）');
      const bytes=new Uint8Array(await response.arrayBuffer());
      totalBytes+=bytes.length;
      if(totalBytes>120*1024*1024)throw Error('所选文件超过120MB，请减少选择后重试');
      const name=item.id.replace(/[^A-Za-z0-9_-]/g,'_')+'_'+String(entry.index+1).padStart(2,'0')+'.'+entry.format;
      files.push({name,bytes});
    }
    const basename=item.id.replace(/[^A-Za-z0-9_-]/g,'_');
    pickerSave(pickerZIP(files),basename+'_selected.zip');
    notice.textContent='已准备 '+files.length+' 个文件。若浏览器未开始下载，请检查下载权限。';
  }catch(error) {
    notice.textContent='下载失败：'+error.message+'。可尝试减少选中数量或打开原帖。';
  }finally{picker.busy=false;drawPicker();}
}
$('download-close').addEventListener('click',()=>$('download-dialog').close());
$('download-refresh').addEventListener('click',resolvePicker);
$('download-dialog').addEventListener('click',event=>{
  if(event.target===$('download-dialog'))$('download-dialog').close();
});
$('download-select-all').addEventListener('click',()=>{
  if(picker.busy)return;
  picker.selected=new Set(picker.entries.filter(e=>e.file).map(e=>e.index));
  drawPicker();
});
$('download-clear').addEventListener('click',()=>{
  if(picker.busy)return;
  picker.selected.clear();drawPicker();
});
$('download-selected').addEventListener('click',downloadPicked);
$('detail-download').addEventListener('click',()=>{
  if(!state.current)return;
  const item=state.current;
  $('detail').close();
  openDownloadPicker(item);
});

function stateActions(item) {
  const box = el('div','status-cell');
  const current = status(item);
  const label=el('span',`status-label ${current}`,statusNames[current]);
  label.setAttribute('aria-live','polite');
  box.append(label);
  const group = el('div','state-actions');
  group.setAttribute('role','group');
  group.setAttribute('aria-label',`${item.description||'素材'} 的人工状态`);
  const commit=async (value,name)=>{
    if(box.classList.contains('saving')) return;
    box.classList.add('saving');
    box.setAttribute('aria-busy','true');
    label.textContent=`${name}保存中…`;
    const buttons=[...box.querySelectorAll('button')];
    buttons.forEach(button=>{button.disabled=true;});
    try {
      await save(item,{status:value});
    } finally {
      // A successful write rerenders the list. On failure, restore the
      // original row and make it possible to retry without losing the choice.
      box.classList.remove('saving');
      box.removeAttribute('aria-busy');
      buttons.forEach(button=>{button.disabled=false;});
      if(box.isConnected) label.textContent=statusNames[status(item)];
    }
  };
  for (const [value,name] of [['adopted','采用'],['reserve','稍后采用'],['rejected','不采用']]) {
    const button = el('button',`state-button${current===value?' selected':''}`,name);
    button.type='button'; button.dataset.status=value;
    button.setAttribute('aria-pressed',String(current===value));
    button.addEventListener('click', () => {void commit(value,name);});
    group.append(button);
  }
  box.append(group);
  if (current !== 'pending') {
    const reset = el('button','undo','恢复未处理');
    reset.type='button';
    reset.addEventListener('click', () => {void commit('pending','恢复未处理');});
    box.append(reset);
  }
  return box;
}
function titleEditor(item) {
  const box=el('div','row-title');
  const titleLine=el('div','title-line');
  const title=el('span','generated-title');
  const copy=el('button','copy-title','复制标题');copy.type='button';
  let copyTimer;
  const copyState=(message,kind='')=>{
    clearTimeout(copyTimer);
    copy.textContent=message;
    copy.classList.toggle('copied',kind==='copied');
    copy.classList.toggle('needs-input',kind==='needs-input');
    copyTimer=setTimeout(()=>{
      copy.textContent='复制标题';
      copy.classList.remove('copied','needs-input');
    },2200);
  };
  titleLine.append(title,copy);
  box.append(titleLine);
  const fields=el('div','title-fields');
  const makeSelect=(field,name) => {
    const select=el('select','tag-select');
    select.setAttribute('aria-label',name);
    select.add(new Option(name+' · 待分类',''));
    state.data.taxonomy[field].forEach(value=>select.add(new Option(value,value)));
    select.value=tag(item,field);
    select.addEventListener('change',()=>{
      save(item,{[field==='audience_tags'?'audienceTag':'themeTag']:select.value});
    });
    return select;
  };
  const audience=makeSelect('audience_tags','受众标签');
  const theme=makeSelect('theme_tags','主题标签');
  if (category(item) === 'human_ai_dance_video') {
    theme.length=0;
    theme.add(new Option('舞蹈','舞蹈'));
    theme.value='舞蹈';
    theme.disabled=true;
    theme.setAttribute('aria-label','主题标签：舞蹈（固定）');
  }
  const description=el('input','image-description');description.type='text';
  description.placeholder='简单描述 · ≤15字';description.setAttribute('aria-label','简单描述，最多15字');
  description.value=imageDescription(item);
  const counter=el('span','char-count');
  const mediaSelect=el('select','title-media-select');
  mediaSelect.setAttribute('aria-label','标题类型：图片或视频');
  mediaSelect.add(new Option('图片','图片'));
  mediaSelect.add(new Option('视频','视频'));
  mediaSelect.value=titleMedia(item);
  mediaSelect.addEventListener('change',()=>{
    save(item,{titleMedia:mediaSelect.value}); update();
  });
  const fixedOriginal=el('span','fixed-title-field','原');
  fixedOriginal.setAttribute('aria-label','标题固定字段：原');
  const update=()=>{
    const length=[...description.value].length;
    const valid=length<=15 && !description.value.includes('+');
    description.setCustomValidity(valid?'':'最多15字，且不能包含 +');
    counter.textContent=`${length}/15`;
    counter.classList.toggle('invalid',!valid);
    const value=valid && audience.value && theme.value && description.value
      ? `${audience.value}+${theme.value}+${description.value}+${mediaSelect.value}+原` : '';
    const duplicate=duplicateTitle(item,value);
    title.textContent=value||'选择标签并填写图片描述后生成标题';
    title.title=value;
    title.classList.toggle('duplicate',duplicate);
    copy.dataset.ready=String(Boolean(value) && !duplicate);
    return duplicate ? '' : value;
  };
  description.addEventListener('input',update);
  description.addEventListener('change',()=>{
    if (!description.checkValidity()) { feedback('简单描述最多15字，且不能包含 +',true);return; }
    save(item,{imageDescription:description.value},{rerender:false});
  });
  copy.addEventListener('click',async()=>{
    const value=update();
    if (!value) {
      if (title.classList.contains('duplicate')) {
        copyState('标题重复','needs-input');
        feedback('标题与另一条素材重复，请写入更具体的画面细节',true);
      } else {
        copyState('请补全标题','needs-input');
        feedback('请先选择受众、主题并填写15字内的简单描述',true);
      }
      return;
    }
    if (description.value!==imageDescription(item) &&
        !await save(item,{imageDescription:description.value},{rerender:false})) return;
    copyState('复制中…');
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');
      await navigator.clipboard.writeText(value);
      copyState('已复制 ✓','copied');
      feedback('已复制完整标题');
    } catch {
      copyState('复制失败','needs-input');
      feedback('复制失败：请检查浏览器剪贴板权限',true);
    }
  });
  fields.append(audience,theme,description,counter,mediaSelect,fixedOriginal);box.append(fields);
  update();
  return box;
}
function materialFacts(item) {
  const names = {
    market: {india:'印度',indonesia:'印尼',unknown:'地区待确认'},
    origin: {user_provided_profile:'提供主页',codex_discovery:'自主发现',muse_discovery:'muse导入',unknown:'自主发现'},
    kind: {...categoryNames,unknown:'待核实'}
  };
  const facts=el('div','material-facts');
  for (const [group,value] of [['market',item.market_region],['origin',item.discovery_origin],['kind',category(item)]]) {
    const key=Object.hasOwn(names[group],value) ? value : 'unknown';
    const badge=el('span','fact-badge',names[group][key]);
    badge.dataset.group=group;
    badge.dataset.value=key;
    facts.append(badge);
  }
  return facts;
}
function row(item) {
  const article = el('article',`row ${status(item)}`);
  article.dataset.id=item.id;
  const thumb = el('button','thumb');
  thumb.type='button'; thumb.setAttribute('aria-label',`查看 ${item.description||'素材'} 预览`);
  mediaVisual(item,0,thumb);
  if ((item.media||[]).length > 1) thumb.append(el('span','count',`${item.media.length} 张`));
  thumb.addEventListener('click', () => openDetail(item));
  article.append(thumb);
  article.append(titleEditor(item));
  article.append(materialFacts(item));
  const meta = el('div','row-meta');
  meta.append(el('span','platform',platformNames[item.platform]||'其他网站'),el('span','account',`${['youtube','other'].includes(item.platform)?'':'@'}${item.creator||'未知账号'}`),el('span','meta',`发布 ${date(item.published_at||item.published_date)}`),el('span','meta',`采集 ${captureDay(item)}`));
  article.append(meta);
  const metrics = el('div','row-numbers');
  metrics.append(el('strong','',`创意 ${score(item,'creative')??'待评'}`),el('span','',`赞 ${item.metrics?.likes_display||number(item.metrics?.likes)} · 评 ${number(item.metrics?.comments)}`));
  article.append(metrics);
  const linkCell = el('div','link-cell');
  const url = postURL(item);
  if (url) { const link=el('a','',`打开原帖 ↗`);link.href=url;link.target='_blank';link.rel='noopener noreferrer';linkCell.append(link); }
  else linkCell.append(el('span','','原帖链接不可用'));
  for (const source of item.alternate_sources||[]) {
    const other=postURL(source);
    if (other) { const link=el('a','',`${platformNames[source.platform]||'其他网站'} 同作品 ↗`);link.href=other;link.target='_blank';link.rel='noopener noreferrer';linkCell.append(link); }
  }
  for (const note of item.verification_notes||[]) linkCell.append(el('span','review-note',note));
  if (item.suitability === 'review' && !(item.verification_notes||[]).length)
    linkCell.append(el('span','review-note','信息待核实'));
  const chooser=el('button','choose-download','选择下载');
  chooser.type='button';
  chooser.setAttribute('aria-label','预览并选择下载此帖媒体');
  chooser.addEventListener('click',()=>openDownloadPicker(item));
  linkCell.append(chooser);
  article.append(linkCell,stateActions(item));
  return article;
}
function render() {
  if (!state.data) return;
  const materials = state.data.materials;
  const current = view();
  const counts = {all:materials.length, unprocessed:0, later:0, adopted:0, rejected:0};
  const statusViews = {pending:'unprocessed',reserve:'later',adopted:'adopted',rejected:'rejected'};
  materials.forEach(item => counts[statusViews[status(item)]]++);
  if (state.cloud && state.counts) {
    counts.all=state.counts.all;
    counts.unprocessed=state.counts.pending;
    counts.later=state.counts.reserve;
    counts.adopted=state.counts.adopted;
    counts.rejected=state.counts.rejected;
  }
  document.querySelectorAll('[data-nav]').forEach(link => {
    link.classList.toggle('active', link.dataset.nav===current);
    link.setAttribute('aria-current', link.dataset.nav===current ? 'page' : 'false');
  });
  document.querySelectorAll('[data-count]').forEach(node => { node.textContent=counts[node.dataset.count]; });
  $('view-title').textContent=viewNames[current];
  $('section-title').textContent=viewNames[current];
  $('view-description').textContent='按首次采集日期归档；候选与正式素材一起展示，采用决定由你作出。';
  const duplicateCount=state.data.export_stats?.confirmed_duplicates_skipped ?? 0;
  $('summary').textContent=`已导入 ${materials.length} · 待判断 ${counts.unprocessed} · 已采用 ${counts.adopted} · 不采用 ${counts.rejected} · 稍后采用 ${counts.later} · 重复跳过 ${duplicateCount} · ${state.cloud?'云端同步':state.syncApi?'云端未登录，当前显示旧本机记录':'仅此浏览器保存，未云端同步'}`;
  activeFilters();
  const items = materials.filter(matches);
  const groups = new Map();
  for (const item of items) { const day=captureDay(item); if (!groups.has(day)) groups.set(day,[]); groups.get(day).push(item); }
  const days = [...groups.keys()].sort().reverse();
  days.forEach(day => groups.get(day).sort(compareItems));
  const ordered = days.flatMap(day => groups.get(day));
  const pages = Math.max(1,Math.ceil(ordered.length/20));
  state.pages=pages;
  state.page=Math.max(1,Math.min(state.page,pages));
  const shown=ordered.slice((state.page-1)*20,state.page*20);
  const shownGroups = new Map();
  for (const item of shown) { const day=captureDay(item); if (!shownGroups.has(day)) shownGroups.set(day,[]); shownGroups.get(day).push(item); }
  const cards=$('cards'); cards.replaceChildren();
  for (const [day, dayItems] of shownGroups) {
    const section=el('section','date-group'); section.dataset.day=day;
    const heading=el('h2','date-title'); heading.append(el('span','',formatDay(day)),el('small','',`${groups.get(day).length} 条`));
    section.append(heading,...dayItems.map(row));
    cards.append(section);
  }
  $('result-count').textContent=`${ordered.length} 条结果`;
  $('empty').hidden=ordered.length!==0;
  $('pagination').hidden=pages<=1;
  $('page-label').textContent=`共 ${pages} 页`;
  $('previous').disabled=state.page<=1;
  $('next').disabled=state.page>=pages;
  $('page-jump-input').max=String(pages);
  // Five consecutive page buttons, centered on the current page when possible.
  const firstPage=Math.max(1,Math.min(state.page-2,pages-4));
  const lastPage=Math.min(pages,firstPage+4);
  const pageButtons=[];
  for(let page=firstPage;page<=lastPage;page++){
    const button=el('button','page-number',page);
    button.type='button';
    button.setAttribute('aria-label',`第 ${page} 页`);
    if(page===state.page){
      button.classList.add('current');
      button.setAttribute('aria-current','page');
    } else {
      button.addEventListener('click',()=>goToPage(page));
    }
    pageButtons.push(button);
  }
  $('page-numbers').replaceChildren(...pageButtons);
  $('loading').hidden=true;
}
function detailMedia() {
  const item=state.current;
  mediaVisual(item,state.detailIndex,$('detail-visual'));
  if (item.material_kind==='human_ai_dance_video' || item.material_kind==='other_ai_video') {
    const id=item.id.split(':')[1];
    let embed=null;
    if (item.platform==='youtube' && /^[A-Za-z0-9_-]{11}$/.test(id)) embed=`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`;
    if (item.platform==='tiktok' && /^\d{10,25}$/.test(id)) embed=`https://www.tiktok.com/embed/v2/${id}`;
    if (item.platform==='instagram' && /^[A-Za-z0-9_-]{5,30}$/.test(id) && /\/reel\//.test(item.post_url)) embed=`https://www.instagram.com/reel/${id}/embed/`;
    if (embed && state.detailIndex===0 && postURL(item)) {
      const play=el('button','youtube-play','播放原帖视频');play.type='button';
      play.addEventListener('click',()=>{
        const frame=el('iframe','youtube-frame');
        frame.src=embed;frame.title=item.description||'原帖视频';
        frame.allow='accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; web-share';
        frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';
        $('detail-visual').replaceChildren(frame);
      });
      $('detail-visual').append(play);
    }
  }
  const visual=$('detail-vision'), analysis=item.media?.[state.detailIndex]?.visual_analysis;
  visual.hidden=!analysis;
  if (analysis) { const result=analysis.result; visual.textContent=`AI 单图建议 · ${analysis.model} · ${result.content_type} · 适宜性建议 ${result.appropriateness} · 视觉 ${result.visual_quality_score} / 创意 ${result.creative_novelty_score} / 市场相关 ${result.market_relevance_score} · ${result.reasoning_summary}。仅分析当前图片，不代表整帖审核。`; }
  const nav=$('detail-media-nav'); nav.replaceChildren();
  if ((item.media||[]).length<2) return;
  item.media.forEach((_,index) => { const button=el('button',index===state.detailIndex?'active':'',String(index+1));button.type='button';button.addEventListener('click',()=>{state.detailIndex=index;detailMedia();});nav.append(button); });
}
function openDetail(item) {
  state.current=item;state.detailIndex=0;detailMedia();
  $('detail-platform').textContent=(platformNames[item.platform]||'其他网站')+(item.record_stage==='candidate'?' · 候选素材':item.suitability==='review'?' · 信息待核实':' · 整帖已审核');
  $('detail-title').textContent=item.description||'候选素材';
  $('detail-meta').textContent=`${item.platform==='youtube'?'':'@'}${item.creator||'未知账号'} · 发布 ${date(item.published_at||item.published_date)} · 采集 ${captureDay(item)}${item.duration_seconds!=null?' · 时长 '+item.duration_seconds+' 秒':''}`;
  const chips=$('detail-tags');chips.replaceChildren();
  for (const [field,value] of ['audience_tags','theme_tags'].flatMap(field => tags(item,field).map(value=>[field,value]))) chips.append(el('span','chip',label(field,value)));
  $('detail-reason').textContent=item.recommendation_reason||'推荐理由待确认';
  $('detail-scores').textContent=`数据表现 ${score(item,'data')??'待评'} · 创意发现 ${score(item,'creative')??'待评'}`;
  $('detail-metrics').textContent=`点赞 ${number(item.metrics?.likes)} · 评论 ${number(item.metrics?.comments)} · 播放 ${number(item.metrics?.views)}`;
  const select=$('detail-status');select.replaceChildren();
  for (const [value,name] of Object.entries(statusNames)) select.add(new Option(name,value));
  select.value=status(item);
  $('detail-note').value=decision(item).note||'';
  $('detail-caption').textContent=item.caption||'原帖说明未取得';
  $('detail-history').replaceChildren(...(item.metric_snapshots||[]).map(snapshot=>el('div','',`${date(snapshot.captured_at)} · 赞 ${number(snapshot.likes)} · 评 ${number(snapshot.comments)} · 播 ${number(snapshot.views)}`)));
  const link=$('detail-link'), url=postURL(item);link.hidden=!url;if(url)link.href=url;
  $('detail').showModal();
}
async function load() {
  try {
    $('error').hidden=true;$('loading').hidden=false;
    const response=await fetch('./data/materials.json',{cache:'no-store'});
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data=await response.json();
    if (data.schema_version!==2 || !Array.isArray(data.materials)
        || !Array.isArray(data.taxonomy?.audience_tags) || !Array.isArray(data.taxonomy?.theme_tags)) throw new Error('素材数据格式无效');
    const seen=new Set(); data.materials=data.materials.filter(item=>{ if(!item.id||seen.has(item.id)) return false;seen.add(item.id);return true; });
    state.data=data;fillOptions();
    if (!state.cloud && !state.syncApi) {
      const configResponse=await fetch('./data/sync-config.json',{cache:'no-store'});
      if (configResponse.ok) {
        const config=await configResponse.json();
        const url=new URL(config.api_base);
        if (url.protocol!=='https:' || !/^a1-art-sync\.[a-z0-9-]+\.workers\.dev$/.test(url.hostname))
          throw new Error('云端同步地址无效');
        state.syncApi=url.origin;
        $('sync-login').hidden=false;
      }
    }
    if (state.syncApi) $('sync-login').hidden=false;
    if (state.cloud || state.syncApi && state.password) {
      try { await syncDecisions(false); }
      catch (error) { feedback(`云端连接失败：${error.message}。请检查密码后重试。`,true); }
    }
    $('snapshot-time').textContent=`快照 ${date(data.generated_at)}`;
    render();
  } catch (error) { $('loading').hidden=true;$('error').hidden=false;$('error-message').textContent=`请检查网络并重试：${error.message}`; }
}
async function syncDecisions(quiet=true) {
  if (!state.cloud && !state.syncApi) return;
  const response=await apiFetch('/api/material-decisions',{cache:'no-store'});
  if (!response.ok) throw new Error(`人工状态 API：HTTP ${response.status}`);
  const payload=await response.json();
  if (!payload.decisions || !payload.counts) throw new Error('人工状态响应无效');
  state.local=Object.fromEntries(Object.entries(payload.decisions).map(([id,row])=>[id,{
    status:row.status,audienceTag:row.audience_tag,themeTag:row.theme_tag,
    imageDescription:row.image_description,titleMedia:row.title_media,note:row.note,
    updatedAt:row.updated_at}]));
  state.counts=payload.counts;
  state.cloud=true;
  if (state.syncApi) $('sync-login').hidden=true;
  if (quiet && state.data && !document.querySelector('.image-description:focus, .tag-select:focus, #detail-note:focus')) render();
}
$('export-local').addEventListener('click',()=>{
  try { state.legacy=JSON.parse(localStorage.getItem(storageKey)||'{}')||{}; } catch { state.legacy={}; }
  const content=JSON.stringify({schema:'a1-local-decisions-v1',decisions:state.legacy,
    exported_at:new Date().toISOString()},null,2);
  const url=URL.createObjectURL(new Blob([content],{type:'application/json'}));
  const link=el('a');link.href=url;link.download='a1-local-decisions.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  feedback(`已导出本机 ${Object.keys(state.legacy).length} 条旧操作；请在每台用过的设备上分别导出。`);
});
$('import-local').addEventListener('change',async event=>{
  const file=event.target.files?.[0]; if (!file) return;
  try {
    if (!state.cloud) throw new Error('请在已登录的云端工作区导入');
    const data=JSON.parse(await file.text());
    if (data.schema!=='a1-local-decisions-v1' || !data.decisions || Array.isArray(data.decisions)) throw new Error('导出文件格式不匹配');
    const response=await apiFetch('/api/material-decisions/import',{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(data.decisions)});
    const payload=await response.json();
    if (!response.ok || !payload.ok) throw new Error(payload.error||`HTTP ${response.status}`);
    await syncDecisions(false); render();
    const result=payload.result;
    if (result.conflicts.length || result.invalid.length || result.unknown.length) {
      const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));
      const link=el('a');link.href=url;link.download='a1-migration-result.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    }
    feedback(`迁移：新增 ${result.inserted.length}，已有 ${result.existing.length}，冲突 ${result.conflicts.length}，未知 ${result.unknown.length}，无效 ${result.invalid.length}。${result.conflicts.length?'冲突保留在服务器记录，未覆盖。':''}`,
      Boolean(result.conflicts.length||result.invalid.length));
  } catch (error) { feedback(`迁移失败：${error.message}`,true); }
  event.target.value='';
});
$('sync-connect').addEventListener('click',async()=>{
  const password=$('sync-password').value;
  if (!password) { feedback('请填写工作区密码',true);return; }
  state.password=password;
  try {
    await syncDecisions(false);
    try {sessionStorage.setItem('a1-sync-password',password);} catch { /* In-memory login remains usable. */ }
    $('sync-password').value=''; render();
    const pending=state.pendingSave;
    state.pendingSave=null;
    if (pending) {
      await save(pending.item,pending.patch,pending.options);
    } else {
      feedback(Object.keys(state.legacy).length
        ? `已连接云端；本机有 ${Object.keys(state.legacy).length} 条旧操作可导出迁移。`
        : '已连接云端人工状态');
    }
  } catch(error) { state.password='';feedback(`云端登录失败：${error.message}`,true); }
});
setInterval(()=>{if(state.cloud && !document.hidden)syncDecisions().catch(error=>feedback(`同步暂时失败：${error.message}`,true));},60000);
addEventListener('focus',()=>{if(state.cloud)syncDecisions().catch(error=>feedback(`同步暂时失败：${error.message}`,true));});
$('filters').addEventListener('submit',event=>event.preventDefault());
$('filters').addEventListener('input',event=>{
  if (event.target instanceof HTMLInputElement) { state.page=1;render(); }
});
$('filters').addEventListener('change',event=>{
  if (!(event.target instanceof HTMLInputElement && event.target.type==='search')) {
    state.page=1;render();
  }
});
$('filters').addEventListener('reset',()=>setTimeout(()=>{state.page=1;render();},0));
$('retry').addEventListener('click',load);
function goToPage(page){
  if(!Number.isInteger(page) || page<1 || page>state.pages || page===state.page) return;
  state.page=page;
  render();
  $('cards').scrollIntoView({behavior:'smooth',block:'start'});
}
$('previous').addEventListener('click',()=>goToPage(state.page-1));
$('next').addEventListener('click',()=>goToPage(state.page+1));
$('page-jump').addEventListener('submit',event=>{
  event.preventDefault();
  const input=$('page-jump-input');
  const value=input.value.trim();
  const page=Number(value);
  if(!value || !Number.isInteger(page) || page<1 || page>state.pages){
    feedback(`请输入 1 至 ${state.pages} 的有效页码。`,true);
    input.focus();
    return;
  }
  goToPage(page);
  input.value='';
});
$('close-detail').addEventListener('click',()=>$('detail').close());
$('detail').addEventListener('click',event=>{if(event.target===$('detail')) $('detail').close();});
$('detail-status').addEventListener('change',event=>{if(state.current) save(state.current,{status:event.target.value});});
$('detail-note').addEventListener('change',event=>{if(state.current) save(state.current,{note:event.target.value});});
addEventListener('hashchange',()=>{state.page=1;render();});
load();
