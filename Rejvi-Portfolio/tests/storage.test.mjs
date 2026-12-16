import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes, scryptSync} from 'node:crypto';
import {once} from 'node:events';
import {mkdtemp, rm} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {text, buffer} from 'node:stream/consumers';
import {fileURLToPath} from 'node:url';

const host = '127.0.0.1';
const root = fileURLToPath(new URL('../', import.meta.url));
const password = randomBytes(18).toString('hex');
const email = 'test-owner@example.test';
const salt = randomBytes(24).toString('hex');
const objectPath = '/storage/v1/object/rejvi-state/portfolio-state.json';

function fixture() {
  const content = JSON.stringify({
    profile: {name: 'Original', headline: 'Testing', contactVersion: 'contact-v1', email},
    site: {brandingVersion: 'sr-brand-v2'}, projects: [], education: [], skills: []
  });
  return {
    version: 4, content,
    admin: {id: 1, email, salt, hash: scryptSync(password, salt, 64).toString('hex')},
    settings: {'bundled-articles-v1': 'done', 'reaction-secret': 'local-fixture'},
    sessions: [], limits: [], articles: [], comments: [], reactions: [],
    content_history: [{id: 8, json: content, created: '2025-01-01T00:00:00.000Z'}],
    messages: [{id: 11, message: 'Keep this message', status: 'read'}],
    subscribers: [{id: 7, email: 'reader@example.test', status: 'active'}],
    visitors: [{visitor: 'fixture', visits: 4}],
    media: [{name: '1234.pdf', url: '/uploads/1234.pdf', size: 300}],
    extraField: {preserve: true}
  };
}

async function listen(server) {
  server.listen(0, host);
  await once(server, 'listening');
  return server.address().port;
}

// Exercise the installed Supabase SDK over HTTP, and verify the stored JSON.
async function storage(t) {
  const store = {state: fixture(), backups: new Map(), reads: 0, writes: [], failures: [], denyRead: false};
  const server = createServer(async (req, res) => {
    const path = req.url.split('?')[0];
    const reply = (code, data) => {
      res.writeHead(code, {'Content-Type': 'application/json'});
      res.end(JSON.stringify(data));
    };
    if (req.method !== 'GET') store.writes.push([req.method, path]);
    if (req.method === 'GET' && path.startsWith('/storage/v1/bucket/')) {
      const name = path.split('/').at(-1);
      return reply(200, {id: name, name, public: name === 'rejvi-media'});
    }
    if (path.startsWith('/storage/v1/object/rejvi-state/backups/')) {
      if (req.method === 'GET') {
        if (!store.backups.has(path)) return reply(404, {message:'No backup'});
        return reply(200, store.backups.get(path));
      }
      const raw = await text(req);
      if (store.backups.has(path)) return reply(409, {message:'Already exists'});
      if (store.denyBackup || req.headers['x-upsert'] !== 'false') return reply(403, {message:'Denied'});
      store.backups.set(path, JSON.parse(raw));
      return reply(200, {Id: 'backup', Key: path});
    }
    if (path !== objectPath) return reply(404, {message: 'Unexpected path'});
    if (req.method === 'GET') {
      store.reads++;
      if (store.missing) return reply(404, {statusCode:'404',code:'NoSuchKey',message:'Object not found'});
      if (store.denyRead) return reply(403, {statusCode: '403', message: 'Access to object denied'});
      return reply(200, store.state);
    }
    if (!['POST', 'PUT'].includes(req.method)) return reply(405, {message: 'Unexpected method'});
    const bytes = await buffer(req);
    if(store.hold) await store.hold();
    const failure = store.failures.shift();
    if (failure) {
      return reply(failure, {statusCode: String(failure), message: failure === 500 ? 'connect ECONNREFUSED' : 'Forbidden'});
    }
    const type = req.headers['content-type'];
    const payload = new Response(bytes, {headers: {'content-type': type}});
    if (type.startsWith('multipart/form-data')) {
      const form = await payload.formData();
      const file = [...form.values()].find(value => value instanceof Blob);
      store.state = JSON.parse(await file.text());
    } else {
      store.state = await payload.json();
    }
    if (store.loseAck) { store.loseAck=false; store.failures=[500,500]; return reply(500, {message:'Lost confirmation'}); }
    reply(200, {Id: 'test', Key: 'rejvi-state/portfolio-state.json'});
  });
  store.url = 'http://' + host + ':' + await listen(server);
  t.after(() => { server.close(); server.closeAllConnections(); });
  return store;
}

async function launch(t, store, expectFailure = false) {
  const dir = await mkdtemp(join(tmpdir(), 'portfolio-storage-'));
  const probe = createServer();
  const port = await listen(probe);
  await new Promise(resolve => probe.close(resolve));
  const origin = 'http://' + host + ':' + port;
  const appOrigin=store.production?'https://portfolio.test':origin;
  // Never inherit a developer's actual credentials, storage URL or data directory.
  const child = spawn(process.execPath, ['server.mjs'], {
    cwd: root, stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      HOST: host, PORT: String(port), APP_ORIGIN: appOrigin, DATA_DIR: dir, NODE_ENV:store.production?'production':'test',
      SUPABASE_URL: store.url, SUPABASE_SECRET_KEY: 'sb_secret_local_test_only'
    }
  });
  const exited = once(child, 'exit');
  const stderr = text(child.stderr);
  const stop = async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await exited;
    await rm(dir, {recursive: true, force: true});
  };
  t.after(stop);
  const ready = new Promise(resolve => {
    child.stdout.on('data', chunk => {
      if (chunk.toString().includes('Rejvi Portfolio:')) resolve(true);
    });
  });
  const started = await Promise.race([ready, exited.then(() => false)]);
  if (expectFailure) {
    assert.equal(started, false, 'Unsafe storage must stop startup');
    assert.ok(child.exitCode > 0, 'Startup should report a failure');
    return;
  }
  if (!started) assert.fail('App failed to start: ' + await stderr);
  let cookie = '', csrf = '';
  async function api(path, method = 'GET', body) {
    const response = await fetch(origin + '/api/' + path, {
      method, headers: {Origin: appOrigin, 'Content-Type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf},
      body: JSON.stringify(body), signal: AbortSignal.timeout(10000)
    });
    const result = await response.json();
    if (path === 'login' && response.ok) {
      cookie = response.headers.get('set-cookie').split(';')[0];
      csrf = result.csrf;
    }
    return {status: response.status, result, cookie:response.headers.get('set-cookie')};
  }
  const login = () => api('login', 'POST', {email, password});
  return {api, login, stop};
}

test('remote login retries a transient failure, failed edits roll back, later edits survive restart', {timeout: 30000}, async t => {
  const store = await storage(t);
  const original = structuredClone(store.state);
  const app = await launch(t, store);
  store.failures.push(500);
  const before = store.writes.length;
  assert.equal((await app.login()).status, 200);
  assert.ok(store.writes.length >= before + 2, 'The failed upload must be retried');
  assert.equal(store.state.sessions.length, 1);
  const content = (await app.api('admin/content')).result;
  assert.equal(content.profile.name, 'Original');
  content.profile.name = 'Rejected';
  store.failures = Array(10).fill(403);
  const rejected = await app.api('admin/content', 'PUT', content);
  assert.equal(rejected.status, 503, JSON.stringify(rejected.result));
  assert.equal(store.state.content, original.content);
  assert.deepEqual(store.state.content_history, original.content_history);
  assert.equal((await app.api('content')).result.profile.name, 'Original');
  store.failures = [];
  assert.equal((await app.api('admin/content')).result.profile.name, 'Original');
  content.profile.name = 'Saved';
  assert.equal((await app.api('admin/content', 'PUT', content)).status, 200);
  await app.stop();
  const restarted = await launch(t, store);
  assert.equal((await restarted.api('content')).result.profile.name, 'Saved');
  assert.equal((await restarted.login()).status, 200);
  assert.deepEqual((await restarted.api('admin/messages')).result, original.messages);
  assert.equal(store.state.content_history.length, original.content_history.length + 1);
  const previous = original.content_history[0];
  assert.deepEqual(store.state.content_history.find(row => row.id === previous.id), previous);
  for (const key of ['admin', 'settings', 'messages', 'subscribers', 'visitors', 'media', 'extraField']) {
    assert.deepEqual(store.state[key], original[key], key);
  }
});

for (const scenario of ['403 mentioning object', 'invalid messages array', '404 missing object']) {
  test('no migration or overwrite on ' + scenario, {timeout: 15000}, async t => {
    const store = await storage(t);
    if (scenario.startsWith('403')) store.denyRead = true;
    else if (scenario.startsWith('404')) store.missing=true;
    else store.state.messages = {invalid: true};
    await launch(t, store, true);
    assert.ok(store.reads > 0, 'The actual remote state must have been requested');
    assert.deepEqual(store.writes, [], 'Startup must not modify storage on a bad read');
  });
}

test('production backs up once, verifies bytes and keeps the original after restart', async t=>{
 const store=await storage(t);
 store.production=true;
 const original=structuredClone(store.state);
 const app=await launch(t,store);
 assert.deepEqual([...store.backups.values()],[original]);
 assert.deepEqual(store.state,original);
 const login=await app.login();
 assert.equal(login.status,200);
 assert.match(login.cookie,/; Secure/);
 assert.ok(store.state.preRepairBackup);
 const count=store.writes.length;
 const dashboard=await Promise.all(['content','analytics','comments','articles','messages'].map(p=>app.api('admin/'+p)));
 assert.ok(dashboard.every(r=>r.status===200));
 assert.equal(store.writes.length,count);
 await app.stop();
 await launch(t,store);
 assert.deepEqual([...store.backups.values()],[original]);
 assert.equal(store.writes.length,count);
});

test('never replace existing content if the initial backup is denied',async t=>{
 const store=await storage(t);
 store.production=true;
 store.denyBackup=true;
 const original=structuredClone(store.state),app=await launch(t,store);
 const failed=await app.login();
 assert.equal(failed.status,503);
 assert.equal(failed.cookie,null);
 assert.deepEqual(store.state,original);
 assert.equal((await app.api('content')).status,200);
 store.denyBackup=false;
 assert.equal((await app.login()).status,200);
 assert.deepEqual([...store.backups.values()],[original]);
});

test('a failed login write sets no cookie, then a new attempt succeeds without restart',async t=>{
 const store=await storage(t),app=await launch(t,store);
 store.failures=[500,500,500];
 const denied=await app.login();
 assert.equal(denied.status,503);
 assert.equal(denied.cookie,null);
 assert.equal(store.state.sessions.length,0);
 assert.equal((await app.api('health')).status,200);
 assert.equal((await app.api('admin/session')).status,401);
 assert.equal((await app.login()).status,200);
 assert.equal((await app.api('admin/session')).status,200);
 assert.equal(store.state.sessions.length,1);
 assert.equal((await app.api('admin/logout','POST',{})).status,200);
 assert.equal((await app.api('admin/session')).status,401);
});

test('readers never see staged changes and parallel writes cannot overwrite each other',async t=>{
 const store=await storage(t),app=await launch(t,store);
 await app.login();
 const data=(await app.api('admin/content')).result;
 const started=Promise.withResolvers(),release=Promise.withResolvers();
 store.hold=async()=>{started.resolve();await release.promise;};
 const first=app.api('admin/content','PUT',{...data,profile:{...data.profile,name:'First'}});
 await started.promise;
 const second=app.api('admin/content','PUT',{...data,profile:{...data.profile,name:'Second'}});
 try{assert.equal((await app.api('content')).result.profile.name,'Original');}
 finally{release.resolve();}
 assert.equal((await first).status,200);
 assert.equal((await second).status,409);
 assert.equal((await app.api('content')).result.profile.name,'First');
 assert.equal(store.state.content_history.length,2);
});

test('a lost upload confirmation is reconciled without duplicating a message', async t=>{
 const store=await storage(t),app=await launch(t,store);
 store.loseAck=true;
 const response=await app.api('contact','POST',{name:'Visitor',email,message:'Store this once only.'});
 assert.equal(response.status,201);
 assert.equal(store.state.messages.length,2);
 assert.equal((await app.login()).status,200);
 assert.equal(store.state.messages.length,2);
});

test('do not overwrite remote changes made between startup and first write',async t=>{
 const store=await storage(t),app=await launch(t,store);
 store.state.messages.push({id:12,message:'Late arrival'});
 assert.equal((await app.login()).status,503);
 assert.equal(store.writes.length,0);
 assert.equal(store.state.messages[1].message,'Late arrival');
 assert.equal((await app.login()).status,200);
 assert.equal(store.state.messages[1].message,'Late arrival');
});

test('failed media index update never issues a delete to storage',async t=>{
 const store=await storage(t),app=await launch(t,store);
 await app.login();
 store.failures.push(403);
 const response=await app.api('admin/media/1234.pdf','DELETE',{force:false});
 assert.equal(response.status,503);
 assert.ok(!store.writes.some(([method])=>method==='DELETE'));
 assert.equal(store.state.media[0].name,'1234.pdf');
});
