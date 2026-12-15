'use strict';
if(!require('node:worker_threads').isMainThread)return;
// CI preload only: the private backend is synthetic and all external fetches fail.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
assert.equal(process.env.AIS_PRE_ARRIVAL_PREFLIGHT_FIXTURE,'1');assert(process.argv.includes('127.0.0.1'));
const fixture=JSON.parse(fs.readFileSync(path.join(process.env.RUNNER_TEMP,'pre-arrival-fixture.json')));
const secret='a'.repeat(64),origin='https://pre-arrival.fixture.invalid';
process.env.PRE_ARRIVAL_BRIDGE_SECRET=secret;process.env.PRE_ARRIVAL_MAGMO_ORIGIN=origin;
const original=globalThis.fetch,counts={unlock:0,load:0,pdf:0,invalidCapabilities:0};
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});
const record=()=>fs.writeFileSync(path.join(process.env.RUNNER_TEMP,'pre-arrival-fixture-report.json'),JSON.stringify({localOnly:true,externalFetchesBlocked:true,persistence:'none',counts}));
globalThis.fetch=async function(input,options={}) {
  const url=new URL(typeof input==='string'||input instanceof URL?input:input.url);
  if(url.origin!==origin){assert.equal(url.hostname,'127.0.0.1','External fetch forbidden in exact-build preflight');return original(input,options);}
  assert.equal(url.pathname,'/api/trailers/pre-arrival-intake');assert.equal(options.method,'POST');
  const headers=new Headers(options.headers),timestamp=headers.get('x-ais-time');
  assert(/^\d{13}$/.test(timestamp)&&Math.abs(Date.now()-Number(timestamp))<90000);
  const expected=crypto.createHmac('sha256',secret).update('ais-pre-arrival-v1\n'+timestamp+'\n'+options.body).digest('base64url');
  assert.equal(headers.get('x-ais-signature'),expected,'Bridge signature failed');
  const body=JSON.parse(options.body);assert(['unlock','load','pdf'].includes(body.action),'This read-only fixture rejects submission and review operations');
  counts[body.action]++;
  const {report,schema,fleet,groups}=fixture;
  if(body.action==='pdf'){
    if(body.id!==report.id||body.token!==report.id+'.'+'p'.repeat(43)){counts.invalidCapabilities++;record();return json({error:'Report link is unavailable.'},404);}
    record();return json({report,groups});
  }
  if(body.id!==report.id||(body.action==='unlock'&&body.code!=='12345678')||(body.action==='load'&&body.session!=='synthetic-session')){record();return json({error:'This link or code is invalid or has expired.'},403);}
  record();return json({report:{...report,status:'draft'},schema,fleet,...(body.action==='unlock'?{session:'synthetic-session'}:{})});
};
record();
