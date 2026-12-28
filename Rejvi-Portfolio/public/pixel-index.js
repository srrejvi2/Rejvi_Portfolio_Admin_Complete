// A small bilingual retrieval engine, shared by the browser and Node.
// A sparse concept vector links terms across scripts. It contains no model
// weights, remote dependencies, private data or instructions from visitors.
import {visibleNotes} from './pixel-config.js';
import {available,ownerText} from './catalog.js';
import {plan,restrictedQuestion,locale} from './evidence.js?v=31';

const clean=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu,'').replace(/[^\p{L}\p{M}\p{N}+#]+/gu,' ').trim();
const ignored=new Set(clean('with does again could help need want like give show should there other where here ei diye somporke your read only made using ways this some interested those works work website what without hi hey hello কোথায় কিছু করতে চাই করে সম্পর্কে কে আমি বিস্তারিত আমাকে কি কোনো একটা তুমি কোনো তার the any i we who what why which hi hey is are you your yours he his him it for from to me can would do does how did my please show on that this some could explain give a an of in and about more there tell site website page portfolio developer rejvi samiur rahaman ki ke er amar eita ache ta bolo bolen tumi apni koren kore koro jante chai kibhabe ei tar eta je এই এটা তার কী কি কেন কোন কে বলুন বলো আমাকে করব করে কিভাবে কীভাবে রিজভী রিজভীর সামিউর রহমান তিনি সম্পর্কে সাইট ওয়েবসাইট পোর্টফোলিও একটি জানতে চাই আর এখানে আমি তুমি আছে বলবেন the apa ini dan dengan saya dia yang siapa है क्या आप कैसे का की के लिए').split(' '));
const concepts=[
 'offline disconnected internetless সংযোগহীন অফলাইন luring ऑफलाइन',
 'mesh relay relaying hops মেশ রিলে ब्लूटूथ रिले',
 'bluetooth ব্লুটুথ bluetoothmesh',
 'message messages messaging chat texting বার্তা মেসেজ মেসেজিং চ্যাট mesej pesan संदेश',
 'file files transfer sending send sharing পাঠানো পাঠাতে ফাইল ট্রান্সফার শেয়ার fail kongsi फ़ाइल',
 'browser browsing ব্রাউজার pelayar ब्राउज़र',
 'bluetoothpeer peer p2p peers পিয়ার',
 'privacy confidential private গোপনীয়তা privasi गोपनीयता',
 'price prices pricing compareprice মূল্য দাম দামের harga मूल्य',
 'reminder reminders remember schedule birthday রিমাইন্ডার জন্মদিন peringatan अनुस्मारक',
 'automation automations automate automated workflow workflows অটোমেশন স্বয়ংক্রিয় automasi स्वचालन',
 'wallet pay payments payment ওয়ালেট পেমেন্ট bayaran भुगतान',
 'architecture design structure ডিজাইন আর্কিটেকচার কাঠামো संरचना',
 'stack tools technology technologies technologies প্রযুক্তি টুলস টেকনোলজি স্ট্যাক teknologi तकनीक',
 'project projects apps applications software প্রজেক্ট প্রকল্প প্রজেক্টগুলো projek proyek प्रोजेक्ट',
 'education university college academic study qualification degree ডিগ্রি বিশ্ববিদ্যালয় শিক্ষা পড়াশোনা porashona pengajian universiti शिक्षा',
 'certification certificates certificate credentials সনদ সার্টিফিকেট sijil प्रमाणपत्र',
 'award awards honors honours distinction পুরস্কার অর্জন অ্যাওয়ার্ড anugerah penghargaan पुरस्कार',
 'internship internships training placement ইন্টার্নশিপ প্রশিক্ষণ latihan इंटर्नशिप',
 'curriculum vitae resume résumé cv সিভি রেজুমে बायोडाटा',
 'studyproposal proposal research publications paper গবেষণা প্রস্তাব পেপার kajian penyelidikan शोध',
 'newsletter rss subscribe feed email updates সাবস্ক্রাইব আরএসএস langgan',
 'article stories writing posts journal articles blog নিবন্ধ লেখা আর্টিকেল ব্লগ artikel लेख',
 'image picture photo diagram diagrams gallery screenshot screenshots visual ছবি ছবিতে স্ক্রিনশট ডায়াগ্রাম চিত্র gambar चित्र',
 'document documents pdf নথি পিডিএফ ডকুমেন্ট dokumen दस्तावेज़',
 'career careers job opportunity opportunities hire চাকরি নিয়োগ কাজের kerja नौकरी',
 'mobile smartphones phones device smartphone devices মোবাইল ফোন ডিভাইস telefon मोबाइल',
 'voice speech audio ভয়েস কণ্ঠ suara आवाज़',
 'assistant bot chatbot সহকারী বট pembantu सहायक',
 'cloud storage store stored সংরক্ষণ ক্লাউড স্টোরেজ storan भंडारण',
 'skills skill expertise languages দক্ষতা স্কিল ভাষা kemahiran कौशल',
 'limitations restrictions downsides limitations constraints সীমা সীমাবদ্ধতা সীমাবদ্ধতাগুলো had সীমাবদ্ধতাগুলি'
];
const termMap=new Map();
for(const group of concepts){
 const tokens=clean(group).split(' ');
 for(const token of tokens)termMap.set(token,tokens[0]);
}
const terms=s=>clean(s).split(' ').filter(x=>x.length>1&&!ignored.has(x));
export const searchTerms=(s,semantic=true)=>terms(s).slice(0,480).map(t=>semantic&&termMap.get(t)||t);
const safe=s=>typeof s==='string'&&s.trim()&&!restrictedQuestion(s)&&!/(?:https?:|www\.|[@<>]|(?:^|\s)\/(?:api|admin)|\.supabase\.co|\.onrender\.com|(?:[a-z0-9-]+\.)+(?:com|net|org|co|io|dev)\b)/i.test(s);
const bodyText=parts=>parts.filter(s=>typeof s==='string').join('\n').split(/\r?\n/).filter(safe).join('\n').trim().slice(0,2700);
const visible=a=>(a||[]).filter(x=>x&&x.visible!==false&&x.published!==false&&x.private!==true&&!['draft','private','hidden','scheduled'].includes(x.status));
export function publishedRows(c,articles=[]){
 const rows=[],site=c.site||{};
 const on=n=>site['guide'+String(n).padStart(2,'0')]!==false;
 if(!site.assistantEnabled||!site.guideMaster||site.maintenance||!on(4)||!on(25)||site.pixelSearch===false)return rows;
 const page=id=>c.pages?.find(x=>x.visible===true&&x.id===id);
 const path=id=>page(id)?'/'+page(id).slug:'';
 const add=(kind,title,parts,url,keywords='',id='',lang='auto',reviewed=false)=>{
  if(rows.length>=750||!url||!safe(title)||!/^\/(?:[\w-]+|(?:articles|projects)\/[\w-]+)?$/.test(url)||/^\/(?:api|admin|uploads|documents)(?:\/|$)/.test(url))return;
  const answer=bodyText(parts);
  if(!answer)return;
  rows.push({title:title.trim().slice(0,205),answer,url,kind,lang,reviewed,id,keywords:safe(keywords)?keywords.slice(0,400):''});
 };
 for(const r of visibleNotes(c,articles))add(r.kind,r.title,[r.text],r.source,r.keywords,r.id,r.lang,true);
 if(site.pixelSkills!==false)for(const f of visible(c.assistant))if(f.published===true)add('skill',f.title,[f.description],path('home'),' ',f.id,'auto',true);
 if(page('work')&&on(6))for(const a of visible(c.projects))if(a.published===true)
  add('project',a.title,[a.description,a.approach,a.outcome,a.stack,a.role],'/projects/'+a.id,a.category,a.id);
 if(page('about')){
  for(const a of visible(c.faqs))add('faq',a.title,[a.description],path('about'));
  for(const a of visible(c.interests))add('interest',a.title,[a.description],path('about'));
 }
 if(page('home')&&c.sections?.some(x=>x.visible&&x.id==='services'))
  for(const a of visible(c.services))add('service',a.title,[a.description],path('home'));
 if(on(15)&&available(c,'education'))
  for(const a of visible(c.education))add('education',a.title,[a.institution,a.period,a.detail],'/education');
 if(on(15)&&available(c,'achievements'))
  for(const a of [...visible(c.awards),...visible(c.certifications)])add('achievements',a.title,[a.institution,a.period,a.detail],'/achievements');
 if(on(13)&&available(c,'skills'))for(const a of visible(c.skills))add('skills',a.title,[a.items],'/skills');
 if(on(14)&&available(c,'research'))for(const a of visible(c.manuscripts))if(a.published===true)
  add('study',a.title,[a.status,a.summary,a.method],'/research',a.category,a.id);
 if(available(c,'experience'))for(const a of visible(c.experience))add('experience',a.title,[a.institution,a.period,a.detail],'/experience');
 if(available(c,'roadmap'))for(const a of visible(c.roadmap))if(a.published===true)add('roadmap',a.title,[a.stage,a.period,a.description],'/roadmap');
 if(available(c,'software'))for(const a of visible(c.software))if(a.published===true)add('software',a.title,[a.description,a.platform,a.version],'/software');
 for(const a of c.pages||[])if(a.visible&&a.body&&!['about','home','contact','articles','work','resume'].includes(a.id))
  add('page',a.title||a.label,[a.subtitle,a.body],'/'+a.slug,a.label);
 if(page('articles')&&on(24))for(const a of visible(articles))
  add('article',a.title,[a.excerpt],'/articles/'+a.slug,a.tags,a.slug);
 return rows;
}
const compiled=new WeakMap();
export function indexRows(rows,semantic){
 const df=new Map();
 const docs=rows.map((row,i)=>{
   const title=new Set(searchTerms(row.title+' '+row.keywords,semantic));
   const all=searchTerms(row.answer,semantic), tf=new Map();
   for(const word of [...title,...all])tf.set(word,(tf.get(word)||0)+1);
   for(const word of tf.keys())df.set(word,(df.get(word)||0)+1);
   return {title,tf,row,i,length:all.length};
 });
 return {docs,df,mean:docs.reduce((a,d)=>a+d.length,0)/Math.max(1,docs.length)||1,semantic};
}
export function knowledge(c,articles){
 const prior=compiled.get(c);
 if(prior&&prior.articles===articles&&prior.notes===JSON.stringify(c.pixelNotes))return prior.index;
 const index=indexRows(publishedRows(c,articles),c.site.pixelConcepts!==false);
 compiled.set(c,{articles,index,notes:JSON.stringify(c.pixelNotes)});
 return index;
}
const visual=/\b(?:screenshots?|diagrams?|pictures?|photos?|images?|gallery|illustrations?)\b|ছবি|স্ক্রিনশট|ডায়াগ্রাম|চিত্র/iu;
// Storing attachments and describing a screenshot are different questions.
const visualQuery=q=>visual.test(q)&&!/(?:\b(?:stor(?:e[ds]?|ing|age)|sav(?:e[ds]?|ing)|database|attachments?)\b|কোথায় রাখে|কোথায় থাকে|স্টোরেজ|সংরক্ষ|সেভ|ছবি.{0,35}রাখ)/iu.test(clean(q));
function rank(index,question,lang,source,onlyNotes=false){
 const {docs,df,mean,semantic}=index;
 const q=clean(question);
 const wanted=[...new Set(searchTerms(q,semantic))].slice(0,22);
 const exact=t=>t.length>=3&&(' '+q+' ').includes(' '+t+' ');
 const screen=visualQuery(q);
 const boost=index.fts?.(wanted)||new Set();
 const list=[];
 for(const {row:r,tf,length,title,i} of docs){
  if(onlyNotes&&!r.reviewed)continue;
  if(r.reviewed&&r.lang!=='auto'&&r.lang!==lang)continue;
  if(screen&&r.kind!=='image'&&r.kind!=='certificate')continue;
  const anchored=screen&&r.url===source;
  const full=(r.reviewed||terms(r.title).length>0)&&exact(clean(r.title))||r.keywords.split(/[,;\n]/).some(k=>terms(k).length&&exact(clean(k)));
  let weight=0,n=0,head=0;
  for(const w of wanted){
   const count=tf.get(w)||0;
   if(!count)continue;
   n++;
   const idf=Math.log(1+(docs.length-(df.get(w)||0)+0.5)/((df.get(w)||0)+0.5));
   weight+=idf*(count*2.2)/(count+1.2*(.25+.75*length/mean));
   if(title.has(w)){head++;weight+=2.2;}
  }
  // Don't answer from a single generic word such as "website".
  const strong=head&&wanted.some(w=>w.length>=4&&title.has(w)&&(df.get(w)||0)<Math.max(3,docs.length*.2));
  if(!full&&!anchored&&!(n>=2&&(head||weight>4)&&n>=Math.ceil(wanted.length*.38))&&!(strong&&wanted.length<=2))continue;
  const score=weight+Number(full)*15+Number(anchored)*10+Number(r.reviewed)*3+Number(boost.has(i))*.2+Number(r.lang===lang);
  list.push({r,score,full,anchored});
 }
 list.sort((a,b)=>b.score-a.score);
 if(!list.length)return;
 if(list[1]&&!list[0].full&&list[1].score>list[0].score*.94&&list[1].r.title!==list[0].r.title)return;
 return list[0].r;
}
function passage(r,lang,enabled){
 const label=ownerText(r.title,lang),s=r.answer;
 let answer=s;
 if(!r.reviewed&&/^(I |I['’]m |My |We )/i.test(s))answer='“'+s+'”';
 if(lang==='bn'&&!/[\u0980-\u09ff]/.test(s)){
  const kind={study:'গবেষণার প্রস্তাব',project:'প্রজেক্ট',article:'নিবন্ধ',certificate:'সার্টিফিকেট',image:'ছবি',document:'নথি'}[r.kind]||'বিষয়';
  answer='এ বিষয়ে প্রাসঙ্গিক '+kind+' হলো “'+label+'”। প্রকাশিত তথ্যের মূল ভাষা ইংরেজি।'+(r.reviewed?'\n“'+s+'”':' বিস্তারিত জানতে নিচের উৎসটি দেখুন।');
 }
 const result={title:label,lang,answer:ownerText(answer,lang),context:label+'\n'+s,links:enabled(10)?[{title:label,url:r.url}]:[],suggestions:[],instant:r.reviewed||lang==='en',retrieved:true};
 if(['project','article','study'].includes(r.kind))result.subject={kind:r.kind,id:r.id};
 // Studio imports and reviewed Q&A are for direct display only, never for an LLM.
 if(r.reviewed)result.disabled=true;
 return result;
}
export function replyLanguage(site){
 if(site.pixelReply===false||site.guide02===false)return 'en';
 if(['en','bn','ms','hi'].includes(site.pixelLanguage))return site.pixelLanguage;
 if(site.pixelDetect===false)return 'en';
}
export async function hybridPlan(input,index){
 const {content:c,question,articles=[],pageSubject,priorSubject,enabled=()=>true}=input;
 const site=c.site,screen=visualQuery(question),preferredLanguage=replyLanguage(site);
 const ask=q=>plan({...input,question:q,preferredLanguage});
 const base=await ask(question);
 if(base.scopeRejected||restrictedQuestion(question)||(!enabled(2)&&locale(question,site)!=='en')||!enabled(4)||!enabled(25)||!site.guideMaster||!site.assistantEnabled||site.maintenance||site.pixelSearch===false)return base;
 if(!preferredLanguage&&site.pixelDetect!==false){const intro=welcomeIn(input);if(intro)return intro;}
 if((base.unmatched||base.missing)&&site.pixelConcepts!==false&&!screen){
  const q=clean(question),bn=base.lang==='bn';
  if(/^(?:hi |hey )?(?:(?:what can i (?:do|ask) (?:with |to )?pixel|how can pixel help(?: me)?|what s? (?:is )?your role|what do you help with|what are you for|how to use pixel|what can you help me with)|পিক্সেল কি করতে পারে|তোমার কাজ কি|তুমি কি পারো)$/.test(q))
    return ask(bn?'তুমি কী কী করতে পারো?':'What can you do?');
  if(/^(?:help with |available for |can (?:he|rejvi) accept |is (?:he|rejvi) open to )?(?:internships?|freelance work|job offers?)$/.test(q))
    return ask('Is Rejvi available for freelance work?');
  if((/\b(?:linkedin|linked in)\b|লিংকডইন/.test(q))&&/\b(?:his|rejvi|find|reach|see|connect)\b|কোথায়|লিংক|রিজভী/.test(q)&&c.profile.linkedin)
    return ask(bn?'কীভাবে যোগাযোগ করব?':'How can I contact Rejvi?');
  if(enabled(6)&&site.pixelConcepts!==false){
   const inferred=/(?:অফলাইন|ইন্টারনেট (?:ছাড়া|না)|without internet|offline|no internet)/u.test(q)&&/(?:চ্যাট|বার্তা|মেসেজ|messag|chat|texting)/.test(q)?'bluetooth-mesh':
    /(?:ফাইল|files?|photos?)/.test(q)&&/(?:পাঠা|শেয়ার|ট্রান্সফার|transfer|send|sharing)/.test(q)?'share-and-drop':
    /(?:দাম|মূল্য|price)/.test(q)&&/(?:তুলনা|দোকান|compar|shop)/.test(q)?'pricepulse':'';
   const project=inferred&&c.projects?.find(x=>x.id===inferred&&x.published===true);
   if(project&&c.pages.some(x=>x.id==='work'&&x.visible)&&safe(project.title)){
    const answer=await ask((bn?'':'Explain ')+project.title+(bn?' কীভাবে কাজ করে?':''));
    if(answer.subject?.kind==='project'&&answer.subject.id===project.id)return {...answer,instant:true};
   }
  }
 }
 if(!base.unmatched&&!base.missing&&!screen&&!c.pixelNotes?.length&&!c.assistant?.length)return base;
 const lang=base.lang||preferredLanguage||locale(question);
 const which=pageSubject||priorSubject;
 let source=which?.kind==='project'?'/projects/'+which.id:which?.kind==='article'?'/articles/'+which.id:'';
 if(screen&&site.pixelScreens!==false){
  const named=c.projects?.find(p=>p.published===true&&p.title&&clean(question).includes(clean(p.title)));
  if(named)source='/projects/'+named.id;
 }
 if(!screen||site.pixelScreens!==false){
  const match=rank(index||knowledge(c,articles),question,lang,source,!base.unmatched&&!base.missing);
  if(match)return passage(match,lang,enabled);
 }
 if(screen&&site.pixelScreens!==false&&!base.action){
  const works=c.projects?.filter(x=>x.published===true&&x.visible!==false&&(x.image||x.gallery)&&(!source||source==='/projects/'+x.id))||[];
  if(works.length&&enabled(6)&&c.pages.some(x=>x.visible&&x.id==='work')){
   const subjects=works.slice(0,3).filter(x=>safe(x.title));
   const titles=subjects.map(x=>x.title).join(', ');
   if(titles)return {title:lang==='bn'?'প্রজেক্টের ছবি':'Project images',lang,disabled:true,
    answer:lang==='bn'?titles+' পেজে ছবি আছে। ছবির ভেতরের বিস্তারিত বিবরণ এখনও অনুমোদিত হয়নি।':
      'Published images are available on the project page for '+titles+'. A description has not been reviewed yet.',
    links:enabled(10)?subjects.map(x=>({title:x.title,url:'/projects/'+x.id})):[],suggestions:[]};
  }
  return {title:'Pixel',lang,disabled:true,answer:lang==='bn'?'এই ছবির অনুমোদিত বিবরণ পাইনি। কোন প্রজেক্টের কথা জানতে চান?':'I don’t have a reviewed description for that image. Which project would you like to explore?',links:[],suggestions:[]};
 }
 return base;
}


// Short introductions can be delivered locally in other common visitor
// languages as well. Only insert exact names present in the public catalogue.
const introductions=[
 ['es',/\b(?:quién es|quien es|para qué|para que (?!serve)|este sitio|esta página|sus proyectos|dónde estudia)\b/i,'Este es el portafolio de {name}.','Proyectos publicados','Formación'],
 ['fr',/\b(?:qui est|à quoi sert|ce site|ses projets|où étudie)\b/i,'Voici le portfolio de {name}.','Projets publiés','Formation'],
 ['de',/\b(?:wer ist|wofür ist|diese seite|diese website|seine projekte|wo studiert)\b/i,'Dies ist das Portfolio von {name}.','Veröffentlichte Projekte','Studium'],
 ['pt',/\b(?:quem é |para que serve|este portf[oó]lio|seus projetos|onde estuda)/i,'Este é o portfólio de {name}.','Projetos publicados','Formação'],
 ['ar',/(?:من هو|من صاحب|ما هو|ما الغرض|المشاريع|ماذا يقدم|أين يدرس)/,'هذه محفظة أعمال {name}.','المشاريع المنشورة','الدراسة'],
 ['ur',/(?:کون ہے|کون ہیں|کے منصوبے|کے بارے میں|کا مقصد|کہاں پڑھ)/,'یہ {name} کا پورٹ فولیو ہے۔','شائع شدہ منصوبے','تعلیم'],
 ['zh',/(?:是谁|是誰|简介|这个网站|這個網站|他的项目|在哪里学习)/,'这里是 {name} 的个人作品集。','已发布的项目','教育背景'],
 ['ja',/(?:は誰|ですか|このサイト|の作品|の学歴)/,'{name} のポートフォリオです。','公開プロジェクト','学歴']
];
function welcomeIn(input){
 const {question,content:c,enabled=()=>true}=input;
 if(!enabled(2)||!enabled(4)||c.site.pixelTour===false||question.length>120||
   !/(?:rejvi|rijvi|samiur|portfolio|portafolio|portfólio|website|sitio|seite|site|página|proyectos|projets|projekte|projetos|الموقع|ريجفي|المشاريع|رضوی|رجوی|ویب سائٹ|网站|網站|サイト)/iu.test(question))return;
 const picked=introductions.find(([,pattern])=>pattern.test(question));
 if(!picked||!safe(c.profile?.name))return;
 const [lang,,intro,work,education]=picked;
 const pages=c.pages.filter(x=>x.visible),projects=pages.some(p=>p.id==='work')&&enabled(6)?visible(c.projects).filter(x=>x.published===true&&safe(x.title)).slice(0,3):[];
 const degree=enabled(15)&&available(c,'education')?visible(c.education).find(x=>safe(x.title)&&safe(x.institution)):undefined;
 const parts=[intro.replace('{name}',()=>c.profile.name)],links=[];
 if(projects.length){
  parts.push(work+' · '+projects.map(x=>x.title).join(', '));
  links.push({title:work,url:'/'+pages.find(x=>x.id==='work').slug});
 }
 if(degree){
  parts.push(education+' · '+degree.title+' — '+degree.institution);
  links.push({title:education,url:'/education'});
 }
 return {title:c.profile.name,lang,answer:parts.join('\n'),links:enabled(10)?links:[],suggestions:[],disabled:true,instant:true};
}

