// Retrieval and navigation stay independent of model output. Only the public catalogue
// can supply a destination. The UI asks the visitor before following an action.
import {available, ownerText, ownerEnglish, ownerBengali} from './catalog.js';
import * as explanations from './intelligence.js?v=31';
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

// Question language is separate from the site's display language. In particular
// a proper noun in Latin script should not switch a Bengali question to English.
export function locale(value,settings={}) {
  const q=norm(value);
  if(settings.pixelMixed!==false){
    if(/\b(?:in english|english e|english please)\b|ইংরেজিতে (?:বল|লিখ|উত্তর)|अंग्रेज़ी में/.test(q))return 'en';
    if(/\b(?:dalam bahasa melayu|in malay)\b/.test(q))return 'ms';
    if(/\b(?:in hindi|hindi mein)\b/.test(q))return 'hi';
  }
  if(settings.pixelBanglish!==false){
    if(siteIntroLanguage(phrasing(q,settings),settings)==='bn')return 'bn';
    if(/\b(?:er kaj|ta ki|er uddesho|er uddeshyo|er uddesso|ki jonno|jogajog|jogajug|gobeshona|projectgulo|projectgula|in bangla|in bengali|banglay|bangla te|banglai|bangla e|eita|eta ki|ei (?:site|website|portfolio|project|page)|kothai|kothae|koyta|koita|koto|poralekha|kajta|kisher|kiser|kono|korar|ache|achen|achhe|jonyo|jonno|som[pb]orke|sommondhe|shomporkey|dekhaw|khulo|khule dao|tulona|parthokko|duitar|konta|ki bhabe|kibhbabe|kaj kore|kaj ki|k bolen|ke uni|poren|pore ki|ar ki|ar o|karon|lagbe|cha[i]|eider)\b|\b(?:rejvi|rijvi|rezvi|rizvi|samiur|uni|she|se|tar|eta|eita|project|portfolio|website|site|pixel|lab|cv|kaj) (?:ke|ki|er|ta|te|kothay|kot[h]?ai|kirokom|kemon|somporke|pore|kore)\b/.test(q))return 'bn';
  }
  if (/[\u0980-\u09ff]/u.test(q)||/\b(in bengali|in bangla)\b/.test(q)||settings.pixelBanglish!==false&&/\b(banglay|tumi|apni|tomar|apnar|korte paro|ki ki|koro|korche|koreche|kivabe|kibhabe|somprokke|shomporke|bistarito|bujhiye|bujhao|jante chai|bolo|bolen|dekhao|porashona|porasuna|porasona|kothay|janao|ki kore|ki vabe|ke she|bolben|se ki|tar ki|er ki|ki ache|janate|kivabhe|korbo|koren|korben|kaj kore|kaj ki)\b/.test(q)) return 'bn';
  if (/[\u0900-\u097f]/u.test(q)||/\bin hindi\b/.test(q)) return 'hi';
  return /\b(bahasa|apa|apakah|bagaimana|siapa|beliau|dia|projek|terangkan|pendidikan|pengalaman|kemahiran|penyelidikan|kajian|hubungi|emel|hubungan|buka|tunjukkan|ringkasan|ringkaskan|profil|peluang|boleh|bandingkan|kerja|artikel|saya|cadangkan|anugerah|sijil|universiti|kerjasama|lawatan|laman|ceritakan|tentang|latar belakang|di mana|belajar|tujuan|kaji|beritahu|kongsikan|kenalkan|bilakah|berapa)\b/.test(q)?'ms':'en';
}

// Normalize only recognized intent words. Keep the unmodified question for
// safety checks, and never let a spelling correction create a destination.
const aliases={
  webiste:'website',websit:'website',webstie:'website',websitte:'website',websiet:'website',webside:'website',
  portoflio:'portfolio',portfilio:'portfolio',portfoilo:'portfolio',protfolio:'portfolio',portofolio:'portfolio',porfolio:'portfolio',protfoilo:'portfolio',
  wht:'what',waht:'what',whats:'what is',wats:'what is',purpuse:'purpose',purpsoe:'purpose',
  rizvi:'rejvi',rijvi:'rejvi',rezvi:'rejvi',rejvi2:'rejvi',rejvii:'rejvi',rejvei:'rejvi',
  projetcs:'projects',projets:'projects',projet:'project',porasona:'porashona',
  edukation:'education',eduction:'education',experiance:'experience',skils:'skills',
  bluetooh:'bluetooth',bluetoothmesh:'bluetooth mesh',shareanddrop:'share and drop',linkvers:'linkverse'
};
function phrasing(q,site){
  const clean=(site.pixelTypos===false?q:q.replace(/\b[a-z0-9]+\b/g,w=>Object.hasOwn(aliases,w)?aliases[w]:w)
    .replace(/\bweb site\b/g,'website').replace(/\bwhat s\b/g,'what is')
    .replace(/(?:র[েি]য[বভ][িী]|র[েি]জব[িী])/gu,'রিজভী')
    .replace(/(?:ওয়েব সাইট|ওয়েবসাইড)/gu,'ওয়েবসাইট')
    .replace(/(?:প্রটফোলিও|পোর্টফলিও|পোর্টফলিয়ো|পোর্টফোলিয়ো)/gu,'পোর্টফোলিও'))
    .replace(/([a-z0-9])(?:এর|টি|টা|র)(?= |$)/gu,'$1');
  const words=site.pixelMixed===false?clean:clean.replace(/\b(website|portfolio|project|site|lab|cv)(?:টা|টি|ে|তে|টার|টির|ের)(?= |$)/g,'$1');
  return words.replace(/^(?:(?:hi|hello|hey|salam|assalamu alaikum|হাই|হ্যালো|হেলো|আসসালামু আলাইকুম|नमस्ते|hai)(?: pixel| পিক্সেল)? |please )(?=.{3,})/u,'');
}

// Match the whole question. Removing the site noun leaves the same intent in
// "eita kiser website" and "website ta kiser", but keeps other names intact.
function siteIntroLanguage(q,site){
  if(!q||q.length>180)return '';
  const input=q.replace(/^(?:pixel|পিক্সেল|please|can you tell me|tell me|আচ্ছা|accha|achcha|bhai|vai|ভাই|বাংলায় বলো|বাংলায় বলুন) /,'')
    .replace(/ (?:please|pls|plz|bolo|bolen|bolben|বলো|বলুন|বলবেন|in english|in bangla|বাংলায়|ইংরেজিতে|bhai|vai|ভাই)$/,'');
  const marked=input.replace(/(^| )(?:website|site|portfolio|ওয়েবসাইট|সাইট|পোর্টফোলিও)(?:ta|ti|tar|tir|te|er|টার|টির|টা|টি|তে|ে|ের|র)?(?= |$)/u,'$1@');
  if(!marked.includes('@')){
    return site.pixelBanglish!==false&&/^e(?:i|y)?khane (?:ami )?ki (?:ki )?(?:pabo|ase|ache|dekhte pari|jante pari|korte pari)$/.test(input)?'bn':'';
  }
  if(/^(?:what (?:kind of |type of |sort of )?@ is (?:this|it)|whose @ is (?:this|it)|what is (?:this |the )?@(?: (?:for|about))?)$/.test(marked)||
     /^who (?:owns (?:this |the )?@|(?:runs|is behind) (?:this |the )?@|is (?:the )?owner of (?:this |the )?@|does (?:this |the )?@ belong to|is (?:this |the )?@ about)$/.test(marked))return 'en';
  const core=marked.replace(/@(?: (?:ta|ti|tar|tir|te|er|e|টা|টি|টার|টির|তে|এর))?(?= |$)/,' ')
    .trim().split(/ +/).filter(w=>!/^(?:ei|ey|ai|eta|eita|aita|eti|eiti|এই|এ|এটা|এটি|এইটা|this)$/.test(w)).join(' ');
  if(/^(?:ক[িী](?:সের)?|কার|কার জন্য|কাজ ক[িী]|ক[িী] কাজ|মালিক কে|কে মালিক|উদ্দেশ্য ক[িী]|ক[িী] নিয়ে|(?:ক[িী]|কোন) (?:ধর[নণ]ের|রকম|টাইপের))$/u.test(core)||
     /^(?:কেন|ক[িী](?:সের)? জন্য)(?: (?:তৈরি|বানানো)(?: হয়েছে)?)?$/u.test(core))return 'bn';
  if(site.pixelBanglish===false)return '';
  if(/^(?:ki ?sh? ?er|ki|kon|ki ki|ki kaj|kaj ki|ka+r|ka+r jonno|owner ke|malik ke|ke owner|ki niye|ki nie|(?:er )?udde(?:sh|ss|s)y?o ki)$/.test(core)||
     /^(?:(?:ki|kon) (?:dhoroner|dhorner|dhoron er|doroner|type(?: er)?|rokom)|kirom|(?:ki ki |ki )(?:ache|ase|pabo))$/.test(core)||
     /^(?:keno|kano|ki(?:sh?er)? (?:jonno|jonyo|jonne))(?: (?:banano|toiri(?: kora)?|tori|banaise)(?: hoise| hoyeche)?)?$/.test(core))return 'bn';
  return '';
}

function siteOverview(q){
  if(/^(?:এই |এ )?(?:ওয়েবসাইটে|সাইটে|পোর্টফোলিওতে|এখানে)(?: আমি)? ক[িী](?: ক[িী])? (?:পাবো?|করবো?|দেখবো?|জানবো?|শিখবো?|দেখা যায়|দেখতে পারি)$/.test(q))return true;
  if(/(?:ক[িী] (?:ক[িী] )?(?:আছে|করতে পারি|দেখতে পাব|জানতে পার[িব]|করা যায়)|উদ্দেশ্য ক[িী]).{0,30}(?:সাইট|পোর্টফোলিও|website|portfolio)/.test(q))return true;
  if(/\b(?:about|explain|describe) (?:this|the) (?:site|website|portfolio)$/.test(q))return true;
  if(/\b(?:what (?:is|s|does) (?:(?:this|the|your|his|rejvi s) )?(?:site|portfolio|website)(?: (?:(?:used|made|built|created|designed) )?(?:for|about|offer|include|do|show|showcase|contain|provide|feature|mean|all about))?$|(?:purpose|point|goal|function|idea|aim|use|features?|tools?|sections?|overview) (?:of|behind|on|in|for) (?:this |the |your |his )?(?:site|website|portfolio)|why (?:was|is|did|has) .{0,45}(?:website|site|portfolio)(?: (?:built|made|created|designed|here|exist))?$|(?:features?|tools?|sections?) (?:are )?(?:available )?(?:here|on|in)|show me around|what (?:can i|do i) (?:see|find|learn|do|explore) (?:here|on this (?:site|website|portfolio)))\b/.test(q))return true;
  if(/\b(?:laman|situs|tujuan (?:portal|portfolio|web)|untuk apa|apa itu portfolio)\b/.test(q)&&/\b(?:web|laman|portfolio)\b/.test(q))return true;
  if(/(?:साइट|वेबसाइट|पोर्टफोलियो).{0,30}(?:क्यों|किस|उद्देश्य|क्या|बारे|काम)/.test(q))return true;
  if(/\b(?:website|site|portfolio)(?:ta|ti|er)?\b.{0,25}\b(?:ki ki|ki ache|ki ase|ache|purpose|shomporke|somporke|somprokke)\b/.test(q))return true;
  return /(?:সাইট|পোর্টফোলিও|ওয়েবপেজ|website|site|portfolio|এখানে).{0,42}(?:আছে|ফিচার|সুবিধা|সব তথ্য|সবকিছু|কী কী|কি কি|উদ্দেশ্য|জন্য|কাজ ক[িী]|ক[িী] কাজ|কেন|সম্পর্কে|পরিচিতি|ব্যবহার ক[িী]|ক[িী]$)|(?:কেন|ক[িী] জন্য).{0,22}(?:সাইট|পোর্টফোলিও)/u.test(q);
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
  education:/\b(cgpa|gpa|education|degree|school|university|college|studying|studied|alma mater|graduation|graduate|graduating|porashona|porasuna|ugm|ssc|hsc|qualifications?|pendidikan|universiti|ijazah|belajar)\b|সিজিপিএ|জিপিএ|শিক্ষা|পড়ালেখা|পড়াশোনা|পড়ছে|পড়ে|পড়েন|বিশ্ববিদ্যাল|কলেজ|স্কুল|ইউনিভার্সিটি|এসএসসি|এইচএসসি|ডিগ্রি|शिक्षा|विश्वविद्यालय|पढ़|पढ|डिग्री/,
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
function awardNotes(items,t){
  return rows(items.slice(0,4).map(x=>{
    if(!x.title)return '';
    const years=line(x.period).match(/\b(?:19|20)\d{2}\b/g)||[];
    const times=years.length>1&&/^\d{4}(?:\s*(?:,|&|and)\s*\d{4})+$/i.test(line(x.period))?years.length:0;
    const when=times?years.join(t(' and ',' ও ',' dan ',' और ')):line(x.period);
    const entry=join(x.title,x.institution,when);
    return t(`${times?times+' listed years for ':''}${entry}`,
      `${x.institution?x.institution+' — ':''}${x.title}${when?' ('+when+')':''}${times?'। মোট '+times+'টি বছরের উল্লেখ আছে':''}।`,
      'Pencapaian — '+entry,'उपलब्धि — '+entry);
  }));
}
function localStudy(study,t){
  if(study.title==='How far should a Bluetooth message travel?'&&/maximum number of hops/.test(study.method))
    return t(study.summary,'ব্লুটুথে বার্তা পাঠানোর সময় একটি ডিভাইস থেকে আরেকটি ডিভাইসে মোট কতবার বার্তা পাঠানো যাবে, সেই সীমা বদলালে কী হয় তা তুলনা করার প্রস্তাব।','Kajian ini membandingkan had hop ketika telefon menyampaikan mesej Bluetooth.','इसमें ब्लूटूथ संदेश के लिए अलग-अलग हॉप सीमाओं की तुलना करने का प्रस्ताव है।');
  if(study.title==='When can the sender close the tab?'&&/each guest/.test(study.method))
    return t(study.summary,'সরাসরি ফাইল পাঠানোর সময় একাধিক প্রাপকের সবার ডাউনলোড শেষ হয়েছে কি না প্রেরক কীভাবে বুঝবেন, তা যাচাই করার প্রস্তাব।','Kajian ini menilai cara pengirim mengetahui bahawa semua penerima selesai memuat turun.','इसमें यह जाँचने का प्रस्ताव है कि भेजने वाला कैसे जाने कि सभी डाउनलोड पूरे हो गए हैं।');
  return '';
}
function academicNotes(items,q,t){
  const target=/\bhsc\b|এইচএসসি|কলেজ/.test(q)?/higher secondary|college|\bhsc\b/i:
    /\bssc\b|এসএসসি|স্কুল/.test(q)?/^(?:secondary school|ssc)/i:null;
  const education=target?items.filter(x=>target.test(join(x.title,x.institution))):items;
  const current=education.find(x=>/^(ongoing|in progress|current|present|চলমান)$|[-–—]\s*present$/i.test(line(x.period)));
  const question=/\b(?:where|which university|where is|studying|study|major|kothay|kothai|poren|belajar)\b|কোথায়|পড়েন|পড়ছে|কোন বিশ্ববিদ্যাল|पढ़|पढ/.test(q);
  const chosen=question&&current?[current]:education.slice(0,4);
  return rows(chosen.map(x=>{
    if(x===current&&x.title&&x.institution){
      return t(`The developer is studying ${x.title} at ${x.institution}.`,
        `তিনি ${x.institution}-এ ${x.title} পড়ছেন।`,
        `Beliau sedang mengikuti program ${x.title} di ${x.institution}.`,
        `वे ${x.institution} में ${x.title} की पढ़ाई कर रहे हैं।`);
    }
    const entry=join(x.title,x.institution,x.period);
    return t('Education — '+entry,'শিক্ষাগত যোগ্যতা — '+entry,'Pendidikan — '+entry,'शिक्षा — '+entry);
  }));
}
// Translate a published flow only when the diagram itself still matches.
// A renamed, edited or unpublished flow must never inherit an old explanation.
const flows=new Map([
  ['Host tab → QR invitation → Peer connection → Receiver',
    ['A sender shares a QR invitation from a browser tab. The receiver joins the peer connection to receive the file.',
     'প্রেরক ব্রাউজারের ট্যাব থেকে একটি QR কোড শেয়ার করেন। প্রাপক কোডটি স্ক্যান করে সরাসরি সংযোগে ফাইল নেন।',
     'Pengirim berkongsi kod QR dari tab pelayar. Penerima mengimbasnya untuk menerima fail melalui sambungan terus.',
     'भेजने वाला ब्राउज़र टैब से QR कोड साझा करता है। प्राप्तकर्ता इसे स्कैन कर सीधे कनेक्शन से फ़ाइल लेता है।']],
  ['Sender → Nearby relay → Next relay → Recipient',
    ['Nearby devices relay a message in steps from the sender to the recipient.',
     'কাছাকাছি থাকা ডিভাইসগুলো একটির পর একটি বার্তা এগিয়ে দেয়। এভাবে প্রেরক থেকে প্রাপকের কাছে বার্তা পৌঁছাতে পারে।',
     'Peranti berhampiran menyampaikan mesej secara berperingkat daripada pengirim kepada penerima.',
     'आसपास के डिवाइस बारी-बारी से संदेश को प्राप्तकर्ता तक पहुँचाते हैं।']],
  ['Open tabs → Local group → Selected link → Second device',
    ['Organize open tabs locally and share one chosen link with another device.','খোলা ট্যাবগুলো একসঙ্গে সাজিয়ে সেখান থেকে বেছে নেওয়া লিংক অন্য ডিভাইসে পাঠানো যায়।','Kumpulkan tab dan kongsi pautan pilihan ke peranti lain.','टैब समूह में रखें और चुना हुआ लिंक दूसरे डिवाइस पर भेजें।']],
  ['Android client → Messaging service → Chat records → Web companion',
    ['An Android messaging client connects to a companion web view of the chats.','অ্যান্ড্রয়েডে মেসেজ পাঠানো যায়। সংযুক্ত ওয়েব সংস্করণেও সেই কথোপকথন দেখা যায়।','Aplikasi mesej Android mempunyai paparan sembang pendamping di web.','एंड्रॉयड की चैट साथ जुड़े वेब संस्करण में भी देखी जा सकती है।']],
  ['File picker → Folder mapping → Telegram channel → File index',
    ['Files are organized into folders mapped to Telegram channels.','বাছাই করা ফাইলগুলো ফোল্ডার অনুযায়ী সাজানো হয়। প্রতিটি ফোল্ডার একটি Telegram চ্যানেলের সঙ্গে যুক্ত।','Fail disusun dalam folder yang dipadankan kepada saluran Telegram.','चुनी हुई फ़ाइलें Telegram चैनल से जुड़े फ़ोल्डर में रखी जाती हैं।']],
  ['Test amount → Balance check → Paired entries → Updated totals',
    ['Test transactions check a balance and update two matching entries.','পরীক্ষামূলক লেনদেনে ব্যালেন্স যাচাই করে দুই পক্ষের হিসাব হালনাগাদ করা হয়।','Transaksi percubaan menyemak baki dan mengemas kini dua catatan.','परीक्षण लेनदेन में बैलेंस जाँचकर दोनों प्रविष्टियाँ अपडेट होती हैं।']],
  ['Price observations → Product matching → Nearby shops → Comparison',
    ['Compare prices for the same product at nearby shops.','একই পণ্যের দাম আশেপাশের বিভিন্ন দোকানে কত, তা তুলনা করা যায়।','Bandingkan harga produk yang sama di kedai berdekatan.','आसपास की दुकानों में एक ही उत्पाद के दाम की तुलना की जाती है।']],
  ['Saved occasion → Scheduled check → Due reminder → Device',
    ['A scheduled check sends a reminder for a saved occasion.','সংরক্ষিত তারিখগুলো নির্দিষ্ট সময়ে যাচাই করে ডিভাইসে রিমাইন্ডার পাঠানো হয়।','Semakan berjadual menghantar peringatan untuk acara yang disimpan.','तय समय पर सहेजी गई तारीखें जाँचकर रिमाइंडर भेजा जाता है।']],
  ['Installed version → App catalogue → Platform match → Release details',
    ['The app version is checked against releases for the device platform.','ডিভাইসের প্ল্যাটফর্ম অনুযায়ী ইনস্টল করা অ্যাপের সংস্করণ তালিকাভুক্ত রিলিজের সঙ্গে মেলানো হয়।','Versi aplikasi disemak mengikut platform peranti.','डिवाइस के प्लेटफ़ॉर्म के अनुसार ऐप का संस्करण जाँचा जाता है।']],
  ['Speech input → Turn context → Gemini request → Spoken reply',
    ['The system uses conversation context to give a spoken reply.','কথা শুনে আগের আলোচনার প্রসঙ্গ মিলিয়ে কণ্ঠে উত্তর দেওয়া হয়।','Sistem memberi jawapan suara mengikut konteks perbualan.','बातचीत का संदर्भ लेकर आवाज़ में जवाब मिलता है।']]
]);
function explainFlow(x,t,details){
  const diagram=line(x.architecture),steps=flows.get(diagram);
  const purpose=steps?t(...steps):t(short(x.description),/[\u0980-\u09ff]/.test(x.description)?short(x.description):join('প্রজেক্টের ধরন',x.category,x.version),join('Jenis projek',x.category,x.version),join('प्रोजेक्ट का प्रकार',x.category,x.version));
  const facts=[purpose];
  if(details){
    if(/scan[s]? the same code/i.test(x.approach)&&/keeps the tab open/i.test(x.approach))
      facts.push(t('Each receiver scans the same invitation. Keep the sender’s tab open until everyone has finished.','একাধিক প্রাপক একই কোড ব্যবহার করতে পারেন। সবার ডাউনলোড শেষ হওয়া পর্যন্ত প্রেরকের ট্যাবটি খোলা রাখতে হয়।','Setiap penerima mengimbas kod yang sama. Pastikan tab pengirim kekal terbuka sehingga selesai.','सभी एक ही कोड स्कैन करते हैं। सबका डाउनलोड पूरा होने तक टैब खुला रखें।'));
    if(/Closing the session stops new transfers/i.test(x.security)&&/completed download stays with the receiver/i.test(x.storage))
      facts.push(t('Closing the session stops new transfers. Already downloaded copies stay on the receiving device.','সেশন বন্ধ করলে নতুন ট্রান্সফার বন্ধ হয়। আগে ডাউনলোড করা ফাইল প্রাপকের ডিভাইসেই থাকে।','Sesi yang ditutup menghalang pemindahan baharu. Salinan lengkap kekal pada penerima.','सत्र बंद करने पर नए ट्रांसफर रुकते हैं। डाउनलोड हो चुकी फ़ाइलें बनी रहती हैं।'));
    if(/identifier and a hop limit/i.test(x.approach)&&/unseen messages/i.test(x.approach))
      facts.push(t('Each relay checks the message ID and forwards unseen messages while the hop budget lasts.','প্রতিটি রিলে বার্তার আইডি মিলিয়ে দেখে। আগে না দেখা বার্তা নির্দিষ্ট হপ সীমার মধ্যে এগিয়ে দেয়।','Geganti menyemak ID dan meneruskan mesej baharu dalam had hop.','रिले संदेश का आईडी जाँचता है और हॉप सीमा के भीतर नए संदेश आगे भेजता है।'));
    if(/100 most recent message identifiers/i.test(x.storage))
      facts.push(t('The last 100 message IDs help detect duplicates.','একই বার্তা বারবার পাঠানো এড়াতে সর্বশেষ ১০০টি বার্তার আইডি মিলিয়ে দেখা হয়।','100 ID terkini digunakan untuk mengesan mesej berulang.','दोहराव पहचानने के लिए पिछले 100 संदेशों के आईडी जाँचे जाते हैं।'));
    if(/Reaching the recipient still depends on which phones are in range/.test(x.outcome))
      facts.push(t('Delivery depends on which devices are nearby at the time.','কোন ফোনগুলো তখন সংযোগের আওতায় আছে, তার ওপর বার্তা পৌঁছানো নির্ভর করে।','Penghantaran bergantung pada telefon yang berada dalam jangkauan.','डिलीवरी इस पर निर्भर है कि कौन से फ़ोन उस समय सीमा के भीतर हैं।'));
    if(/web companion joins through a QR pairing/i.test(x.approach)&&/reply points back to the original message/i.test(x.approach))
      facts.push(t('A QR code pairs the web view. Each reply refers to the original message.','QR কোড স্ক্যান করে ওয়েব সংস্করণ যুক্ত করা হয়। রিপ্লাই করলে সেটি মূল বার্তার সঙ্গে যুক্ত থাকে।','Kod QR memasangkan paparan web.','QR कोड से वेब संस्करण जोड़ा जाता है।'));
  }
  return rows(facts);
}
const asLink = p=>source(p.title,projectURL(p));
const articleLink = a=>source(a.title,storyURL(a));
const studyLink = s=>source(s.title,studyURL(s));

// Lab context refers only to documented demos. No URL, screen contents or
// measured values are inferred from a visitor's tab.
function labEnabled(c,id){
  const site=c.site||{},shown=key=>visible(c.pages).some(p=>p.id===key&&p.visible);
  if(!shown('home')||!shown('work')||site.demosEnabled===false||
    !visible(c.sections).some(s=>s.id==='projects'&&s.visible))return false;
  if(id==='mesh'||id==='transfer')return true;
  return site.advancedToolsEnabled===true&&(id==='benchmark'&&site.benchmarkEnabled===true||
    id==='api'&&site.apiPlaygroundEnabled===true);
}
function labReference(q){
  return /^(?:(?:explain|describe|summari[sz]e|how (?:can|do) i (?:use|run)|how does|what (?:is|does)) (?:this|it|the demo)|this (?:demo|page|tool|tab)|এটা|এইটা|এটি|এই (?:ডেমো|টুল|পেজ|ট্যাব|পরীক্ষা)|কীভাবে (?:চালাব|ব্যবহার)|কিভাবে (?:চালাব|ব্যবহার)|eta |eita |ei (?:tab|demo|tool|page)|apa ini|bagaimana ini|यह क्या|इसे कैसे)/.test(q)||
    /\b(?:this tab|this experiment|the results? mean|this chart|this benchmark|run benchmark|hop limit|send packet|send request|512 lookups)\b|ফলাফলটা|গ্রাফটা|এই চার্ট|হপ লিমিট/.test(q);
}
const labNames={mesh:'Mesh routing',transfer:'File transfer',api:'API playground',benchmark:'Performance benchmark'};
function labExplain(id,t){
  switch(id){
    case 'benchmark':return t(
      'Choose a catalogue size and press Run benchmark. Linear search checks entries one at a time. Binary search halves the remaining sorted range. The chart compares median time over seven batches of 512 lookups. Lower is faster on this device. Sorting time is excluded.',
      'তালিকার আকার বেছে Run benchmark চাপুন। লিনিয়ার সার্চ একে একে পণ্য খোঁজে। বাইনারি সার্চ সাজানো তালিকার অর্ধেক প্রতি ধাপে বাদ দেয়। সাতবারে প্রতিবার ৫১২টি করে খোঁজার সময় মেপে মাঝের মান দেখানো হয়। যে পদ্ধতিতে সময় কম, এই ডিভাইসে সেটি দ্রুত। তালিকা সাজানোর সময় এতে ধরা হয় না।',
      'Pilih saiz katalog dan tekan Run benchmark. Carian linear menyemak satu demi satu, manakala carian binari membahagi julat kepada dua. Carta menunjukkan masa median tujuh pusingan bagi 512 carian. Masa lebih rendah bererti lebih pantas pada peranti ini.',
      'कैटलॉग का आकार चुनें और Run benchmark दबाएँ। लीनियर सर्च एक-एक प्रविष्टि देखता है। बाइनरी सर्च क्रमबद्ध सूची का आधा हिस्सा हर कदम पर हटा देता है। चार्ट 512 खोजों के सात दौर का मध्य समय दिखाता है। कम समय का मतलब तेज़ खोज है।');
    case 'api':return t(
      'Choose a public dataset and press Send request. The JSON panel shows selected fields from up to three entries. The elapsed time includes both the browser and the network.',
      'প্রকাশিত তথ্যের একটি তালিকা বেছে Send request চাপুন। JSON প্যানেলে সর্বোচ্চ তিনটি এন্ট্রির বাছাই করা অংশ দেখবেন। দেখানো সময়ের মধ্যে ব্রাউজার ও নেটওয়ার্কের সময়ও আছে।',
      'Pilih data awam dan tekan Send request. Panel JSON menunjukkan medan terpilih daripada sehingga tiga rekod. Masa termasuk pelayar dan rangkaian.',
      'सार्वजनिक डेटा चुनें और Send request दबाएँ। JSON पैनल अधिकतम तीन रिकॉर्ड के चुने हुए हिस्से दिखाता है। समय में ब्राउज़र और नेटवर्क दोनों शामिल हैं।');
    case 'transfer':return t(
      'Change file size, upload and download speed, then compare a direct transfer with uploading first and downloading later. The estimates assume steady speeds with no retries. No real files are sent.',
      'ফাইলের আকার, আপলোড ও ডাউনলোডের গতি বদলে দেখুন। একবার সরাসরি পাঠালে আর আগে আপলোড করে পরে ডাউনলোড করলে কতটা সময় লাগে, তা তুলনা করা যায়। এখানে গতি স্থির ধরা হয় এবং কোনো আসল ফাইল পাঠানো হয় না।',
      'Ubah saiz fail dan kelajuan sambungan. Bandingkan pemindahan terus dengan muat naik diikuti muat turun. Tiada fail sebenar dihantar.',
      'फ़ाइल का आकार और गति बदलें। सीधे भेजने में लगने वाले समय की तुलना पहले अपलोड और फिर डाउनलोड के समय से करें। कोई असली फ़ाइल नहीं भेजी जाती।');
    case 'mesh':return t(
      'Turn a relay between B and F off, set Hop limit and press Send packet. Each hop is one step between devices. A message can reach G from A only if a connected route fits that limit.',
      'B থেকে F-এর মধ্যে কোনো একটি রিলে বন্ধ করুন। Hop limit ঠিক করে Send packet চাপুন। এক ডিভাইস থেকে অন্যটিতে যাওয়া এক হপ। নির্ধারিত সংখ্যক হপের মধ্যে সংযুক্ত পথ পেলেই বার্তা A থেকে G-তে পৌঁছাবে।',
      'Matikan satu geganti antara B dan F, pilih Hop limit dan tekan Send packet. Mesej hanya sampai dari A ke G jika ada laluan dalam had tersebut.',
      'B से F के बीच एक रिले बंद करें। Hop limit चुनें और Send packet दबाएँ। संदेश तभी A से G तक पहुँचेगा जब तय सीमा में कोई रास्ता हो।');
  }
}

// A link to the current public item may clarify "this article" or "এই পেজটা".
// Resolve it anew on the server. A path, title or history string is never evidence.
const projectFollowUp=/\b(?:host|sender|recipient|receiver|relay|duplicates?|ttl|hop limit|download|file transfer|test coverage|tech stack|device limit)\b|সেশন বন্ধ|হোস্ট|প্রেরক|রিসিভার|ডুপ্লিকেট|একই মেসেজ|কম্পিউটার বন্ধ|ট্যাবটা বন্ধ|রিলে |ডাউনলোড|কতটা দূর|টেক স্ট্যাক|কয়টা ডিভাইস/;
export function pageSubjectFor(question,content,articles,pathname){
  if(!pathname||restrictedQuestion(question)||content?.site?.maintenance)return;
  const q=norm(question);
  // An explicit question about the site takes priority over "eita" on a demo.
  const settings=content?.site||{};
  if(siteIntroLanguage(phrasing(q,settings),settings))return;
  const lab=/^\/#lab(?:-(benchmark|mesh|api|transfer))?$/.exec(pathname);
  if(lab&&content.site?.pixelLab!==false&&labReference(q)&&labEnabled(content,lab[1]||'mesh'))
    return {kind:'lab',id:lab[1]||'mesh'};
  pathname=pathname.split('#')[0];
  if(!(pathname.startsWith('/projects/')&&projectFollowUp.test(q))&&!/\b(?:this (?:project|app|article|post|page|work|piece)|(?:explain|summari[sz]e|describe|understand|about) this|current (?:page|article|project)|ei (?:page|project|article|post)|eta ki|eita ki)\b|এই (?:প্রজেক্ট|প্রোজেক্ট|প্রকল্প|পেজ|পাতা|নিবন্ধ|আর্টিকেল|লেখা|অ্যাপ|পোস্ট|কাজ)|^(?:এটা|এটি) (?:কী|কি|বুঝি|কেমন|নিয়ে|সম্পর্কে)/.test(q))return;
  if(!/^(?:\/projects|\/articles)\/[\w-]{1,180}$/.test(pathname))return;
  const project=pathname.startsWith('/projects/');
  if(!visible(content?.pages).some(p=>p.visible===true&&p.id===(project?'work':'articles')))return;
  if(project&&/\b(?:article|post)\b|আর্টিকেল|নিবন্ধ/.test(q)||!project&&/\bproject\b|প্রজেক্ট|প্রকল্প/.test(q))return;
  const item=project?visible(content?.projects).find(x=>x.published===true&&projectURL(x)===pathname):
    visible(articles).find(x=>(!x.status||x.status==='published')&&storyURL(x)===pathname);
  if(item)return {kind:project?'project':'article',id:project?item.id:item.slug};
}
export async function plan({question,history=[],priorSubject,pageSubject,content,articles=[],enabled=()=>true,signal,readPublic,preferredLanguage}) {
  const read=async path=>{
    if(!readPublic)return getPublic(path,signal);
    if(!signal?.aborted)try{return await readPublic(path);}catch{return null;}
  };
  const original=norm(plain(question).slice(0,6000));
  const c=content||{},p=c.profile||{},site=c.site||{};
  const q=phrasing(original,site);
  const language=enabled(2)&&['en','bn','ms','hi'].includes(preferredLanguage)?preferredLanguage:locale(q,site);
  const lang=enabled(2)?language:'en';
  const t=(en,bn,ms,hi)=>({en,bn,ms,hi})[lang]||en;
  const prose=site.pixelProse!==false, banglish=site.pixelBanglish!==false;
  const instant=(result,ok=true)=>ok&&!result.unmatched?{...result,instant:true}:result;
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
      ...(subject&&enabled(3)?{subject}:{}),...(action?{action}:{}),...(fixed?{disabled:true,instant:true}:{})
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
  const currentPath=pageSubject?.kind==='lab'?'/#lab-'+pageSubject.id:pageSubject?.kind==='project'?'/projects/'+pageSubject.id:
    pageSubject?.kind==='article'?'/articles/'+pageSubject.id:site.pixelPage===false?'':globalThis.location?.pathname;
  const pageFocus=site.pixelPage!==false&&pageSubjectFor(question,c,journal,currentPath);
  const related=enabled(3)&&priorSubject&&typeof priorSubject==='object'&&typeof priorSubject.kind==='string'?priorSubject:null;
  const followUp=projectFollowUp.test(q)||/^(?:what if|what happens|how (?:does|do|would) (?:this|it|that|the host|a relay|the relay)|where (?:does|do) (?:it|the files)|can (?:it|this)|then what|which one|how about it|ki vabe|kibhabe|kivabe|eta|eita|তাহলে|ফলাফল|ইন্টারনেট|কোনটা|কী হবে|কি হবে)(?: |$)|\b(?:testing|limitations?|tradeoffs?|drawbacks?|offline|next steps?|examples?|results?|method|storage|verification)\b|^(?:why|how|how so|কেন|কীভাবে|কিভাবে)$|টেস্টিং|সীমাবদ্ধ|সুবিধা|উদাহরণ|পদ্ধতি|ফলাফল|কীভাবে (?:চলে|কাজ|ব্যবহার)|কিভাবে (?:চলে|কাজ|ব্যবহার)/.test(q);
  const newSubject=/\b(?:rejvi|samiur|owner|candidate|student|his|him|university|publication|contact|profile|hire|services?|education|career|github|cv|resume|website|portfolio)\b|র[েি]জভ[িী]|সামিউর|পরিচিতি|ইউনিভার্সিটি|পোর্টফোলিও|যোগাযোগ|সিভি|ইন্টার্নশিপ|বর্তমানে/.test(q);
  const continueTopic=!pageFocus&&related&&!newSubject&&(/^(?:and |what about |tell me more|explain (?:that|it)|its |how so|আর |এর |এটা|ওটা|সেটা|এটি|সেটি)/.test(q)||detailRequest||followUp)
    &&!Object.values(groups).some(re=>re.test(q))&&!named(q,projects).length;
  const roman=banglish&&lang==='bn'?{
    education:/\b(?:poren|pore|porche|porashuna|poralekha|varsity|kothay pore)\b/,
    contact:/\b(?:jogajog|jogajug)\b/,research:/\b(?:gobeshona|gobesona)\b/,
    skills:/\b(?:dokkho|dokkhta|dokkhota)\b/,projects:/\b(?:projectgula|projectgulo|projects? koyta)\b/
  }:{};
  const topic=id=>groups[id].test(id==='articles'?q.replaceAll('পড়ালেখা',''):q)||id==='achievements'&&/\bdean(?: s|s)?\b|ডিন[ে]?র|ডিন অ্যা|ডিন অ্|ডীনস/.test(q)||roman[id]?.test(q)||Boolean(continueTopic&&related.kind===id);
  const owner=/(?:रेजवी|रिजवी|रिज़वी|রিজভী|रिज़वी|রিজভি)|\b(?:beliau|the developer|the site owner)\b/.test(q)||/\b(?:rejvi|samiur|owner|candidate|student|his|him|uni|tar)\b|র[েি]জভ[িী]|সামিউর|মালিক|উনি|তিনি|তার |তাঁর /.test(q);
  const roleSkills=owner&&(/কাজ ক[িী]|(?:কি|কী) কাজ করেন|ক[িী] করে$|পেশা|\b(?:ki kore|ki koren|kaj ki|profession)\b/.test(q)||/\b(?:what (?:all )?can .{1,45} do|ki ki (?:pare|kore|korte))\b|ক[িী] (?:ক[িী] )?(?:কাজ |করতে )?(?:পারেন|পারে|করেন|করে)$/.test(q));
  const more=[
    enabled(5)&&projects.length&&t('Recommend a project','প্রকল্প সাজেস্ট করো','Cadangkan projek','प्रोजेक्ट सुझाएँ'),
    enabled(15)&&degrees.length&&t('Education','শিক্ষা','Pendidikan','शिक्षा'),
    enabled(14)&&studies.length&&t('Research','গবেষণা','Penyelidikan','शोध'),
    book&&route('contact')&&t('Contact','যোগাযোগ','Hubungi','संपर्क')
  ];
  const miss=()=>({...data(guide,t('I couldn’t verify that in the published portfolio. Try a project name or choose a topic below.','প্রকাশিত পোর্টফোলিওতে তথ্যটি পাইনি। প্রজেক্টের নাম লিখে চেষ্টা করুন।','Maklumat ini tiada dalam portfolio. Cuba nama projek.','यह जानकारी पोर्टफोलियो में नहीं मिली। किसी प्रोजेक्ट का नाम लिखें।'),[],more,null,'',true),missing:true});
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
  if(!q||restrictedQuestion(question)||restrictedQuestion(q))return miss();
  const scopeMiss=/\b(?:bitcoin|crypto prices?|weather|weather forecast|sports scores?|latest news|politics|president of|stock prices?|horoscope)\b|আবহাওয়া|বিটকয়েন|টাকার রেট|আজকের খবর/.test(q);
  if(scopeMiss)return {...miss(),scopeRejected:true};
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
  const buildSite=/(?:ওয়েবসাইট|পোর্টফোলিও|এই সাইট|this (?:website|site|portfolio)|ei (?:website|site|portfolio)).{0,42}(?:তৈরি|বানানো|কী দিয়ে|প্রযুক্তি|কীভাবে কাজ|কিভাবে কাজ|built with|made with|stack|banano|toiri)|\bhow (?:is|was|does) (?:this|the) (?:site|portfolio|website) (?:work|built|made|created|developed)\b/.test(q);
  const siteIntro=site.pixelTour!==false&&siteIntroLanguage(q,site);
  if(buildSite&&!siteIntro&&prose&&site.pixelTour!==false&&!/(?:কেন|কার জন্য|উদ্দেশ্য|কিসের)/.test(q)){
    const item=projects.find(x=>['portfolio','personal-portfolio'].includes(x.id));
    if(!enabled(6)||!book)return blocked();
    if(!item)return miss();
    // Only visitor-facing technologies from the published project are relevant.
    const stack=line(item.stack).split(',').map(line).filter(x=>/^(?:HTML5?|CSS3?|JavaScript|TypeScript|React(?:\.js)?|Vue(?:\.js)?|Tailwind(?: CSS)?|Svelte|Next\.js|Bootstrap|WebGL|SVG)$/i.test(x));
    const tech=stack.join(', ');
    const claim=tech?t(`The public project lists ${tech} for the interface.`,`প্রজেক্টের প্রকাশিত তথ্য অনুযায়ী সাইটের ইন্টারফেসে ${tech} ব্যবহার করা হয়েছে।`,
      `Antara teknologi antara muka yang disenaraikan ialah ${tech}.`,`प्रकाशित विवरण के अनुसार इंटरफ़ेस में ${tech} का इस्तेमाल हुआ है।`):'';
    const purpose=t('The public pages bring project examples and portfolio information together.','সাইটের বিভিন্ন পাতায় কাজের উদাহরণ ও পোর্টফোলিওর তথ্য একসঙ্গে সাজানো হয়েছে।','Laman ini menghimpunkan contoh projek dan maklumat portfolio.','यहाँ प्रोजेक्ट के उदाहरण और पोर्टफोलियो की जानकारी एक साथ मिलते हैं।');
    return instant(data(t('Portfolio design','ওয়েবসাইটের নকশা','Reka bentuk portfolio','वेबसाइट का डिज़ाइन'),rows(claim,purpose),[asLink(item)],more,null,'',false,{kind:'project',id:item.id}),!!tech&&!detailRequest);
  }
  const studentQuestion=/কেমন (?:ছাত্র|স্টুডেন্ট|শিক্ষার্থী)|পড়াশোনায় কেমন|how good (?:is .{1,30} as )?a student|is .{1,30} a good student/.test(q);
  if(prose&&studentQuestion){
    if(!enabled(15))return blocked();
    const facts=rows(academicNotes(degrees.slice(0,1),q,t),awardNotes(awards,t));
    if(!facts)return miss();
    return instant(data(t('Academic record','পড়াশোনা ও অর্জন','Rekod akademik','शैक्षिक विवरण'),
      rows(t('Here is what the portfolio documents about his studies.','তাঁর পড়াশোনা নিয়ে প্রকাশিত তথ্যগুলো বলছি।','Ini rekod akademik yang diterbitkan.','उनकी पढ़ाई की प्रकाशित जानकारी यह है।'),facts),[degreeLink,honorsLink],more,null,'',false,{kind:'education',id:''}));
  }
  const visitorOverview=site.pixelTour!==false&&siteOverview(q)||/\b(?:what (?:is|does) this (?:site|portfolio|website) (?:about|offer|include|do)|(?:features?|tools?|sections?) (?:are )?(?:available )?(?:here|on|in)|(?:explain|describe|overview of|show me around) (?:this|the) (?:site|portfolio|website)|(?:ei|eikhane) (?:website|site|portfolio).{0,35}(?:ki ki|ache))\b|(?:সাইট|ওয়েবসাইট|পোর্টফোলিও|এখানে).{0,42}(?:আছে|ফিচার|সুবিধা|সব তথ্য|সবকিছু|কী কী|কি কি)/.test(q);
  if((siteIntro||visitorOverview)&&!pageFocus&&!/(?:করা|দেখা|জানা) (?:যায়|যাবে)/.test(q)&&!named(q,projects).some(x=>x.id!=='portfolio')&&!topic('education')&&!topic('research')&&!topic('articles')&&(!topic('projects')||/\b(?:why|what).{0,60}\bbuilt\b/.test(q))){
    if(!book)return blocked();
    const lab=enabled(23)&&enabled(7)&&work&&route('home')==='/'&&site.demosEnabled!==false&&c.sections?.some(x=>x.id==='projects'&&x.visible);
    if(site.pixelTour!==false){
      const list=[];
      const name=ownerText(p.name,lang);
      const identity=t(`This is ${name}’s portfolio.`,
        `এটি ${name}-র ব্যক্তিগত পোর্টফোলিও।`.replace('রিজভী-র','রিজভীর'));
      const showExamples=enabled(6)&&workLink&&projects.length>0;
      const examples=showExamples?projects.slice(0,2).map(x=>x.title).join(t(' and ',' ও ',' dan ',' और ')):'';
      if(siteIntro&&!detailRequest&&(lang==='bn'||lang==='en')){
        const educationLink=enabled(15)&&degrees.length&&degreeLink;
        const researchLink=enabled(14)&&studies.length&&research;
        const background=[educationLink&&t('education','পড়াশোনা'),researchLink&&t('research','গবেষণা')].filter(Boolean).join(t(' and ',' ও '));
        const summary=[identity,
          examples&&t(`You can see how ${examples} work`+(projects.length===1?'s.':'.'),`এখানে ${examples} কীভাবে কাজ করে তা দেখতে পারেন।`),
          background&&t(`You can ${examples?'also ':''}read about his ${background}.`,`তাঁর ${background} সম্পর্কেও জানতে পারবেন।`)
        ].filter(Boolean).join(' ');
        return instant(data(t('About this site','এই সাইট সম্পর্কে'),summary,
          [about,showExamples&&workLink,educationLink,researchLink],more,null,'',false,{kind:'overview',id:''}));
      }
      if(showExamples){
        const count=projects.length;
        list.push(t(`Explore ${count} projects, including ${examples}, to see how they work and what was tested.`,
          `এখানে ${count}টি প্রজেক্ট আছে। ${examples} কীভাবে কাজ করে, তা প্রজেক্টের পাতায় দেখতে পারেন।`,
          `Terokai ${count} projek, termasuk ${examples}, untuk melihat cara setiap projek berfungsi.`,
          `यहाँ ${count} प्रोजेक्ट हैं। ${examples} कैसे काम करते हैं, यह उनके पन्नों पर देख सकते हैं।`));
      }
      if(lab)list.push(t('Try mesh routing or a file transfer simulation in the Engineering lab.','Engineering lab-এ বার্তা পাঠানো বা ফাইল ট্রান্সফারের ডেমো নিজেই চালিয়ে দেখতে পারেন।','Cuba simulasi penghalaan atau pemindahan fail di Engineering lab.','Engineering lab में संदेश भेजने या फ़ाइल ट्रांसफर का डेमो चला सकते हैं।'));
      const paths=[enabled(15)&&degrees.length&&degreeLink,enabled(14)&&studies.length&&research,enabled(24)&&journal.length&&journalLink,enabled(17)&&resume&&source('CV',resume),contact].filter(Boolean);
      const starts=paths.map(x=>x.title).join(', ');
      if(starts)list.push(t(`Other sections you can explore — ${starts}.`,`আরও দেখতে পারেন — ${starts}।`,`Bahagian lain — ${starts}.`,`अन्य अनुभाग — ${starts}।`));
      const intro=t(`${identity} You can see what the developer builds and how those ideas work in practice.`,
        `${identity} এখানে তাঁর কাজের উদাহরণ দেখে তিনি কীভাবে সমস্যা সমাধান করেন তা জানতে পারবেন।`,
        `Ini portfolio ${name}. Di sini anda boleh mengenali hasil kerjanya dan cara beliau menyelesaikan masalah.`,
        `यह ${name} का व्यक्तिगत पोर्टफोलियो है। इसमें आप उनके काम के उदाहरण और समस्याएँ हल करने का तरीका देख सकते हैं।`);
      return instant(data(t('Explore the portfolio','পোর্টফোলিওতে যা আছে','Terokai portfolio','पोर्टफोलियो का परिचय'),rows(intro,list),
        [about,enabled(6)&&workLink,lab&&source('Engineering lab','/#lab'),...paths],more,null,'',false,{kind:'overview',id:''}),!detailRequest);
    }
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
  const selfQuestion=siteHelp||/^(?:আমাকে |তুমি |আপনি )?(?:তোমার |আপনার )?নিজের (?:সম্পর্কে|ব্যাপারে) (?:একটু )?বল(?:ো|ুন|বে)?$/.test(q)||!owner&&!topic('skills')&&(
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
  const refer=detailRequest||/\b(?:compare it|compare with|compare these|tulona|duitar|etar|otar|difference between them)\b|এটার|ওটার|দুইটা|দুটো|দুটির|দুটিকে|দ্বিতীয়|প্রথম|দুটার|দুইটির|দুটোর|তার সাথে|এর সাথে|তুলনা|তফাৎ|পার্থক্য/.test(q)||/\b(what about|how about|here|it|its|that|them|those|these|former|latter|both|first|second|another|same|more|tadi|ini|itu)\b|এটা|এটি|সেটা|ওটা|এদের|এগুলো|ওগুলো|আগের|আরও|তার|^এর |इसका|इसके|इसकी|वह|दोनों/.test(q);
  const contextProject=pageFocus?.kind==='project'&&projects.find(x=>x.id===pageFocus.id);
  const knownProject=related?.kind==='project'&&projects.find(x=>x.id===related.id);
  const fromHistory=previous.map(h=>{
    const exact=named(norm(h.question),projects);
    return exact.length?exact:named(norm(h.answer),projects);
  }).find(a=>a.length)||[];
  const prior=knownProject?[...new Set([knownProject,...fromHistory])]:related&&related.kind!=='projects'?[]:fromHistory;
  const explicitList=related?.kind==='projects'&&/\b(?:first|second|third)\b|প্রথম|দ্বিতীয়|তৃতীয়|১ম|২য়|৩য়/.test(q);
  const offset=/\bthird\b|তৃতীয়|৩য়/.test(q)?2:/\bsecond\b|দ্বিতীয়|২য়/.test(q)?1:0;
  const referenced=explicitList?prior.slice(offset,offset+1):refer&&/\b(second|latter)\b|দ্বিতীয়|दूसर/.test(q)?prior.slice(1,2):prior;
  const carry=!pageFocus&&!newSubject&&!(owner&&topic('projects'))&&(explicitList||refer||continueTopic&&related.kind==='project');
  const selection=mentions.length?mentions:contextProject?[contextProject]:carry&&referenced.length?referenced:[];
  const match=matchDescription({site,skills,projects},q);
  const ranked=rank(projects,q,['stack','category','role','description','architecture','approach','outcome']);
  const picks=[...new Set([...selection,...match.results.map(([p])=>p),...ranked.map(x=>x.item)])];
  const featured=projects.filter(x=>x.featured);
  const ordered=[...new Set([...picks,...featured,...projects])];
  const focus=picks[0];
  const nav=banglish&&/\b(?:khulo|khulun|khule (?:din|dao)|niye jao)\b/.test(q)||/\b(open|navigate|take me|go to|jump to|launch|visit|bring up|buka)\b|খোলো|খুলো|খুলে দাও|দেখাও|खोल/.test(q);
  const pricingQuestion=selection.length===1&&focus.id==='pricepulse'&&/\b(?:prices?|shops?|stores?)\b|দাম|দোকান|মূল্য/.test(q)&&!(/\b(?:vs|versus|another project|compare with)\b|অন্য প্রজেক্ট/.test(q));
  const wantsCompare=!pricingQuestion&&(banglish&&/\b(?:tulona|parthokko|tulna|mil omil)\b/.test(q)||/\b(compare|comparing|comparison|vs|versus|differences?|contrast|bandingkan|perbezaan)\b|তুলনা|পার্থক্য|তফাৎ|तुलना|अंतर/.test(q));
  const wantsTechnical=/\b(architecture|architectural|design|technically|technical|algorithm|implementation|storage|store|database|security|privacy|testing|test|code|limitations?|trade offs?|roadmap|walkthrough|challenges?|how .{0,100}(work|build|implement|handle|made)|seni bina|terangkan)\b|kivabe|kibhabe|kaj kore|আর্কিটেকচার|কীভাবে|কিভাবে|কোড|নিরাপত্তা|কাজ করে|সীমাবদ্ধতা|টেস্টিং|কারিগরি|স্টোরেজ|পরীক্ষা|प्रणाली|कैसे|कोड/.test(q);
  const priorStudy=continueTopic&&related.kind==='study'&&studies.find(x=>x.id===related.id);
  const studying=banglish&&/\b(?:kothai pore|kothay poren|porashuna|poralekha)\b/.test(q)||/\b(?:academic credentials?|study kothay|pore kothay|kothay pore|porasona|where (?:does|did|is).{0,40}(?:study|studies|studying)|what (?:does|did|is).{0,40}(?:study|studying)|field of study|major|porashona)\b/.test(q);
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
  const explicitTab=/\b(?:benchmark|binary search|linear search)\b|বেঞ্চমার্ক|বাইনারি সার্চ|লিনিয়ার সার্চ/.test(q)?'benchmark':
    /\b(?:api playground|send request)\b|এপিআই প্লেগ্রাউন্ড/.test(q)?'api':
    /\b(?:mesh routing|send packet)\b|মেশ রাউটিং/.test(q)?'mesh':
    /\b(?:file transfer demo|transfer settings|transfer estimate)\b|ফাইল ট্রান্সফার ডেমো/.test(q)?'transfer':'';
  const contextual=pageFocus?.kind==='lab'?pageFocus.id:related?.kind==='lab'&&labReference(q)?related.id:'';
  const chosenTab=explicitTab||contextual;
  if(site.pixelLab!==false&&chosenTab&&!/3d|architecture|walkthrough|রিসার্চ|research/.test(q)&&
    (!mentions.length||!mentions.some(x=>x.id!=='portfolio')||/mesh routing|file transfer demo|মেশ রাউটিং|ফাইল ট্রান্সফার ডেমো/.test(q))){
    if(!enabled(23)||!enabled(7))return blocked();
    if(!labEnabled(c,chosenTab))return miss();
    const lab=source(labNames[chosenTab],'/#lab-'+chosenTab);
    const relatedTabs=Object.keys(labNames).filter(id=>id!==chosenTab&&labEnabled(c,id)).map(id=>t('Open ','খুলো ','Buka ','खोलें ')+labNames[id]);
    return data(lab.title,labExplain(chosenTab,t),[],relatedTabs,lab,'',true,{kind:'lab',id:chosenTab});
  }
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
  if(/\b(cv|resume|curriculum vitae)\b|résumé|জীবনবৃত্তান্ত|সিভি|রেজুমি|রেজ্যুমে|बायोडाटा|सीवी|रिज़्यूमे/.test(q)){
    if(!enabled(17)||!resume)return offOrMissing(17);
    const [mode,name,text]=/\b(ats|job|recruiter|hiring|applicant|application|kerja)\b|চাকরি|নিয়োগ|नौकरी/.test(q)?
      ['ats','ATS',t('A single-column résumé with plain headings for applications.','আবেদনের জন্য এক কলামের সিভি।','Résumé satu lajur untuk permohonan kerja.','आवेदन के लिए एक कॉलम का रिज़्यूमे।')]:
      /\b(academic|academia|professor|scholarship|university|research|phd|universiti|akademik)\b|গবেষণা|একাডেমিক|বিশ্ববিদ্যাল|शोध|शैक्षणिक/.test(q)?
      ['academic','Academic',t('This version starts with education, distinctions and research notes.','এখানে শিক্ষা, অর্জন ও গবেষণার নোট আগে আছে।','Versi ini mengutamakan pendidikan, anugerah dan penyelidikan.','इस संस्करण में पहले शिक्षा, उपलब्धियाँ व शोध हैं।')]:
      ['professional','Professional',t('This version covers skills, selected projects and education.','এখানে দক্ষতা, নির্বাচিত প্রজেক্ট ও শিক্ষার তথ্য আছে।','Versi ini merangkumi kemahiran, projek dan pendidikan.','इस संस्करण में कौशल, प्रोजेक्ट व शिक्षा हैं।')];
    const doc=source(name+' CV',resume+'?type='+mode);
    const choices=['Academic CV','ATS CV','Professional CV'].filter(x=>x!==doc.title);
    return instant(data(doc.title,text,[doc],choices,doc),!detailRequest);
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
      /\b(?:about|profile|profil|porichoy)\b|পরিচিতি|পরিচয়|প্রোফাইল|परिचय/.test(q)?about:
      /\b(?:home|homepage|main page|beranda)\b|হোম|মূল পে[ই]?জ|होम/.test(q)?source(t('Home','হোম','Utama','मुखपृष्ठ'),route('home')):exact?source(exact.label,route(exact.id)):null;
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
    const pair=mentions.length>=2?mentions:prior.length&&mentions.length===1&&
      (refer||/\b(?:compare with|vs|versus)\b/.test(q))?[...new Set([prior[0],...mentions,...ordered])]:
      !mentions.length&&prior.length>1&&refer?prior:ordered;
    const [a,b]=pair;
    if(!a||!b)return miss();
    const split=x=>line(x.stack).split(',').map(line).filter(Boolean);
    const common=split(a).filter(x=>split(b).includes(x));
    const brief=x=>prose?rows(x.title,explainFlow(x,t,true),x.stack&&join(t('Tools','প্রযুক্তি','Alat','तकनीक'),x.stack)):rows(join(x.title,x.category,x.version),x.stack,short(x.description),short(x.outcome));
    const body=[brief(a),brief(b),common.length&&join(t('Shared tools','সাধারণ প্রযুক্তি','Alat bersama','साझा तकनीक'),common.join(', '))].filter(Boolean).join('\n\n');
    return instant(data(t('Project comparison','প্রকল্পের তুলনা','Perbandingan projek','प्रोजेक्ट तुलना'),body,[asLink(a),asLink(b),source('Compare','/compare')],technicalFollow(a),null,rows(projectEvidence(a),projectEvidence(b))),prose&&!detailRequest&&[a,b].every(x=>flows.has(line(x.architecture)))&&!wantsTechnical);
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
    if(prose&&lang!=='en'){
      const body=rows(academicNotes(degrees,q,t),awardNotes(awards,t),notes.map(x=>join(x.title,x.year,/proposal/.test(norm(x.status))?localStudy(x,t):x.status)));
      return data(t('Education and research','শিক্ষা ও গবেষণা','Pendidikan dan penyelidikan','शिक्षा और शोध'),
        body,[degreeLink,research,...notes.map(studyLink)],more,null,rows(education(degrees),education(awards),notes.map(x=>rows(x.title,x.summary,x.method))));
    }
    return data(t('Education and research','শিক্ষা ও গবেষণা','Pendidikan dan penyelidikan','शिक्षा और शोध'),
      rows(education(degrees),education(awards),notes.map(x=>rows(join(x.title,x.status,x.year),x.summary,x.method))),
      [degreeLink,research,...notes.map(studyLink)],more);
  }
  const academicCount=['education','achievements','research','experience','skills','projects','articles'].filter(topic).length;
  const wantsDepth=detailRequest||/\b(everything|in depth|complete|in full|thorough|comprehensive|why|features?|functions?|purpose|which tools|what tools)\b|কেন|ফিচার|সবকিছু|বিস্তারিত|পুরোটা/.test(q);
  const cross=/\b(everything|all about|across|all records|all evidence|search the portfolio|find work|find all|related content|semua)\b|সবকিছু|সব তথ্য|सब कुछ/.test(q);
  const role=!topic('experience')&&/\b(job|position|candidate match|role match|role fit|job fit|job description|jd|hiring|recruiting|looking for|we need|our team|why hire|fit for|vacancy|jawatan|padankan)\b|জব |নিয়োগ|চাকরির|নেব কেন|पद |भर्ती/.test(q)||match.hits.length>0&&/\b(hire|developer|engineer|position)\b/.test(q)&&!/\b(projects?|recommend|suggest|examples?)\b/.test(q);
  const evidence=/\b(evidence|prove|proof|used|uses?|applied|where .{0,32}use|demonstrates?|examples? of|bukti)\b|প্রমাণ|ব্যবহার|प्रमाण/.test(q);
  const recommends=/\b(recommend\w*|suggest\w*|best projects?|most relevant|most interesting|portfolio picks|which projects?|cadangkan)\b|সাজেস্ট|সুপারিশ|রেকমেন্ড|কোন প্রকল্প|কোন প্রজেক্ট|सुझा/.test(q);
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
    if(prose&&lang!=='en'&&items.length&&!papers.length){
      const localized=items.map(s=>{
        const proposal=/proposal|planned|plan\b/.test(norm(s.status));
        const state=proposal?t('Study proposal','গবেষণার প্রস্তাব','Cadangan kajian','शोध प्रस्ताव'):s.status;
        return rows(join(s.title,state,s.year),proposal&&localStudy(s,t));
      });
      const notes=items.map(s=>rows(join(s.title,s.year,s.status),s.summary,s.method,excerpts(s.body,q).join(' ')));
      return instant(data(research.title,localized.join('\n\n'),[...items.map(studyLink),research],more,null,rows(notes),false,
        items.length===1?{kind:'study',id:items[0].id}:{kind:'research',id:''}),items.every(s=>/proposal/.test(norm(s.status))&&localStudy(s,t))&&
          /^(?:গবেষণা|রিসার্চ|গবেষণার বিষয় ক[িী]|তাঁর গবেষণাগুলো ক[িী] ক[িী]|शोध|penyelidikan|kajian|গবেষণার প্রস্তাব)$/.test(q));
    }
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
    if(prose&&!/\b(?:cgpa|gpa|grades?|marks?)\b|সিজিপিএ|জিপিএ/.test(q)){
      const showDegree=cvProfile||topic('education');
      const showAwards=topic('achievements')||cvProfile&&!/\b(?:where|kothay|kothai)\b|কোথায়/.test(q);
      const title=t('Academic profile','শিক্ষা ও অর্জন','Profil akademik','शैक्षिक परिचय');
      const facts=rows(showDegree&&academicNotes(degrees,q,t),showAwards&&awardNotes(awards,t),
        cvProfile&&enabled(14)&&detailRequest&&studies.slice(0,3).map(s=>join(s.title,s.status)));
      if(!facts)return miss();
      const kind=showDegree?'education':'achievements';
      const notes=rows(showDegree&&education(degrees),showAwards&&education(awards),cvProfile&&enabled(14)&&studies.map(s=>join(s.title,s.status)));
      return instant(data(title,facts,[showDegree&&degreeLink,showAwards&&honorsLink,cvProfile&&enabled(14)&&research],
        [enabled(17)&&t('Academic CV','একাডেমিক সিভি','CV akademik','शैक्षणिक सीवी'),...more],null,notes,false,{kind,id:''}),
        !detailRequest&&!interview&&!/\b(?:why|how did|how can|offer|recommend|explain|estimate|grade|rank|scholarship|fees?|tuition|requirements?|admission|pass|completed|when|graduate)\b|কেন|কীভাবে|কিভাবে|খরচ|র‍্যাঙ্ক|কবে|শেষ|ভর্তি|বৃত্তি/.test(q));
    }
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
      if(prose&&lang!=='en')return rows(join(x.title,found||x.category),explainFlow(x,t,evidence));
      return rows(join(x.title,found||x.category),short(evidence?x.approach||x.description:x.description,170));
    });
    const body=rows(text,
      match.skills.length&&join(t('Listed skills','তালিকাভুক্ত দক্ষতা','Kemahiran disenaraikan','सूचीबद्ध कौशल'),match.skills.join(', ')),
      match.other.length&&join(t('No published evidence found for','প্রকাশিত প্রমাণ পাইনি','Tiada bukti untuk','प्रकाशित प्रमाण नहीं मिला'),match.other.join(', ')));
    if(!body)return miss();
    return data(title,body,[...top.map(asLink),match.skills.length&&skillLink,workLink],
      top.length?technicalFollow(top[0]):more,null,prose&&lang!=='en'?rows(top.map(x=>projectEvidence(x,false))):'');
  }

  // Keep named, approved project details ahead of the generic overview.
  if(book&&enabled(6)&&site.pixelInstant!==false&&prose&&!wantsCompare&&!nav&&selection.length===1){
    const overview=(wantsDepth||wantsTechnical)&&!/\b(?:roadmap|test|security|privacy|stack|testing|limitations?)\b|ভবিষ্য|পরীক্ষা|সীমাবদ্ধতা|নিরাপত্তা|কী দিয়ে/.test(q);
    const answer=explanations.preparedAnswer?.(focus,q,lang,overview);
    if(answer){
      const summary=rows(answer,wantsDepth&&focus.stack&&join(t('Tools','প্রযুক্তি'),focus.stack));
      return instant(data(focus.title,summary,[asLink(focus)],technicalFollow(focus),null,projectEvidence(focus)));
    }
  }
  if((wantsTechnical||(wantsDepth||followUp||contextProject||evidence)&&selection.length&&enabled(6))&&focus&&(selection.length||match.results.length||ranked[0]?.weight>=5)){
    if(!enabled(6))return blocked();
    const key=/\b(security|secure|privacy)\b|নিরাপত্তা/.test(q)?'security':
      /\b(test|testing|verify)\b|পরীক্ষা|টেস্টিং/.test(q)?'testing':
      /\b(storage|store|database|persist)\b|স্টোরেজ/.test(q)?'storage':
      /\b(limitation\w*|trade offs?)\b|সীমাবদ্ধতা/.test(q)?'outcome':
      /\broadmap\b/.test(q)?'roadmap':'approach';
    // Distinguish a completed download from an active transfer. Don't add
    // architecture or technology lists to a direct question about ending a session.
    if(prose&&/(?:\b(?:close[sd]?|closing|leave[sd]?|stop|ends?|disconnect\w*|bondho|bondh)\b|বন্ধ|চলে গেলে|সংযোগ বিচ্ছিন্ন)/.test(q)&&
      /(?:\b(?:host|tab|session|sender)\b|হোস্ট|ট্যাব|সেশন|প্রেরক)/.test(q)&&
      /Closing the session stops new transfers/i.test(focus.security)&&
      /completed download stays with the receiver/i.test(focus.storage)&&
      /keeps the tab open until everyone has finished/i.test(focus.approach)){
      const result=t('Closing the host tab ends the session. No new transfers can start and an active download may be interrupted. Completed files stay with the receiver. Keep the tab open until everyone finishes.',
        'হোস্টের ট্যাব বন্ধ করলে সেশন শেষ হয়। নতুন করে ফাইল নেওয়া যায় না, আর চলমান ডাউনলোড থেমে যেতে পারে। আগেই ডাউনলোড শেষ হলে সেই ফাইল প্রাপকের ডিভাইসে থাকে। তাই সবার ডাউনলোড শেষ হওয়া পর্যন্ত ট্যাবটি খোলা রাখুন।',
        'Menutup tab penghantar menamatkan sesi. Pemindahan baharu tidak boleh bermula dan muat turun aktif mungkin terhenti. Fail lengkap kekal pada peranti penerima. Biarkan tab terbuka sehingga semua penerima selesai.',
        'होस्ट का टैब बंद करने पर सत्र समाप्त हो जाता है। नया ट्रांसफर शुरू नहीं हो सकता और चालू डाउनलोड रुक सकता है। जो फ़ाइलें पहले ही डाउनलोड हो गई हैं, वे प्राप्तकर्ता के पास रहती हैं। सभी डाउनलोड पूरे होने तक टैब खुला रखें।');
      return instant(data(focus.title,result,[asLink(focus)],technicalFollow(focus),null,rows(projectEvidence(focus),fact('File retention',focus.storage))),!detailRequest);
    }
    if(prose&&lang!=='en'&&focus.id!=='portfolio'){
      const notes=explainFlow(focus,t,true);
      const tech=focus.stack&&join(t('Tools','প্রযুক্তি','Alat','तकनीक'),focus.stack);
      const extra=wantsDepth&&rows(tech,focus.version&&join(t('Stage','পর্যায়','Tahap','चरण'),focus.version),focus.date&&join(t('Year','বছর','Tahun','वर्ष'),focus.date));
      const typed=topic('skills')||evidence||/কী দিয়ে|কিসে তৈরি|কী দিয়ে তৈরি|বানানো/.test(q);
      const facts=rows(projectEvidence(focus),key!=='approach'&&fact('Published detail',focus[key]));
      const body=rows(typed&&!wantsDepth&&tech,notes,wantsDepth?extra:!typed&&tech);
      return instant(data(focus.title,body,[asLink(focus)],technicalFollow(focus),null,facts),!!(typed&&tech&&!wantsDepth&&key==='approach'&&!followUp));
    }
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
    if(prose&&x.id!=='portfolio'){
      const intro=explainFlow(x,t,false);
      const body=rows(intro,x.stack&&join(t('Tools','প্রযুক্তি','Alat','तकनीक'),x.stack));
      return instant(data(x.title,body,[asLink(x)],technicalFollow(x),null,projectEvidence(x)),!wantsDepth&&flows.has(line(x.architecture))&&q.length<74&&!/\b(?:does|when|why|how|can|test|download|available|where|is it)\b|কেন|কবে|পারব|হবে|লাগবে|কেমন|কত/.test(q));
    }
    return data(x.title,rows(join(x.category,x.version),x.description,x.stack),[asLink(x)],technicalFollow(x),null,projectEvidence(x));
  }
  const training=p.internship==='Industrial training concludes on November 20, 2026.'
    ? t('Industrial training was completed on 20 November 2026.','২০ নভেম্বর ২০২৬ তারিখে ইন্ডাস্ট্রিয়াল ট্রেনিং সম্পন্ন হয়েছে।') : p.internship;
  if(about&&prose&&lang==='bn'&&/^Industrial training (?:was )?completed on [0-9]{1,2} [a-z]+ [0-9]{4}\.$/i.test(training)&&
    /\b(?:internship|industrial training)\b|ইন্টার্নশিপ|ইন্ডাস্ট্রিয়াল ট্রেনিং/.test(q)&&!/\b(?:available|seeking|hiring|opportunities)\b/.test(q)){
    const date=training.match(/\d{1,2} [a-z]+ \d{4}/i)[0];
    return instant(data('ইন্ডাস্ট্রিয়াল ট্রেনিং',date+' তারিখে তাঁর ইন্ডাস্ট্রিয়াল ট্রেনিং শেষ হয়েছে।',[source('Experience',edition('experience')),about],more,null,training),/কবে|কখন|শেষ|তারিখ/.test(q));
  }
  if(about&&training&&/\b(internship|industrial training)\b|ইন্টার্নশিপ|ইন্ডাস্ট্রিয়াল ট্রেনিং/.test(q)&&!/\b(available|seeking|hiring|opportunities)\b/.test(q))return data(t('Industrial training','ইন্ডাস্ট্রিয়াল ট্রেনিং','Latihan industri','औद्योगिक प्रशिक्षण'),training,[source('Experience',edition('experience')),about],more);
  if((topic('availability')||/রিমোট কাজ|রিমোটে/.test(q))&&hasWork&&prose&&lang!=='en'){
    const names=line(p.opportunities).split(/\s*[·,;]\s*/).filter(Boolean);
    const freelance=names.find(x=>/^freelance$/i.test(x));
    const remote=names.find(x=>/^remote$/i.test(x));
    const labels=new Map([
      ['freelance',t('freelance','ফ্রিল্যান্স','kerja bebas','फ्रीलांस')],
      ['full-time',t('full-time','ফুল-টাইম','sepenuh masa','फुल-टाइम')],
      ['part-time',t('part-time','পার্ট-টাইম','sambilan','पार्ट-टाइम')],
      ['remote',t('remote','রিমোট','jarak jauh','रिमोट')],
      ['collaboration',t('collaboration','যৌথ কাজ','kerjasama','सहयोग')],
      ['research collaboration',t('research collaboration','যৌথ গবেষণা','kerjasama penyelidikan','शोध सहयोग')]
    ]);
    const opportunities=names.map(x=>labels.get(x.toLowerCase())||x).join(', ');
    const askFreelance=/freelance|ফ্রিল্যান্স/.test(q);
    const askRemote=/remote|রিমোট/.test(q);
    const sentence=lang==='bn'&&askFreelance&&freelance?'তাঁর প্রোফাইলে ফ্রিল্যান্স কাজের প্রতি আগ্রহের কথা উল্লেখ আছে।':
      lang==='bn'&&askRemote&&remote?'তিনি রিমোট কাজের সুযোগ নিয়েও আগ্রহী।':
      opportunities&&t('',`তাঁর প্রোফাইলে কাজের সুযোগ হিসেবে উল্লেখ আছে — ${opportunities}।`,`Peluang yang disenaraikan — ${opportunities}.`,`प्रोफ़ाइल में बताए गए अवसर — ${opportunities}।`);
    const ask=t('','নির্দিষ্ট কোনো কাজের জন্য তিনি সময় দিতে পারবেন কি না জানতে যোগাযোগ পেজ থেকে সরাসরি কথা বলুন।','Sahkan ketersediaan melalui halaman hubungan.','उपलब्धता की पुष्टि संपर्क पृष्ठ पर करें।');
    return instant(data(t('Availability','কাজের সুযোগ','Ketersediaan','उपलब्धता'),rows(sentence,ask),[contact],more,contact,rows(p.availability,p.workLocations,p.opportunities)),!!sentence&&!detailRequest&&(!askFreelance||!!freelance)&&(!askRemote||!!remote));
  }
  if(topic('availability')&&hasWork)return data(t('Availability','কাজের সুযোগ','Ketersediaan','उपलब्धता'),rows(p.availability,p.workLocations,p.opportunities),[contact],more);
  if(topic('experience')&&!jobs.length){
    if(!about||!p.internship)return miss();
    if(prose&&lang!=='en'){
      const date=training.match(/^Industrial training (?:was )?completed on (\d{1,2} [a-z]+ \d{4})\.$/i)?.[1];
      const note=date&&t('',date+' তারিখে তাঁর ইন্ডাস্ট্রিয়াল ট্রেনিং শেষ হয়েছে।','Beliau selesai latihan industri pada '+date+'.','उन्होंने '+date+' को औद्योगिक प्रशिक्षण पूरा किया।');
      const samples=enabled(6)?ordered.slice(0,2):[];
      const intro=samples.length&&t('','প্রজেক্টে তাঁর কাজের উদাহরণ','Contoh projek beliau','उनके काम के उदाहरण');
      const workSummary=rows(note,intro,samples.map(x=>x.title+' — '+explainFlow(x,t,false)));
      if(workSummary)return data(t('Training and project work','প্রশিক্ষণ ও প্রজেক্ট','Latihan dan projek','प्रशिक्षण और प्रोजेक्ट'),workSummary,[source('Experience',edition('experience')),about,samples.length&&workLink],more,null,rows(training,samples.map(x=>join(x.title,x.role,x.description))),false,{kind:'experience',id:''});
    }
    return data(t('Training and project work','প্রশিক্ষণ ও প্রজেক্ট'),rows(training,ordered.slice(0,2).map(x=>join(x.title,x.role,x.description))),[source('Experience',edition('experience')),about,workLink],more,null,'',false,{kind:'experience',id:''});
  }
  if(topic('experience')&&jobs.length)return data(t('Experience','অভিজ্ঞতা','Pengalaman','अनुभव'),rows(education(jobs)),[source('Experience',edition('experience'))],more);
  if((topic('skills')||roleSkills)&&skillLink){
    const stack=[...new Set(projects.flatMap(x=>line(x.stack).split(',').map(line).filter(Boolean)))];
    const text=rows(short(stack.join(', '),250),skills.map(x=>join(x.title,x.items)));
    const examples=enabled(13)?ordered.slice(0,wantsDepth?5:3):[];
    const serviceRows=about?visible(c.services).map(x=>join(x.title,x.description)):[];
    if(prose&&text&&!wantsDepth){
      const title=t('Skills','দক্ষতা','Kemahiran','कौशल');
      const role=p.role&&join(t('Role','কাজের ধরন','Peranan','भूमिका'),p.role);
      const lead=t('The published projects use these tools.','প্রকাশিত প্রজেক্টগুলোতে এই প্রযুক্তিগুলো ব্যবহার করা হয়েছে।','Projek yang diterbitkan menggunakan alat berikut.','प्रकाशित प्रोजेक्ट में इन तकनीकों का इस्तेमाल हुआ है।');
      const skillSets=skills.map(x=>join(x.title,x.items));
      const body=rows(role,examples.length&&lead,examples.map(x=>join(x.title,x.stack)),skillSets.length&&t('Other listed skills','আরও যে দক্ষতাগুলো উল্লেখ আছে','Kemahiran lain','अन्य कौशल'),skillSets,!skillSets.length&&!examples.length&&text);
      return instant(data(title,body,[skillLink,...examples.map(asLink),workLink],more,null,rows(text,serviceRows),false,{kind:'skills',id:''}),!evidence&&!wantsTechnical&&q.length<100);
    }
    if(text||roleSkills&&serviceRows.length)return data(skillLink.title,
      rows(roleSkills&&p.role,roleSkills&&serviceRows,text,wantsDepth&&examples.map(x=>join(x.title,x.stack))),
      [skillLink,...examples.map(asLink),workLink],more,null,
      rows(serviceRows,examples.map(x=>rows(fact('Project',x.title),fact('Tools',x.stack),fact('Purpose',x.description)))),false,{kind:'skills',id:''});
  }
  if((topic('projects')||/\b(your work|work on|his work|show work)\b/.test(q))&&workLink&&projects.length){
    const top=ordered.slice(0,12);
    if(prose&&!wantsDepth){
      const count=projects.length;
      const intro=t(`There are ${count} published projects.`,`এখানে ${count}টি প্রজেক্ট প্রকাশিত হয়েছে।`,`Terdapat ${count} projek yang diterbitkan.`,`यहाँ ${count} प्रोजेक्ट प्रकाशित हैं।`);
      const text=rows(intro,top.map((x,i)=>`${i+1}. ${x.title}`));
      const context=rows(top.map(x=>join(x.title,x.version,x.stack,short(x.description,130))));
      return instant(data(workLink.title,text,[...top.slice(0,5).map(asLink),workLink],technicalFollow(top[0]),null,context,false,{kind:'projects',id:''}),
        /\b(?:how many|count|list|all projects|what projects|koyta|koita|berapa)\b|কত|কয়|সংখ্যা|কি কি|কী কী|তালিকা|কোন কোন|कितने|सूची/.test(q)||/^(projects?|প্রজেক্ট|প্রকল্প|projek|प्रोजेक्ट)$/.test(q));
    }
    return data(workLink.title,rows(join(projects.length,workLink.title),top.map(x=>join(x.title,x.category,wantsDepth&&short(x.description,145)))),[...top.slice(0,5).map(asLink),workLink],technicalFollow(top[0]),null,
      rows(top.map(x=>join(x.title,x.version,x.stack,short(x.description,130)))),false,{kind:'projects',id:''});
  }
  if(prose&&/\b(?:where (?:does|is) (?:he|rejvi) (?:based|live)|location|based|located|lokasi|tinggal|kothay thake|kothay thaken)\b|কোথায় থাক|থাকেন|অবস্থান|কোথায় কাজ করেন|কোথায় আছেন|कहाँ रहते/.test(q)&&p.location){
    const text=t(`The location listed on this portfolio is ${p.location}.`,`প্রোফাইলে তাঁর অবস্থান ${p.location} হিসেবে উল্লেখ আছে।`,`Lokasi dalam profil ialah ${p.location}.`,`प्रोफ़ाइल में उनका स्थान ${p.location} दिया गया है।`);
    return instant(data(t('Location','অবস্থান','Lokasi','स्थान'),text,[about],more));
  }
  if(prose&&lang==='bn'&&/ভাষা|languages? spoken|speak|spoken languages?/.test(q)&&p.languages){
    const body=line(p.languages).replace(/\b(?:Bengali|English|Hindi|Urdu|Native|Professional|Speaking|Listening|listening)\b/g,x=>({Bengali:'বাংলা',English:'ইংরেজি',Hindi:'হিন্দি',Urdu:'উর্দু',Native:'মাতৃভাষা',Professional:'পেশাগত',Speaking:'বলা',Listening:'শোনা',listening:'শোনা'})[x]).replace(/ (বাংলা|ইংরেজি|হিন্দি|উর্দু) · /g,'\n$1 · ').replaceAll(' & ',' ও ');
    return instant(data('ভাষা',body,[about],more));
  }
  if(/\b(languages? spoken|speak|human languages?|spoken languages?|bahasa)\b|ভাষা|भाषा/.test(q)&&p.languages)return data(t('Languages','ভাষা','Bahasa','भाषाएँ'),p.languages,[about],more);
  if(/\b(location|based|located|live|where is|lokasi|tinggal)\b|থাকেন|কোথায় থাকে|অবস্থান|ঠিকানা|कहाँ/.test(q)&&p.location)return data(t('Location','অবস্থান','Lokasi','स्थान'),p.location,[about],more);
  const serviceRequest=/\b(?:services?|offers?|what does (?:he|rejvi) do)\b|সেবা|সার্ভিস|কী কাজ করে|কি কাজ করে/.test(q);
  const current=/\b(?:working on|currently|current focus|right now|doing now|these days)\b|এখন|বর্তমানে|এই মুহূর্তে/.test(q);
  const interests=/\b(?:hobbies|interests?|passions?)\b|আগ্রহ|শখ/.test(q);
  const profileQuery=owner&&(/\b(?:siapa(?:kah)?|tentang|kenalkan|perkenalkan|ceritakan|latar belakang|porichoy|somporke|shomporkey|somporkey|ke uni|k uni|ki koren)\b|कौन|के बारे|परिचय|কেডা|কে তিনি|কে উনি/.test(q)||/\b(?:who|about|identity|bio|profile|introduce|name|background|somprokke|shomporke|ke|bolo|bolen|janao|tell|look at|introducing|tell me more)\b|ব্যাপারে|পরিচ|সম্পর্কে|সম্বন্ধে|জানতে|বলো|বলুন|প্রোফাইল|(?:^| )নাম(?: |$)|কে$|সবকিছু/.test(q)||wantsDepth||current);
  if(continueTopic&&related.kind==='profile'||profileQuery||interests||serviceRequest||current||/^(?:about|your profile|about you|about him|who is he|profile|what do you do|rejvi|প্রোফাইল|পরিচিতি|(?:সামিউর রহমান )?র[েি]জভ[িী]|tentang rejvi|siapa|कौन|नमस्ते)$/.test(q)||q===norm(p.name)){
    const extra=about?rows(visible(c.services).map(x=>join(x.title,x.description))):'';
    const hobbies=about?rows(visible(c.interests).map(x=>join(x.title,x.description))):'';
    const history=enabled(15)?rows(education(degrees),education(awards)):'';
    const examples=ordered.slice(0,3).map(x=>join(x.title,x.category));
    if(prose&&!interests&&!serviceRequest&&!current){
      const name=ownerText(p.name,lang);
      const degree=enabled(15)&&degrees.find(x=>x.institution&&x.title&&/^(?:ongoing|present|in progress|current|চলমান)$|[-–—]\s*present$/i.test(line(x.period)));
      const school=degree?.institution,course=degree?.title;
      const place=short(p.location,120);
      const role=short(p.role,150);
      const job=/^full[- ]stack developer (?:&|and) ai automation builder$/i.test(role)?
        t('full-stack development and AI automation','ফুল-স্ট্যাক ডেভেলপমেন্ট ও এআই অটোমেশন','pembangunan aplikasi dan automasi AI','फुल-स्टैक डेवलपमेंट और एआई ऑटोमेशन'):role;
      const roleLine=role&&t(`${name}’s listed role is ${role}${place?' ('+place+')':''}.`,
        `${name} ${place?place+' থেকে ':''}${job} নিয়ে কাজ করেন।`,
        `${name} bekerja dalam bidang ${job}${place?' di '+place:''}.`,
        `${name} ${place?place+' में ':''}${job} पर काम करते हैं।`);
      const studyLine=degree&&t(`${role?'The developer':name} is studying ${course} at ${school}.`,
        `${role?'তিনি':name} ${school}-এ ${course} পড়ছেন।`,
        `${role?'Beliau':name} sedang mengikuti program ${course} di ${school}.`,
        `${role?'वे':name} ${school} में ${course} की पढ़ाई कर रहे हैं।`);
      const chosen=enabled(6)?[...new Set([...featured,...projects])].slice(0,wantsDepth?4:2):[];
      const names=chosen.map(x=>x.title).join(', ');
      const few=names&&t(`Published projects include ${names}.`,`তাঁর প্রকাশিত কাজের মধ্যে রয়েছে ${names}।`,`Antara projek beliau ialah ${names}.`,`उनके प्रोजेक्ट में ${names} शामिल हैं।`);
      const details=wantsDepth&&rows(enabled(15)&&awardNotes(awards,t),enabled(13)&&skills.slice(0,2).map(x=>join(x.title,x.items)));
      const answer=rows([roleLine,studyLine].filter(Boolean).join(' '),few,details);
      const info=rows(p.role,p.intro,about&&p.about,about&&p.now,extra,hobbies,history,enabled(6)&&examples);
      if(answer)return instant(data(p.name,answer,[about,chosen.length&&workLink,degree&&degreeLink],more,null,info,false,{kind:'profile',id:''}),!wantsDepth&&
        /^(?:(?:who(?: is| s)?|about|tell me about|introduce|siapa|siapakah|tentang|ceritakan tentang|কে|পরিচয়|প্রোফাইল|কে এই) )?(?:samiur (?:rahaman |rahman )?rejvi|samiur|rejvi|the owner|the developer|he|him|উনি|তিনি|র[েি]জভ[িী]র?|সামিউর(?: রহমান রিজভী)?|रिजवी|रेजवी|রিজভী)(?: (?:কে|কে তিনি|के बारे में बताओ|कौन (?:है|हैं)|ke|ke uni|k|সম্পর্কে বলো|সম্পর্কে বলুন|ব্যাপারে বলো|somprokke bolo|er somporke bolo|কে বলো))?$|^(?:profile|প্রোফাইল|পরিচিতি|about)$/u.test(q));
    }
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
  return {...miss(),instant:false,unmatched:true};
}
