// Run against a local backend + simulator; default port is 5000. Never targets production.
const assert = require('node:assert/strict');
const base = 'http://127.0.0.1:5000/api';
async function request(path, opts = {}) { return fetch(base + path, opts); }
(async () => {
  assert.equal((await request('/devices')).status,401);
  const login = await request('/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'admin',password:'admin123'})});
  assert.equal(login.status,200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const headers = {cookie, 'content-type':'application/json'};
  let d = await (await request('/devices/dev_8842',{headers})).json();
  assert.equal(d.secret_key,undefined); assert.equal(d.status,'online');
  assert.equal((await request('/devices/dev_8842/thresholds',{method:'PUT',headers,body:JSON.stringify({over_current_a:-1})})).status,400);
  const ws = new (require('../backend/node_modules/ws'))('ws://127.0.0.1:5000/ws',{headers:{cookie}});
  await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject)});
  function ackFor(cmd) { return new Promise((resolve,reject)=>{ const timer=setTimeout(()=>reject(new Error('ACK timeout')),5000); const listener = bytes=>{ const msg=JSON.parse(bytes); if(msg.type==='CMD_ACK' && msg.data.cmd===cmd){clearTimeout(timer);ws.off('message',listener);resolve(msg.data);} }; ws.on('message',listener); }); }
  const ack1=ackFor('relay.set');
  assert.equal((await request('/devices/dev_8842/relay',{method:'POST',headers,body:JSON.stringify({state:'off'})})).status,202);
  assert.equal((await ack1).status,'OK');
  d=await (await request('/devices/dev_8842',{headers})).json(); assert.equal(d.relay_state,'off');
  const ack2=ackFor('thresholds.set');
  assert.equal((await request('/devices/dev_8842/thresholds',{method:'PUT',headers,body:JSON.stringify({under_voltage_v:4.5,over_voltage_v:5.5,over_current_a:1.5,over_power_w:18,trip_delay_ms:200})})).status,202);
  assert.equal((await ack2).status,'OK');
  d=await (await request('/devices/dev_8842',{headers})).json(); assert.equal(d.thresholds.over_current_a,1.5);
  assert.equal((await request('/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'demo',password:'demo123'})})).status,401);
  const excel=await request('/devices/dev_8842/export-excel',{headers}); assert.equal(excel.status,200);
  assert.ok((await excel.arrayBuffer()).byteLength>1000);
  assert.equal((await request('/devices/dev_8842/relay',{method:'POST',headers:{...headers,origin:'https://unrelated.invalid'},body:'{"state":"on"}'})).status,403);
  await request('/auth/logout',{method:'POST',headers});
  assert.equal((await request('/devices',{headers})).status,401);
  ws.close(); console.log('PASS: auth, no HMAC leak, relay ACK, config ACK, viewer read-only, Excel, origin, logout');
})().catch(e=>{console.error(e);process.exit(1)});
