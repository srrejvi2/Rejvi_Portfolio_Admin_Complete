// Build only from published fields. Neither raw question text nor free-form
// conversation history is part of the model request.
import {available} from './public/catalog.js';

const normalize=value=>String(value??'').normalize('NFKC').toLowerCase()
  .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g,'');
const words=value=>normalize(value).match(/[\p{L}\p{M}\p{N}+#]+/gu)||[];
const ignore=new Set(words('the and all also for not how has been can any ask wanted there here may but into you him its them was some about above below more what why explain tell will have were should does provide which where when Rejvi Samiur Rahaman today describe project projects portfolio work please details detailed help only your this these that their them doing would could other জানাও রেজভী রেজভির কি কী সম্পর্কে বিস্তারিত বিষয় অনেক প্রজেক্ট প্রজেক্টের আছে তার আমি আমার তুমি আমাকে কাজ করে একটু এটা এটি এবং বলো portfolio ta korte kibhabe ache eita koro bolo'));
const compact=value=>[...new Set(words(value).filter(w=>w.length>2&&!ignore.has(w)))];
const rows=value=>Array.isArray(value)?value.filter(x=>x&&x.visible!==false&&x.enabled!==false&&x.private!==true&&x.published!==false&&!['private','draft','hidden','scheduled'].includes(x.status)):[];
const tasks=[
 [/\b(?:differences?|versus|compare|comparison|vs|tulona|better|instead)\b|তুলনা|পার্থক্য|পার্থক‍্য|কোনটা|কোনটি/, 'Compare the relevant items on the same criteria. Explain one practical difference and who each is for.'],
 [/\b(?:problems?|solve[ds]?|challenge|purpose|useful|benefits?|why|keno|use case|impact)\b|কেন|উপকার|উদ্দেশ্য|সমস্যা|প্রয়োজন|ফলাফল/, 'Lead with the specific problem or purpose. Explain the benefit and distinguish expected outcomes from observed results.'],
 [/\b(?:how|process|flow|steps?|architecture|behind|implement\w*|relay|journey|kivabe|kibhabe|vabe|works?)\b|কীভাবে|কিভাবে|কী ভাবে|ধাপে|পদ্ধতি|কাজ করে|কাজটা/, 'Walk through what happens in order, from the initial action to the outcome, including any conditions.'],
 [/\b(?:technology|technologies|tools?|frameworks?|stack|languages?|built with|libraries|used|using)\b|টেকনোলজি|প্রযুক্তি|স্ট্যাক|ব্যবহার|টুলস|ফ্রেমওয়ার্ক|টেক স্ট্যাক/, 'Connect the named public technologies to their roles. Do not infer tools that were not listed.'],
 [/\b(?:limitations?|fails?|tradeoffs?|drawbacks?|constraints?|weakness|cons|if|disconnect|offline|without)\b|অসুবিধা|সম্ভব|বন্ধ হলে|ছাড়া|সীমাবদ্ধ|লিমিটেশন|না থাকলে|কী হবে|কাজ না করলে/, 'Address the scenario or limitation first. Explain what is known, what depends on conditions and what remains untested.'],
 [/\b(?:test\w*|verified|validation|performance|proof|benchmark|measure\w*)\b|পরীক্ষা|যাচাই|প্রমাণ|টেস্ট|বেন্চমার্ক|বেঞ্চমার্ক|পারফরম্যান্স/, 'Focus on testing. Start with specific proposed checks and what to observe. Use the publication’s testing notes. Distinguish suggested tests from verified results. Do not give a general project overview.'],
 [/\b(?:storage|stored|cache|remember|saves?|persist\w*)\b|ক্যাশ|সংরক্ষণ|মেমোরি|স্টোরেজ|সেভ করে|জমা রাখে/, 'Describe only the published project’s user-facing storage behaviour and limits.'],
 [/\b(?:role|contribution|responsib\w*|built|author|experience|leadership)\b|অবদান|ভূমিকা|দায়িত্ব|অভিজ্ঞতা/, 'Focus on the owner’s specific contribution without inventing employment, dates, team size or seniority.'],
 [/\b(?:recommend\w*|hire|candidate|employer|internship|why choose|position|fit|strengths?)\b|সেরা|কেন নেব|নিয়োগ|যোগ্যতা|দক্ষতা/, 'Support suitability or strengths with examples from published work. Do not make a hiring or admission decision.'],
 [/\b(?:education|research|study|studies|university|academic|method|papers?|degree|qualification\w*)\b|পড়াশোনা|পড়াশোনা|শিক্ষা|গবেষণা|অর্জন|ডিগ্রি|পেপার|সার্টিফিকেট/, 'Explain exact academic records or research methods, preserving publication status and dates.'],
 [/\b(?:roadmap|future|next|plans?|progress|current|today|latest)\b|ভবিষ্য|পরবর্তী|বর্তমান|এখন|পরিকল্পনা|রোডম্যাপ|আপডেট/, 'Separate what is available now from proposed next steps.'],
 [/\b(?:examples?|scenario|real world|analogy|give me a use)\b|উদাহরণ|বাস্তবে|এক্সাম্পল/, 'Illustrate with a brief hypothetical example clearly marked as an example and based entirely on the provided facts.'],
 [/\b(?:simple|beginner|plain|easily|easy|layman)\b|সহজ|সোজা/, 'Use everyday language and briefly explain technical terms.']
];
export function focusFor(question,context,style){
 const q=normalize(question);
 const detail=/\b(?:in depth|deep dive|details?|detailed|thorough\w*|elaborate|more|explain fully|step by step|bistarito|bistarit|bujhiye|technical|aro)\b|বিস্তারিত|বিস্তারি|আরও|আরো|সবকিছু|খুলে বল|বুঝি[য়য]ে|ধাপে ধাপে|গভীর/.test(q);
 const brief=/\b(?:brief\w*|short|one line|quick|summary|summarize|tldr)\b|অল্প|সংক্ষেপ|এক লাইনে|ছোট করে/.test(q);
 const depth=brief||style==='concise'?'Answer in one or two focused sentences.':
   detail?'Use up to four short paragraphs or a few numbered steps. Explain how, why and relevant limitations in depth where evidence allows.':
   'Give a direct, conversational answer. For complex questions use 2 or 3 short paragraphs with concrete facts. Avoid padding.';
 // A specific intent such as “how do you test it?” takes precedence over
 // the generic “how does it work?” pattern, including on a short follow-up.
 const found=tasks.filter(([re])=>re.test(q));
 const specific=found.some(x=>[tasks[5],tasks[6],tasks[10]].includes(x));
 const goals=found.filter(x=>!specific||x!==tasks[2]).map(([,instruction])=>instruction);
 const priority=found.includes(tasks[5])?'Proposed checks':found.includes(tasks[10])?'Future plans':
    found.includes(tasks[6])?'Storage':found.includes(tasks[4])?'Outcome and limitations':
    found.includes(tasks[3])?'Tools':found.includes(tasks[7])?'Author role':'';
 // Terms come from the evidence, not the request. Never join visitor tokens into an instruction.
 const keywords=new Set(compact(q));
 const matched=compact(context).filter(k=>keywords.has(k)).slice(0,10);
 return {depth,style:style==='technical'?'Use precise engineering terms.':'Keep it natural and easy to read.',
  goals:goals.slice(0,4),terms:matched,priority};
}
export function searchPublished({content:c,question,articles,enabled,lang,restricted}){
 if(!enabled(4)||!enabled(25))return null;
 const q=normalize(question),items=[];
 if(!/\b(?:samiur|rejvi|portfolio|internships?|studies|projects?|articles?|research|papers?|skills?|website|lab|work|developer|role|student|services?|expertise|roadmap|technolog\w*|experiences?|career|freelanc\w*|university|software|apps?|websites?)\b|ওয়েব|ওয়েব|ল্যাব|কাজ|পোর্টফোলিও|প্রজেক্ট|সামিউর|রেজভ|রিসার্চ|গবেষণা|লেখা|দক্ষতা|পড়াশোনা|প্রকল্প|শিক্ষা|আর্টিকেল/.test(q))return null;
 const wanted=new Set(compact(q));
 const add=(title,fields,link,subject,boost=0)=>{
  if(!title||!link||restricted(title)||title.length>220)return;
  const pieces=fields.filter(x=>typeof x==='string'&&x.trim()&&!restricted(x)).map(x=>x.slice(0,520));
  if(!pieces.length)return;
  const main=compact(title),all=compact(pieces.join(' '));
  const hits=main.filter(k=>wanted.has(k)),matches=all.filter(k=>wanted.has(k));
  const weight=boost+hits.length*4+matches.length;
  if(boost||hits.some(h=>h.length>4)||weight>=3&&new Set([...hits,...matches]).size>=2)items.push({weight,title,context:[title,...pieces].join('\n'),link,subject});
 };
 const page=id=>c.pages.find(p=>p.id===id&&p.visible),link=id=>page(id)?'/'+page(id).slug:'';
 const section=id=>c.sections?.some(x=>x.visible&&x.id===id);
 if(link('about')){
  for(const f of rows(c.faqs))add(f.title,[f.description],link('about'),{kind:'profile',id:''});
  for(const f of rows(c.interests))add(f.title,[f.description],link('about'),{kind:'profile',id:''});
 }
 if(page('home')&&section('services'))for(const f of rows(c.services))add(f.title,[f.description],'/');
 if(link('work')&&enabled(6))for(const p of rows(c.projects))if(p.published===true&&/^[\w-]+$/.test(p.id))
  add(p.title,[p.description,p.stack,p.role,p.approach,p.outcome],'/projects/'+p.id,{kind:'project',id:p.id});
 if(available(c,'research')&&enabled(14))for(const x of rows(c.manuscripts))if(x.published===true&&/^[\w-]+$/.test(x.id))
  add(x.title,[x.summary,x.method,x.status],'/research#study-'+x.id,{kind:'study',id:x.id});
 if(link('articles')&&enabled(24))for(const a of rows(articles))if(/^[\w-]+$/.test(a.slug))
  add(a.title,[a.excerpt],'/articles/'+a.slug,{kind:'article',id:a.slug});
 if(available(c,'roadmap'))for(const r of rows(c.roadmap))if(r.published===true)
  add(r.title,[r.stage,r.period,r.description],'/roadmap',null,/roadmap|পরিকল্পনা/.test(q)?3:0);
 if(available(c,'skills')&&enabled(13))for(const x of rows(c.skills))add(x.title,[x.items],'/skills',{kind:'skills',id:''});
 const list=items.sort((a,b)=>b.weight-a.weight).slice(0,3);
 if(!list.length)return null;
 const top=list[0],matches=list.filter(x=>x.weight>=top.weight*.65);
 return {lang,title:top.title,subject:top.subject,context:matches.map(x=>x.context).join('\n\n'),
  links:enabled(10)?matches.map(x=>({title:x.title,url:x.link})):[]};
}

// The planner supplies both a fallback answer and labelled source facts.
// Prefer the labelled copy when both contain the same case-study text.
export function orderFacts(evidence,priority){
 const [title,...lines]=evidence.split('\n').map(x=>x.trim()).filter(Boolean);
 const label=line=>line.includes(' — ')&&line.indexOf(' — ')<65;
 const facts=new Set(lines.filter(label).map(x=>x.slice(x.indexOf(' — ')+3)));
 const unique=[...new Set(lines)].filter(x=>x!==title&&!facts.has(x));
 const first=priority?unique.filter(x=>x.startsWith(priority)&&label(x)):[];
 return [title,...first,...unique.filter(x=>!first.includes(x))].join('\n');
}
