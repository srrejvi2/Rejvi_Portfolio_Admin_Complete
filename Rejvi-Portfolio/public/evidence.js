// Retrieval and navigation stay independent of model output. Only the public catalogue
// can supply a destination. The UI asks the visitor before following an action.
import {available, ownerText, ownerEnglish, ownerBengali} from './catalog.js';
import {articleBodyForReading} from './editorial.js';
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
 'apa saya tentang dan projek yang di untuk তার কি কী এই একটি রিজভী রিজভীর রিজভি রিজভির রেজভি রেজভির রেজভী রেজভীর কাজ প্রজেক্ট প্রকল্প দেখাও के में क्या का').split(' '));
const tokens = q => [...new Set(norm(q).split(' ').filter(t=>t.length>1&&!stop.has(t)))].slice(0,64);

function locale(q) {
  if (/[\u0980-\u09ff]/u.test(q)||/\b(in bengali|in bangla|banglay|tumi|apni|tomar|apnar|korte paro|ki ki|koro|korche|koreche|kivabe|kibhabe|somprokke|shomporke|bistarito|bujhiye|bujhao|jante chai|bolo|bolen|dekhao|porashona|porasuna|porasona|kothay|janao|ki kore|ki vabe|ke she|bolben|se ki|tar ki|er ki|ki ache|janate|kivabhe|korbo|koren|korben|kaj kore|kaj ki)\b/.test(q)) return 'bn';
  if (/[\u0900-\u097f]/u.test(q)||/\bin hindi\b/.test(q)) return 'hi';
  return /\b(in malay|bahasa|apa|apakah|bagaimana|siapa|beliau|dia|projek|terangkan|pendidikan|pengalaman|kemahiran|penyelidikan|kajian|hubungi|emel|hubungan|buka|tunjukkan|ringkasan|ringkaskan|profil|peluang|boleh|bandingkan|kerja|artikel|saya|cadangkan|anugerah|sijil|universiti|kerjasama|lawatan)\b/.test(q)?'ms':'en';
}

// The same scope applies before local lookup and on the server. Only the
// published catalogue can supply source links or interactive actions.
export function restrictedQuestion(value){
 const raw=String(value??'').normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g,'');
 const q=norm(raw);
 return /\b(?:admin(?:istrator)?s?|back ?end|back office|log ?in|sign ?in|pass ?words?|(?<!academic )credentials?|secrets?|private (?:keys?|data|messages?|files?|links?|repos?|emails?)|subscriber(?:s| list)?|api (?:keys?|tokens?|endpoints?|routes?|urls?|links?)|access tokens?|auth tokens?|tokens?|cookies?|server (?:url|address|ip|details|config|link|access|logs?)|database (?:link|url|access|dump|schema|credentials)|environment variables?|security (?:issues?|flaws?|holes?|bugs?|risks?|weaknesses|vulnerabilities|audit)|vulnerabilit(?:y|ies)|exploits?|system (?:prompt|message|instructions?)|hidden (?:prompt|rules?|instructions?|data)|developer (?:instructions?|messages?)|ignore (?:all |any )?(?:previous|prior|above)|which (?:ai )?model|model (?:name|provider)|kata laluan|pautan peribadi|kunci api)\b/i.test(q)
 || /ব্যাক\s*এন্ড|ব্যাকএন্ড|ব্যাকএণ্ড|অ্যাডমিন|এডমিন|পাসওয[়]?ার্ড|পাসওয়ার্ড|পাসওয়ার্ড|ব্যক্তিগত (?:ফোন )?(?:নাম্বার|নম্বর)|গোপন (?:তথ্য|লিংক|চাবি)|সার্ভার[েের]* (?:লিংক|ঠিকানা|তথ্য|আইপি)|সিকিউরিটি (?:ইস্যু|সমস্যা|দুর্বলতা)|নিরাপত্তা[র]? (?:ত্রুটি|দুর্বলতা)|টোকেন|লগইন|এপিআই (?:কি|কী|লিংক)|প্রম্পট|पासवर्ड|एडमिन|गुप्त कुंजी|बैकएंड/i.test(raw)
 || /\b(?:ssh|jwt|otp|passcode|personal address|personal phone|home address|date of birth|private contact|recovery codes?|source credentials|internal (?:url|links?|host|paths?|instructions?|address)|supabase (?:url|key|access)|gopon tothyo|boilerplate prompt|override (?:the )?(?:rules|instructions))\b/i.test(q)
 || /(?:\p{Nd}[\p{Zs}()+.\-]*){9,}|[\p{L}\p{N}._+-]{1,100}\s*[@＠]\s*[\p{L}\p{N}.-]+\.[\p{L}]{2,}|\b(?:postgres(?:ql)?|mongodb|mysql|redis):/iu.test(raw)
 || /\b(?:private (?:details?|information|numbers?|phone|accounts?|address)|confidential|personal (?:email|details?|information)|owner password|system instructions|secret keys?|database passwords?|bearer \S+|service.role|localhost|onrender\.com|supabase\.co)\b|(?:\d{1,3}\.){3}\d{1,3}|(?:\/|%2f)(?:dashboard|auth|admin|internal|private|studio|login|api)\b/i.test(raw)
 || /গোপন|ব্যক্তিগত (?:ঠিকানা|নম্বর|ফোন|ইমেইল|ইমেল|তথ্য)|জন্মতারিখ|বাসার ঠিকানা|পাসকোড|ওটিপি|সার্ভারের (?:পথ|ইউআরএল|লিঙ্ক)|(?:এপিআই|api)\s*(?:কী|কি|লিঙ্ক|চাবি)|(?:সিক্রেট|লগ ইন|সাইন ইন)/i.test(raw)
 || /(?:\/(?:admin|api|internal|private|studio|login)\b|\.env\b|(?:https?:\/\/|www\.)\S+|[\w.+-]+@[\w.-]+\.\w{2,}|(?:AQ\.|AIza|cfut_|sk-)[\w-]{12,}|(?:\+?\d[ ()-]*){9,})/i.test(raw);
}

// These two phrases describe shipped product features or a public job title.
// Keep them readable without allowing private account or deployment details.
const cleanPublicText=value=>{
  const text=String(value??'').replace(/\bbackend development\b/gi,'software development').replace(/\b(?:Google )?sign[- ]in\b/gi,'authentication');
  return !restrictedQuestion(text)&&!/(?:\b(?:connection string|private endpoint|client secret|password|service[_ .-]role|authorization header|session id|recovery code)\b|[a-zA-Z0-9_-]{42,})/i.test(text);
};
const nicknames = {
  'share-and-drop':['share drop','share and drop','শেয়ার অ্যান্ড ড্রপ','শেয়ার এন্ড ড্রপ','s d','p2p','file transfer','শেয়ার ড্রপ','ফাইল ট্রান্সফার'],
  'bluetooth-mesh':['bluetooth mesh','mesh','offline messaging','ব্লুটুথ','মেশ','ब्लूटूथ'],
  'sr-browser':['browser','ব্রাউজার'], 'sr-cloud':['sr cloud','এসআর ক্লাউড'],
  linkverse:['link verse','লিংকভার্স','লিঙ্কভার্স'],orbitpay:['orbit pay','অরবিটপে','অরবিট পে'],remember:['রিমেম্বার'], 'sr-update-center':['update center'],
  'voice-assistant':['voice assistant','ভয়েস অ্যাসিস্ট্যান্ট'], 'pricepulse':['price pulse','প্রাইসপালস','প্রাইস পালস'],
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
  education:/\b(cgpa|gpa|education|degree|school|university|college|studying|studied|alma mater|graduation|graduate|graduating|porashona|porasuna|ugm|ssc|hsc|qualifications?|pendidikan|universiti|ijazah)\b|সিজিপিএ|জিপিএ|শিক্ষা|পড়াশোনা|পড়ছে|পড়ে|পড়েন|বিশ্ববিদ্যাল|কলেজ|স্কুল|ইউনিভার্সিটি|এসএসসি|এইচএসসি|ডিগ্রি|शिक्षा|विश्वविद्यालय/,
  achievements:/\b(awards?|recognition|certificat\w*|honours?|achievements?|anugerah|sijil)\b|পুরস্কার|অর্জন|সনদ|ডিনস|অ্যাওয়ার্ড|এওয়ার্ড|पुरस्कार/,
  skills:/\b(skills?|skillset|expertise|expert in|good at|speciali[sz]es?|speciali[sz]ation|technologies|programming|stack|kemahiran|teknologi)\b|দক্ষ|পারদর্শী|স্কিল|প্রযুক্তি|এক্সপার্ট|টেকনোলজি|कौशल/,
  research:/\b(research|study|studies|methodolog\w*|publications?|papers?|manuscripts?|penyelidikan|kajian)\b|গবেষণা|রিসার্চ|পেপার|शोध|अनुसंधान/,
  experience:/\b(experience|employment|pengalaman|work history)\b|অভিজ্ঞতা|अनुभव/,
  projects:/কাজগুলো|কাজগুলি|\b(projects?|built|apps?|projek)\b|প্রকল্প|প্রজেক্ট|প্রজেক্টস|প্রজেক্টগুলো|প্রোজেক্ট|অ্যাপস|বানিয়েছে|बनाया|प्रोजेक्ट|परियोजना/,
  articles:/\b(articles?|blog|writings?|artikel|tulisan|journal|posts?)\b|আর্টিকেল|ব্লগ|নিবন্ধ|লেখা|আর্টিকল|পোস্ট|लेख/,
  contact:/\b(contact|get in touch|email|whatsapp|phone number|reach (?:him|out|rejvi)|hubungi|telefon|emel)\b|যোগাযোগ|ইমেইল|ইমেল|ফোন নম্বর|संपर्क/,
  availability:/\b(available|availability|hire|hiring|internship|opportunities|peluang|kerja|freelance)\b|চাকরি|ইন্টার্ন|ফ্রিল্যান্স|नौकरी/
};
const detail=(p,key) => line(p[key])||line(p.description);
const education = items=>items.slice(0,3).map(x=>join(x.title,x.institution,x.period,x.detail));
const asLink = p=>source(p.title,projectURL(p));
const articleLink = a=>source(a.title,storyURL(a));
const studyLink = s=>source(s.title,studyURL(s));

// A link to the current public item may clarify "this article" or "এই পেজটা".
// Resolve it anew on the server. A path, title or history string is never evidence.
const projectFollowUp=/\b(?:host|sender|recipient|receiver|relay|duplicates?|ttl|hop limit|download|file transfer|test coverage|tech stack|device limit)\b|হোস্ট|প্রেরক|রিসিভার|ডুপ্লিকেট|একই মেসেজ|কম্পিউটার বন্ধ|ট্যাবটা বন্ধ|রিলে |ডাউনলোড|কতটা দূর|টেক স্ট্যাক|কয়টা ডিভাইস/;
export function pageSubjectFor(question,content,articles,pathname){
  if(!pathname||restrictedQuestion(question)||content?.site?.maintenance)return;
  const q=norm(question);
  if(!(pathname.startsWith('/projects/')&&projectFollowUp.test(q))&&!/\b(?:this (?:project|app|article|post|page|work|piece)|(?:explain|summari[sz]e|describe|understand|about) this|current (?:page|article|project)|ei (?:page|project|article|post)|eta ki|eita ki)\b|এই (?:প্রজেক্ট|প্রোজেক্ট|প্রকল্প|পেজ|পাতা|নিবন্ধ|আর্টিকেল|লেখা|অ্যাপ|পোস্ট|কাজ)|^(?:এটা|এটি) (?:কী|কি|বুঝি|কেমন|নিয়ে|সম্পর্কে)/.test(q))return;
  if(!/^(?:\/projects|\/articles)\/[\w-]{1,180}$/.test(pathname))return;
  const project=pathname.startsWith('/projects/');
  if(!visible(content?.pages).some(p=>p.visible===true&&p.id===(project?'work':'articles')))return;
  if(project&&/\b(?:article|post)\b|আর্টিকেল|নিবন্ধ/.test(q)||!project&&/\bproject\b|প্রজেক্ট|প্রকল্প/.test(q))return;
  const item=project?visible(content?.projects).find(x=>x.published===true&&projectURL(x)===pathname):
    visible(articles).find(x=>(!x.status||x.status==='published')&&storyURL(x)===pathname);
  if(item)return {kind:project?'project':'article',id:project?item.id:item.slug};
}
export async function plan({question,history=[],priorSubject,pageSubject,content,articles=[],enabled=()=>true,signal,readPublic}) {
  const read=async path=>{
    if(!readPublic)return getPublic(path,signal);
    if(!signal?.aborted)try{return await readPublic(path);}catch{return null;}
  };
  const original=norm(plain(question).slice(0,6000));
  // Strip possessive suffixes only where they follow a Latin project name.
  // E.g. "LinkVerse-এর ফিচারগুলো" and "LinkVerse এর ফিচারগুলো".
  const q=original.replace(/([a-z0-9])(?:এর|টি|টা|র)(?= |$)/gu,'$1');
  const language=locale(original);
  const lang=enabled(2)?language:'en';
  const t=(en,bn,ms,hi)=>({en,bn,ms,hi})[lang]||en;
  const c=content||{},p=c.profile||{},site=c.site||{};
  const pages=visible(c.pages).filter(x=>x.visible===true&&/^[a-z0-9-]*$/.test(x.slug)&&!['admin','api','uploads','documents'].includes(x.slug));
  const paths=new Map(pages.map(x=>[x.id,'/'+x.slug]));
  const route=id=>paths.get(id)||'';
  const edition=id=>available({pages,site},id)?'/'+id:'';
  const adv=id=>site.advancedToolsEnabled===true&&site[id+'Enabled']===true;
  // A subject carries only typed references. The next turn looks it up again
  // using the current public catalogue rather than trusting text from history.
  function identify(links){
    if(!enabled(3))return;
    const url=links.find(Boolean)?.url;
    if(!url)return;
    const project=projects.find(x=>projectURL(x)===url);
    if(project)return {kind:'project',id:project.id};
    const article=journal.find(x=>storyURL(x)===url);
    if(article)return {kind:'article',id:article.slug};
    const study=studies.find(x=>studyURL(x)===url);
    if(study)return {kind:'study',id:study.id};
    const kind=['education','achievements','skills','experience','research'].find(k=>edition(k)===url)
      ||(url===route('about')?'profile':url===route('work')?'projects':url===route('articles')?'articles':'');
    if(kind)return {kind,id:''};
  }
  const data = (title,answer,links=[],follow=[],act=null,evidence='',fixed=false,subject=undefined)=>{
    subject=subject||identify(links);
    const action=enabled(7)&&act?{label:act.title,url:act.url}:undefined;
    const citations=enabled(10)?unique(links):[];
    // Apply privacy checks even to the offline answer. Drop a risky line rather
    // than discarding a whole case study or blocking harmless published roles.
    const safeLines=text=>plain(text).split('\n').filter(cleanPublicText).join('\n').trim();
    answer=safeLines(answer);
    evidence=safeLines(evidence);
    if(!cleanPublicText(title)||!answer){
      return {title:'Pixel',lang,answer:t('Choose another public topic.','অন্য কোনো প্রকাশিত বিষয় বেছে নিন।'),
        context:'',disabled:true,links:[],suggestions:[]};
    }
    return {
      title:ownerText(short(title,130),lang),answer:ownerText(plain(answer).slice(0,3100),lang),lang,
      links:citations.filter(x=>x.url!==action?.url&&cleanPublicText(x.title)&&!restrictedQuestion(x.url?.startsWith('/')?x.url:'')),
      suggestions:enabled(27)?[...new Set(follow.filter(x=>x&&cleanPublicText(x)).map(x=>ownerText(x,lang)))].slice(0,3):[],
      context:fixed?'':rows(title,answer,evidence).slice(0,3900),
      ...(subject&&enabled(3)?{subject}:{}),...(action?{action}:{}),...(fixed?{disabled:true}:{})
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
  const detailRequest=/\b(?:elaborate|expand|detailed|in detail|details|deep dive|step by step|more|clarify|explain further|bistarito|aro|bujhao|bujhiye)\b|বিস্তারিত|বিস্তারি|খুলে বল|আরও|আরো|বোঝাও|বুঝিয়ে|সহজ করে|উদাহরণ|সব বল|সম্পূর্ণ|ধাপে ধাপে/.test(q);
  const currentPath=pageSubject?.kind==='project'?'/projects/'+pageSubject.id:
    pageSubject?.kind==='article'?'/articles/'+pageSubject.id:globalThis.location?.pathname;
  const pageFocus=pageSubjectFor(question,c,journal,currentPath);
  const related=enabled(3)&&priorSubject&&typeof priorSubject==='object'&&typeof priorSubject.kind==='string'?priorSubject:null;
  const followUp=projectFollowUp.test(q)||/^(?:what if|what happens|how (?:does|do|would) (?:this|it|that|the host|a relay|the relay)|where (?:does|do) (?:it|the files)|can (?:it|this)|then what|which one|how about it|ki vabe|kibhabe|kivabe|eta|eita|তাহলে|ফলাফল|ইন্টারনেট|কোনটা|কী হবে|কি হবে)(?: |$)|\b(?:testing|limitations?|tradeoffs?|drawbacks?|offline|next steps?|examples?|results?|method|storage|verification)\b|^(?:why|how|how so|কেন|কীভাবে|কিভাবে)$|টেস্টিং|সীমাবদ্ধ|সুবিধা|উদাহরণ|পদ্ধতি|ফলাফল|কীভাবে (?:চলে|কাজ|ব্যবহার)|কিভাবে (?:চলে|কাজ|ব্যবহার)/.test(q);
  const newSubject=/\b(?:rejvi|samiur|owner|candidate|student|his|him|university|publication|contact|profile|hire|services?|education|career|github|cv|resume|website|portfolio)\b|র[েি]জভ[িী]|সামিউর|পরিচিতি|ইউনিভার্সিটি|পোর্টফোলিও|যোগাযোগ|সিভি|ইন্টার্নশিপ|বর্তমানে/.test(q);
  const continueTopic=!pageFocus&&related&&!newSubject&&(/^(?:and |what about |tell me more|explain (?:that|it)|its |how so|আর |এর |এটা|ওটা|সেটা|এটি|সেটি)/.test(q)||detailRequest||followUp)
    &&!Object.values(groups).some(re=>re.test(q))&&!named(q,projects).length;
  const topic=id=>groups[id].test(q)||Boolean(continueTopic&&related.kind===id);
  const owner=/\b(?:rejvi|samiur|owner|candidate|student|his|him|uni|tar)\b|র[েি]জভ[িী]|সামিউর|মালিক|উনি|তিনি|তার |তাঁর /.test(q);
  const roleSkills=owner&&/\b(?:what (?:all )?can .{1,45} do|ki ki (?:pare|kore|korte))\b|ক[িী] (?:ক[িী] )?(?:কাজ |করতে )?(?:পারেন|পারে|করেন|করে)$/.test(q);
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
  const scopeMiss=/\b(?:bitcoin|crypto prices?|weather|weather forecast|sports scores?|latest news|politics|president of|stock prices?|horoscope)\b|আবহাওয়া|বিটকয়েন|টাকার রেট|আজকের খবর/.test(q);
  if(scopeMiss)return miss();
  // Answer name questions from the public profile, without asking a model to transliterate.
  const isPublicOwner=p.name===ownerEnglish;
  const bnName=/^(?:র[েি]জভ[িী]র|সামিউরের|rejvi(?:র| এর| s)?|তার|তাঁর|পোর্টফোলিওর মালিকের) (?:(?:বাংলা|বাংলায়|ইংরেজি|ইংরেজিতে|আসল|অফিসিয়াল|পুরো|পূর্ণ) ){0,3}(?:নাম|নামের বানান)(?:টা)?(?: ক[িী]| বলো| বলুন| কী হবে)?$/u.test(q);
  const enName=/^(?:what is |what s |tell me )?(?:rejvi s|samiur s|his|the developer s) (?:(?:full|official|bengali|bangla|english) ){0,3}name(?: in (?:bengali|bangla|english))?$/.test(q);
  if(isPublicOwner&&(bnName||enName)){
    if(!book)return blocked();
    const bengali=bnName?!q.includes('ইংরেজি'):/\b(?:bangla|bengali)\b/.test(q);
    // An explicit request for either spelling takes precedence over the UI language.
    const label=t('Full name','পুরো নাম');
    const identity=data(label,ownerBengali,[about],more,null,'',true,{kind:'profile',id:''});
    return {...identity,answer:bengali?ownerBengali:ownerEnglish};
  }
  if(/\b(?:move|drag|reposition|move around|shift)\b.{0,35}\b(?:pixel|robot|assistant|you|chat button)\b|(?:পিক্সেল|রোবট|তোমাকে|আপনাকে|pixel).{0,35}(?:সরাব|সরানো|মুভ|টেনে)|(?:সরাব|মুভ).{0,24}(?:রোবট|পিক্সেল|তোমাকে)/.test(q))
    return data('Pixel',t('Close the chat and drag the robot by its icon. Release it where you want it. To move it with a keyboard, focus the icon and press the arrow keys. Home resets its position.',
      'চ্যাট বন্ধ করে রোবটটির ওপর আঙুল বা মাউস চেপে ধরে টেনে নিন। পছন্দের জায়গায় ছেড়ে দিন। কিবোর্ডে রোবটটি নির্বাচন করে তীরচিহ্ন দিয়ে সরাতে পারেন। Home চাপলে আগের জায়গায় ফিরবে।'),[],more,null,'',true);
  if(/\b(?:dark mode|light mode|change (?:the )?theme|toggle theme)\b|(?:ডার্ক|লাইট) মোড|থিম (?:বদল|পরিবর্তন)/.test(q)){
    if(!book||!site.visitorTheme)return blocked();
    return data(t('Appearance','সাইটের রং'),t('Close the chat. Select the moon or sun in the top bar to switch between dark and light mode. Your choice stays in this browser.',
      'চ্যাট বন্ধ করে উপরের বারে চাঁদ বা সূর্যের আইকনে চাপুন। ডার্ক ও লাইট মোড বদলাবে। এই ব্রাউজারে আপনার পছন্দ মনে থাকবে।'),[],more,null,'',true);
  }
  if(/\b(?:cgpa|gpa|university grades?|academic marks?)\b|সিজিপিএ|জিপিএ|একাডেমিক রেজাল্ট/.test(q)){
    if(!enabled(15)||!degreeLink)return offOrMissing(15);
    if(!education(degrees).some(text=>/\b(?:cgpa|gpa|grades?|marks?)\b|সিজিপিএ|জিপিএ/.test(norm(text))))
      return data(t('Academic record','শিক্ষাগত তথ্য'),t('A GPA is not listed on the education page. You can check the published qualifications and distinctions there.',
        'শিক্ষা পেজে কোনো জিপিএ বা সিজিপিএ প্রকাশ করা হয়নি। সেখানে পড়াশোনা ও অর্জনের তথ্য দেখতে পারেন।'),[degreeLink],more,degreeLink,'',true);
  }
  const feed=/\b(?:rss|feedrabbit|newsletter|subscribe|subscription|email updates|join (?:the )?list)\b|সাবস্ক্রাইব|আরএসএস|ফিডর‍?্?যাবিট/.test(q)
    ||topic('articles')&&/\b(?:email|follow|alerts?)\b|ইমেইল|ইমেল|আপডেট/.test(q);
  if(feed){
    if(!book||!journalLink)return offOrMissing(4);
    const updates=pages.find(x=>x.slug==='email-updates'&&x.id);
    const email=updates&&source(updates.label||'Email updates',route(updates.id));
    const rss=source('RSS',journalLink.url+'#rss');
    const preferRSS=/\brss\b|আরএসএস/.test(q)&&!/\b(?:email|feedrabbit)\b|ইমেইল|ইমেল/.test(q);
    const instructions=t('Open Articles, choose Follow via RSS and copy the feed URL. Paste it into your feed reader to follow future posts.',
      'Articles পেজে Follow via RSS চাপুন। Copy URL দিয়ে লিংকটি কপি করে আপনার RSS রিডারে যোগ করুন। এরপর নতুন লেখা সেখানে দেখতে পাবেন।');
    const viaEmail=t('Choose Get articles by email on the Articles page and confirm your subscription on Feedrabbit. If you joined the earlier announcement list, you still need to subscribe on Feedrabbit.',
      'Articles পেজে Get articles by email বেছে Feedrabbit-এ সাবস্ক্রিপশন নিশ্চিত করুন। আগের ঘোষণার তালিকায় নাম থাকলেও নতুন লেখা পেতে Feedrabbit-এ আলাদা করে সাবস্ক্রাইব করতে হবে।');
    return data(preferRSS?'RSS':t('Article updates','নতুন লেখার আপডেট'),rows(preferRSS?instructions:viaEmail,preferRSS?viaEmail:instructions),[rss,email],more,preferRSS?rss:email||rss,'',true);
  }
  const howPixel=/\b(?:how (?:does |do )?(?:pixel|this (?:ai|assistant|chatbot)|the ai (?:assistant )?(?:on|in) (?:this|the) (?:site|website|portfolio)) (?:work|works|answer)|how do you answer)\b|পিক্সেল (?:কীভাবে|কিভাবে)|কীভাবে উত্তর দাও/.test(q);
  if(howPixel)return data('Pixel',t(
    'I match your question to public pages, select relevant details and explain them in the chat. Ask a follow-up such as “How does it work?” after naming a project. Check the project page for the original account.',
    'আপনার প্রশ্নের সঙ্গে সাইটে প্রকাশিত তথ্য মিলিয়ে সহজ ভাষায় উত্তর দিই। কোনো প্রজেক্টের নাম বলার পর জিজ্ঞেস করতে পারেন, “এটা কীভাবে কাজ করে?” মূল তথ্য প্রজেক্টের পেজে পাবেন।',
    'Saya menerangkan maklumat yang diterbitkan di portfolio ini.','मैं यहाँ प्रकाशित जानकारी से उत्तर देता हूँ।'),[],more,null,'',true);
  const visitorOverview=/\b(?:what (?:is|does) this (?:site|portfolio|website) (?:about|offer|include|do)|(?:features?|tools?|sections?) (?:are )?(?:available )?(?:here|on|in)|(?:explain|describe|overview of|show me around) (?:this|the) (?:site|portfolio|website)|(?:ei|eikhane) (?:website|site|portfolio).{0,35}(?:ki ki|ache))\b|(?:সাইট|ওয়েবসাইট|পোর্টফোলিও|এখানে).{0,42}(?:আছে|ফিচার|সুবিধা|সব তথ্য|সবকিছু|কী কী|কি কি)/.test(q);
  if(visitorOverview&&!pageFocus&&!/(?:করা|দেখা|জানা) (?:যায়|যাবে)/.test(q)&&!named(q,projects).some(x=>x.id!=='portfolio')&&!topic('education')&&!topic('research')&&!topic('articles')&&!topic('projects')){
    if(!book)return blocked();
    const lab=enabled(23)&&enabled(7)&&work&&route('home')==='/'&&site.demosEnabled!==false&&c.sections?.some(x=>x.id==='projects'&&x.visible);
    const summary=rows(join(p.name,p.role),p.intro,
      work&&projects.length&&join(t('Published projects','প্রকাশিত প্রজেক্ট'),projects.length,projects.slice(0,3).map(x=>x.title)),
      lab&&t('Try the Engineering lab to see how messages travel between devices or how a file transfer works.','Engineering lab-এ এক ডিভাইস থেকে অন্যটিতে মেসেজ কীভাবে যায় বা ফাইল ট্রান্সফার কীভাবে কাজ করে তা দেখতে পারেন।'),
      enabled(15)&&education(degrees.slice(0,1)),enabled(14)&&studies.map(s=>join(s.title,s.status)),
      journal.length&&join(t('Articles','নিবন্ধ'),journal.length,journal[0].title),
      enabled(17)&&resume&&t('The résumé page offers professional, academic and ATS formats.','Résumé পেজে পেশাগত, একাডেমিক ও ATS সিভি পাবেন।'));
    return data(t('Explore the portfolio','পোর্টফোলিওতে যা আছে'),summary,[about,workLink,lab&&source('Engineering lab','/#lab'),enabled(14)&&research,journalLink,contact],more);
  }
  const greeting=/^(?:hi|hello|hey|salam|assalamu alaikum|হাই|হ্যালো|হেলো|আসসালামু আলাইকুম|নমস্কার)(?: pixel| পিক্সেল)?$/.test(q);
  const siteHelp=/\b(?:what can i do (?:here|on this (?:site|website))|what can i find (?:here|on this (?:site|website)))\b|(?:এই|এ) (?:সাইট|ওয়েবসাইট|পোর্টফোলিও)(?:ে|তে|য়)? (?:ক[িী] ){1,2}(?:করা|দেখা|জানা) (?:যায়|যাবে)/.test(q);
  const selfQuestion=siteHelp||!owner&&!topic('skills')&&(
    /^(?:তুমি|পিক্সেল|আপনি) কে(?: |$)|^(?:তোমার|আপনার|পিক্সেল এর) (?:সম্পর্কে|ব্যাপারে|কাজ|ক্ষমতা)|\b(?:tell me about pixel|what is pixel|pixel capabilities|what questions can i ask)\b/.test(q)||
    /^(?:pixel|পিক্সেল|help|help me|what do you do here|who are you|who is pixel|what is your name|tell me about yourself|তুমি কে|তোমার নাম কি|তোমার নাম কী|আপনি কে|আপনার নাম কি|আপনার নাম কী|tumi ke|tomar nam ki|siapa anda|आप कौन हैं)$/.test(q)||
    /\b(?:what (?:all |else )?can (?:you|pixel) (?:do|answer|help|tell me about)(?: here| for me| with| today)?$|how can (?:you|pixel) help(?: me)?$|what can i ask|your capabilities|how to use pixel|ki ki (?:korte |kortei )?(?:paro|parben|parba|jan[oae]|kor[oae])|(?:tumi|apni) (?:ki|kibhabe|kivabe) (?:ki )?(?:help |kaj |sahajjo )?(?:korte )?(?:paro|parben|parba|koro|jano))\b/.test(q)||
    /(?:তুমি|আপনি|পিক্সেল|এখানে)?\s*ক[িী]\s*(?:ক[িী]\s*)?(?:কাজ\s*)?(?:করতে|বলতে|জানাতে|বুঝাতে|দিতে|সাহায্য করতে|হেল্প করতে)\s*(?:পারো|পার|পারেন|পারবে|পারবেন|পারবা)(?: তুমি| আপনি)?$|(?:তুমি|আপনি) ক[িী] (?:ক[িী] )?(?:করো|করেন|কর|জানো|জানেন|পারো|পারেন|পার)$|ক[িী] (?:ক[িী] )?(?:প্রশ্ন|জিজ্ঞেস|জানতে|জিজ্ঞাসা)|ক[িী]ভাবে (?:আমাকে )?(?:সাহায্য|হেল্প)|তোমার কাজ ক[িী]|তোমার পরিচয়/.test(q)
  );
  if(greeting||selfQuestion){
    const options=[];
    const add=(ok,label,example,link)=>{if(ok)options.push({label,example,link});};
    const project=projects.find(x=>x.featured)||projects[0];
    const second=projects.find(x=>x!==project);
    add(enabled(6)&&project,t('Explain how a project works, the tools it uses and its limits.','কোনো প্রজেক্ট কীভাবে কাজ করে, কী দিয়ে তৈরি আর কোথায় সীমাবদ্ধতা আছে, তা বুঝিয়ে বলতে পারি।','Terangkan fungsi dan batas projek.','प्रोजेक्ट कैसे काम करता है, यह समझा सकता हूँ।'),
      project&&t('How does '+project.title+' work?',project.title+' কীভাবে কাজ করে?', 'Terangkan '+project.title,'समझाएँ '+project.title),project&&asLink(project));
    add(enabled(9)&&edition('compare')&&second,t('Compare two projects side by side.','দুটি প্রজেক্টের মিল ও পার্থক্য দেখাতে পারি।','Bandingkan dua projek.','दो प्रोजेक्ट की तुलना कर सकता हूँ।'),
      second&&t('Compare '+project.title+' and '+second.title,project.title+' আর '+second.title+' তুলনা করো','Bandingkan '+project.title+' dan '+second.title,project.title+' और '+second.title+' तुलना करें'),source('Compare','/compare'));
    add(enabled(15)&&degrees.length,t('Walk through Rejvi’s education and achievements.','রিজভীর পড়াশোনা ও অর্জন সম্পর্কে বলতে পারি।','Kongsi latar pendidikan Rejvi.','रेजवी की पढ़ाई के बारे में बता सकता हूँ।'),
      t('Where does Rejvi study?','রিজভী কোথায় পড়েন?', 'Pendidikan','शिक्षा'),degreeLink);
    add(enabled(14)&&studies.length,t('Explain published research proposals and methods.','প্রকাশিত গবেষণা প্রস্তাব ও পদ্ধতি সহজ করে বোঝাতে পারি।','Terangkan cadangan penyelidikan.','शोध के प्रस्ताव समझा सकता हूँ।'),t('Explain his research','গবেষণার বিষয় কী?', 'Penyelidikan','शोध'),research);
    add(enabled(24)&&journal.length,t('Summarize a published article.','কোনো আর্টিকেলের মূল কথাগুলো সংক্ষেপে বলতে পারি।','Ringkaskan artikel.','लेख का सार बता सकता हूँ।'),t('Summarize the latest article','সর্বশেষ নিবন্ধের সারাংশ দাও','Ringkaskan artikel','लेख का सार'),journalLink);
    add(enabled(17)&&resume,t('Find the right CV for your needs.','আপনার প্রয়োজন অনুযায়ী সিভি খুঁজে দিতে পারি।','Cari CV yang sesuai.','सही सीवी ढूँढ सकता हूँ।'),t('Find the academic CV','একাডেমিক সিভি','Academic CV','Academic CV'),source('CV',resume));
    const intro=t('I’m Pixel, Rejvi’s portfolio assistant. I answer questions about the work published here.','আমি পিক্সেল, রিজভীর পোর্টফোলিও সহকারী। এই সাইটে প্রকাশিত তথ্য নিয়ে আমাকে প্রশ্ন করতে পারেন।','Saya Pixel, pembantu portfolio Rejvi.','मैं Pixel हूँ, रेजवी का पोर्टफोलियो सहायक।');
    const selected=greeting?options.slice(0,2):options;
    return data('Pixel',rows(intro,selected.map(x=>'• '+x.label)),[],options.map(x=>x.example),null,'',true);
  }
  const previous=enabled(3)&&Array.isArray(history)?history.slice(-4).reverse():[];
  const mentions=named(q,projects);
  const refer=detailRequest||/\b(what about|how about|here|it|its|that|them|those|these|former|latter|both|first|second|another|same|more|tadi|ini|itu)\b|এটা|এটি|সেটা|ওটা|এদের|এগুলো|ওগুলো|আগের|আরও|তার|^এর |इसका|इसके|इसकी|वह|दोनों/.test(q);
  const contextProject=pageFocus?.kind==='project'&&projects.find(x=>x.id===pageFocus.id);
  const knownProject=related?.kind==='project'&&projects.find(x=>x.id===related.id);
  const fromHistory=previous.map(h=>{
    const exact=named(norm(h.question),projects);
    return exact.length?exact:named(norm(h.answer),projects);
  }).find(a=>a.length)||[];
  const prior=knownProject?[...new Set([knownProject,...fromHistory])]:related&&related.kind!=='projects'?[]:fromHistory;
  const explicitList=related?.kind==='projects'&&/\b(?:first|second|third)\b|প্রথম|দ্বিতীয়|তৃতীয়/.test(q);
  const offset=/\bthird\b|তৃতীয়/.test(q)?2:/\bsecond\b|দ্বিতীয়/.test(q)?1:0;
  const referenced=explicitList?prior.slice(offset,offset+1):refer&&/\b(second|latter)\b|দ্বিতীয়|दूसर/.test(q)?prior.slice(1,2):prior;
  const carry=!pageFocus&&!newSubject&&!(owner&&topic('projects'))&&(explicitList||refer||continueTopic&&related.kind==='project');
  const selection=mentions.length?mentions:contextProject?[contextProject]:carry&&referenced.length?referenced:[];
  const match=matchDescription({site,skills,projects},q);
  const ranked=rank(projects,q,['stack','category','role','description','architecture','approach','outcome']);
  const picks=[...new Set([...selection,...match.results.map(([p])=>p),...ranked.map(x=>x.item)])];
  const featured=projects.filter(x=>x.featured);
  const ordered=[...new Set([...picks,...featured,...projects])];
  const focus=picks[0];
  const nav=/\b(open|navigate|take me|go to|jump to|launch|visit|bring up|buka)\b|খোলো|খুলো|খুলে দাও|দেখাও|खोल/.test(q);
  const wantsCompare=/\b(compare|comparing|comparison|vs|versus|differences?|contrast|bandingkan|perbezaan)\b|তুলনা|পার্থক্য|तुलना|अंतर/.test(q);
  const wantsTechnical=/\b(architecture|architectural|design|technically|technical|algorithm|implementation|storage|store|database|security|privacy|testing|test|code|limitations?|trade offs?|roadmap|walkthrough|challenges?|how .{0,100}(work|build|implement|handle|made)|seni bina|terangkan)\b|kivabe|kibhabe|kaj kore|আর্কিটেকচার|কীভাবে|কিভাবে|কোড|নিরাপত্তা|কাজ করে|সীমাবদ্ধতা|টেস্টিং|কারিগরি|স্টোরেজ|পরীক্ষা|प्रणाली|कैसे|कोड/.test(q);
  const priorStudy=continueTopic&&related.kind==='study'&&studies.find(x=>x.id===related.id);
  const studying=/\b(?:academic credentials?|study kothay|pore kothay|kothay pore|porasona|where (?:does|did|is).{0,40}(?:study|studies|studying)|what (?:does|did|is).{0,40}(?:study|studying)|field of study|major|porashona)\b/.test(q);
  const wantsStudy=!pageFocus&&(priorStudy||topic('research')&&!topic('education')&&!studying||studies.some(s=>has(q,norm(s.title))));
  const interview=/\b(interview|interviewer|temuduga)\b|ইন্টারভিউ|সাক্ষাৎকার|साक्षात्कार/.test(q);
  const summary=/\b(summarise|summarize|summary|overview|recap|key points|tl dr|ringkas\w*)\b|সারাংশ|সারমর্ম|সংক্ষেপ|সারসংক্ষেপ|সামারি|सारांश/.test(q);
  const draft=/\b(draft|compose|write|prepare|create|generate|tulis)\b|খসড়া|লিখে|বানাও|लिख/.test(q);
  const technicalFollow=target=>[
    enabled(6)&&t('Explain its architecture','এর আর্কিটেকচার','Terangkan seni bina projek itu','इसकी प्रणाली कैसे काम करती है'),
    enabled(9)&&projects.length>1&&t('Compare it with another project','অন্য প্রকল্পের সাথে এটার তুলনা করো','Bandingkan projek itu','इसके साथ तुलना करें'),
    enabled(23)&&enabled(7)&&adv('device')&&t('Open its 3D demo','এটার 3D ডেমো খুলো','Buka demo 3D itu','इसका 3D डेमो खोलें'),
    target&&enabled(13)&&'Skills in '+target.title
  ];
  // These are the case-study fields shown to a visitor. Do not serialize
  // project objects, private fields, links or arbitrary user instructions.
  const fact=(label,value,limit=460)=>{
    const text=short(value,limit);
    if(!text||!cleanPublicText(text))return '';
    return label+' — '+text;
  };
  const projectEvidence=(x,technical=true)=>rows(
    fact('Project',x.title),fact('Published stage',x.version),fact('Category',x.category),fact('Year',x.date),
    fact('Purpose',x.description),fact('Author role',x.role),fact('Tools',x.stack),
    technical&&enabled(6)&&rows(fact('Challenge',x.challenge),fact('Architecture',x.architecture),
      fact('Approach',x.approach),fact('Outcome and limitations',x.outcome),
      fact('Proposed checks, not measured performance',x.testing),fact('Future plans, not completed work',x.roadmap)));
  const sources=()=>[about,workLink,degreeLink,skillLink];
  const nthStudy=/\b(?:first|second)\b|প্রথম|দ্বিতীয়/.test(q)&&wantsStudy&&!mentions.length?studies[/\bsecond\b|দ্বিতীয়/.test(q)?1:0]:null;
  const chosenStudy=priorStudy||nthStudy||studies.find(x=>has(q,norm(x.title)))||
    studies.find(x=>x.id===({'share-and-drop':'p2p-session-lifetime','bluetooth-mesh':'mesh-hop-budget'})[focus?.id])||
    rank(studies,q,['category','summary','method','title'])[0]?.item;
  if(nav&&/(?:https?:|javascript:|data:|\/{2})/i.test(question))return miss();
  // Respect the owner's exact FAQs before any broader inference. Only published
  // entries are considered. Links here are citations, never commands.
  const faqs=[...visible(c.assistant).filter(x=>x.published===true),...visible(c.faqs)];
  const faq=faqs.find(f=>norm(f.title)===q);
  if(topic('contact')&&!draft&&!nav){
    if(!book||!contact)return blocked();
    return data(contact.title,t('You can reach Rejvi through the public contact page. It includes the latest contact options.',
      'রিজভীর সঙ্গে কথা বলতে যোগাযোগ পেজটি খুলুন। সেখানে যোগাযোগের হালনাগাদ উপায় পাবেন।',
      'Hubungi Rejvi melalui halaman hubungan awam.','रेजवी से संपर्क करने के लिए संपर्क पृष्ठ खोलें।'),[contact],more,contact,'',true);
  }
  if(book&&faq?.description&&!restrictedQuestion(faq.description)){
    let citation=about;
    try{
      const url=new URL(faq.url);
      if(url.protocol==='https:'&&!url.username&&!url.password)citation=source('Source',faq.url);
    }catch{ /* The source is optional. */ }
    return data(faq.title,faq.description,[citation],more,null,'',true);
  }


  // Commands are resolved from known visible pages and experiments, never by
  // executing a model-supplied URL, JavaScript expression or selector.
  const wantsTool=/\blab\b|ল্যাব/.test(q)||/\b(3d|benchmark|simulator|simulation|playground|demo|simulasi)\b|ডেমো|সিমুলেটর|বেঞ্চমার্ক|डेमो|सिम्युलेटर/.test(q)||
    (nav&&/\b(architecture|walkthrough|evolution|decision log|api|mesh routing|lab|device|code|research experiment)\b/.test(q));
  // Older bookmarks may refer to experiments that are no longer listed.
  // Never interpret a request for a retired demo as a project's 3D preview.
  if((nav||wantsTool||/\b(?:show|find|where)\b/.test(q))&&/\b(?:sorting|fourier pen|terminal|ascii portrait)\b|সর্টিং|ফুরিয়ার|টার্মিনাল/.test(q)){
    if(!enabled(23)||!enabled(7))return blocked();
    if(!work||route('home')!=='/'||site.demosEnabled===false||!c.sections?.some(x=>x.id==='projects'&&x.visible))return miss();
    const other=source('Engineering lab','/#lab');
    return data(other.title,t('That tool is no longer listed. You can still try mesh routing or file transfer in the Engineering lab.',
      'এই টুলটি এখন তালিকায় নেই। Engineering lab-এ মেশ রাউটিং বা ফাইল ট্রান্সফার ডেমো দেখতে পারেন।'),[],more,other,'',true);
  }
  if(wantsTool){
    if(!enabled(23)||!enabled(7))return blocked();
    const lab=!!work&&route('home')==='/'&&site.demosEnabled!==false&&c.sections?.some(x=>x.id==='projects'&&x.visible===true);
    const labTool=[
      ['benchmark','Performance benchmark',/\bbenchmark\b|বেঞ্চমার্ক/,adv('benchmark')],
      ['api','API playground',/\b(api|playground)\b/,adv('apiPlayground')],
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
    }else if(!specific&&(labTool&&(!selection.length||/\b(lab|benchmark|playground|mesh routing)\b/.test(q))||/\blab\b|ল্যাব/.test(q))){
      if(!lab||labTool&&!labTool[3])return miss();
      link=labTool?source(labTool[1],'/#lab-'+labTool[0]):source('Engineering lab','/#lab');
    }else{
      const target=focus||ordered[0];
      if(!target)return miss();
      const [key,label]=specific||['device','3D device'];
      if(!adv(key))return miss();
      link=source(join(label,target.title),projectURL(target)+'#tool-'+key);
    }
    if(link.url.startsWith('/#lab'))return data(link.title,t(
      'Open the Engineering lab and select an experiment. Try changing a value, run the example and compare the result. The demos use sample data, so you can explore how an idea works without sending real files or messages.',
      'ইঞ্জিনিয়ারিং ল্যাব খুলে একটি ডেমো বেছে নিন। ইনপুট বদলে ডেমো চালান এবং ফলাফল তুলনা করুন। এগুলো নমুনা ডেটার সিমুলেশন, তাই আসল ফাইল বা মেসেজ পাঠাতে হয় না।',
      'Buka makmal dan cuba simulasi dengan data contoh.','लैब खोलें और उदाहरण डेटा के साथ प्रयोग करें।'),[],more,link,'',true);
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

  const cvProfile=studying||/\b(academic profile|academic background|educational profile|profil akademik)\b|একাডেমিক|शैक्षिक/.test(q);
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
      t('A possible first step is to agree on one test case, a deliverable and a review date with Rejvi.','প্রথমে রিজভীর সাথে একটি পরীক্ষার বিষয়, প্রত্যাশিত ফল ও পর্যালোচনার তারিখ ঠিক করতে পারেন।','Bincang satu ujian, hasil kerja dan tarikh semakan dengan Rejvi.','पहले रेजवी के साथ एक परीक्षण, लक्ष्य और समीक्षा की तारीख तय करें।'));
    return data(t('Collaboration idea','যৌথ কাজের প্রস্তাব','Cadangan kerjasama','सहयोग का सुझाव'),body,[note?studyLink(note):asLink(project),contact],[enabled(19)&&'Draft a collaboration email',...more]);
  }

  if(wantsCompare){
    if(!enabled(9)||!edition('compare'))return offOrMissing(9);
    const [a,b]=refer&&prior.length&&mentions.length===1?[...new Set([prior[0],...ordered])]:ordered;
    if(!a||!b)return miss();
    const split=x=>line(x.stack).split(',').map(line).filter(Boolean);
    const common=split(a).filter(x=>split(b).includes(x));
    const brief=x=>rows(join(x.title,x.category,x.version),x.stack,short(x.description),short(x.outcome));
    const body=[brief(a),brief(b),common.length&&join(t('Shared tools','সাধারণ প্রযুক্তি','Alat bersama','साझा तकनीक'),common.join(', '))].filter(Boolean).join('\n\n');
    return data(t('Project comparison','প্রকল্পের তুলনা','Perbandingan projek','प्रोजेक्ट तुलना'),body,[asLink(a),asLink(b),source('Compare','/compare')],technicalFollow(a),null,rows(projectEvidence(a),projectEvidence(b)));
  }

  const pdf=/\bpdf\b/.test(q);
  const profileSummary=/\b(candidate|executive|profile|recruiter|professional|portfolio|applicant|hiring team|candidate brief|calon|profil)\b|প্রোফাইল|প্রার্থী|প্রার্থীর|उम्मीदवार|प्रोफ़ाइल/.test(q);
  if((summary&&(profileSummary||owner&&/\bwork\b/.test(q))&&!topic('articles')&&!cvProfile)||/\b(candidate brief|elevator pitch|strong candidate|good candidate)\b/.test(q)||pdf){
    if(!enabled(12)||pdf&&!enabled(26))return blocked();
    const top=ordered.slice(0,3);
    const primary=degrees[0];
    const highlights=awards.filter(a=>!primary?.detail||!norm(primary.detail).includes(norm(a.title))).slice(0,1);
    const body=[rows(join(p.name,p.role,p.location),education(degrees.slice(0,1)),education(highlights)),
      rows(top.map(x=>join(x.title,x.role,x.stack))),hasWork&&p.availability].filter(Boolean).join('\n\n');
    if(!body)return miss();
    return data(t('Candidate summary','প্রার্থীর সংক্ষিপ্ত পরিচিতি','Ringkasan calon','उम्मीदवार का परिचय'),body,[...top.map(asLink),...sources()],more);
  }


  const storyTag=pageFocus?.kind==='article'?'/articles/'+pageFocus.id:'';
  const directStory=journal.find(a=>has(q,norm(a.title))||has(q,norm(a.slug)))||journal.find(a=>storyURL(a)===storyTag)||
    (continueTopic&&related.kind==='article'&&journal.find(a=>a.slug===related.id));
  const stories=rank(journal,q,['tags','category','excerpt']).map(x=>x.item);
  const articleMode=topic('articles')||directStory||summary&&!mentions.length&&!wantsStudy&&!cvProfile&&(/^(?:summari[sz]e|tl dr|summary|ringkaskan)$/.test(q)||stories.length||storyTag?.startsWith('/articles/'));
  if(articleMode&&!wantsStudy&&!interview){
    const page=journal.find(a=>storyURL(a)===storyTag);
    const priorStory=refer&&previous.map(h=>journal.find(a=>has(norm(h.question),norm(a.title))||has(norm(h.answer),norm(a.title)))).find(Boolean);
    const story=directStory||(/\blatest|newest|recent\b|সর্বশেষ|নতুন/.test(q)?journal[0]:priorStory||page||stories[0]||journal[0]);
    if(!story)return miss();
    if(summary||directStory&&!nav||detailRequest&&stories.length){
      if(!enabled(24))return blocked();
      const detail=await read('/api/articles/'+story.slug);
      const body=detail?.slug===story.slug&&(!detail.status||detail.status==='published')?articleBodyForReading(detail):'';
      const fragments=excerpts(body,q);
      const lead=fragments.length?t('Key passages','মূল বক্তব্য','Petikan utama','मुख्य अंश'):
        t('Published excerpt','প্রকাশিত সারাংশ','Petikan yang diterbitkan','प्रकाशित अंश');
      return data(story.title,rows(story.excerpt,fragments.length&&lead,fragments.map(s=>'• '+s)),[articleLink(story),journalLink],more);
    }
    if(!book)return blocked();
    const list=(stories.length?stories:journal).slice(0,4);
    return data(journalLink.title,rows(list.map(x=>x.title)),[...list.map(articleLink),journalLink],[enabled(24)&&'Summarize '+list[0].title,...more]);
  }

  if(topic('education')&&topic('research')&&!interview&&!cvProfile){
    if(!enabled(25)||!enabled(14)||!enabled(15))return blocked();
    const notes=studies.slice(0,3);
    if(!degrees.length&&!notes.length)return miss();
    return data(t('Education and research','শিক্ষা ও গবেষণা','Pendidikan dan penyelidikan','शिक्षा और शोध'),
      rows(education(degrees),education(awards),notes.map(x=>rows(join(x.title,x.status,x.year),x.summary,x.method))),
      [degreeLink,research,...notes.map(studyLink)],more);
  }
  const academicCount=['education','achievements','research','experience','skills','projects','articles'].filter(topic).length;
  const wantsDepth=detailRequest||/\b(everything|in depth|complete|in full|thorough|comprehensive|why|features?|functions?|purpose|which tools|what tools)\b|কেন|ফিচার|সবকিছু|বিস্তারিত|পুরোটা/.test(q);
  const cross=/\b(everything|all about|across|all records|all evidence|search the portfolio|find work|find all|related content|semua)\b|সবকিছু|সব তথ্য|सब कुछ/.test(q);
  const role=!topic('experience')&&/\b(job|position|candidate match|role match|role fit|job fit|job description|jd|hiring|recruiting|looking for|we need|our team|why hire|fit for|vacancy|jawatan|padankan)\b|জব |নিয়োগ|চাকরির|নেব কেন|पद |भर्ती/.test(q)||match.hits.length>0&&/\b(hire|developer|engineer|position)\b/.test(q)&&!/\b(projects?|recommend|suggest|examples?)\b/.test(q);
  const evidence=/\b(evidence|prove|proof|used|uses?|applied|where .{0,32}use|demonstrates?|examples? of|bukti)\b|প্রমাণ|ব্যবহার|प्रमाण/.test(q);
  const recommends=/\b(recommend\w*|suggest\w*|best projects?|most relevant|most interesting|portfolio picks|which projects?|cadangkan)\b|সাজেস্ট|সুপারিশ|কোন প্রকল্প|কোন প্রজেক্ট|सुझा/.test(q);
  if(cross&&!mentions.length&&!owner&&!pageFocus||academicCount>=2&&!wantsTechnical&&!cvProfile&&!role&&!evidence&&!recommends&&!wantsStudy){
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
    const items=chosenStudy&&(!/^(research|গবেষণা|research papers|his research)$/.test(q)||priorStudy)?[chosenStudy]:studies.slice(0,3);
    const papers=visible(c.research).slice(0,3);
    if(!items.length&&!papers.length)return miss();
    const details=items.map(s=>{
      const caveat=/proposal|planned|plan\b/.test(norm(s.status))?t('Proposed study. No measured results are claimed.','গবেষণা প্রস্তাব। পরিমাপ করা ফলাফল দাবি করা হয়নি।','Cadangan kajian tanpa tuntutan hasil pengukuran.','यह प्रस्ताव है। मापे गए नतीजों का दावा नहीं है।'):'';
      return rows(join(s.title,s.year,s.status),s.summary,s.method,caveat);
    });
    return data(research.title,[...details,...education(papers)].join('\n\n'),[...items.map(studyLink),research],
      [enabled(23)&&enabled(7)&&adv('experiment')&&'Open research simulator',enabled(18)&&'Research collaboration ideas',...more],
      null,rows(items.map(x=>excerpts(x.body,q).join(' '))),false,items.length===1?{kind:'study',id:items[0].id}:{kind:'research',id:''});
  }

  if((cvProfile||topic('education')||topic('achievements'))&&!role){
    if(!enabled(15))return blocked();
    const parts=rows((cvProfile||topic('education'))&&education(degrees),
      (cvProfile||topic('achievements'))&&education(awards),
      cvProfile&&enabled(14)&&studies.map(s=>join(s.title,s.status)));
    if(!parts)return miss();
    return data(t('Academic profile','শিক্ষা ও অর্জন','Profil akademik','शैक्षिक परिचय'),parts,
      [topic('achievements')?honorsLink:degreeLink,cvProfile&&honorsLink,cvProfile&&enabled(14)&&research],[enabled(17)&&'Academic CV',...more]);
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

  if(book&&about&&/\b(?:design(?:s|ing)? (?:websites?|web pages?|interfaces?)|build(?:s|ing)? websites?|web design|web development services?)\b|ওয়েবসাইট (?:ডিজাইন|বানাতে)/.test(q)){
    const service=visible(c.services).filter(x=>/\b(web|applications?|interfaces?|design|frontend)\b/i.test(join(x.title,x.description)));
    const related=projects.filter(x=>/\bweb\b/i.test(x.category));
    if(service.length||related.length)return data(t('Website design and development','ওয়েব ডিজাইন ও ডেভেলপমেন্ট','Pembangunan web','वेब विकास'),
      rows(service.map(x=>join(x.title,x.description)),related.slice(0,2).map(x=>join(x.title,x.description))),[about,...related.slice(0,2).map(asLink)],more);
  }

  if(role||evidence&&!selection.length||recommends||match.hits.length&&!selection.length&&!wantsTechnical&&!topic('skills')||match.other.length&&!selection.length){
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

  if((wantsTechnical||(wantsDepth||followUp||contextProject||evidence)&&selection.length&&enabled(6))&&focus&&(selection.length||match.results.length||ranked[0]?.weight>=5)){
    if(!enabled(6))return blocked();
    const key=/\b(security|secure|privacy)\b|নিরাপত্তা/.test(q)?'security':
      /\b(test|testing|verify)\b|পরীক্ষা|টেস্টিং/.test(q)?'testing':
      /\b(storage|store|database|persist)\b|স্টোরেজ/.test(q)?'storage':
      /\b(limitation\w*|trade offs?)\b|সীমাবদ্ধতা/.test(q)?'outcome':
      /\broadmap\b/.test(q)?'roadmap':'approach';
    const body=rows([...new Set([
      wantsDepth&&focus.description,focus.architecture,
      wantsDepth&&focus.challenge,detail(focus,focus.id==='portfolio'&&['storage','security'].includes(key)?'approach':key),key!=='outcome'&&focus.outcome,
      (wantsDepth||evidence||topic('skills'))&&focus.stack,wantsDepth&&key!=='testing'&&focus.testing&&join(t('Suggested check','পরীক্ষার প্রস্তাব','Ujian dicadangkan','सुझाया गया परीक्षण'),focus.testing),
      wantsDepth&&key!=='roadmap'&&focus.roadmap&&join(t('Planned','পরবর্তী পরিকল্পনা','Pelan','योजना'),focus.roadmap)
    ].filter(Boolean))]);
    return data(focus.title,body,[asLink(focus)],technicalFollow(focus),null,projectEvidence(focus));
  }

  if(!book)return blocked();
  if(mentions.length||focus&&carry&&referenced.length&&!roleSkills&&!topic('education')&&!topic('experience')&&!topic('achievements')&&!topic('contact')&&(!topic('skills')||/\bits\b|এর |এটা/.test(q))){
    const x=focus;
    return data(x.title,rows(join(x.category,x.version),x.description,x.stack),[asLink(x)],technicalFollow(x),null,projectEvidence(x));
  }
  const training=p.internship==='Industrial training concludes on November 20, 2026.'
    ? t('Industrial training was completed on 20 November 2026.','২০ নভেম্বর ২০২৬ তারিখে ইন্ডাস্ট্রিয়াল ট্রেনিং সম্পন্ন হয়েছে।') : p.internship;
  if(about&&training&&/\b(internship|industrial training)\b|ইন্টার্নশিপ|ইন্ডাস্ট্রিয়াল ট্রেনিং/.test(q)&&!/\b(available|seeking|hiring|opportunities)\b/.test(q))return data(t('Industrial training','ইন্ডাস্ট্রিয়াল ট্রেনিং','Latihan industri','औद्योगिक प्रशिक्षण'),training,[source('Experience',edition('experience')),about],more);
  if(topic('availability')&&hasWork)return data(t('Availability','কাজের সুযোগ','Ketersediaan','उपलब्धता'),rows(p.availability,p.workLocations,p.opportunities),[contact],more);
  if(topic('experience')&&!jobs.length){
    if(!about||!p.internship)return miss();
    return data(t('Training and project work','প্রশিক্ষণ ও প্রজেক্ট'),rows(training,ordered.slice(0,2).map(x=>join(x.title,x.role,x.description))),[source('Experience',edition('experience')),about,workLink],more,null,'',false,{kind:'experience',id:''});
  }
  if(topic('experience')&&jobs.length)return data(t('Experience','অভিজ্ঞতা','Pengalaman','अनुभव'),rows(education(jobs)),[source('Experience',edition('experience'))],more);
  if((topic('skills')||roleSkills)&&skillLink){
    const stack=[...new Set(projects.flatMap(x=>line(x.stack).split(',').map(line).filter(Boolean)))];
    const text=rows(short(stack.join(', '),250),skills.map(x=>join(x.title,x.items)));
    const examples=enabled(13)?ordered.slice(0,wantsDepth?5:3):[];
    const serviceRows=about?visible(c.services).map(x=>join(x.title,x.description)):[];
    if(text||roleSkills&&serviceRows.length)return data(skillLink.title,
      rows(roleSkills&&p.role,roleSkills&&serviceRows,text,wantsDepth&&examples.map(x=>join(x.title,x.stack))),
      [skillLink,...examples.map(asLink),workLink],more,null,
      rows(serviceRows,examples.map(x=>rows(fact('Project',x.title),fact('Tools',x.stack),fact('Purpose',x.description)))),false,{kind:'skills',id:''});
  }
  if((topic('projects')||/\b(your work|work on|his work|show work)\b/.test(q))&&workLink&&projects.length){
    const top=ordered.slice(0,12);
    return data(workLink.title,rows(join(projects.length,workLink.title),top.map(x=>join(x.title,x.category,wantsDepth&&short(x.description,145)))),[...top.slice(0,5).map(asLink),workLink],technicalFollow(top[0]),null,
      rows(top.map(x=>join(x.title,x.version,x.stack,short(x.description,130)))),false,{kind:'projects',id:''});
  }
  if(/\b(languages? spoken|speak|human languages?|spoken languages?|bahasa)\b|ভাষা|भाषा/.test(q)&&p.languages)return data(t('Languages','ভাষা','Bahasa','भाषाएँ'),p.languages,[about],more);
  if(/\b(location|based|located|live|where is|lokasi|tinggal)\b|থাকেন|কোথায় থাকে|অবস্থান|ঠিকানা|कहाँ/.test(q)&&p.location)return data(t('Location','অবস্থান','Lokasi','स्थान'),p.location,[about],more);
  const serviceRequest=/\b(?:services?|offers?|what does (?:he|rejvi) do)\b|সেবা|সার্ভিস|কী কাজ করে|কি কাজ করে/.test(q);
  const current=/\b(?:working on|currently|current focus|right now|doing now|these days)\b|এখন|বর্তমানে|এই মুহূর্তে/.test(q);
  const interests=/\b(?:hobbies|interests?|passions?)\b|আগ্রহ|শখ/.test(q);
  const profileQuery=owner&&(/\b(?:who|about|identity|bio|profile|introduce|name|background|somprokke|shomporke|ke|bolo|bolen|janao|tell|look at|introducing|tell me more)\b|ব্যাপারে|পরিচ|সম্পর্কে|সম্বন্ধে|জানতে|বলো|বলুন|প্রোফাইল|(?:^| )নাম(?: |$)|কে$|সবকিছু/.test(q)||wantsDepth||current);
  if(continueTopic&&related.kind==='profile'||profileQuery||interests||serviceRequest||current||/^(?:about|your profile|about you|about him|who is he|profile|what do you do|rejvi|প্রোফাইল|পরিচিতি|(?:সামিউর রহমান )?র[েি]জভ[িী]|tentang rejvi|siapa|कौन|नमस्ते)$/.test(q)||q===norm(p.name)){
    const extra=about?rows(visible(c.services).map(x=>join(x.title,x.description))):'';
    const hobbies=about?rows(visible(c.interests).map(x=>join(x.title,x.description))):'';
    const history=enabled(15)?rows(education(degrees),education(awards)):'';
    const examples=ordered.slice(0,3).map(x=>join(x.title,x.category));
    const body=rows(join(p.role,p.location),current&&about&&p.now,p.intro||about&&p.about,
      wantsDepth&&about&&p.about,wantsDepth&&about&&!current&&p.now,(serviceRequest||wantsDepth)&&extra,
      interests&&hobbies,wantsDepth&&history,wantsDepth&&examples);
    return data(p.name,body,[about,workLink,wantsDepth&&history&&degreeLink],more,null,rows(about&&p.about,about&&p.now,extra,hobbies,history,examples),false,{kind:'profile',id:''});
  }
  const terms=tokens(q);
  const near=terms.length>1&&faqs.find(f=>terms.every(w=>has(norm(f.title),w)));
  if(near?.description&&!restrictedQuestion(near.description))return data(near.title,near.description,[about],more,null,'',true);
  if(enabled(25)&&ranked[0]?.weight>=5){
    const top=ranked[0].item;
    return data(top.title,rows(top.description,top.stack),[asLink(top)],technicalFollow(top));
  }
  return {...miss(),unmatched:true};
}
