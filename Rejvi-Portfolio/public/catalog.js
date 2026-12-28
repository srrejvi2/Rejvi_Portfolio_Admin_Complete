// One publication policy for the public API, navigation, sitemap and private preview.
import {visibleNotes} from './pixel-config.js';
export const editions = {
  education:'Education',experience:'Experience',achievements:'Awards & credentials',
  research:'Research',software:'Software',roadmap:'Roadmap',skills:'Skills',
  github:'GitHub activity',compare:'Compare projects'
};
export function available(c,key){
  if(!Object.hasOwn(editions,key))return false;
  if(c.pages.some(x=>x.slug===key))return false;
  if(key==='compare'&&!c.pages.some(x=>x.id==='work'&&x.visible))return false;
  return c.site[(key==='compare'?'comparison':key)+'Enabled']!==false;
}
export function forReaders(c,articles=[]){
  c.pages=c.pages.filter(x=>x.visible);
  for(const group of ['projects','manuscripts','software','assistant','roadmap'])
    c[group]=(c[group]||[]).filter(x=>x.published===true);
  if(!c.pages.some(p=>p.id==='work'))c.projects=[];
  if(!c.site.researchEnabled)c.manuscripts=c.research=[];
  if(!c.site.softwareEnabled)c.software=[];
  if(!c.site.assistantEnabled)c.assistant=[];
  // Optional notes remain editable in Studio, including when a tool is paused.
  for(const p of c.projects){
    if(!c.site.advancedToolsEnabled||!c.site.evolutionEnabled)delete p.evolution;
    if(!c.site.advancedToolsEnabled||!c.site.decisionsEnabled)delete p.decisions;
  }
  c.events=c.events.filter(x=>x.enabled);
  c.awards=c.awards.filter(x=>!(x.title==='New award'&&!x.detail&&!x.url&&!x.period&&!x.institution));
  if(c.pixelNotes)c.pixelNotes=visibleNotes(c,articles);
  return readingCopy(c);
}

// Refine the original template wording on the reader copy only. The owner can
// replace each label in Studio; custom text and the stored record take priority.
function readingCopy(c){
  const replace=(record,field,original,value)=>{
    if(record?.[field]===original)record[field]=value;
  };
  const p=c.profile, labels=c.copy;
  replace(p,'headline','Thoughtful code.\nReal-world possibilities.','Computer Science student');
  const intro='I’m Rejvi, a Computer Science student in Kuala Lumpur. I build full-stack web applications and AI workflows that turn complex ideas into useful experiences.';
  if(c.projects.some(x=>x.id==='bluetooth-mesh')&&c.projects.some(x=>x.id==='share-and-drop')){
    replace(p,'intro',intro,'I built Share & Drop to send files with a QR code. With Bluetooth Mesh, I explored how phones can relay messages without internet access.');
  }else replace(p,'intro',intro,'I build web applications and experiment with connected devices and AI workflows.');
  replace(p,'internship','Industrial training concludes on November 20, 2026.','Industrial training completed on 20 November 2026.');
  replace(labels,'workHeading','A few things I’ve built.','Projects in practice');
  replace(labels,'aboutHeading','An engineer’s mindset.\nA learner’s curiosity.','What I like to build');
  replace(labels,'servicesHeading','Ideas, brought to life.','Development and automation');
  replace(labels,'skillsHeading','The right tools. A thoughtful approach.','Tools I use');
  replace(labels,'articlesHeading','Learning out loud.','Recent writing');
  replace(labels,'ctaHeading','Good things start with a conversation.','Get in touch');
  replace(labels,'ctaText','Tell me what you have in mind.','I welcome project questions, internship opportunities and research collaborations.');
  replace(c.site,'footer','Made with curiosity. Built with care.','');
  for(const pg of c.pages){
    if(pg.id==='work'){
      replace(pg,'title','From a first idea to a working product.','Project archive');
      replace(pg,'subtitle','A selection of full-stack projects and intelligent workflows.','Explore the code, design decisions and trade-offs behind each project.');
    }
    if(pg.id==='about'){
      replace(pg,'title','Curiosity is my starting point.','About me');
      replace(pg,'subtitle','The person, the principles, and the journey behind the code.','');
    }
    if(pg.id==='articles')replace(pg,'title','Notes from a curious mind.','Field notes');
    if(pg.slug==='email-updates')replace(pg,'body',`Feedrabbit is a third-party service with a free Basic plan. Select "Subscribe with Feedrabbit" below, then choose "Sign Up to Subscribe" and follow Feedrabbit's signup steps.

Already on the Join list? Sign up separately on Feedrabbit to receive these updates.`,'Use the free Basic plan and confirm your subscription on Feedrabbit. If you previously joined my announcement list, you’ll still need to subscribe here for new articles.');
  }
  return c;
}

// These are the two spellings used by the owner, not an automatic transliteration.
// Match names in prose only. Leave links, account names and file names intact.
export const ownerEnglish='Samiur Rahaman Rejvi';
export const ownerBengali='সামিউর রহমান রিজভী';
const ownerWords=/(?<![\p{L}\p{M}\p{N}_@./-])(?:(Samiur\s+Rahaman\s+Rejvi|সাম[িী](?:উ|য়ু|য়ু)র\s+রা?হা?মান\s+র[েি]জভ[িী])|(?:Rejvi|র[েি]জভ[িী]))([’']s|(?:র|কে|দের)?[ওই]?)(?![\p{L}\p{M}\p{N}_@/-]|\.[\p{L}\p{N}])/giu;
export function ownerText(text,lang){
  if(lang!=='bn'||typeof text!=='string')return text;
  return text.replace(ownerWords,(_,full,suffix)=>
    (full?ownerBengali:'রিজভী')+(/[’']s/i.test(suffix)?'র':suffix||''));
}

// These labels also work when a translation request is offline or delayed.
export function ownerLabel(text,lang){
  if(lang!=='bn')return;
  const value=text.trim();
  if(value===ownerEnglish||value==='Rejvi'||/^©\s*\d{4}\s+Samiur Rahaman Rejvi$/.test(value))
    return ownerText(text,lang);
  if(value==='Who is '+ownerEnglish+'?')return text.replace(value,ownerBengali+' কে?');
  if(value==='Thanks for your patience — '+ownerEnglish)
    return text.replace(value,'ধৈর্য ধরার জন্য ধন্যবাদ — '+ownerBengali);
}
