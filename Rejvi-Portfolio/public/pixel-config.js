// Shared by Studio and the public guide. Older records opt into the new
// features without changing a single saved switch or requiring a migration.
export const pixelControls=[
 ['pixelSync','Knowledge sync','Refresh published information as readers ask questions.'],
 ['pixelSearch','Published sources','Find relevant passages outside the standard questions.'],
 ['pixelConcepts','Related meanings','Match equivalent phrases across languages.'],
 ['pixelInstant','Instant answers','Prioritize direct answers for common questions.'],
 ['pixelTour','Website overview','Explain what this site is for and where to start.'],
 ['pixelLab','Lab guide','Explain enabled tools using their published capabilities.'],
 ['pixelHistory','Follow-up context','Use the current conversation in this tab.'],
 ['pixelPage','Current page','Recognize the open project, article or lab tool.'],
 ['pixelDetect','Language detection','Identify the language of typed questions.'],
 ['pixelBanglish','Banglish','Recognize Bengali written with English letters.'],
 ['pixelTypos','Spelling assistance','Match common misspellings and informal questions.'],
 ['pixelMixed','Mixed languages','Handle project names and questions written in different scripts.'],
 ['pixelReply','Reply language','Use the selected or detected language.'],
 ['pixelProse','Conversational answers','Use short explanations in the visitor’s language.'],
 ['pixelSpeech','Speech tools','Allow voice input and supported device voices.'],
 ['pixelImages','Image notes','Use approved descriptions linked to published images.'],
 ['pixelOCR','Text recognition','Read images in Studio for review before publishing.'],
 ['pixelPDF','Document notes','Use reviewed text from CVs and PDFs.'],
 ['pixelScreens','Screen and diagram context','Connect visual questions to approved project notes.'],
 ['pixelCert','Certificate notes','Use reviewed award and certificate details.'],
 ['pixelCache','Answer cache','Reuse verified Studio drafts while their public sources are current.'],
 ['pixelFallback','Local fallback','Use published information when extra sources are unavailable.'],
 ['pixelBudget','Request management','Limit requests when the Studio drafting service is busy.'],
 ['pixelVerify','Evidence checks','Check generated drafts against their public sources. Privacy checks always apply.']
];
export const pixelFlags={...Object.fromEntries(pixelControls.map(([k])=>[k,true])),pixelSkills:true};
const nonempty=x=>typeof x==='string'&&x.trim().length;
const mediaFile=x=>nonempty(x)&&/^(?:\/(?:documents|uploads|brand|article-media)\/[a-z0-9_.-]+|https:\/\/[a-z0-9.-]+\/storage\/v1\/object\/public\/[\w%-]+\/[a-f0-9]{16,80})\.(?:pdf|png|jpg|webp)$/i.test(x);
const bundled=['education','experience','achievements','software','skills','research','roadmap'];
export function noteSources(c,articles=[]){
 const sites=c.site||{},p=c.profile||{},list=[],paths=new Set();
 const add=(source,title,assets=[])=>{
   if(paths.has(source)||!/^\/(?:[\w-]+|(?:articles|projects)\/[\w-]+)?$/.test(source)||/^\/(?:admin|api|uploads|documents)(?:\/|$)/i.test(source))return;
   paths.add(source);
   list.push({source,title:title||source,assets:[...new Set(assets.filter(mediaFile))]});
 };
 const pages=(c.pages||[]).filter(x=>x.visible===true),has=id=>pages.some(x=>x.id===id);
 for(const x of pages){
  const assets=x.id==='resume'?[p.resume,p.academicCV,p.atsCV]:['home','about'].includes(x.id)?[p.photo]:[];
  add('/'+x.slug,x.label||x.title,assets);
 }
 for(const id of bundled){
  if(sites[id+'Enabled']===false||c.pages?.some(p=>p.slug===id))continue;
  const assets=id==='research'?(c.manuscripts||[]).filter(x=>x.published===true).map(x=>x.pdf)
    :id==='achievements'?(c.certifications||[]).map(x=>x.image):[];
  add('/'+id,id[0].toUpperCase()+id.slice(1),assets);
 }
 if(has('work'))for(const x of c.projects||[])if(x.published===true&&x.visible!==false)
   add('/projects/'+x.id,x.title,[x.image,...(x.gallery||'').split(/\r?\n/).map(s=>s.trim())]);
 if(has('articles'))for(const a of articles)if((!a.status||a.status==='published')&&a.published!==false)add('/articles/'+a.slug,a.title,[a.cover]);
 return list;
}
export function visibleNotes(c,articles=[]){
 const s=c.site||{};
 if(!c.pixelNotes?.length||s.maintenance||s.guideMaster===false||s.assistantEnabled===false||s.guide04===false||s.guide25===false||s.pixelSearch===false)return [];
 const sources=new Map(noteSources(c,articles).map(x=>[x.source,x.assets]));
 const kinds={image:'pixelImages',document:'pixelPDF',certificate:'pixelCert',skill:'pixelSkills'};
 return c.pixelNotes.filter(n=>{
  if(n?.published!==true||!Object.hasOwn(kinds,n.kind)||s[kinds[n.kind]]===false||!nonempty(n.title)||!nonempty(n.text))return false;
  const assets=sources.get(n.source);
  if(!assets||n.asset&&!assets.includes(n.asset))return false;
  const match=c.pages?.find(p=>'/'+p.slug===n.source);
  const key=match?.id||n.source.split('/')[1];
  const switchNo=({projects:'06',work:'06',articles:'24',education:'15',achievements:'15',research:'14',skills:'13',resume:'17'})[key];
  return (!switchNo||s['guide'+switchNo]!==false);
 });
}

