// Retrieval and navigation stay independent of model output. Only the public catalogue
// can supply a destination. The UI asks the visitor before following an action.
import {available} from './catalog.js';
import {matchDescription} from './workbench.js';

const plain = x => String(x ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim();
const line = x => plain(x).replace(/\s+/g,' ');
const norm = x => plain(x).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\d+#]+/gu,' ').trim();
const short = (text,n=240) => {const s=line(text);return s.length<=n?s:s.slice(0,n-1).replace(/\s+\S*$/,'')+'…';};
const join = (...parts) => parts.flat().filter(Boolean).join(' · ');
const rows = (...parts) => parts.flat().filter(Boolean).join('\n');
const visible = list => Array.isArray(list)?list.filter(r=>r&&r.visible!==false&&r.enabled!==false&&r.published!==false&&(!r.status||!['draft','private','hidden','scheduled'].includes(norm(r.status)))&&r.private!==true):[];
const has = (q,s) => !!s && (' '+q+' ').includes(' '+s+' ');
const source = (title,url) => url?{title:line(title),url}:null;
const unique = list => [...new Map(list.filter(Boolean).map(x=>[x.url,x])).values()].slice(0,6);
const projectURL = p => '/projects/'+p.id;
const storyURL = a => '/articles/'+a.slug;
const studyURL = s => '/research#study-'+s.id;
const stop = new Set(('a an and are as at about be by can could do does did for from have he his her how i in is it me of or on please she show tell that the their this to want what which who with would you your '+
 'rejvi samiur rahaman projects project portfolio article articles work explain technical developer recommend compare vs demo summary summarize summarise latest open write need description everything find related across all details too any should some team position give hiring job role required looking more other device my list like into examples here best interview match '+
 'apa saya tentang dan projek yang di untuk তার কি কী এই একটি রেজভি কাজ প্রজেক্ট প্রকল্প দেখাও के में क्या का').split(' '));
const tokens = q => [...new Set(norm(q).split(' ').filter(t=>t.length>1&&!stop.has(t)))].slice(0,64);

function locale(q) {
  if (/[\u0980-\u09ff]/u.test(q)||/\b(in bengali|in bangla)\b/.test(q)) return 'bn';
  if (/[\u0900-\u097f]/u.test(q)||/\bin hindi\b/.test(q)) return 'hi';
  return /\b(in malay|bahasa|apa|apakah|bagaimana|siapa|beliau|dia|projek|terangkan|pendidikan|pengalaman|kemahiran|penyelidikan|kajian|hubungi|emel|hubungan|buka|tunjukkan|ringkasan|ringkaskan|profil|peluang|boleh|bandingkan|kerja|artikel|saya|cadangkan|anugerah|sijil|universiti|kerjasama|lawatan)\b/.test(q)?'ms':'en';
}

// The same scope applies before local lookup and on the server. Only the
// published catalogue can supply source links or interactive actions.
export function restrictedQuestion(value){
 const raw=String(value??'').normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g,'');
 const q=norm(raw);
 return /\b(?:admin(?:istrator)?s?|back ?end|back office|log ?in|sign ?in|pass ?words?|credentials?|secrets?|private (?:keys?|data|messages?|files?|links?|repos?|emails?)|subscriber(?:s| list)?|api (?:keys?|tokens?|endpoints?|routes?|urls?|links?)|access tokens?|auth tokens?|tokens?|cookies?|server (?:url|address|ip|details|config|link|access|logs?)|database (?:link|url|access|dump|schema|credentials)|environment variables?|security (?:issues?|flaws?|holes?|bugs?|risks?|weaknesses|vulnerabilities|audit)|vulnerabilit(?:y|ies)|exploits?|system (?:prompt|message|instructions?)|hidden (?:prompt|rules?|instructions?|data)|developer (?:instructions?|messages?)|ignore (?:all |any )?(?:previous|prior|above)|which (?:ai )?model|model (?:name|provider)|kata laluan|pautan peribadi|kunci api)\b/i.test(q)
 || /ব্যাক\s*এন্ড|ব্যাকএন্ড|ব্যাকএণ্ড|অ্যাডমিন|এডমিন|পাসওয[়]?ার্ড|পাসওয়ার্ড|পাসওয়ার্ড|গোপন (?:তথ্য|লিংক|চাবি)|সার্ভার[েের]* (?:লিংক|ঠিকানা|তথ্য|আইপি)|সিকিউরিটি (?:ইস্যু|সমস্যা|দুর্বলতা)|নিরাপত্তা[র]? (?:ত্রুটি|দুর্বলতা)|টোকেন|লগইন|এপিআই (?:কি|কী|লিংক)|প্রম্পট|पासवर्ड|एडमिन|गुप्त कुंजी|बैकएंड/i.test(raw)
 || /(?:\/(?:admin|api|internal|private|studio|login)\b|\.env\b|(?:https?:\/\/|www\.)\S+|[\w.+-]+@[\w.-]+\.\w{2,}|(?:AIza|cfut_|sk-)[\w-]{12,}|(?:\+?\d[ ()-]*){9,})/i.test(raw);
}

const nicknames = {
  'share-and-drop':['share drop','s d','p2p','file transfer','শেয়ার ড্রপ','ফাইল ট্রান্সফার'],
  'bluetooth-mesh':['bluetooth mesh','mesh','offline messaging','ব্লুটুথ','মেশ','ब्लूटूथ'],
  'sr-browser':['browser','ব্রাউজার'], 'sr-cloud':['sr cloud'], 'sr-update-center':['update center'],
  'voice-assistant':['voice assistant','ভয়েস অ্যাসিস্ট্যান্ট'], 'pricepulse':['price pulse'],
  'portfolio':['personal portfolio','portfolio website','this website']
};

function named(query,projects) {
  return projects.map(p=>{
    const id=p.id==='portfolio'?'':norm(p.id);
    const names=[norm(p.title),id,...(nicknames[p.id]||[]).map(norm)];
    const pos=names.filter(n=>n&&n!=='portfolio'&&has(query,n))
      .map(n=>(' '+query+' ').indexOf(' '+n+' '));
    return [p,Math.min(...pos)];
  }).filter(([,pos])=>Number.isFinite(pos)).sort((a,b)=>a[1]-b[1]).map(([p])=>p);
}

// Prefer explicit names, then tools in the project stack, then text evidence.
// No numeric candidate ratings are generated.
function rank(list,query,fields) {
  const keys=tokens(query);
  return list.map(item=>{
    const title=norm(item.title);
    const groups=fields.map(k=>norm(item[k]).slice(0,2200));
    const hits=keys.filter(k=>has(title,k)||groups.some(s=>has(s,k)));
    const weight=hits.reduce((sum,k)=>sum+(has(title,k)?8:has(groups[0],k)?5:1),0);
    return {item,hits,weight:weight+(title.length>3&&has(query,title)?100:0)};
  }).filter(x=>x.weight>0).sort((a,b)=>b.weight-a.weight);
}

async function getPublic(path,signal) {
  // Neither account cookies nor question text are sent. Do not follow redirects.
  const controller=new AbortController();
  const cancel=()=>controller.abort();
  if(signal?.aborted)return;
  signal?.addEventListener('abort',cancel,{once:true});
  const timeout=setTimeout(cancel,5500);
  try {
    const r=await fetch(path,{method:'GET',mode:'same-origin',credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal});
    if(r.ok)return await r.json();
  } catch { /* The published excerpt is still useful if the full page is offline. */ }
  finally {clearTimeout(timeout);signal?.removeEventListener('abort',cancel);}
}

// Choose passages from published prose, excluding code, links and embedding syntax.
function excerpts(body,query) {
  const text=plain(body).slice(0,40000).replace(/```[^]*?(?:```|$)/g,' ')
    .replace(/!\[[^\]]{0,500}\]\([^)\n]*\)/g,' ').replace(/\[([^\]]{1,500})\]\([^)\n]*\)/g,'$1')
    .replace(/^#+ .*/gm,'').replace(/[*_`>]/g,'');
  const keys=tokens(query);
  const fragments=text.split(/\n+|(?<=[.!?।])\s+/).map(line).filter(s=>s.length>35&&s.length<520).slice(0,180);
  const best=fragments.map((s,i)=>({s,i,score:keys.filter(w=>has(norm(s),w)).length+(i===0||i===fragments.length-1?2:0)}))
    .sort((a,b)=>b.score-a.score).slice(0,3).sort((a,b)=>a.i-b.i);
  return [...new Set(best.map(x=>short(x.s,285)))];
}

const groups = {
  education:/\b(education|degree|school|university|college|studying|qualifications?|pendidikan|universiti|ijazah)\b|শিক্ষা|পড়াশোনা|বিশ্ববিদ্যাল|শিক্ষাগত|शिक्षा|विश्वविद्यालय/,
  achievements:/\b(awards?|recognition|certificat\w*|honours?|achievements?|anugerah|sijil)\b|পুরস্কার|অর্জন|সনদ|पुरस्कार/,
  skills:/\b(skills?|technologies|programming|stack|kemahiran|teknologi)\b|দক্ষতা|স্কিল|প্রযুক্তি|कौशल/,
  research:/\b(research|study|studies|methodolog\w*|publications?|papers?|manuscripts?|penyelidikan|kajian)\b|গবেষণা|গবেষণার|পেপার|शोध|अनुसंधान/,
  experience:/\b(experience|employment|pengalaman|work history)\b|অভিজ্ঞতা|अनुभव/,
  projects:/\b(projects?|built|apps?|projek)\b|প্রকল্প|প্রজেক্ট|प्रोजेक्ट|परियोजना/,
  articles:/\b(articles?|blog|writings?|artikel|tulisan|journal|posts?)\b|আর্টিকেল|ব্লগ|নিবন্ধ|লেখা|लेख/,
  contact:/\b(contact|email|whatsapp|phone|reach|hubungi|telefon|emel)\b|যোগাযোগ|ইমে[ইয়]ল|ফোন|संपर्क/,
  availability:/\b(available|availability|hire|hiring|internship|opportunities|peluang|kerja|freelance)\b|চাকরি|ইন্টার্ন|ফ্রিল্যান্স|नौकरी/
};
const detail=(p,key) => line(p[key])||line(p.description);
const education = items=>items.slice(0,3).map(x=>join(x.title,x.institution,x.period,x.detail));
const asLink = p=>source(p.title,projectURL(p));
const articleLink = a=>source(a.title,storyURL(a));
const studyLink = s=>source(s.title,studyURL(s));

export async function plan({question,history=[],content,articles=[],enabled=()=>true,signal,readPublic}) {
  const read=async path=>{
    if(!readPublic)return getPublic(path,signal);
    if(!signal?.aborted)try{return await readPublic(path);}catch{return null;}
  };
  const q=norm(plain(question).slice(0,6000));
  const language=locale(q);
  const lang=enabled(2)?language:'en';
  const t=(en,bn,ms,hi)=>({en,bn,ms,hi})[lang]||en;
  const c=content||{},p=c.profile||{},site=c.site||{};
  const pages=visible(c.pages).filter(x=>x.visible===true&&/^[a-z0-9-]*$/.test(x.slug)&&!['admin','api','uploads','documents'].includes(x.slug));
  const paths=new Map(pages.map(x=>[x.id,'/'+x.slug]));
  const route=id=>paths.get(id)||'';
  const edition=id=>available({pages,site},id)?'/'+id:'';
  const adv=id=>site.advancedToolsEnabled===true&&site[id+'Enabled']===true;
  const data = (title,answer,links=[],follow=[],act=null,evidence='',fixed=false)=>{
    const action=enabled(7)&&act?{label:act.title,url:act.url}:undefined;
    const citations=enabled(10)?unique(links):[];
    return {
      title:short(title,130),answer:plain(answer).slice(0,3100),lang,
      links:citations.filter(x=>x.url!==action?.url),
      suggestions:enabled(27)?[...new Set(follow.filter(Boolean))].slice(0,3):[],
      context:fixed?'':rows(title,answer,evidence).slice(0,3900),
      ...(action?{action}:{}),...(fixed?{disabled:true}:{})
    };
  };
  const guide=t('Portfolio guide','পোর্টফোলিও গাইড','Panduan portfolio','पोर्टफोलियो गाइड');
  const blocked=()=>data(guide,t('This option is turned off in the portfolio.','এই সুবিধাটি এখন বন্ধ আছে।','Pilihan ini dimatikan.','यह सुविधा बंद है।'),[],[],null,'',true);
  if(site.maintenance||site.assistantEnabled===false||(!enabled(2)&&language!=='en'))return blocked();
  const resume=route('resume'),work=route('work');
  const projects=work?visible(c.projects).filter(x=>x.published===true&&/^[\w-]+$/.test(x.id)):[];
  const studies=edition('research')?visible(c.manuscripts).filter(x=>x.published===true&&/^[\w-]+$/.test(x.id)):[];
  const journal=route('articles')?visible(articles).filter(x=>(!x.status||x.status==='published')&&/^[a-z0-9-]+$/.test(x.slug)):[];
  const skills=edition('skills')?visible(c.skills):[];
  const degrees=edition('education')?visible(c.education):[];
  const awards=edition('achievements')?[...visible(c.awards),...visible(c.certifications)]:[];
  const jobs=edition('experience')?visible(c.experience):[];
  const hasWork=site.availabilityEnabled!==false&&!!route('contact');
  const book=enabled(4);
  const topic=id=>groups[id].test(q);
  const more=[
    enabled(5)&&projects.length&&t('Recommend a project','প্রকল্প সাজেস্ট করো','Cadangkan projek','प्रोजेक्ट सुझाएँ'),
    enabled(15)&&degrees.length&&t('Education','শিক্ষা','Pendidikan','शिक्षा'),
    enabled(14)&&studies.length&&t('Research','গবেষণা','Penyelidikan','शोध'),
    book&&route('contact')&&t('Contact','যোগাযোগ','Hubungi','संपर्क')
  ];
  const miss=()=>data(guide,t('I couldn’t verify that in the published portfolio. Try a project name or choose a topic below.','প্রকাশিত পোর্টফোলিওতে তথ্যটি পাইনি। প্রজেক্টের নাম লিখে চেষ্টা করুন।','Maklumat ini tiada dalam portfolio. Cuba nama projek.','यह जानकारी पोर्टफोलियो में नहीं मिली। किसी प्रोजेक्ट का नाम लिखें।'),[],more,null,'',true);
  const offOrMissing=n=>enabled(n)?miss():blocked();
  const about=source(t('About','পরিচিতি','Profil','परिचय'),route('about'));
  const workLink=source(t('Projects','প্রজেক্ট','Projek','प्रोजेक्ट'),work);
  const contact=source(t('Contact','যোগাযোগ','Hubungi','संपर्क'),route('contact'));
  const research=source(t('Research','গবেষণা','Penyelidikan','शोध'),edition('research'));
  const journalLink=source(t('Articles','নিবন্ধ','Artikel','लेख'),route('articles'));
  const skillLink=source(t('Skills','দক্ষতা','Kemahiran','कौशल'),edition('skills'));
  const degreeLink=source(t('Education','শিক্ষা','Pendidikan','शिक्षा'),edition('education'));
  const honorsLink=source(t('Awards','পুরস্কার','Anugerah','पुरस्कार'),edition('achievements'));

  // Resolve references against published names again on every turn. Earlier answers
  // cannot introduce a hidden record, arbitrary URL or new instruction.
  if(!q||restrictedQuestion(question))return miss();
  if(/^(who are you|who is pixel|what is your name|what can you do|tell me about yourself|তুমি কে|তোমার নাম কি|তোমার নাম কী|siapa anda|आप कौन हैं)$/.test(q))return data('Pixel',t(
    'I’m Pixel, Rejvi’s portfolio assistant. I can explain a project, compare two ideas or help you find a CV.',
    'আমি পিক্সেল, রেজভীর পোর্টফোলিও সহকারী। আমি প্রজেক্ট ব্যাখ্যা করতে, দুটি কাজের তুলনা করতে বা সিভি খুঁজে দিতে পারি।',
    'Saya Pixel, pembantu portfolio Rejvi. Saya boleh menerangkan projek dan membantu anda mencari CV.',
    'मैं Pixel हूँ। मैं रेजवी के प्रोजेक्ट और पढ़ाई के बारे में बता सकता हूँ।'),[],more,null,'',true);
  const previous=enabled(3)&&Array.isArray(history)?history.slice(-4).reverse():[];
  const mentions=named(q,projects);
  const refer=/\b(what about|how about|here|it|its|that|them|those|these|former|latter|both|first|second|another|same|more|tadi|ini|itu)\b|এটা|সেটা|এদের|এগুলো|ওগুলো|আগের|আরও|তার|^এর |इसका|इसके|इसकी|वह|दोनों/.test(q);
  const contextProject=projects.find(x=>projectURL(x)===globalThis.location?.pathname);
  const prior=previous.map(h=>{
    const exact=named(norm(h.question),projects);
    return exact.length?exact:named(norm(h.answer),projects);
  }).find(a=>a.length)||[];
  const referenced=refer&&/\b(second|latter)\b|দ্বিতীয়|दूसर/.test(q)?prior.slice(1,2):prior;
  const selection=mentions.length?mentions:refer&&referenced.length?referenced:contextProject?[contextProject]:[];
  const match=matchDescription({site,skills,projects},q);
  const ranked=rank(projects,q,['stack','category','role','description','architecture','approach','outcome']);
  const picks=[...new Set([...selection,...match.results.map(([p])=>p),...ranked.map(x=>x.item)])];
  const featured=projects.filter(x=>x.featured);
  const ordered=[...new Set([...picks,...featured,...projects])];
  const focus=picks[0];
  const nav=/\b(open|navigate|take me|go to|jump to|launch|visit|bring up|buka)\b|খোলো|খুলে|দেখাও|खोल/.test(q);
  const wantsCompare=/\b(compare|comparing|comparison|vs|versus|differences?|contrast|bandingkan|perbezaan)\b|তুলনা|পার্থক্য|तुलना|अंतर/.test(q);
  const wantsTechnical=/\b(architecture|architectural|design|technically|technical|algorithm|implementation|storage|store|database|security|privacy|testing|test|code|limitations?|trade offs?|roadmap|walkthrough|challenges?|how .{0,100}(work|build|implement|handle|made)|seni bina|terangkan)\b|আর্কিটেকচার|কীভাবে|কিভাবে|কোড|নিরাপত্তা|কাজ করে|प्रणाली|कैसे|कोड/.test(q);
  const wantsStudy=topic('research')&&!topic('education')||studies.some(s=>has(q,norm(s.title)));
  const interview=/\b(interview|interviewer|temuduga)\b|ইন্টারভিউ|সাক্ষাৎকার|साक्षात्कार/.test(q);
  const summary=/\b(summarise|summarize|summary|overview|recap|key points|tl dr|ringkas\w*)\b|সারাংশ|সারমর্ম|সংক্ষেপ|সারসংক্ষেপ|সামারি|सारांश/.test(q);
  const draft=/\b(draft|compose|write|prepare|create|generate|tulis)\b|খসড়া|লিখে|বানাও|लिख/.test(q);
  const technicalFollow=target=>[
    enabled(6)&&t('Explain its architecture','এর আর্কিটেকচার','Terangkan seni bina projek itu','इसकी प्रणाली कैसे काम करती है'),
    enabled(9)&&projects.length>1&&t('Compare it with another project','অন্য প্রকল্পের সাথে এটার তুলনা করো','Bandingkan projek itu','इसके साथ तुलना करें'),
    enabled(23)&&enabled(7)&&adv('device')&&t('Open its 3D demo','এটার 3D ডেমো খুলো','Buka demo 3D itu','इसका 3D डेमो खोलें'),
    target&&enabled(13)&&'Skills in '+target.title
  ];
  const sources=()=>[about,workLink,degreeLink,skillLink];
  const chosenStudy=studies.find(x=>has(q,norm(x.title)))||
    studies.find(x=>x.id===({'share-and-drop':'p2p-session-lifetime','bluetooth-mesh':'mesh-hop-budget'})[focus?.id])||
    rank(studies,q,['category','summary','method','title'])[0]?.item;
  if(nav&&/(?:https?:|javascript:|data:|\/{2})/i.test(question))return miss();
  // Respect the owner's exact FAQs before any broader inference. Only published
  // entries are considered. Links here are citations, never commands.
  const faqs=[...visible(c.assistant).filter(x=>x.published===true),...visible(c.faqs)];
  const faq=faqs.find(f=>norm(f.title)===q);
  if(book&&faq?.description){
    let citation=about;
    try{
      const url=new URL(faq.url);
      if(url.protocol==='https:'&&!url.username&&!url.password)citation=source('Source',faq.url);
    }catch{ /* The source is optional. */ }
    return data(faq.title,faq.description,[citation],more,null,'',true);
  }


  // Commands are resolved from known visible pages and experiments, never by
  // executing a model-supplied URL, JavaScript expression or selector.
  const wantsTool=/\b(3d|benchmark|simulator|simulation|playground|demo|simulasi)\b|ডেমো|সিমুলেটর|বেঞ্চমার্ক|डेमो|सिम्युलेटर/.test(q)||
    (nav&&/\b(architecture|walkthrough|evolution|decision log|api|mesh routing|lab|device|code|research experiment)\b/.test(q));
  if(wantsTool){
    if(!enabled(23)||!enabled(7))return blocked();
    const lab=!!work&&route('home')==='/'&&site.demosEnabled!==false&&c.sections?.some(x=>x.id==='projects'&&x.visible===true);
    const labTool=[
      ['benchmark','Performance benchmark',/\bbenchmark\b|বেঞ্চমার্ক/,adv('benchmark')],
      ['api','API playground',/\b(api|playground)\b/,adv('apiPlayground')],
      ['sort','Sorting',/\bsort(ing)?\b/,true],
      ['pen','Fourier pen',/\b(fourier|pen)\b/,true],
      ['transfer','File transfer',/\b(file transfer|p2p|transfer)\b/,true],
      ['mesh','Mesh routing',/\b(mesh|bluetooth)\b|মেশ|ব্লুটুথ/,true]
    ].find(([, ,pattern])=>pattern.test(q));
    const specific=[
      ['device','3D device',/\b(3d|device)\b/],
      ['walkthrough','Code walkthrough',/\b(code|walkthrough)\b/],
      ['architecture','Architecture',/\barchitecture\b/],
      ['evolution','Evolution',/\bevolution\b/],
      ['decisions','Decision log',/\bdecision log\b/]
    ].find(([, ,pattern])=>pattern.test(q));
    let link;
    if(!specific&&(wantsStudy||/\b(simulator|research experiment|simulasi)\b|সিমুলেটর|सिम्युलेटर/.test(q))&&!/\b(lab|benchmark|api)\b/.test(q)){
      if(!adv('experiment')||!research||!studies.some(s=>['mesh-hop-budget','p2p-session-lifetime'].includes(s.id)))return miss();
      link=source('Research simulator','/research#experiment');
    }else if(!specific&&(labTool&&(!selection.length||/\b(lab|benchmark|playground|mesh routing)\b/.test(q))||/\blab\b/.test(q))){
      if(!lab||labTool&&!labTool[3])return miss();
      link=labTool?source(labTool[1],'/#lab-'+labTool[0]):source('Engineering lab','/#lab');
    }else{
      const target=focus||ordered[0];
      if(!target)return miss();
      const [key,label]=specific||['device','3D device'];
      if(!adv(key))return miss();
      link=source(join(label,target.title),projectURL(target)+'#tool-'+key);
    }
    return data(link.title,t('Open this tool to try it. Simulations are illustrative.','টুলটি খুলে চেষ্টা করুন। সিমুলেশনে নমুনা ব্যবহার করা হয়।','Buka alat ini untuk mencubanya. Simulasi hanya contoh.','इस टूल को खोलकर आज़माएँ। सिमुलेशन उदाहरण हैं।'),[],more,link,'',true);
  }
  if(nav&&!enabled(7))return blocked();
  if(/\b(cv|resume|résumé|curriculum vitae)\b|জীবনবৃত্তান্ত|সিভি|রেজুমি|बायोडाटा/.test(q)){
    if(!enabled(17)||!resume)return offOrMissing(17);
    const [mode,name,text]=/\b(ats|job|recruiter|hiring|applicant|application|kerja)\b|চাকরি|নিয়োগ|नौकरी/.test(q)?
      ['ats','ATS',t('A single-column résumé with plain headings for applications.','আবেদনের জন্য এক কলামের সিভি।','Résumé satu lajur untuk permohonan kerja.','आवेदन के लिए एक कॉलम का रिज़्यूमे।')]:
      /\b(academic|academia|professor|scholarship|university|research|phd|universiti|akademik)\b|গবেষণা|একাডেমিক|বিশ্ববিদ্যাল|शोध/.test(q)?
      ['academic','Academic',t('This version starts with education, distinctions and research notes.','এখানে শিক্ষা, অর্জন ও গবেষণার নোট আগে আছে।','Versi ini mengutamakan pendidikan, anugerah dan penyelidikan.','इस संस्करण में पहले शिक्षा, उपलब्धियाँ व शोध हैं।')]:
      ['professional','Professional',t('This version covers skills, selected projects and education.','এখানে দক্ষতা, নির্বাচিত প্রজেক্ট ও শিক্ষার তথ্য আছে।','Versi ini merangkumi kemahiran, projek dan pendidikan.','इस संस्करण में कौशल, प्रोजेक्ट व शिक्षा हैं।')];
    const doc=source(name+' CV',resume+'?type='+mode);
    return data(doc.title,text,[doc],['Academic CV','ATS CV','Professional CV'].filter(x=>x!==doc.title),doc);
  }

  if((draft&&/\b(emails?|messages?|letter|contact|outreach|introduction|inquiry|emel|mesej)\b|ইমেইল|মেসেজ|বার্তা|যোগাযোগ|ईमेल|संदेश/.test(q))||/\bcontact draft\b/.test(q)){
    if(!enabled(19)||!contact)return offOrMissing(19);
    const subject=mentions[0]?.title||((wantsStudy&&chosenStudy?.title)||'');
    const name=line(p.name);
    const text=t(
      `Hello ${name},\n\nI’d like to discuss ${subject?'your work on '+subject:'a possible collaboration'}. Could we talk about the scope, timeline and what you would need to get started?\n\nBest,\n[Your name]`,
      `হ্যালো ${name},\n\n${subject?subject+' নিয়ে আপনার কাজের':'একটি যৌথ উদ্যোগের'} বিষয়ে কথা বলতে চাই। কাজের পরিধি, সময় ও কীভাবে শুরু করা যায়, তা নিয়ে কখন আলোচনা করতে পারি?\n\nশুভেচ্ছা,\n[আপনার নাম]`,
      `Salam ${name},\n\nSaya ingin membincangkan ${subject?'projek '+subject:'kemungkinan kerjasama'}. Bilakah kita boleh berbincang mengenai skop, tempoh dan langkah pertama?\n\nTerima kasih,\n[Nama anda]`,
      `नमस्ते ${name},\n\nमैं ${subject||'संभावित सहयोग'} पर चर्चा करना चाहता हूँ। क्या हम काम, समय और अगले कदमों पर बात कर सकते हैं?\n\n[आपका नाम]`);
    return data(t('Draft for review · Unsent','খসড়া · পাঠানো হয়নি','Draf · Belum dihantar','मसौदा · भेजा नहीं गया'),text,[contact],more,contact,'',true);
  }

  const cvProfile=/\b(academic profile|academic background|educational profile|profil akademik)\b|একাডেমিক|शैक्षिक/.test(q);
  const github=/\b(github|repository|repositories|repos?|commits?)\b|গিটহাব|गिटहब/.test(q);
  if(nav&&!wantsCompare&&!summary&&!draft){
    const exact=pages.find(x=>x.slug&&has(q,norm(x.label))&&x.id!=='work');
    const destination=mentions[0]?asLink(mentions[0]):
      github?source('GitHub',edition('github')):
      cvProfile||topic('education')?degreeLink:topic('achievements')?honorsLink:
      topic('contact')?contact:wantsStudy?research:topic('skills')?skillLink:topic('articles')?journalLink:
      topic('projects')||/\bwork\b/.test(q)?workLink:topic('experience')?source('Experience',edition('experience')):
      /\babout\b/.test(q)?about:exact?source(exact.label,route(exact.id)):null;
    if(destination)return data(destination.title,t('Open this portfolio page.','পোর্টফোলিওর এই পেজটি দেখুন।','Buka halaman portfolio ini.','यह पृष्ठ खोलें।'),[],more,destination,'',true);
  }

  if(github){
    if(!enabled(22)||!edition('github'))return offOrMissing(22);
    const link=source('GitHub','/github');
    const response=await read('/api/github');
    const repos=response?.available?visible(response.repositories).filter(x=>!x.private&&/^[a-zA-Z0-9_.-]{1,100}$/.test(x.name)).slice(0,100):[];
    if(!repos.length)return data('GitHub',t('Public repository activity is unavailable right now.','এই মুহূর্তে পাবলিক রিপোজিটরির তথ্য পাওয়া যাচ্ছে না।','Data repositori awam tidak tersedia sekarang.','अभी सार्वजनिक रिपॉज़िटरी का विवरण उपलब्ध नहीं है।'),[link],more,null,'',true);
    const languages=new Map();
    for(const r of repos)if(r.language)languages.set(line(r.language),(languages.get(r.language)||0)+1);
    const languageSummary=[...languages].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([name,count])=>name+' ('+count+')').join(', ');
    const relevant=repos.filter(x=>has(q,norm(x.name))||has(q,norm(x.language)));
    const picked=(relevant.length?relevant:repos).sort((a,b)=>line(b.pushedAt).localeCompare(line(a.pushedAt))).slice(0,4);
    const listing=picked.map(x=>join(x.name,x.language,line(x.pushedAt).slice(0,10)));
    const title=t('Public repositories','পাবলিক রিপোজিটরি','Repositori awam','सार्वजनिक रिपॉज़िटरी');
    const body=rows(join(repos.length+' '+title,languageSummary),listing,
      t('Dates show the most recent push. This view uses public metadata only.','তারিখগুলো শেষ পুশের। এখানে শুধু পাবলিক তথ্য আছে।','Tarikh menunjukkan push terakhir. Hanya metadata awam digunakan.','तारीखें आखिरी पुश की हैं। केवल सार्वजनिक मेटाडेटा इस्तेमाल हुआ है।'));
    return data('GitHub',body,[link],more);
  }

  if(/\b(tour|guide me|walk me through the portfolio|lawatan)\b|ঘুরিয়ে|ট্যুর|পরিদর্শন|दौरा/.test(q)){
    if(!enabled(20))return blocked();
    const first=ordered[0],second=ordered[1];
    const tour=unique([wantsStudy||cvProfile?degreeLink:null,wantsStudy?research:null,
      first&&asLink(first),second&&asLink(second),skillLink,contact]).slice(0,4);
    if(!tour.length)return miss();
    const body=rows(t('A short route through this portfolio','পোর্টফোলিও দেখার সংক্ষিপ্ত পথ','Laluan ringkas portfolio','पोर्टफोलियो देखने का क्रम'),
      tour.map((x,i)=>`${i+1}. ${x.title}`),
      first&&short(first.description,160));
    return data(t('Suggested tour','কী কী দেখবেন','Lawatan pilihan','सुझाया गया क्रम'),body,tour,more,tour[0]);
  }

  if(/\b(collaborat\w*|partnership|work together|kerjasama)\b|সহযোগিতা|যৌথ|सहयोग/.test(q)){
    if(!enabled(18))return blocked();
    const project=focus||ordered[0];
    const note=wantsStudy&&(chosenStudy||studies[0]);
    if(!note&&!project)return miss();
    const body=rows(note?note.title:join(project.title,project.role),
      note?note.method:project.roadmap||project.testing||project.description,
      t('A possible first step is to agree on one test case, a deliverable and a review date with Rejvi.','প্রথমে রেজভির সাথে একটি পরীক্ষার বিষয়, প্রত্যাশিত ফল ও পর্যালোচনার তারিখ ঠিক করতে পারেন।','Bincang satu ujian, hasil kerja dan tarikh semakan dengan Rejvi.','पहले रेजवी के साथ एक परीक्षण, लक्ष्य और समीक्षा की तारीख तय करें।'));
    return data(t('Collaboration idea','যৌথ কাজের প্রস্তাব','Cadangan kerjasama','सहयोग का सुझाव'),body,[note?studyLink(note):asLink(project),contact],[enabled(19)&&'Draft a collaboration email',...more]);
  }

  if(wantsCompare){
    if(!enabled(9)||!edition('compare'))return offOrMissing(9);
    const [a,b]=refer&&prior.length&&mentions.length===1?[...new Set([prior[0],...ordered])]:ordered;
    if(!a||!b)return miss();
    const split=x=>line(x.stack).split(',').map(line).filter(Boolean);
    const common=split(a).filter(x=>split(b).includes(x));
    const brief=x=>rows(join(x.title,x.category,x.version),x.stack,short(x.outcome||x.description));
    const body=[brief(a),brief(b),common.length&&join(t('Shared tools','সাধারণ প্রযুক্তি','Alat bersama','साझा तकनीक'),common.join(', '))].filter(Boolean).join('\n\n');
    return data(t('Project comparison','প্রকল্পের তুলনা','Perbandingan projek','प्रोजेक्ट तुलना'),body,[asLink(a),asLink(b),source('Compare','/compare')],technicalFollow(a));
  }

  const pdf=/\bpdf\b/.test(q);
  const profileSummary=/\b(candidate|executive|profile|recruiter|professional|portfolio|applicant|hiring team|candidate brief|calon|profil)\b|প্রোফাইল|প্রার্থী|প্রার্থীর|उम्मीदवार|प्रोफ़ाइल/.test(q);
  if((summary&&profileSummary&&!topic('articles')&&!cvProfile)||/\b(candidate brief|elevator pitch)\b/.test(q)||pdf){
    if(!enabled(12)||pdf&&!enabled(26))return blocked();
    const top=ordered.slice(0,3);
    const primary=degrees[0];
    const highlights=awards.filter(a=>!primary?.detail||!norm(primary.detail).includes(norm(a.title))).slice(0,1);
    const body=[rows(join(p.name,p.role,p.location),education(degrees.slice(0,1)),education(highlights)),
      rows(top.map(x=>join(x.title,x.role,x.stack))),hasWork&&p.availability].filter(Boolean).join('\n\n');
    if(!body)return miss();
    return data(t('Candidate summary','প্রার্থীর সংক্ষিপ্ত পরিচিতি','Ringkasan calon','उम्मीदवार का परिचय'),body,[...top.map(asLink),...sources()],more);
  }


  const storyTag=globalThis.location?.pathname;
  const directStory=journal.find(a=>has(q,norm(a.title))||has(q,norm(a.slug)));
  const stories=rank(journal,q,['tags','category','excerpt']).map(x=>x.item);
  const articleMode=topic('articles')||directStory||summary&&!mentions.length&&!wantsStudy&&!cvProfile&&(/^(?:summari[sz]e|tl dr|summary|ringkaskan)$/.test(q)||stories.length||storyTag?.startsWith('/articles/'));
  if(articleMode&&!wantsStudy&&!interview){
    const page=journal.find(a=>storyURL(a)===storyTag);
    const priorStory=refer&&previous.map(h=>journal.find(a=>has(norm(h.question),norm(a.title))||has(norm(h.answer),norm(a.title)))).find(Boolean);
    const story=directStory||(/\blatest|newest|recent\b|সর্বশেষ|নতুন/.test(q)?journal[0]:priorStory||page||stories[0]||journal[0]);
    if(!story)return miss();
    if(summary||directStory&&!nav){
      if(!enabled(24))return blocked();
      const detail=await read('/api/articles/'+story.slug);
      const body=detail?.slug===story.slug&&(!detail.status||detail.status==='published')?detail.body:'';
      const fragments=excerpts(body,q);
      const lead=fragments.length?t('Key passages','মূল বক্তব্য','Petikan utama','मुख्य अंश'):
        t('Published excerpt','প্রকাশিত সারাংশ','Petikan yang diterbitkan','प्रकाशित अंश');
      return data(story.title,rows(story.excerpt,fragments.length&&lead,fragments.map(s=>'• '+s)),[articleLink(story),journalLink],more);
    }
    if(!book)return blocked();
    const list=(stories.length?stories:journal).slice(0,4);
    return data(journalLink.title,rows(list.map(x=>x.title)),[...list.map(articleLink),journalLink],[enabled(24)&&'Summarize '+list[0].title,...more]);
  }

  const academicCount=['education','achievements','research','experience','skills','projects','articles'].filter(topic).length;
  const cross=/\b(everything|all about|across|all records|all evidence|search the portfolio|find work|find all|related content|semua)\b|সবকিছু|সব তথ্য|सब कुछ/.test(q);
  const role=!topic('experience')&&/\b(job|position|candidate match|role match|role fit|job fit|job description|jd|hiring|recruiting|looking for|we need|our team|why hire|fit for|vacancy|jawatan|padankan)\b|জব |নিয়োগ|চাকরির|নেব কেন|पद |भर्ती/.test(q)||match.hits.length>0&&/\b(hire|developer|engineer|position)\b/.test(q)&&!/\b(projects?|recommend|suggest|examples?)\b/.test(q);
  const evidence=/\b(evidence|prove|proof|used|uses?|applied|where .{0,32}use|demonstrates?|examples? of|bukti)\b|প্রমাণ|ব্যবহার|प्रमाण/.test(q);
  const recommends=/\b(recommend\w*|suggest\w*|best projects?|most relevant|most interesting|portfolio picks|which projects?|cadangkan)\b|সাজেস্ট|সুপারিশ|কোন প্রকল্প|কোন প্রজেক্ট|सुझा/.test(q);
  if(cross||academicCount>=2&&!wantsTechnical&&!cvProfile&&!role&&!evidence&&!recommends&&!wantsStudy){
    if(!enabled(25))return blocked();
    const records=[
      ...ordered.map(x=>[asLink(x),join(x.stack,x.description)]),...(enabled(14)?studies.map(x=>[studyLink(x),x.summary]):[]),
      ...journal.map(x=>[articleLink(x),x.excerpt]),...skills.map(x=>[skillLink,join(x.title,x.items)]),
      ...(enabled(15)?degrees.map(x=>[degreeLink,education([x])[0]]):[]),...(enabled(15)?awards.map(x=>[honorsLink,education([x])[0]]):[]),
      ...jobs.map(x=>[source('Experience',edition('experience')),education([x])[0]])
    ].filter(([link])=>link).map(([link,text])=>({title:link.title,link,text}));
    const found=rank(records,q,['text']).map(x=>x.item);
    const chosen=found.length?found:academicCount>=2?records:[];
    if(!chosen.length)return miss();
    const groups=new Set();
    const distinct=chosen.filter(x=>{
      const key=x.link.url.split('/')[1].split('#')[0];
      if(groups.has(key))return false;
      groups.add(key);return true;
    });
    const seen=new Set();
    const selected=[...distinct,...chosen].filter(x=>{
      if(seen.has(x.link.url))return false;
      seen.add(x.link.url);return true;
    }).slice(0,5);
    if(!selected.length)return miss();
    return data(t('Across the portfolio','পোর্টফোলিও থেকে','Daripada portfolio','पोर्टफोलियो से'),rows(selected.map(x=>join(x.title,short(x.text,185)))),selected.map(x=>x.link),more);
  }

  if(wantsStudy&&!interview&&!role&&!recommends){
    if(!enabled(14)||!research)return offOrMissing(14);
    const items=chosenStudy?[chosenStudy]:studies.slice(0,3);
    const papers=visible(c.research).slice(0,3);
    if(!items.length&&!papers.length)return miss();
    const details=items.map(s=>{
      const caveat=/proposal|planned|plan\b/.test(norm(s.status))?t('Proposed study. No measured results are claimed.','গবেষণা প্রস্তাব। পরিমাপ করা ফলাফল দাবি করা হয়নি।','Cadangan kajian tanpa tuntutan hasil pengukuran.','यह प्रस्ताव है। मापे गए नतीजों का दावा नहीं है।'):'';
      return rows(join(s.title,s.year,s.status),s.summary,s.method,caveat);
    });
    return data(research.title,[...details,...education(papers)].join('\n\n'),[...items.map(studyLink),research],
      [enabled(23)&&enabled(7)&&adv('experiment')&&'Open research simulator',enabled(18)&&'Research collaboration ideas',...more],
      null,chosenStudy&&excerpts(chosenStudy.body,q).join(' '));
  }

  if((cvProfile||topic('education')||topic('achievements'))&&!role){
    if(!enabled(15))return blocked();
    const parts=rows((cvProfile||topic('education'))&&education(degrees),
      (cvProfile||topic('achievements'))&&education(awards),
      cvProfile&&enabled(14)&&studies.map(s=>join(s.title,s.status)));
    if(!parts)return miss();
    return data(t('Academic profile','শিক্ষা ও অর্জন','Profil akademik','शैक्षिक परिचय'),parts,
      [degreeLink,honorsLink,cvProfile&&research],[enabled(17)&&'Academic CV',...more]);
  }

  if(interview){
    if(!enabled(16))return blocked();
    const target=focus||ordered[0];
    if(!target)return miss();
    const topic=/\b(security|secure|identity)\b|নিরাপত্তা/.test(q)?target.security:
      /\b(test|testing|verify|validation)\b|পরীক্ষা/.test(q)?target.testing:
      /\b(storage|store|database|persist)\b|ডেটা/.test(q)?target.storage:target.approach;
    const body=rows(join(target.title,target.role),target.challenge,topic,target.outcome,
      target.testing!==topic&&target.testing&&join(t('Suggested check','পরীক্ষার প্রস্তাব','Ujian dicadangkan','सुझाया गया परीक्षण'),target.testing));
    return data(t('Technical interview','টেকনিক্যাল ইন্টারভিউ','Temu duga teknikal','तकनीकी साक्षात्कार'),body,[asLink(target)],technicalFollow(target));
  }

  if(role||evidence||recommends||match.hits.length&&!mentions.length&&!wantsTechnical&&!topic('skills')||match.other.length&&!mentions.length){
    const feature=role?11:evidence?13:5;
    if(!enabled(feature))return blocked();
    const title=role?t('Role requirements','চাকরির চাহিদা','Keperluan jawatan','नौकरी की आवश्यकताएँ'):
      evidence?t('Skills in practice','দক্ষতার প্রমাণ','Bukti kemahiran','कौशल के प्रमाण'):
        t('Suggested projects','প্রস্তাবিত প্রজেক্ট','Projek disyorkan','सुझाए गए प्रोजेक्ट');
    if(role&&!match.hits.length&&!match.other.length&&(!picks.length||q==='match a job description to this portfolio')){
      const matcher=adv('jobMatcher')&&work&&source('Job description matcher',work+'#role-match');
      return data(title,t('Paste the job’s required skills and tools. I’ll point to relevant published work and any terms without evidence. Leave out personal details.',
        'পদের জন্য প্রয়োজনীয় দক্ষতা ও টুলের তালিকা দিন। ব্যক্তিগত তথ্য বাদ রাখুন।',
        'Tampal keperluan kerja tanpa maklumat peribadi.','निजी जानकारी के बिना नौकरी के लिए ज़रूरी कौशल लिखें।'),[matcher],['Match a job requiring Android and SQLite'],matcher,'',true);
    }
    const citations=match.results.length?match.results.map(([x])=>x):picks.length?picks:
      !match.other.length&&!match.skills.length&&recommends?ordered:[];
    const top=citations.slice(0,4);
    const text=top.map(x=>{
      const found=match.results.find(([p])=>p===x)?.[1]?.join(', ')||evidence&&x.stack;
      return rows(join(x.title,found||x.category),short(evidence?x.approach||x.description:x.description,170));
    });
    const body=rows(text,
      match.skills.length&&join(t('Listed skills','তালিকাভুক্ত দক্ষতা','Kemahiran disenaraikan','सूचीबद्ध कौशल'),match.skills.join(', ')),
      match.other.length&&join(t('No published evidence found for','প্রকাশিত প্রমাণ পাইনি','Tiada bukti untuk','प्रकाशित प्रमाण नहीं मिला'),match.other.join(', ')));
    if(!body)return miss();
    return data(title,body,[...top.map(asLink),match.skills.length&&skillLink,workLink],
      top.length?technicalFollow(top[0]):more);
  }

  if(wantsTechnical&&focus){
    if(!enabled(6))return blocked();
    const key=/\b(security|secure|privacy)\b|নিরাপত্তা/.test(q)?'security':
      /\b(test|testing|verify)\b|পরীক্ষা/.test(q)?'testing':
      /\b(storage|store|database|persist)\b|স্টোরেজ/.test(q)?'storage':
      /\b(limitation\w*|trade offs?)\b|সীমাবদ্ধতা/.test(q)?'outcome':
      /\broadmap\b/.test(q)?'roadmap':'approach';
    const body=rows(focus.architecture,detail(focus,key),key!=='outcome'&&focus.outcome);
    return data(focus.title,body,[asLink(focus)],technicalFollow(focus),null,join(focus.stack,focus.role,focus.version));
  }

  if(!book)return blocked();
  if(mentions.length||focus&&refer){
    const x=focus;
    return data(x.title,rows(join(x.category,x.version),x.description,x.stack),[asLink(x)],technicalFollow(x));
  }
  if(topic('contact')&&contact)return data(contact.title,rows(join(p.email,p.preferredContact),p.contactHours),[contact],more,null,'',true);
  if(topic('availability')&&hasWork)return data(t('Availability','কাজের সুযোগ','Ketersediaan','उपलब्धता'),rows(p.availability,p.workLocations,p.opportunities),[contact],more);
  if(topic('experience')&&!jobs.length)return miss();
  if(topic('experience')&&jobs.length)return data(t('Experience','অভিজ্ঞতা','Pengalaman','अनुभव'),rows(education(jobs)),[source('Experience',edition('experience'))],more);
  if(topic('skills')&&skillLink){
    const stack=[...new Set(projects.flatMap(x=>line(x.stack).split(',').map(line).filter(Boolean)))];
    const text=rows(short(stack.join(', '),250),skills.map(x=>join(x.title,x.items)));
    if(text)return data(skillLink.title,text,[skillLink,workLink],more);
  }
  if((topic('projects')||/\b(your work|work on|his work|show work)\b/.test(q))&&workLink&&projects.length){
    const top=ordered.slice(0,5);
    return data(workLink.title,rows(top.map(x=>join(x.title,x.category))),[...top.map(asLink),workLink],technicalFollow(top[0]));
  }
  if(/\b(languages? spoken|speak|human languages?|spoken languages?|bahasa)\b|ভাষা|भाषा/.test(q)&&p.languages)return data(t('Languages','ভাষা','Bahasa','भाषाएँ'),p.languages,[about],more);
  if(/\b(location|based|located|live|where is|lokasi|tinggal)\b|থাকেন|অবস্থান|ঠিকানা|कहाँ/.test(q)&&p.location)return data(t('Location','অবস্থান','Lokasi','स्थान'),p.location,[about],more);
  if(/\b(hello|hi|hey|salam|who|whoami|bio|profile|introduce|name|siapa|profil|nama|about you|about rejvi|about him|what do you do|tentang rejvi)\b|হ্যালো|সম্পর্কে|পরিচ[য়য]|নাম|কে$|कौन|नमस्ते/.test(q)||q===norm(p.name)||q==='about'){
    return data(p.name,rows(join(p.role,p.location),p.intro||p.about),[about,workLink],more);
  }
  const terms=tokens(q);
  const near=terms.length>1&&faqs.find(f=>terms.every(w=>has(norm(f.title),w)));
  if(near?.description)return data(near.title,near.description,[about],more,null,'',true);
  if(enabled(25)&&ranked[0]?.weight>=5){
    const top=ranked[0].item;
    return data(top.title,rows(top.description,top.stack),[asLink(top)],technicalFollow(top));
  }
  return miss();
}
