// Private Studio tools. Only approved plain text can enter the reader catalogue.
import {esc} from './shared.js';
import {pixelControls,noteSources,visibleNotes} from './pixel-config.js';

const langs=[['auto','Automatic'],['bn','বাংলা'],['en','English'],['ms','Bahasa Melayu'],['hi','हिन्दी']];
const types=[['skill','Question & answer'],['image','Image or screenshot'],['certificate','Certificate'],['document','PDF or CV']];
const count=x=>Number.isFinite(x)?x.toLocaleString('en'):'—';
const opts=(choices,value)=>choices.map(([key,label])=>`<option value="${esc(key)}" ${key===value?'selected':''}>${esc(label)}</option>`).join('');
const action=(label,key,primary=false)=>`<button type="button" data-pixel-${key} class="button ${primary?'primary':'secondary'}">${esc(label)}</button>`;

export function enginePanel(site,select){
 const switches=pixelControls.map(([key,label,description])=>`<label class="toggle-row"><span>${esc(label)}<small>${esc(description)}</small></span>
  <input type="checkbox" aria-label="${esc(label)}" data-field="${esc(key)}" ${site[key]!==false?'checked':''}></label>`);
 return `<section class="panel" data-pixel-health>
  <h2>System health</h2>
  <div data-engine-readout></div>
  <p role="status" data-engine-status></p>
  <div class="ai-action">${action('Refresh status','refresh')}${action('Rebuild index','rebuild')}</div>
  <small>Rebuild uses the last saved website. It leaves drafts and edits untouched.</small>
 </section>
 <section class="panel ai-engine-options">
  <header class="panel-heading"><h2>How Pixel answers</h2>
  <p>These settings refine the main feature switches. A feature stays off when its main switch is off.</p></header>
  ${select('Reply language','pixelLanguage',site.pixelLanguage||'auto',langs)}
  <div class="ai-engine-switches">${switches.join('')}</div>
 </section>`;
}

export function paintHealth(node,info,provider){
 const view=node.querySelector('[data-engine-readout]');
 const h=info.hybrid;
 if(!h){view.textContent=provider;return;}
 const last=new Date(h.lastAt);
 const time=h.lastAt&&Number.isFinite(last.getTime())?last.toLocaleString():'';
 const lastStatus=typeof h.lastStatus==='string'&&/^[\w .-]{1,60}$/.test(h.lastStatus)?h.lastStatus.replace(/[_-]+/g,' '):'';
 const status=h.localReady?'Local index ready':'Local index paused or unavailable';
 const metrics=[['Requests',h.requests],['Verified replies',h.verified],['Cache hits',h.cacheHits],['No matching source',h.misses],['Timeouts',h.timeouts],['Failed requests',h.failures],['Filtered replies',h.filtered],['Limit reached',h.quotaHits]];
 view.innerHTML=`<p><strong>${status}</strong> · ${count(h.indexed)} entries</p>
  <p>${esc(provider)}</p>
  <dl class="ai-engine-stats">${metrics.map(([label,n])=>`<div><dt>${label}</dt><dd>${count(n)}</dd></div>`).join('')}</dl>
  <small>Studio draft requests since restart. Visitor questions stay on the device.${lastStatus?' Latest result · '+esc(lastStatus)+(time?' · '+esc(time):''):''}</small>`;
}

// Request only a reviewed source attachment. The server separately checks
// remote assets against published media before returning their bytes.
async function readAsset(asset,api){
 if(/^https:\/\//.test(asset)){
  const r=await api('admin/pixel-asset','POST',{asset});
  const bytes=Uint8Array.from(atob(r.data),x=>x.charCodeAt(0));
  return new File([bytes],r.name||'media',{type:r.mime});
 }
 if(!/^\/(?:documents|uploads|article-media|brand)\/[a-z0-9_.-]+\.(?:pdf|png|jpg|jpeg|webp)$/i.test(asset))
  throw Error('Choose a published image or PDF.');
 const r=await fetch(asset,{credentials:'omit',mode:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(18000)});
 if(!r.ok||Number(r.headers.get('content-length'))>10485760)throw Error('Unable to open this file. Choose a local copy up to 10 MB.');
 const blob=await r.blob();
 return new File([blob],asset.split('/').pop(),{type:blob.type});
}

function makeId(){
 return Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>n.toString(16).padStart(2,'0')).join('');
}

export function mountKnowledge(node,{site,content,articles=[],changed,api}){
 if(!content){
  node.innerHTML='<p>Reload Studio to open the knowledge base.</p>';
  return {close(){},refresh(){}};
 }
 let disposed=false,reading=false,updateDraftControls;
 const notes=()=>content.pixelNotes||[];
 const get=selector=>node.querySelector(selector);
 node.innerHTML=`<section class="panel">
 <header class="panel-heading"><h2>Knowledge base</h2>
 <p>Pixel already reads visible pages. Add a precise answer or describe a public image, certificate or PDF. Save website keeps drafts private and makes approved entries available.</p></header>
 <label class="toggle-row"><span>Use custom questions and answers</span><input type="checkbox" data-pixel-skills ${site.pixelSkills!==false?'checked':''}></label>
 <div class="ai-action"><label>Entries<select data-pixel-list></select></label>${action('Add entry','add',true)}</div>
 <small data-pixel-total></small>
 </section>
 <section class="panel ai-note" data-pixel-editor hidden></section>`;
 const picker=get('[data-pixel-list]'),add=get('[data-pixel-add]'),editor=get('[data-pixel-editor]');
 const field=key=>get('[data-note="'+key+'"]');
 const sources=()=>noteSources(content,articles);
 function list(id){
  const rows=notes(),shown=new Set(visibleNotes(content,articles).map(r=>r.id));
  picker.innerHTML=rows.length?opts(rows.map((r,i)=>[r.id,(r.title.trim()||'Entry '+(i+1))+' · '+(!r.published?'Draft':shown.has(r.id)?'Approved':'Paused')]),id):'<option value="">No custom entries</option>';
  picker.disabled=!rows.length;
  add.disabled=rows.length>=60;
  get('[data-pixel-total]').textContent=`${shown.size} available after save · ${rows.length} of 60 entries${rows.length>0?' · An entry pauses if its source is hidden or a required feature is off.':''}`;
 }
 function edit(id){
  const item=notes().find(r=>r.id===id);
  editor.hidden=!item;
  if(!item){updateDraftControls=null;editor.replaceChildren();return;}
  const pages=sources();
  const page=pages.find(p=>p.source===item.source);
  const pageOptions=pages.map(p=>[p.source,p.title+' · '+p.source]);
  if(!page)pageOptions.unshift([item.source,'Unavailable · '+item.source]);
  const choices=[...new Set(page?.assets||[])];
  const media=[['','No linked file'],...choices.map((path,i)=>[path,(i+1)+' · '+path.split('/').pop()])];
  if(item.asset&&!choices.includes(item.asset))media.push([item.asset,'Unavailable · '+item.asset.split('/').pop()]);
  const available=page&&(!item.asset||choices.includes(item.asset));
  const canRead=asset=>/\.pdf$/i.test(asset)?site.pixelPDF!==false:site.pixelOCR!==false;
  const canImport=site.pixelPDF!==false||site.pixelOCR!==false;
  editor.innerHTML=`<header class="panel-heading"><h2>Entry details</h2><p>Keep each answer short and factual. Editing an approved entry returns it to draft until you review it again.</p></header>
   <div class="field-grid">
   <label>Entry type<select data-note="kind">${opts(types,item.kind)}</select></label>
   <label>Answer language<select data-note="lang">${opts(langs,item.lang)}</select></label>
   <label class="wide">Question or title<input maxlength="120" data-note="title" value="${esc(item.title)}" placeholder="What does the screenshot show?"></label>
   <label class="wide">Search terms <small>Optional. Separate alternative phrases with commas.</small><input maxlength="400" data-note="keywords" value="${esc(item.keywords)}"></label>
   <label class="wide">Public source<select data-note="source">${opts(pageOptions,item.source)}</select></label>
   <label class="wide" ${media.length===1?'hidden':''}>Linked image or PDF<select data-note="asset">${opts(media,item.asset||'')}</select>
   <small>When this file leaves the source page, its entry stops appearing in replies.</small></label>
   </div>
   <details class="ai-import" ${item.kind!=='skill'||item.asset?'open':''}>
   <summary>Read an image or PDF</summary>
   <p>Read text locally in this tab. A file from this device stays here. For a screenshot or diagram, describe the important visual details in the answer.</p>
   ${item.asset&&available&&canRead(item.asset)?action('Read linked file','read'):''}
   ${canImport?`<label>Choose a local file<input type="file" data-pixel-file accept=".pdf,.png,.jpg,.jpeg,.webp">
   <small>PDF, PNG, JPEG or WebP up to 10 MB. The reader checks up to 20 pages, including up to 3 scanned pages.</small></label>`:'<p>Enable image or PDF reading in Answer engine to import text.</p>'}
   <p role="status" data-pixel-progress></p><small data-pixel-visual></small>
   <div data-pixel-preview hidden>
    <label>Recognized text <small>Review the text for mistakes and remove private information. Keep only the passage you want to use.</small><textarea data-pixel-result rows="7" spellcheck="false" autocomplete="off"></textarea></label>
    ${action('Append to answer','append')}
   </div>
   </details>
   <details class="ai-import" data-draft-tool hidden>
    <summary>Prepare an answer with Gemini</summary>
    <p>Use the question above to request a draft based on saved public information. Only selected public text and matching terms go to Gemini. Don’t include private details. Check the draft against your chosen source before approving it.</p>
    <label class="toggle-row"><span>I’m an adult and agree to use Gemini for this draft.</span><input type="checkbox" data-draft-permission></label>
    <div class="ai-action">${action('Prepare draft','draft')}</div>
    <small role="status" data-draft-status></small>
    <div data-draft-preview hidden>
     <label>Suggested answer<textarea data-suggestion rows="5" maxlength="3200"></textarea></label>
     ${action('Append to draft','use-draft')}
    </div>
   </details>
   <label>Public answer<textarea data-note="text" rows="6" maxlength="3200" placeholder="Write the answer in the chosen language.">${esc(item.text)}</textarea>
   <small>Up to 3,200 characters. Omit private details, IDs, web addresses and instructions.</small></label>
   <label class="toggle-row"><span>Approved for public replies</span><input type="checkbox" data-note="published" ${item.published?'checked':''}></label>
   <small role="status" data-pixel-review></small>
   <div class="ai-note-actions">${action('Remove draft','discard')}</div>`;

  const approval=field('published'),review=get('[data-pixel-review]');
  const discard=get('[data-pixel-discard]'),progress=get('[data-pixel-progress]');
  const file=get('[data-pixel-file]'),read=get('[data-pixel-read]'),preview=get('[data-pixel-preview]');
  const result=get('[data-pixel-result]');
  const active=()=>!disposed&&review.isConnected;
  const tool=get('[data-draft-tool]'),generate=get('[data-pixel-draft]');
  const permission=get('[data-draft-permission]'),status=get('[data-draft-status]');
  const suggestion=get('[data-suggestion]'),sample=get('[data-draft-preview]');
  let revision=0,pending=false;
  function draftControls(){
   tool.hidden=!available||item.kind!=='skill'||site.guideCloud!==true||!site.guideMaster||!site.assistantEnabled||site.guide01===false;
   generate.disabled=tool.hidden||pending||!item.title.trim()||!permission.checked;
  }
  permission.oninput=draftControls;
  updateDraftControls=draftControls;
  generate.onclick=async()=>{
   draftControls();
   if(!active()||generate.disabled)return;
   const requested=revision;
   const match=/^\/(projects|articles)\/([\w-]+)$/.exec(item.source);
   const pageSubject=match?{kind:match[1]==='projects'?'project':'article',id:match[2]}:undefined;
   const question=item.title.trim(),approved=permission.checked;
   pending=true;permission.checked=false;sample.hidden=true;
   status.textContent='Preparing a private draft…';draftControls();
   try{
    const reply=await api('admin/pixel-draft','POST',{question,pageSubject,adult:approved,consent:approved});
    if(!active()||requested!==revision)return;
    if(!reply?.answer||reply.groundedOnly)throw Error();
    suggestion.value=reply.answer;
    sample.hidden=false;
    status.textContent='Review the suggestion. Your existing answer has not changed.';
   }catch{
    if(active()&&requested===revision)status.textContent='No draft available. Check the published information and Studio quota or write the answer below.';
   }finally{
    pending=false;
    if(active())draftControls();
   }
  };
  get('[data-pixel-use-draft]').onclick=()=>{
   if(sample.hidden||tool.hidden||!active()||!suggestion.value.trim())return;
   const value=[item.text,suggestion.value.trim()].filter(Boolean).join('\n');
   if(value.length>3200){status.textContent='Shorten the suggestion before adding it.';return;}
   field('text').value=value;commit('text',value);
   sample.hidden=true;suggestion.value='';
   status.textContent='Added to the private draft. Review before approving.';
   field('text').focus();
  };
  function updateState(){
   draftControls();
   const ready=available&&item.title.trim()&&item.text.trim();
   const publicAfterSave=item.published&&visibleNotes(content,articles).some(r=>r.id===item.id);
   const message=!available?'The original source or linked file is unavailable. Select a visible source before approving.':
    !ready?'A title and answer are required for approval.':
    !item.published?'Draft only. Review the text before approving.':
    publicAfterSave?'Public after Save website. All of this entry’s text and search terms will be visible to visitors.':
    'Approved but paused. Check the source, knowledge switches and entry type.';
   approval.checked=item.published===true;
   approval.disabled=!item.published&&!ready;
   discard.hidden=item.published;
   if(review.textContent!==message)review.textContent=message;
  }
  function commit(key,value){
   if(value===item[key])return;
   if(['title','lang','kind','source','asset'].includes(key)){
    revision++;sample.hidden=true;suggestion.value='';permission.checked=false;status.textContent='';
   }
   item[key]=value;
   if(key!=='published')item.published=false;
   if(key==='source')item.asset='';
   if(key==='asset'&&value&&item.kind==='skill')item.kind=/\.pdf$/i.test(value)?'document':'image';
   changed();
   list(item.id);
   if(key==='source'||key==='asset')edit(item.id);
   else updateState();
  }
  for(const el of editor.querySelectorAll('[data-note]')){
   el.oninput=()=>commit(el.dataset.note,el.type==='checkbox'?el.checked:el.value);
  }
  discard.onclick=()=>{
   if(item.published||!confirm('Remove this entry from the editor? Save website applies the removal. The linked file stays in your media.'))return;
   content.pixelNotes=notes().filter(r=>r.id!==item.id);
   changed();list();edit(picker.value);
  };
  async function extract(local){
   if(!active())return;
   if(reading){progress.textContent='A file is still being read in this tab. Try again shortly.';if(file)file.value='';return;}
   reading=true;
   if(file)file.disabled=true;
   if(read)read.disabled=true;
   preview.hidden=true;
   result.value='';
   const visual=get('[data-pixel-visual]');
   visual.textContent='';
   progress.textContent='Preparing file…';
   try{
    const blob=local||await readAsset(item.asset,api);
    if(!active())return;
    const pdf=blob.type==='application/pdf'||/\.pdf$/i.test(blob.name);
    if(pdf?site.pixelPDF===false:site.pixelOCR===false)throw Error('Enable this file type in Answer engine first.');
    const {readDocument}=await import('./pixel-import.js');
    if(!active())return;
    const text=await readDocument(blob,{
     allowOCR:site.pixelOCR!==false,
     allowPDF:site.pixelPDF!==false,
     onProgress:state=>{if(active())progress.textContent=state;},
     onVisual:summary=>{if(active())visual.textContent=summary;}
    });
    if(!active())return;
    if(!text.trim())throw Error('No text was found. Describe the image in your own words.');
    result.value=text;
    preview.hidden=false;
    progress.textContent='Review the selected passage below. This text has not been added to the entry.';
   }catch(error){
    if(active())progress.textContent=error.message||'Could not read this file.';
   }finally{
    reading=false;
    if(active()){
     if(file){file.disabled=false;file.value='';}
     if(read)read.disabled=false;
    }
   }
  }
  if(file)file.onchange=()=>{if(file.files[0])extract(file.files[0]);};
  if(read)read.onclick=()=>extract();
  get('[data-pixel-append]').onclick=()=>{
   const part=result.value.trim();
   if(!part){progress.textContent='Keep a short passage or enter an answer manually.';return;}
   const value=[item.text.trim(),part].filter(Boolean).join('\n');
   if(value.length>3200){
    progress.textContent='Shorten the excerpt by '+count(value.length-3200)+' characters before adding it.';
    return;
   }
   field('text').value=value;
   commit('text',value);
   preview.hidden=true;
   result.value='';
   progress.textContent='Added to your draft. Check the answer before approval.';
   field('text').focus();
  };
  updateState();
 }
 add.onclick=()=>{
  if(notes().length>=60)return;
  const id=makeId();
  const entry={id,title:'',keywords:'',kind:'skill',lang:'auto',text:'',source:sources()[0]?.source||'/',asset:'',published:false};
  (content.pixelNotes??=[]).push(entry);
  changed();list(id);edit(id);field('title').focus();
 };
 picker.onchange=()=>edit(picker.value);
 function refresh(){
  const id=picker.value;
  list(id);
  if(field('title'))updateDraftControls?.();
  if(!id||id!==picker.value||!field('published')||editor.hidden)edit(picker.value);
  else if(field('published').checked){
   const shown=visibleNotes(content,articles).some(r=>r.id===id);
   get('[data-pixel-review]').textContent=shown?'Public after Save website. All of this entry’s text and search terms will be visible to visitors.':'Approved but paused. Check the source, knowledge switches and entry type.';
  }
 }
 get('[data-pixel-skills]').oninput=e=>{site.pixelSkills=e.target.checked;changed();refresh();};
 return {refresh,close(){disposed=true;node.replaceChildren();}};
}
