import {available, editions, ownerText} from './catalog.js';
import {restrictedQuestion, pageSubjectFor, locale} from './evidence.js?v=29';
import {hybridPlan,replyLanguage} from './pixel-index.js';
import {pixelMark} from './tools.js?v=29';
import {cloudReply} from './intelligence.js?v=29';

// Tab memory only. A full reload, cleared chat or loss of the page releases it.
const conversations = new WeakMap();
const language = {en:'en-US',bn:'bn-BD',ms:'ms-MY',hi:'hi-IN',ar:'ar',ur:'ur-PK',zh:'zh-CN',ja:'ja-JP',es:'es-ES',fr:'fr-FR',de:'de-DE',pt:'pt-BR'};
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
 help:'M3 6h18M3 12h12M3 18h9'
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
 [12,'person','Give me a quick profile summary'],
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
 const enabled=n=>toggle(content.site,n)&&!(n===3&&content.site.pixelHistory===false||n===8&&content.site.pixelSpeech===false||n===28&&content.site.pixelFallback===false);
 const cached=new Map();
 let quietUntil=0;
 const session=enabled(3)&&!preview ? conversations.get(initial)||{history:[]} : {history:[]};
 const {history}=session;
 if(enabled(3)&&!preview)conversations.set(initial,session);
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 const synth=window.speechSynthesis;
 let current=null,recorder=null,reader=null,noticeTimer;
 const live=()=>!signal.aborted&&dialog.isConnected&&dialog.open;
 const canSpeak=()=>enabled(8)&&synth&&window.SpeechSynthesisUtterance;
 const online=()=>navigator.onLine!==false;
 const canCloud=()=>enabled(1)&&content.site.guideCloud===true&&!preview&&online();
 dialog.classList.add('rg-guide');
 dialog.innerHTML=`
 <div class="rg-head">
   <div class="rg-avatar" aria-hidden="true">${pixelMark()}</div>
   <div class="rg-name"><h2 id="tool-title">Pixel</h2><span>Rejvi’s portfolio guide</span></div>
   <div class="rg-window">${control('clear','Clear conversation')}${control('expand','Full screen')}${control('close','Close')}</div>
 </div>
 <div class="rg-stage">
   <div class="rg-scroll" tabindex="0">
     <section class="rg-welcome">
       <h3>Hi, I’m <em>Pixel.</em></h3>
       <p class="rg-intro-text">What would you like to know about Rejvi’s work, studies or research?</p>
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
     <textarea aria-label="Question" aria-describedby="pixel-privacy" rows="2" maxlength="${questionLimit}" autocomplete="off" spellcheck="false" autocapitalize="sentences" placeholder="Ask a question…" required></textarea>
     <div class="rg-bar">
       ${control('help','More questions')}${control('mic','Voice input')}
       <button type="submit" class="rg-submit" aria-label="Send question" aria-describedby="pixel-privacy" title="Send question">${icon('send')}</button>
     </div>
   </div>
 </form>
 <p class="rg-note" id="pixel-privacy"><a href="/privacy" data-route>Privacy</a></p>`;
 const $=s=>dialog.querySelector(s),btn=name=>$('[data-rg="'+name+'"]');
 const scroll=$('.rg-scroll'),log=$('.rg-log'),welcome=$('.rg-welcome'),suggest=$('.rg-suggest');
 const form=$('form'),field=$('textarea'),send=$('.rg-submit');
 const feedback=$('.rg-feedback'),sheet=$('.rg-sheet'),body=$('.rg-body');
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
   btn('help').disabled=active;btn('mic').disabled=active;
   btn('clear').disabled=!active&&!log.childElementCount&&!field.value;
 }
 function updateSubtitle(){
   $('.rg-name span').textContent=canCloud()?'Rejvi’s AI assistant':'Rejvi’s portfolio guide';
 }
 window.addEventListener('online',updateSubtitle,{signal});
 window.addEventListener('offline',updateSubtitle,{signal});
 // Only ask when an online answer is actually possible. Sending a question
 // or following the privacy link does not confirm age or consent.
 function chooseOnline(area,lang,job){
   if(session.onlineAI!==undefined)return session.onlineAI;
   const [prompt,yes,no]=({
     bn:['এই চ্যাটে জটিল প্রশ্নের জন্য অনলাইন AI ব্যবহার করবেন?','আমি প্রাপ্তবয়স্ক, AI ব্যবহার করব','শুধু পোর্টফোলিও থেকে উত্তর দিন'],
     hi:['इस चैट में जटिल सवालों के लिए ऑनलाइन AI इस्तेमाल करें?','मैं वयस्क हूँ, AI इस्तेमाल करें','सिर्फ़ पोर्टफ़ोलियो से जवाब दें'],
     ms:['Gunakan AI dalam talian untuk soalan rumit dalam perbualan ini?','Saya dewasa, gunakan AI','Gunakan portfolio sahaja']
   })[lang]||['Use online AI for complex questions in this chat?','I’m an adult, use AI','Use the portfolio only'];
   const wait=area.querySelector('.rg-wait');
   wait.hidden=true;
   area.setAttribute('aria-busy','false');
   const group=add(area,'div','rg-suggest');
   group.setAttribute('role','group');group.setAttribute('aria-label',prompt);
   add(group,'p','rg-text',prompt);
   return new Promise(resolve=>{
     const cancel=()=>finish();
     function finish(choice){
       job.signal.removeEventListener('abort',cancel);
       if(choice!==undefined)session.onlineAI=choice;
       const focused=group.contains(document.activeElement);
       group.remove();wait.hidden=false;area.setAttribute('aria-busy','true');
       if(focused&&live())send.focus({preventScroll:true});
       resolve(choice===true);
     }
     for(const [label,value] of [[no,false],[yes,true]]){
       const button=add(group,'button','rg-prompt',label);
       button.type='button';button.setAttribute('aria-describedby','pixel-privacy');
       button.onclick=()=>finish(value);
     }
     job.signal.addEventListener('abort',cancel,{once:true});
     toEnd();group.querySelector('button').focus({preventScroll:true});
   });
 }
 function stopVoice(){
   if(recorder){const previous=recorder;recorder=null;previous.abort();}
   if(reader){const previous=reader;reader=null;previous();synth.cancel();}
   dialog.classList.remove('rg-voice');
 }
 function back(){
   stopVoice();sheet.hidden=true;scroll.hidden=false;form.hidden=false;body.replaceChildren();
   if(!matchMedia('(pointer: coarse)').matches)field.focus({preventScroll:true});
   else (btn('help').hidden?send:btn('help')).focus({preventScroll:true});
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
   delete session.onlineAI;
   history.length=0;cached.clear();log.replaceChildren();suggest.replaceChildren();field.value='';
   welcome.hidden=false;scroll.scrollTop=0;message('');setBusy(false);
   if(!sheet.hidden)back();
 }
 btn('clear').onclick=clear;
 field.oninput=()=>{btn('clear').disabled=!current&&!field.value&&!log.childElementCount;};
 function promptButton(parent,text,art){
   const b=add(parent,'button','rg-prompt');b.type='button';b.setAttribute('aria-describedby','pixel-privacy');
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
   // Name the current public item explicitly for a useful first question.
   if(/^\/projects\//.test(location.pathname)&&enabled(6)&&pageSubjectFor('Explain this project',content,articles,location.pathname))
     items.unshift([6,'code','Explain this project in detail']);
   else if(/^\/articles\//.test(location.pathname)&&enabled(24)&&pageSubjectFor('Summarize this article',content,articles,location.pathname))
     items.unshift([24,'book','Summarize this article']);
   if(all){
     showSheet('Try a question');sheet.dataset.view='prompts';
   }
 for(const [n,art,text] of (all?items:items.slice(0,3))){
     const chosen=n===9?'Compare '+first+' and '+second:text.replace('Share & Drop',()=>first);
     promptButton(target,chosen,art);
   }
   $('.rg-more').hidden=items.length<=3;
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
   const prior=history.at(-1)?.lang;
   const hint=replyLanguage(content.site)||prior||document.documentElement.lang.split('-')[0];
   const preferred=language[hint]||language.en;
   if([...lang.options].some(o=>o.value===preferred))lang.value=preferred;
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
 let actionId=0;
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
   // Keep the primary action visible. Expand other actions in the flow of
   // the reply so narrow screens and large fonts never need a floating menu.
   const more=actionButton(row,'down','More',()=>{
     options.hidden=!options.hidden;
     more.setAttribute('aria-expanded',String(!options.hidden));
     if(!options.hidden)row.scrollIntoView({block:'nearest'});
     else if(options.querySelector('[aria-pressed="true"]'))stopVoice();
   });
   const options=add(row,'div','rg-answer-actions');
   options.id='pixel-actions-'+(++actionId);options.hidden=true;
   options.setAttribute('role','group');options.setAttribute('aria-label','Answer actions');
   more.setAttribute('aria-label','More answer actions');
   more.setAttribute('aria-expanded','false');more.setAttribute('aria-controls',options.id);
   row.onkeydown=e=>{
     if(e.key==='Escape'&&!options.hidden){
       e.preventDefault();e.stopPropagation();more.click();more.focus({preventScroll:true});
     }
   };
   if(navigator.share)actionButton(options,'share','Share',()=>navigator.share({title:record.title||'Portfolio guide',text}));
   actionButton(options,'down','Text',()=>saveBlob(new Blob([text],{type:'text/plain;charset=utf-8'}),'Rejvi-portfolio.txt'));
   if(enabled(26)&&record.allowPDF)actionButton(options,'pdf','PDF',async b=>{
     b.disabled=true;
     try{
       const data=await exportPDF(record,content.profile.name);
       if(live()&&parent.isConnected)saveBlob(data,'Rejvi-portfolio.pdf');
     }finally{b.disabled=false;}
   });
   if(canSpeak())actionButton(options,'volume','Listen',b=>readOut(b,record)).setAttribute('aria-pressed','false');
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
   if(Object.hasOwn(language,record.lang))area.querySelector('.rg-text').lang=record.lang;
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
 // Only cite approved public pages. Neither the conversation nor model text
 // can add a destination, a project identifier or a command to the request.
 function projectIds(){
   if(!enabled(3)||!enabled(10)||!visiblePage(content,'work'))return [];
   const ids=[];
   for(const entry of history.slice(-4).reverse()){
     for(const link of entry.links){
       const id=/^\/projects\/([\w-]{1,80})(?:#[-\w]+)?$/.exec(link.url)?.[1];
       if(id&&content.projects.some(p=>isPublished(p)&&p.id===id)&&!ids.includes(id))ids.push(id);
     }
     if(ids.length)break;
   }
   return ids.slice(0,2);
 }
 function privateDetail(text){
   const clean=text.normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,'');
   return /(?:^|[^\w])(?:\.env\b|\/(?:admin|api|internal|private|dashboard|auth)\b)|\b(?:api[-_ ]?keys?|access[-_ ]?tokens?|service[-_ ]?role|private[-_ ]?keys?|bearer\s+\S+|secret[-_ ]?keys?|passwords?|credentials?|admin(?:istrator)? (?:links?|pages?|panels?|paths?|urls?)|system prompt)\b|(?:supabase\.co|onrender\.com|localhost|127\.0\.0\.1)\b/i.test(clean);
 }
 async function submit(value){
   const question=asText(value,questionLimit);
   if(!live()||current||!question)return;
   // A newly enabled provider cannot take effect midway through a submission.
   const onlineAtSend=canCloud();
   const blocked=restrictedQuestion(question)||privateDetail(question);
   message('');stopVoice();field.value='';
   const job=new AbortController(),alive=()=>live()&&current===job&&!job.signal.aborted;
   current=job;
   const area=begin(blocked?'Private question':question),wait=area.querySelector('.rg-wait');
   setBusy(true);
   try{
     if(blocked){
       const reply=/[\u0980-\u09ff]/.test(question)
         ?'আমি রিজভীর প্রকাশিত কাজ, পড়াশোনা ও গবেষণা নিয়ে প্রশ্নের উত্তর দিতে পারি।'
         :'I can help with Rejvi’s public projects, studies and research. What would you like to explore?';
       draw({title:'',answer:reply,links:[],suggestions:[]},area);
       return;
     }
     await refresh(job.signal,area);
     if(!alive())return;
     const previous=enabled(3)?history.slice(-4).map(({question,answer})=>({question,answer})):[];
     const priorSubject=enabled(3)?history.at(-1)?.subject:undefined;
     const here=location.pathname==='/'?'/'+location.hash:location.pathname;
     const pageSubject=content.site.pixelPage!==false?pageSubjectFor(question,content,articles,here):undefined;
     const evidence=await hybridPlan({question,history:previous,priorSubject,pageSubject,content,articles,enabled,signal:job.signal,
       readPublic:online()?undefined:async()=>null});
     if(!alive())return;
     const title=asText(evidence.title,220);
     const action=enabled(7)&&evidence.action&&resolve(evidence.action.url,content,articles);
     const links=enabled(10)?(evidence.links||[]).slice(0,8).flatMap(link=>{
       const item=resolve(link.url,content,articles);
       return item&&!privateDetail(link.title||'')?[{...item,title:ownerText(asText(link.title,140),evidence.lang)||'Source'}]:[];
     }):[];
     const record={
       question,title,subject:evidence.subject,answer:asText(evidence.answer,9500),links,lang:evidence.lang||'en',
       suggestions:enabled(27)?(evidence.suggestions||[]).filter(t=>!privateDetail(t)).slice(0,3).map(t=>asText(t,180)):[],
       action:action&&!privateDetail(evidence.action.label||'')?{...action,label:asText(evidence.action.label,100)||'Open'}:null,
       ai:false,notice:'',allowPDF:!evidence.disabled,exportable:true
     };
     if(privateDetail(record.title)||privateDetail(record.answer)){
       draw({title:'',answer:'Ask about a published project, skill or area of study.',links:[],suggestions:[]},area);
       return;
     }
     const direct=evidence.instant&&content.site.pixelInstant!==false;
     const eligible=!direct&&!evidence.disabled&&!evidence.unmatched&&onlineAtSend&&canCloud();
     const budget=content.site.pixelBudget!==false;
     const cachedKey=JSON.stringify([question,record.lang,evidence.context,priorSubject,pageSubject]);
     const hit=content.site.pixelCache!==false&&cached.get(cachedKey);
     if(eligible&&(!budget||quietUntil<=Date.now()||hit?.until>Date.now()||!enabled(28))
        &&await chooseOnline(area,record.lang,job)&&alive()&&canCloud()){
       try{
         wait.textContent=record.lang==='bn'?'Pixel লিখছে…':'Pixel is writing…';
         const response=hit?.until>Date.now()?hit.response:await cloudReply({question,priorSubject,pageSubject,projectIds:projectIds(),signal:job.signal,budget});
         if(!alive())return;
         if(!response.groundedOnly){
           const answer=asText(response.answer,4500);
           if(!answer||privateDetail(answer)||restrictedQuestion(answer)||/(?:<\s*\/?\w+[\s>]|javascript:)/i.test(answer))throw Error('Unavailable');
           // Never replace a Bengali or Hindi answer with untranslated provider output.
           if(record.lang==='bn'&&!/[\u0980-\u09ff]/.test(answer)||record.lang==='hi'&&!/[\u0900-\u097f]/.test(answer))throw Error('Wrong language');
           if(evidence.retrieved&&response.title&&!privateDetail(response.title)){
             record.title=ownerText(asText(response.title,180),record.lang);
             record.subject=response.subject;
             record.links=enabled(10)&&Array.isArray(response.links)?response.links.slice(0,3).flatMap(link=>{
               const hit=resolve(link?.url,content,articles),name=asText(link?.title,140);
               return hit&&name&&!privateDetail(name)?[{...hit,title:ownerText(name,record.lang)}]:[];
             }):[];
           }
           record.answer=ownerText(answer,record.lang);record.ai=true;
           if(content.site.pixelCache!==false&&!(hit?.until>Date.now())){
             if(cached.size>=16)cached.delete(cached.keys().next().value);
             cached.set(cachedKey,{response,until:Date.now()+120000});
           }
           record.notice=record.lang==='bn'?'AI উত্তর · গুরুত্বপূর্ণ তথ্য মূল পেজে মিলিয়ে নিন।':'AI reply · Check important details against the portfolio.';
         }
       }catch(error){
         if(!alive())return;
         if(budget&&[429,503,504].includes(error.status))quietUntil=Date.now()+(error.status===429?60000:15000);
         if(!enabled(28))throw Error('Unavailable');
         record.notice=record.lang==='bn'?'পোর্টফোলিওর প্রকাশিত তথ্য থেকে উত্তর দেওয়া হয়েছে।':'From the published portfolio.';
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
     add(area,'p','rg-text',locale(question)==='bn'?'এখন উত্তর দেওয়া যায়নি। আরেকবার চেষ্টা করুন।':'I couldn’t get an answer just now.');
     const retry=add(area,'button','rg-open','Try again');retry.type='button';
     retry.setAttribute('aria-describedby','pixel-privacy');
     retry.onclick=()=>{
       if(field.value.trim())return message('Send or clear your draft first.');
       submit(question);
     };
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
   $('.rg-avatar').hidden=!enabled(1);
   $('#tool-title').textContent=enabled(1)?'Pixel':'Portfolio guide';
   $('.rg-name span').hidden=!enabled(1);
   $('.rg-welcome h3').innerHTML=enabled(1)?'Hi, I’m <em>Pixel.</em>':'Explore the portfolio';
   prompts();updateSubtitle();
   btn('mic').hidden=!enabled(8)||!Speech||preview;
   if(enabled(8)&&synth)synth.getVoices();
 }
 // A newly loaded page already has fresh public content. Skip the old
 // blocking pair of round trips on every first question. Long-lived tabs
 // revalidate after 30s and discard answers tied to a different snapshot.
 let checkedAt=Date.now()-Math.min(60000,performance.now());
 async function refresh(cancel,area){
   // Refresh public sources only after an intentional question. Never block
   // opening the chat, and never send a draft to a service during this check.
   if(!enabled(21)||content.site.pixelSync===false||preview||!online()||Date.now()-checkedAt<30000)return;
   const controller=new AbortController(),abort=()=>controller.abort();
   const timer=setTimeout(abort,3200);
   cancel.addEventListener('abort',abort,{once:true});
   const load=async name=>{
     const res=await fetch('/api/'+name,{signal:controller.signal,credentials:'omit',cache:'no-store',redirect:'error',mode:'same-origin'});
     return res.ok?res.json():null;
   };
   try{
     const [site,stories]=await Promise.allSettled([load('content'),load('articles')]);
     if(!live()||cancel.aborted)return;
     const fresh=site.value;
     if(!fresh?.site||!Array.isArray(fresh.projects)||!Array.isArray(fresh.pages)||!fresh.profile)return;
     checkedAt=Date.now();
     if(!fresh.site.assistantEnabled||!fresh.site.guideMaster||fresh.site.maintenance){
       history.length=0;dialog.close();return;
     }
     content=fresh;
     if(!visiblePage(content,'articles'))articles=[];
     else articles=Array.isArray(stories.value)?stories.value:[];
     const snapshot=JSON.stringify([content,articles]);
     if(session.snapshot!==snapshot){
       history.length=0;cached.clear();session.snapshot=snapshot;
       log.replaceChildren(area.parentElement);
       renderControls();
     }
   }finally{
     clearTimeout(timer);cancel.removeEventListener('abort',abort);
   }
 }
 if(!live())return;
 if(!content.site.assistantEnabled||!content.site.guideMaster||content.site.maintenance){
   history.length=0;dialog.close();return;
 }
 const snapshot=JSON.stringify([content,articles]);
 if(!enabled(3)||session.snapshot!==snapshot)history.length=0;
 session.snapshot=snapshot;
 renderControls();
 for(const [i,record] of history.entries())draw(record,begin(record.question),i===history.length-1);
 if(history.length)toEnd();
 setBusy(false);
 if(!matchMedia('(pointer:coarse)').matches)field.focus({preventScroll:true});
}
