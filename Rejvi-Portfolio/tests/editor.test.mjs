import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { upgrade } from '../defaults.mjs';
import { validate } from '../validate.mjs';

test('edited profile, branding, contact and FAQ entries survive repeated saves',()=>{
 const d=upgrade(JSON.parse(readFileSync(new URL('../seed.json',import.meta.url))));
 delete d.profile.contactVersion;
 Object.assign(d.profile,{email:'updated@example.org',phone:'',resume:'/uploads/aa22.pdf',github:'https://example.org/new'});
 d.site.socials=[{label:'WhatsApp',url:'https://example.org/changed'}];
 d.site.logo='/uploads/baa3.png';
 d.pages.find(p=>p.id==='contact').subtitle='Custom intro';
 d.faqs[0].title='Edited FAQ';
 d.faqs.splice(1,1);
 let result=d;
 for(let i=0;i<3;i++)result=upgrade(validate(upgrade(result)));
 for(const k of ['email','phone','resume','github'])assert.equal(result.profile[k],d.profile[k]);
 assert.equal(result.site.logo,d.site.logo);
 assert.deepEqual(result.site.socials,d.site.socials);
 assert.equal(result.pages.find(p=>p.id==='contact').subtitle,'Custom intro');
 assert.deepEqual(result.faqs,d.faqs);
 result.faqs=[];result.site.socials=[];
 const after=upgrade(validate(result));
 assert.deepEqual(after.faqs,[]);
 assert.deepEqual(after.site.socials,[]);
});
