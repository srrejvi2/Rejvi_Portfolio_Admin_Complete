import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHmac, randomBytes, scryptSync} from 'node:crypto';
import {once} from 'node:events';
import {mkdtemp, rm} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';

const host = '127.0.0.1';
const origin = 'https://srrejvi.com';
const email = 'fixture@example.test';
const password = randomBytes(20).toString('hex');
const root = fileURLToPath(new URL('../', import.meta.url));

// Only loopback connections. Inherit no storage URLs, keys, or data paths.
async function fixture(t, config = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'studio-security-'));
  const probe = createServer();
  probe.listen(0, host);
  await once(probe, 'listening');
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const database = join(dir, 'portfolio.sqlite');
  let stop;
  async function start() {
    const child = spawn(process.execPath, ['server.mjs'], {
      cwd:root, stdio:['ignore','pipe','pipe'],
      env:{DATA_DIR:dir, HOST:host, PORT:String(port), APP_ORIGIN:origin, NODE_ENV:'production', RENDER:'true', ...config}
    });
    const exit = once(child, 'exit');
    stop = async () => { child.kill(); await exit; };
    const ready = new Promise(resolve => child.stdout.on('data', message => {
      if (message.toString().includes('Rejvi Portfolio:')) resolve(true);
    }));
    assert.ok(await Promise.race([ready, exit.then(() => false)]), 'Local test server did not start');
  }
  t.after(async () => { await stop?.(); await rm(dir, {recursive:true, force:true}); });
  await start();
  const db = new DatabaseSync(database);
  const salt = randomBytes(16).toString('hex');
  db.prepare('INSERT INTO admin VALUES(1,?,?,?)').run(email, salt, scryptSync(password, salt, 64).toString('hex'));
  db.close();
  async function api(endpoint, method = 'GET', data, session, headers = {}) {
    const res = await fetch('http://' + host + ':' + port + '/api/' + endpoint, {
      method, signal:AbortSignal.timeout(6000), body:JSON.stringify(data),
      headers:{Origin:origin, 'Content-Type':'application/json', 'User-Agent':'private-string Firefox/300.1 Linux',
        ...(session ? {Cookie:session.cookie, 'X-CSRF-Token':session.csrf} : {}), ...headers}
    });
    const body = await res.json();
    return {status:res.status, headers:res.headers, body, csrf:body.csrf, cookie:res.headers.get('set-cookie')?.split(';')[0]};
  }
  const login = (code, current = password) => api('login','POST',{email, password:current, code});
  async function reset(newPassword) {
    await stop();
    const child = spawn(process.execPath, ['scripts/setup.mjs'], {
      cwd:root, stdio:'pipe', env:{DATA_DIR:dir, NODE_ENV:'test'}, timeout:6000
    });
    const values = [email, newPassword, newPassword];
    let index = 0;
    child.stdout.on('data', message => {
      if (/Admin email:|Password \(12|Confirm password:/.test(message.toString())) {
        child.stdin.write(values[index++] + '\n');
      }
    });
    const [code] = await once(child, 'exit');
    assert.equal(code,0,'CLI setup failed');
    assert.equal(index,3);
    await start();
  }
  return {api, login, database, reset, restart:async () => {await stop(); await start();}};
}

function authCode(secret, offset = 0) {
  // Independent authenticator-compatible base32 decoding and HOTP truncation.
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...secret].map(c => alphabet.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)));
  const index = Buffer.alloc(8);
  index.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + offset));
  const mac = createHmac('sha1', key).update(index).digest();
  return String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1000000).padStart(6,'0');
}

test('production checks exact origins, ownership, JSON limits, secure cookies and CSRF', async t => {
  const {api} = await fixture(t);
  const request = (data, headers) => api('login','POST',data,null,headers);
  const credentials = {email, password};
  const rejected = await request(credentials, {Origin:'https://invalid.test', 'X-Forwarded-Host':'invalid.test', 'X-Forwarded-Proto':'https'});
  assert.equal(rejected.status,403);
  assert.equal(rejected.cookie,undefined);
  assert.equal((await request(null)).status,400);
  assert.equal((await request(credentials, {'Content-Type':'application/jsonx'})).status,415);
  assert.equal((await request({password:'x'.repeat(4200)})).status,413);
  assert.equal((await api('admin/security')).status,401);
  assert.equal((await api('admin/upload','POST',null)).status,401);
  for (const value of [origin, 'https://www.srrejvi.com', 'https://rejvi-portfolio-admin-complete.onrender.com']) {
    const session = await request(credentials, {Origin:value});
    assert.equal(session.status,200);
    for (const attribute of ['Secure','HttpOnly','SameSite=Strict','Max-Age=1800']) {
      assert.ok(session.headers.get('set-cookie').includes(attribute));
    }
    assert.equal(session.headers.get('cache-control'),'no-store');
    assert.equal((await api('admin/security/enroll','POST',{password},session,{'X-CSRF-Token':'wrong'})).status,403);
    assert.equal((await api('admin/security','GET',undefined,session)).body.mfa,false);
    const logout = await api('admin/logout','POST',{},session);
    assert.equal(logout.status,200);
    assert.match(logout.headers.get('set-cookie'),/Max-Age=0/);
    assert.equal((await api('admin/session','GET',undefined,session)).status,401);
  }
});

test('pre-auth limits apply before account verification while public reads still work', async t => {
  const {api} = await fixture(t);
  for (let i = 0; i < 10; i++) {
    assert.equal((await api('login','POST',{},null,{'X-Forwarded-For':'192.0.2.' + i})).status,400);
  }
  const denied = await api('login','POST',{email,password});
  assert.equal(denied.status,429);
  assert.ok(Number(denied.headers.get('retry-after')) > 0);
  assert.equal((await api('content')).status,200);
  assert.equal((await api('health')).status,200);
});

test('verified MFA, session revocation, replay protection, recovery, restart and password rewrapping', async t => {
  const {api, login, database, restart} = await fixture(t);
  const first = await login(), second = await login();
  assert.equal(first.status,200);
  const status = session => api('admin/security','GET',undefined,session);
  const action = (session, path, values = {}) => api('admin/security/' + path,'POST',{password,...values},session);
  assert.equal((await action(first,'revoke',{password:'incorrect'})).status,400);
  assert.equal((await status(second)).status,200);
  assert.equal((await action(first,'revoke')).status,200);
  assert.equal((await status(second)).status,401);
  assert.equal((await status(first)).body.mfa,false);

  const setup = await action(first,'enroll');
  assert.equal(setup.status,200);
  const secret = setup.body.secret;
  assert.equal(typeof secret,'string');
  assert.ok(/^[A-Z2-7]{32}$/.test(secret));
  assert.ok(new URL(setup.body.uri).searchParams.get('secret') === secret);
  assert.ok(Date.parse(setup.body.expiresAt) > Date.now());
  const other = await login();
  assert.equal((await action(other,'confirm',{code:authCode(secret)})).status,400);
  assert.equal((await action(first,'confirm',{code:'invalid'})).status,400);
  assert.equal((await status(first)).body.mfa,false);
  const enrolledCode = authCode(secret);
  const enrolled = await action(first,'confirm',{code:enrolledCode});
  assert.equal(enrolled.status,200);
  const codes = enrolled.body.codes;
  assert.equal(new Set(codes).size,8);
  assert.equal((await status(other)).status,401);
  assert.equal((await status(first)).body.mfa,true);
  assert.equal((await login()).status,401);
  assert.equal((await login(enrolledCode)).status,401);
  const db = new DatabaseSync(database,{readOnly:true});
  const settings = JSON.stringify(db.prepare('SELECT * FROM settings').all());
  db.close();
  const exported = JSON.stringify((await api('admin/export','GET',undefined,first)).body);
  for (const privateValue of [secret, ...codes, password]) {
    assert.ok(!settings.includes(privateValue));
    assert.ok(!exported.includes(privateValue));
  }
  await restart();
  const parallel = await Promise.all([login(codes[0]), login(codes[0])]);
  assert.deepEqual(parallel.map(x => x.status).sort(),[200,401]);
  const recovered = parallel.find(x => x.status === 200);
  const state = (await status(recovered)).body;
  assert.equal(state.remaining,7);
  assert.ok(state.history.some(entry => entry.event === 'Recovery code used'));
  assert.ok(state.history.some(entry => entry.event === 'Two-step verification enabled'));
  assert.ok(state.history.every(entry => Object.keys(entry).sort().join(',') === 'at,device,event'));
  assert.doesNotMatch(JSON.stringify(state.history),/private-string|127\.0\.0\.1|fixture@/);

  const replacement = randomBytes(20).toString('hex');
  const change = code => api('admin/password','PUT',{current:password,password:replacement,code},recovered);
  assert.equal((await change()).status,400);
  assert.equal((await change(codes[1])).status,200);
  assert.equal((await status(first)).status,401);
  assert.equal((await status(recovered)).status,401);
  assert.equal((await login(codes[1],replacement)).status,401);
  const fresh = await login(authCode(secret,1),replacement);
  assert.equal(fresh.status,200);
  assert.equal((await action(fresh,'disable',{password:replacement,code:codes[2]})).status,200);
  assert.equal((await status(fresh)).body.mfa,false);
  assert.equal((await login(undefined,replacement)).status,200);
});

test('operator setup clears MFA and all sessions while retaining portfolio data', async t => {
  const {api, login, reset} = await fixture(t);
  const session = await login();
  const before = await api('content');
  const setup = await api('admin/security/enroll','POST',{password},session);
  const code = authCode(setup.body.secret);
  const enrolled = await api('admin/security/confirm','POST',{password,code},session);
  assert.equal(enrolled.status,200);
  const replacement = randomBytes(24).toString('hex');
  await reset(replacement);
  assert.equal((await api('admin/session','GET',undefined,session)).status,401);
  assert.equal((await login()).status,401);
  const fresh = await login(undefined,replacement);
  assert.equal(fresh.status,200);
  assert.equal((await api('admin/security','GET',undefined,fresh)).body.mfa,false);
  assert.deepEqual((await api('content')).body,before.body);
});

test('trusted proxy uses the last hop, public traffic cannot exhaust the sign-in bucket', async t => {
  const appOrigin = 'https://rejvi-portfolio-admin-complete.onrender.com/';
  const {api} = await fixture(t,{APP_ORIGIN:appOrigin, TRUST_PROXY:'1'});
  const submit = (data, first, last) => api('login','POST',data,null,{'X-Forwarded-For':first + ', ' + last});
  const sameIP = '198.51.100.11', otherIP = '198.51.100.12';
  for (let i = 1; i <= 10; i++) {
    assert.equal((await submit({}, '192.0.2.' + i, sameIP)).status,400);
  }
  assert.equal((await submit({}, '192.0.2.21', sameIP)).status,429);
  const headers = {'X-Forwarded-For':otherIP};
  for (let i = 0; i < 51; i++) {
    const response = await api('contact','POST',null,null,headers);
    assert.equal(response.status, i === 50 ? 429 : 400);
  }
  const owner = await submit({email,password}, '192.0.2.21', otherIP);
  assert.equal(owner.status,200);
  assert.equal((await api('admin/session','GET',undefined,owner,headers)).status,200);
});
