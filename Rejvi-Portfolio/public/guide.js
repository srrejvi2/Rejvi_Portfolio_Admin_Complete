import {available, editions} from './catalog.js';
import {plan} from './evidence.js';
import {localReply, cloudReply, localAvailable} from './intelligence.js';

// Tab memory only. A full reload, cleared chat or loss of the page releases it.
const conversations = new WeakMap();
const language = {en:'en-US',bn:'bn-BD',ms:'ms-MY',hi:'hi-IN'};
const icons = {
 close:'M5 5l14 14M5 19 19 5', expand:'M9 4H4v5m11-5h5v5m0 6v5h-5m-6 0H4v-5',
 shrink:'M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4',
 clear:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
 arrow:'M5 12h14m-6-6 6 6-6 6', back:'M19 12H5m6-6-6 6 6 6',
 send:'M12 20V4m-7 7 7-7 7 7', stop:'M6 6h12v12H6z',
 mic:'M9 5a3 3 0 1 1 6 0v6a3 3 0 1 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-4 0h8',
 down:'M6 9l6 6 6-6', volume:'M4 9h4l5-5v16l-5-5H4zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
 project:'M3 8l9-5 9 5-9 5zM3 8v9l9 5 9-5V8m-9 5v9',
 person:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0zM4 20a8 6 0 0 1 16 0',
 compare:'M4 7h16l-4-4m4 14H4l4 4', book:'M4 4h6l2 2 2-2h6v15h-6l-2 2-2-2H4zM12 6v15',
 code:'M7 6l-5 6 5 6m10-12 5 6-5 6m-4-14-2 16',
 device:'M6 2h12v20H6zM11 18h2', email:'M3 5h18v14H3zM3 5l9 8 9-8',
 share:'M12 15V3m-5 5 5-5 5 5M5 12v9h14v-9',
 copy:'M9 9h11v12H9zM5 15H4V3h11v2',
 pdf:'M6 3h8l5 5v13H6zM14 3v6h5M9 13h6m-6 4h4',
 check:'M4 11l5 5L20 5', help:'M3 6h18M3 12h12M3 18h9'
};
const icon = name => `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
const control = (name,label) => `<button type="button" data-rg="${name}" title="${label}" aria-label="${label}">${icon(name)}</button>`;
function add(parent,tag,cls,text){
 const node=document.createElement(tag);
 if(cls) node.className=cls;
 if(text!=null) node.textContent=text;
 parent.append(node);
 return node;
}
const toggle=(site,n)=>site.guideMaster===true&&site['guide'+String(n).padStart(2,'0')]===true;
const questionLimit=2500;
const isPublished=p=>p.published===true&&p.visible!==false;
const visiblePage=(c,id)=>c.pages.some(p=>p.id===id&&p.visible);
const welcomePrompts=[
 [12,'person','Give me a short candidate summary'],
 [9,'compare','Compare Share & Drop and Bluetooth Mesh'],
 [14,'book','What research is Rejvi working on?'],
 [23,'device','Open the 3D demo for Share & Drop'],
 [20,'project','Give me a portfolio tour'],
 [5,'project','Recommend projects for Android development'],
 [6,'code','Explain the architecture of Share & Drop'],
 [11,'code','Match a job requiring Android, QR codes and Supabase'],
 [13,'project','Which projects demonstrate JavaScript skills?'],
 [15,'book','Summarize Rejvi’s academic profile'],
 [16,'code','Interview Rejvi about offline messaging'],
 [17,'book','Find the academic CV'],
 [18,'person','How could we collaborate on networking?'],
 [19,'email','Draft a message about a collaboration'],
 [22,'code','What do his GitHub repositories show?'],
 [24,'book','Summarize the latest article'],
 [25,'project','Find work related to networking'],
 [26,'book','Prepare a PDF profile summary'],
 [7,'project','Open the work page'],
 [4,'person','How can I contact Rejvi?']
];

// Only the planner can propose actions. Model output is always untrusted, plain text.
function resolve(raw,c,articles){
 if(typeof raw!=='string'||!raw.startsWith('/')||raw.length>2000||/[\x00-\x20\\]/.test(raw))return null;
 let u;
 try{u=new URL(raw,location.origin);}catch{return null;}
 if(u.username||u.password||u.origin!==location.origin)return null;
 const path=u.pathname;
 if(!/^(?:\/|\/[\w-]+|\/(?:articles|projects)\/[\w-]+)$/.test(path)||/^\/(?:admin|api|uploads|documents)(\/|$)/i.test(path))return null;
 if(u.search&&!/^\?type=(academic|ats|professional|resume)$/.test(u.search))return null;
 if(u.hash&&!/^#[\w-]{1,100}$/.test(u.hash))return null;
 const exists=c.pages.some(p=>p.visible&&path==='/'+p.slug)
  || (Object.hasOwn(editions,path.slice(1))&&available(c,path.slice(1)))
  || (visiblePage(c,'work')&&c.projects.some(p=>isPublished(p)&&path==='/projects/'+p.id))
  || (visiblePage(c,'articles')&&articles.some(a=>a.status!=='draft'&&a.published!==false&&path==='/articles/'+a.slug));
 return exists?{url:path+u.search+u.hash}:null;
}
function saveBlob(data,name){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(data);a.download=name;
 document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}

// Draw with the browser's own shaping engine so Bengali and other scripts keep
// their ligatures. A single reusable canvas keeps document generation on-device.
async function exportPDF(record,brand){
 if(document.fonts)await document.fonts.ready;
 const canvas=document.createElement('canvas');
 canvas.width=1240;canvas.height=1754;
 const ctx=canvas.getContext('2d',{alpha:false});
 if(!ctx)throw Error('Document preview unavailable.');
 const pages=[];
 const line=y=>{ctx.fillStyle='#cdd3dd';ctx.fillRect(86,y,1068,2);};
 const font='"Noto Sans Bengali","DM Sans",Arial,sans-serif';
 let y=0;
 function start(){
   ctx.fillStyle='#ffffff';ctx.fillRect(0,0,1240,1754);
   ctx.fillStyle='#134797';ctx.font='600 22px '+font;ctx.fillText('SR   /   PORTFOLIO GUIDE',86,90);
   ctx.fillStyle='#172130';ctx.textAlign='right';ctx.fillText(new Date().toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}),1154,90);
   ctx.textAlign='left';line(124);line(1622);ctx.fillStyle='#536071';ctx.font='22px '+font;
   ctx.fillText('srrejvi.com    /    '+brand,86,1676,940);
   ctx.textAlign='right';ctx.fillText(String(pages.length+1).padStart(2,'0'),1154,1676);ctx.textAlign='left';
   y=218;
 }
 async function finish(){
   if(pages.length>=12)throw Error('Answer too long for a document.');
   const page=await new Promise(done=>canvas.toBlob(done,'image/jpeg',.93));
   if(!page)throw Error('PDF image unavailable.');
   pages.push(new Uint8Array(await page.arrayBuffer()));
 }
 async function block(value,face,color,step){
   const set=()=>{ctx.fillStyle=color;ctx.font=face;};set();
   async function draw(text){
     if(y>1575){await finish();start();set();}
     if(text)ctx.fillText(text,86,y,1065);
     y+=text?step:step*.55;
   }
   for(const paragraph of String(value||'').split('\n')){
     let line='';
     for(const token of paragraph.trim().split(/\s+/)){
       const combined=[line,token].filter(Boolean).join(' ');
       if(ctx.measureText(combined).width<=1065){line=combined;continue;}
       if(line)await draw(line);
       line='';
       for(const ch of token){
         if(ctx.measureText(line+ch).width>1065){await draw(line);line='';}
         line+=ch;
       }
     }
     await draw(line);
   }
 }
 start();
 await block(record.title||'Portfolio summary','500 52px "Noto Sans Bengali",Newsreader,Georgia,serif','#172130',69);
 y+=14;
 await block(record.answer,'29px '+font,'#263141',46);
 if(record.links.length){
   y+=34;
   await block('Sources','600 26px '+font,'#134797',47);
   for(const link of record.links.slice(0,8))await block(link.title+'   '+new URL(link.url,location.origin).href,'23px '+font,'#47536a',35);
 }
 y+=30;
 await block(record.ai?'AI-assisted summary. Check details against the published portfolio.':'Based on the published portfolio.','22px '+font,'#536071',34);
 await finish();canvas.width=canvas.height=0;
 // PDF 1.4 with one JPEG XObject per A4 page. Byte offsets use encoded lengths.
 const pieces=[],offsets=[0];
 let size=0;
 function put(value){const b=typeof value==='string'?new TextEncoder().encode(value):value;pieces.push(b);size+=b.length;}
 function object(number,value){offsets[number]=size;put(number+' 0 obj\n'+value+'\nendobj\n');}
 put('%PDF-1.4\n');put(Uint8Array.of(37,226,227,207,211,10));
 object(1,'<< /Type /Catalog /Pages 2 0 R >>');
 object(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
 for(const [i,page] of pages.entries()){
   const n=3+i*3;
   object(n,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im '+(n+1)+' 0 R >> >> /Contents '+(n+2)+' 0 R >>');
   offsets[n+1]=size;
   put((n+1)+' 0 obj\n<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+page.length+' >>\nstream\n');
   put(page);put('\nendstream\nendobj\n');
   const stream='q\n595 0 0 842 0 0 cm\n/Im Do\nQ\n';
   object(n+2,'<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
 }
 const pos=size;
 put('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 for(const off of offsets.slice(1))put(String(off).padStart(10,'0')+' 00000 n \n');
 put('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+pos+'\n%%EOF\n');
 return new Blob(pieces,{type:'application/pdf'});
}

export function mountGuide(dialog,initial,initialArticles,{preview,signal}){
 let content=initial,articles=initialArticles;
 const enabled=n=>toggle(content.site,n);
 const session=enabled(3)&&!preview ? conversations.get(initial)||{history:[]} : {history:[]};
 const {history}=session;
 if(enabled(3)&&!preview)conversations.set(initial,session);
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 const synth=window.speechSynthesis;
 let engine='guide',state='checking',current=null,recorder=null,reader=null,noticeTimer;
 const live=()=>!signal.aborted&&dialog.isConnected&&dialog.open;
 const canSpeak=()=>enabled(8)&&synth&&window.SpeechSynthesisUtterance;
 const canLocal=()=>enabled(1)&&content.site.guideLocal===true&&!preview;
 const canCloud=()=>enabled(1)&&content.site.guideCloud===true&&!preview;
 const modeLabel={guide:'Portfolio guide',local:'On-device AI',cloud:'Cloud AI'};
 const modeHint={
   guide:'Answers use published work. Questions stay in this tab.',
   local:'Model runs on this device. Verify answers with the source links.',
   cloud:'Cloudflare processes your question and portfolio excerpts. Avoid personal details.'
 };
 dialog.classList.add('rg-guide');
 dialog.innerHTML=`
 <div class="rg-head">
   <img class="rg-brand" src="/brand/SR_Rejvi_logo.png" alt="">
   <h2 id="tool-title">Portfolio guide</h2>
   <div class="rg-window">${control('clear','Clear conversation')}${control('expand','Full screen')}${control('close','Close')}</div>
 </div>
 <div class="rg-stage">
   <div class="rg-scroll" tabindex="0">
     <section class="rg-welcome">
       <p class="rg-caption">Personal portfolio assistant</p>
       <h3>What would you <em>like to explore?</em></h3>
       <div class="rg-starters"></div>
       <button type="button" class="rg-more" hidden>Browse more questions ${icon('arrow')}</button>
     </section>
     <div class="rg-log" role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions"></div>
     <div class="rg-suggest"></div>
   </div>
   <section class="rg-sheet" hidden>
     <button type="button" class="rg-back">${icon('back')} Back to chat</button>
     <h3 tabindex="-1"></h3><div class="rg-body"></div>
   </section>
 </div>
 <form class="rg-composer" method="dialog">
   <div class="rg-feedback" role="status" hidden></div>
   <div class="rg-editor">
     <textarea aria-label="Question" rows="2" maxlength="${questionLimit}" autocomplete="off" spellcheck="false" autocapitalize="sentences" placeholder="Ask about Rejvi’s skills, projects or research…" required></textarea>
     <div class="rg-bar">
       <button type="button" class="rg-engine"></button>
       ${control('help','More questions')}${control('mic','Voice input')}
       <button type="submit" class="rg-submit" aria-label="Send question" title="Send question">${icon('send')}</button>
     </div>
   </div>
   <p class="rg-note"></p>
 </form>`;
 const $=s=>dialog.querySelector(s),btn=name=>$('[data-rg="'+name+'"]');
 const scroll=$('.rg-scroll'),log=$('.rg-log'),welcome=$('.rg-welcome'),suggest=$('.rg-suggest');
 const form=$('form'),field=$('textarea'),send=$('.rg-submit'),mode=$('.rg-engine');
 const feedback=$('.rg-feedback'),sheet=$('.rg-sheet'),body=$('.rg-body'),note=$('.rg-note');
 const toEnd=()=>{scroll.scrollTop=scroll.scrollHeight;};
 function message(text,persist=false){
   clearTimeout(noticeTimer);feedback.textContent=text;feedback.hidden=!text;
   if(text&&!persist)noticeTimer=setTimeout(()=>{feedback.hidden=true;},4900);
 }
 function setBusy(active){
   field.required=!active;
   send.title=active?'Stop response':'Send question';
   send.setAttribute('aria-label',send.title);
   send.innerHTML=icon(active?'stop':'send');send.classList.toggle('rg-stop',active);
   mode.disabled=active;btn('help').disabled=active;btn('mic').disabled=active;
   btn('clear').disabled=!active&&!log.childElementCount&&!field.value;
 }
 function chooseEngine(value){
   engine=value;
   const selectable=canCloud()||canLocal();
   mode.hidden=!selectable;
   mode.innerHTML=engine==='guide'?'Use AI '+icon('down'):modeLabel[engine]+' '+icon('down');
   mode.title='Choose answer mode';
   note.textContent=preview?'Studio preview uses the published-style guide only.':modeHint[engine];
   $('#tool-title').textContent=enabled(1)?'Rejvi AI':'Portfolio guide';
 }
 function stopVoice(){
   if(recorder){const previous=recorder;recorder=null;previous.abort();}
   if(reader){const previous=reader;reader=null;previous();synth.cancel();}
   dialog.classList.remove('rg-voice');
 }
 function back(){
   stopVoice();sheet.hidden=true;scroll.hidden=false;form.hidden=false;body.replaceChildren();
   if(!matchMedia('(pointer: coarse)').matches)field.focus({preventScroll:true});
   else mode.hidden?btn('help').focus():mode.focus();
 }
 function showSheet(title){
   stopVoice();message('');
   scroll.hidden=true;form.hidden=true;
   body.replaceChildren();sheet.hidden=false;
   const h=sheet.querySelector('h3');h.textContent=title;h.focus({preventScroll:true});sheet.scrollTop=0;
 }
 $('.rg-back').onclick=back;
 btn('close').onclick=()=>dialog.close();
 dialog.addEventListener('cancel',e=>{
   if(!sheet.hidden){e.preventDefault();back();}
 },{signal});
 btn('expand').onclick=()=>{
   const full=dialog.classList.toggle('rg-full');
   btn('expand').innerHTML=icon(full?'shrink':'expand');
   btn('expand').title=full?'Compact view':'Full screen';
   btn('expand').setAttribute('aria-label',btn('expand').title);
 };
 signal.addEventListener('abort',()=>{
   clearTimeout(noticeTimer);current?.abort();stopVoice();
 },{once:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopVoice();},{signal});
 function clear(){
   current?.abort();current=null;stopVoice();
   history.length=0;log.replaceChildren();suggest.replaceChildren();field.value='';
   welcome.hidden=false;scroll.scrollTop=0;message('');chooseEngine('guide');setBusy(false);
   if(!sheet.hidden)back();
 }
 btn('clear').onclick=clear;
 field.oninput=()=>{btn('clear').disabled=!current&&!field.value&&!log.childElementCount;};
 function selectMode(){
   showSheet('How should I answer?');
   const option=(key,txt,disabled=false)=>{
     const option=add(body,'button','rg-choice');
     option.type='button';option.disabled=disabled;
     option.setAttribute('aria-pressed',String(engine===key));
     const label=add(option,'strong','',modeLabel[key]);
     label.insertAdjacentHTML('beforeend',icon(key===engine?'check':'arrow'));
     add(option,'span','',txt);
     option.onclick=()=>{chooseEngine(key);back();};
   };
   option('guide','Look up published portfolio details in this tab. No model download.');
   if(canLocal()){
     const hints={
       ready:'Ask using this device. English can use a built-in model. Other languages may require a separate model download of around 500 MB. Questions stay on your device.',
       checking:'Checking browser support…',
       download:'The first AI reply may download around 300–510 MB from the model host. Questions stay on your device. Choose this option to allow the download. Wi-Fi recommended.',
       unavailable:'This browser cannot run the local model. Use the portfolio guide or try a compatible browser.'
     };
     option('local',hints[state]||hints.unavailable,!['ready','download'].includes(state));
   }
   if(canCloud())option('cloud','Allow Cloudflare Workers AI to process your next questions and relevant context until you switch modes or close this window. Do not enter sensitive details.');
   add(body,'p','rg-caption','AI can make mistakes. Check the supplied sources.');
   sheet.dataset.view='engine';
 }
 mode.onclick=selectMode;
 function promptButton(parent,text,art){
   const b=add(parent,'button','rg-prompt');b.type='button';
   if(art)b.insertAdjacentHTML('beforeend',icon(art));
   add(b,'span','',text);
   b.insertAdjacentHTML('beforeend',icon('arrow'));
   b.onclick=()=>{
     if(current)return;
     if(!sheet.hidden)back();
     if(field.value.trim()&&field.value.trim()!==text){message('Send or clear your draft first.');return;}
     submit(text);
   };
 }
 function prompts(all=false){
   const target=all?body:$('.rg-starters');target.replaceChildren();
   const work=visiblePage(content,'work');
   const names=work?content.projects.filter(isPublished).map(p=>p.title):[];
   const examples=['Share & Drop','Bluetooth Mesh Messaging'].filter(name=>names.includes(name));
   const [first,second]=[...new Set([...examples,...names])];
   const requires={
     4:visiblePage(content,'contact'),7:work,9:names.length>=2&&available(content,'compare'),
     14:available(content,'research'),17:visiblePage(content,'resume'),19:visiblePage(content,'contact'),
     22:available(content,'github'),23:enabled(7)&&content.site.advancedToolsEnabled&&content.site.deviceEnabled,
     24:visiblePage(content,'articles')&&articles.length>0,26:enabled(12)
   };
   const items=welcomePrompts.filter(([n])=>enabled(n)&&
     (![5,6,9,11,13,16,20,23].includes(n)||names.length)&&
     (!Object.hasOwn(requires,n)||requires[n]));
   if(all){
     showSheet('Try a question');sheet.dataset.view='prompts';
   }
   for(const [n,art,text] of (all?items:items.slice(0,4))){
     const chosen=n===9?'Compare '+first+' and '+second:text.replace('Share & Drop',()=>first);
     promptButton(target,chosen,art);
   }
   $('.rg-more').hidden=items.length<=4;
   btn('help').hidden=!items.length;
 }
 btn('help').onclick=()=>prompts(true);
 $('.rg-more').onclick=()=>prompts(true);
 function recordVoice(){
   showSheet('Ask by voice');sheet.dataset.view='voice';
   add(body,'p','','Your browser may send audio to its speech provider. Recording starts only when you choose Start. Review the transcript before sending.');
   const lang=add(body,'select','rg-language');
   lang.setAttribute('aria-label','Speaking language');
   for(const [code,label] of Object.entries({en:'English',bn:'বাংলা',ms:'Bahasa Melayu',hi:'हिन्दी'})){
     if(code==='en'||enabled(2))lang.add(new Option(label,language[code]));
   }
   const start=add(body,'button','rg-record','Start microphone');start.type='button';
   const feedback=add(body,'p','rg-mic-feedback');feedback.setAttribute('role','status');
   start.onclick=()=>{
     if(recorder){recorder.stop();return;}
     const recognizer=new Speech();
     recognizer.lang=lang.value;recognizer.continuous=false;recognizer.interimResults=false;
     const reset=()=>{
       if(recorder!==recognizer)return;
       recorder=null;lang.disabled=false;dialog.classList.remove('rg-voice');start.textContent='Start microphone';
     };
     recognizer.onresult=e=>{
       if(!live()||recorder!==recognizer)return;
       const transcript=String(e.results?.[0]?.[0]?.transcript||'').trim();
       field.value=[field.value,transcript].filter(Boolean).join(' ').slice(0,questionLimit);
       reset();back();field.oninput();
       message('Review the transcript, then send your question.');
     };
     recognizer.onerror=()=>{
       if(recorder!==recognizer)return;
       reset();feedback.textContent='No audio was captured. Check microphone access or use the keyboard.';
     };
     recognizer.onend=()=>{
       if(recorder!==recognizer)return;
       reset();feedback.textContent='Microphone off. You can try again.';
     };
     recorder=recognizer;
     try{
       recognizer.start();lang.disabled=true;
       dialog.classList.add('rg-voice');start.innerHTML=wave()+' Stop recording';
       feedback.textContent='Listening…';
     }catch{recognizer.onerror();}
   };
 }
 const wave=()=>'<span class="rg-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>';
 btn('mic').onclick=recordVoice;
 function readOut(button,record){
   const playing=button.getAttribute('aria-pressed')==='true';
   stopVoice();if(playing)return;
   const speech=new SpeechSynthesisUtterance(record.answer);
   speech.lang=language[record.lang]||language.en;
   const voices=synth.getVoices();
   const local=voices.find(v=>v.localService&&v.lang.split(/[_-]/)[0]===speech.lang.split('-')[0]);
   if(!local){message('No matching on-device voice is available. Check your device’s speech settings.');return;}
   speech.voice=local;
   const initialLabel=button.innerHTML;
   const reset=()=>{button.setAttribute('aria-pressed','false');button.innerHTML=initialLabel;};
   reader=reset;button.setAttribute('aria-pressed','true');button.innerHTML=wave()+'Stop';
   speech.onend=()=>{if(reader===reset){reset();reader=null;}};
   speech.onerror=()=>{if(reader===reset){reset();reader=null;message('Speech playback is unavailable.');}};
   synth.speak(speech);
 }

 function actionButton(row,key,label,callback){
   const button=add(row,'button');button.type='button';button.innerHTML=icon(key)+label;
   button.onclick=async()=>{
     try{await callback(button);}catch(e){
       if(e.name!=='AbortError')message('That action is unavailable here. You can still select and copy the answer.');
     }
   };
   return button;
 }
 function outputActions(parent,record){
   const row=add(parent,'div','rg-exports');
   const text=[record.title,record.answer,...record.links.map(l=>l.title+'  '+new URL(l.url,location.origin).href)].filter(Boolean).join('\n\n');
   const copy=async()=>{
     if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);message('Copied the answer.');}
     else {
       const el=add(parent,'textarea');el.value=text;el.select();
       const ok=document.execCommand('copy');el.remove();
       message(ok?'Copied the answer.':'Select the answer to copy it.');
     }
   };
   actionButton(row,'copy','Copy',copy);
   if(navigator.share)actionButton(row,'share','Share',()=>navigator.share({title:record.title||'Portfolio guide',text}));
   actionButton(row,'down','Text',()=>saveBlob(new Blob([text],{type:'text/plain;charset=utf-8'}),'Rejvi-portfolio.txt'));
   if(enabled(26)&&record.allowPDF)actionButton(row,'pdf','PDF',async b=>{
     b.disabled=true;
     try{
       const data=await exportPDF(record,content.profile.name);
       if(live()&&parent.isConnected)saveBlob(data,'Rejvi-portfolio.pdf');
     }finally{b.disabled=false;}
   });
   if(canSpeak())actionButton(row,'volume','Listen',b=>readOut(b,record)).setAttribute('aria-pressed','false');
 }
 function begin(question){
   welcome.hidden=true;suggest.replaceChildren();
   const entry=add(log,'article','rg-turn');
   add(entry,'p','rg-question',question).dir='auto';
   const area=add(entry,'div','rg-reply');area.setAttribute('aria-busy','true');
   add(area,'strong','rg-title');
   add(area,'p','rg-text').dir='auto';
   const status=add(area,'div','rg-wait','Looking through the portfolio…');status.setAttribute('role','status');
   if(log.children.length>20)log.firstElementChild.remove();
   toEnd();return area;
 }
 function draw(record,area,latest=true){
   const follow=scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<80;
   area.querySelector('.rg-title').textContent=record.title;
   area.querySelector('.rg-text').textContent=record.answer;
   area.querySelector('.rg-wait').remove();area.setAttribute('aria-busy','false');
   if(record.notice)add(area,'p','rg-disclaimer',record.notice);
   if(record.action){
     const a=add(area,'a','rg-open',record.action.label);a.href=record.action.url;a.dataset.route='';
     a.insertAdjacentHTML('beforeend',icon('arrow'));
   }
   if(record.links.length&&enabled(10)){
     const sources=add(area,'div','rg-sources');sources.setAttribute('aria-label','Sources');
     for(const item of record.links){
       const a=add(sources,'a','',item.title);a.href=item.url;
       a.dataset.route='';
     }
   }
   if(record.exportable)outputActions(area,record);
   if(latest&&enabled(27))for(const prompt of record.suggestions)promptButton(suggest,prompt);
   if(follow&&latest){
     const pos=area.parentElement.getBoundingClientRect().top-scroll.getBoundingClientRect().top;
     if(pos<0)scroll.scrollTop+=pos;
   }
 }
 const asText=(value,limit)=>typeof value==='string'?value.slice(0,limit).trim():'';
 async function submit(value){
   const question=asText(value,questionLimit);
   if(!live()||current||!question)return;
   message('');stopVoice();field.value='';
   const job=new AbortController(),alive=()=>live()&&current===job&&!job.signal.aborted;
   current=job;
   const area=begin(question),wait=area.querySelector('.rg-wait'),text=area.querySelector('.rg-text');
   setBusy(true);
   const onStatus=msg=>{if(alive())wait.textContent=String(msg).slice(0,240);};
   const onToken=full=>{
     if(!alive())return;
     const follow=scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<65;
     text.textContent=asText(full,9500);
     if(follow)toEnd();
   };
   try{
     const previous=enabled(3)?history.slice(-5).map(({question,answer})=>({question,answer})):[];
     const evidence=await plan({question,history:previous,content,articles,enabled,signal:job.signal});
     if(!alive())return;
     const title=asText(evidence.title,220);
     area.querySelector('.rg-title').textContent=title;
     const action=enabled(7)&&evidence.action&&resolve(evidence.action.url,content,articles);
     const links=enabled(10)?(evidence.links||[]).slice(0,8).flatMap(link=>{
       const item=resolve(link.url,content,articles);
       return item?[{...item,title:asText(link.title,140)||'Source'}]:[];
     }):[];
     const record={
       question,title,answer:asText(evidence.answer,9500),links,lang:evidence.lang||'en',
       suggestions:enabled(27)?(evidence.suggestions||[]).slice(0,3).map(t=>asText(t,180)).filter(Boolean):[],
       action:action?{...action,label:asText(evidence.action.label,100)||'Open'}:null,
       ai:false,notice:'',allowPDF:!evidence.disabled,exportable:true
     };
     if(!evidence.disabled&&engine!=='guide'&&enabled(1)){
       try{
         const invoke=engine==='local'?localReply:cloudReply;
         onStatus('Preparing an answer…');
         const opts={question,context:asText(evidence.context||record.answer,6000),lang:record.lang,
           style:content.site.guideStyle,signal:job.signal,onStatus,onToken};
         const answer=asText(await invoke(opts),9500);
         if(!alive())return;
         if(!answer)throw Error('Empty response.');
         record.answer=answer;record.ai=true;record.notice=modeLabel[engine]+' · Check important details against the portfolio.';
       }catch{
         if(!alive())return;
         chooseEngine('guide');
         if(enabled(28))record.notice='AI was unavailable. This answer uses the portfolio guide.';
         else throw Error('Model unavailable.');
       }
     }
     if(!alive())return;
     draw(record,area);
     if(enabled(3)){
       history.push(record);if(history.length>20)history.shift();
     }
   }catch{
     if(!alive())return;
     area.replaceChildren();area.setAttribute('aria-busy','false');
     add(area,'p','rg-text','This answer is unavailable. You can retry or choose another answer mode.');
     const retry=add(area,'button','rg-open','Try again');retry.type='button';retry.onclick=()=>submit(question);
   }finally{
     if(current===job){current=null;setBusy(false);}
   }
 }
 form.onsubmit=e=>{
   e.preventDefault();
   if(current){
     current.abort();current=null;
     const area=log.querySelector('[aria-busy=true]');
     if(area){area.setAttribute('aria-busy','false');area.querySelector('.rg-wait').textContent='Stopped.';}
     setBusy(false);return;
   }
   submit(field.value);
 };
 field.onkeydown=e=>{
   if(e.key!=='Enter'||e.shiftKey||e.isComposing||matchMedia('(pointer:coarse)').matches)return;
   if(current)return;
   e.preventDefault();submit(field.value);
 };
 function renderControls(){
   prompts();chooseEngine('guide');setBusy(false);
   btn('mic').hidden=!enabled(8)||!Speech||preview;
   if(enabled(8)&&synth)synth.getVoices();
   if(canLocal()){
     Promise.resolve().then(()=>localAvailable()).catch(()=>'unavailable').then(value=>{
       if(!live())return;state=value;
       if(!sheet.hidden&&sheet.dataset.view==='engine')selectMode();
     });
   }
 }
 function mount(){
   if(!live())return;
   if(!content.site.assistantEnabled||!content.site.guideMaster||content.site.maintenance){
     history.length=0;
     dialog.close();return;
   }
   // Revoke stale answers and links if Studio changes the published content or permissions.
   const snapshot=JSON.stringify([content,articles]);
   if(!enabled(3)||session.snapshot!==snapshot)history.length=0;
   if(enabled(3))session.snapshot=snapshot;
   renderControls();
   for(const [i,record] of history.entries())draw(record,begin(record.question),i===history.length-1);
   if(history.length){toEnd();setBusy(false);}
   field.disabled=false;form.hidden=false;welcome.removeAttribute('aria-busy');
   if(!matchMedia('(pointer:coarse)').matches)field.focus({preventScroll:true});
 }
 if(enabled(21)&&!preview){
   // This refresh only uses public same-origin resources and sends no questions.
   // If the connection is down we keep the already-loaded portfolio usable.
   const refresh=new AbortController(),timer=setTimeout(()=>refresh.abort(),4200);
   signal.addEventListener('abort',()=>refresh.abort(),{once:true});
   const load=async name=>{
     const res=await fetch('/api/'+name,{signal:refresh.signal,credentials:'omit',cache:'no-store',redirect:'error',mode:'same-origin'});
     return res.ok?res.json():null;
   };
   field.disabled=true;form.hidden=true;btn('clear').disabled=true;welcome.setAttribute('aria-busy','true');
   $('.rg-starters').textContent='Checking the latest published work…';
   return Promise.allSettled([load('content'),load('articles')]).then(([site,stories])=>{
     clearTimeout(timer);
     if(!live())return;
     const c=site.value;
     if(c?.site&&Array.isArray(c.projects)&&Array.isArray(c.pages)&&c.profile){
       content=c;
       if(!visiblePage(c,'articles'))articles=[];
       else if(Array.isArray(stories.value))articles=stories.value;
     }
     mount();
   });
 }
 mount();
}
