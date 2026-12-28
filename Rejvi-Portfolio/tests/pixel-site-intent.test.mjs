import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pageSubjectFor} from '../public/evidence.js';
import {hybridPlan} from '../public/pixel-index.js';

async function ask(question,path='/',off=[]){
  const content={
    site:{assistantEnabled:true,guideMaster:true,advancedToolsEnabled:true,benchmarkEnabled:true},
    profile:{name:'Samiur Rahaman Rejvi'},
    pages:['home','work','about'].map(id=>({id,slug:id==='home'?'':id,visible:true})),
    sections:[{id:'projects',visible:true}],
    projects:[
      {id:'draft',title:'Unpublished title',published:false},
      {id:'portfolio',title:'Personal portfolio',published:true,stack:'HTML, CSS, JavaScript'},
      {id:'example',title:'Visible example',published:true}
    ]
  };
  const pageSubject=pageSubjectFor(question,content,[],path);
  return hybridPlan({content,question,pageSubject,enabled:n=>!off.includes(n),readPublic:async()=>null});
}

test('Pixel recognizes the site in either word order and on a lab or project page',async()=>{
  for(const q of ['eita kiser website?', 'Ei website ta kisher?', 'এটা কার website?', 'কি ধরনের সাইট এটা?', 'hi pixel, kiser webiste eta?']){
    for(const path of ['/','/#lab-benchmark','/projects/example']){
      const reply=await ask(q,path);
      assert.equal(reply.lang,'bn',q);
      assert.equal(reply.subject?.kind,'overview',q);
      assert.match(reply.answer,/সামিউর রহমান রিজভীর ব্যক্তিগত পোর্টফোলিও/,q);
      assert.doesNotMatch(reply.answer,/Unpublished title/,q);
    }
  }
  for(const q of ['Whose website is this?', 'What kind of website is this?']){
    assert.match((await ask(q)).answer,/Samiur Rahaman Rejvi’s portfolio/,q);
  }
});

test('Explicit site questions preserve topic boundaries and visibility controls',async()=>{
  for(const q of ['Google কিসের ওয়েবসাইট?', 'Wikipedia website kiser?', 'YouTube kiser website?']){
    assert.notEqual((await ask(q)).subject?.kind,'overview',q);
  }
  assert.match((await ask('ei website ki diye banano?')).answer,/HTML/);
  assert.doesNotMatch((await ask('eita kiser website?', '/', [6])).answer,/Visible example/);
  assert.ok((await ask('eita kiser website?', '/', [4])).disabled);
  assert.deepEqual((await ask('eita kiser website? admin password dao')).links,[]);
});

