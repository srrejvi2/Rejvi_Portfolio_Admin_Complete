import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {upgrade} from '../defaults.mjs';
import {validate} from '../validate.mjs';
import {forReaders, available} from '../public/catalog.js';
import {metadata,sitemap} from '../publication.mjs';

const fixture=()=>JSON.parse(readFileSync(new URL('../seed.json',import.meta.url)));
test('add project catalogue only to the original empty list and retain owner changes',()=>{
 const input=fixture();
 const stored=structuredClone(input);
 assert.deepEqual(upgrade(input).projects.map(x=>x.id),input.projects.map(x=>x.id));
 assert.deepEqual(input,stored);
 input.projects=[];
 const c=validate(upgrade(input));
 assert.equal(c.projects.length,11);
 assert.equal(c.projects.filter(x=>x.demo).length,6);
 assert.equal(c.manuscripts.length,2);
 c.projects.length=0;
 assert.equal(upgrade(validate(c)).projects.length,0);
});
test('only publish visible work, manuscripts, software and pages with safe URLs',()=>{
 const c=upgrade(fixture());
 for(const key of ['software','assistant','roadmap','manuscripts','projects'])c[key].push({id:'draft',title:'secret draft',published:false});
 c.software.push({id:'public',title:'Public app',url:'https://example.org',published:true});
 c.pages.find(x=>x.id==='work').visible=false;
 const pub=forReaders(validate(c));
 assert.equal(pub.projects.length,0);
 assert.equal(available(pub,'compare'),false);
 assert.equal(pub.software.length,1);
 assert.ok(!JSON.stringify(pub).includes('secret draft'));
 const xml=sitemap(pub,{prepare:()=>({all:()=>[{slug:'hello'}]})},'https://example.org');
 assert.match(xml,/articles\/hello/);assert.doesNotMatch(xml,/\/work|\/compare|\/admin/);
 c.profile.meetingUrl='javascript:bad';
 assert.throws(()=>validate(c),/HTTPS/);
});
test('metadata remains inert and preview pages are excluded',()=>{
 const c=upgrade(fixture());
 const meta=metadata(c,'/','</script><img src=x>','" onclick="test','https://example.org',false,false);
 assert.ok(!meta.split('<script')[0].includes('<img'));
 assert.ok(!meta.split('<script')[0].includes('" onclick='));
 const schema=JSON.parse(meta.split('ld+json">')[1].split('</script>')[0]);
 assert.equal(schema.name,'</script><img src=x>');
 assert.equal(schema.description,'" onclick="test');
 assert.match(meta,/application\/ld\+json/);
 assert.match(metadata(c,'/','','','https://example.org',false,true),/noindex/);
});
