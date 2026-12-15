const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const original=fs.readFileSync(path.join(__dirname,'pre-arrival-release-20261215.cjs'),'utf8');
const oldApp='/root/ais-phone-45569d6-20261208/app';
const newApp='/root/ais-pre-arrival-902561b-20261215/app';
const record=(cwd,status='online')=>({name:'AIS_web',pm2_env:{pm_cwd:cwd,status}});
function fixture(initial,log='',options={}){
  let rows=initial;const calls=[],writes=[];
  const release='902561bad931-linux-20261215';
  const finalizationData={
    'live-result.json':{success:true,elapsedMs:1800000,release},
    'browser-acceptance.json':{release,desktop:true,mobile:true,publicHttp:true,nginxErrors:0,phoneNumber:'(800) 200-3583',phoneHref:'tel:+18002003583',noCustomerPhoneSplit:true,noForwardingNumber:true,preArrivalPrivatePages:true,preArrivalNoIndex:true,preArrivalBridgeVerified:true},
    'cutover-result.json':{pid:42,restarts:0},
  };
  const fakeFs={existsSync:file=>file.endsWith('/browser-failed.json')&&options.browserFailed===true,writeFileSync:(...args)=>writes.push(args),statSync:()=>({size:Buffer.byteLength(log)}),readFileSync:file=>finalizationData[path.basename(file)]?JSON.stringify(finalizationData[path.basename(file)]):log};
  const fakeCp={execFileSync:(command,args)=>{
    assert.equal(command,'pm2');calls.push(args);
    if(args[0]==='jlist')return JSON.stringify(rows);
    if(args[0]==='delete')rows=[];
    if(args[0]==='start')rows=[record(oldApp)];
    if(args[0]==='restart')rows[0].pm2_env.status='online';
    return '';
  }};
  const context=vm.createContext({Buffer,console:{log(){}},process:{},setTimeout,testOptions:options,
    require:id=>id==='node:fs'?fakeFs:id==='node:child_process'?fakeCp:require(id),module:{exports:{}}});
  let code=original.replace(/main\(\)\.catch\(error=>\{console\.error\(error\.message\);process\.exitCode=1;\}\);\s*$/,
    'ready=async()=>{};smoke=async()=>{if(testOptions.failDuringSmoke)testOptions.browserFailed=true;};module.exports={rollback,checkRuntimeLog,assertCandidatePhones,assertArtifactPins,finalize,configuredEnvironment,verifyDelta:(a,b)=>verifyDependencyDelta(JSON.parse(a),JSON.parse(b))};');
  assert.notEqual(code,original,'Entry point must be removed before isolated test');
  code=code.replace("PENDING_VERIFIED_MANIFEST_SHA256",'0'.repeat(64)).replace("PENDING_VERIFIED_WORKFLOW_RUN_ID",'12345');
  if(options.pendingPin==='manifest')code=code.replace(/const artifactManifestSha256 = '[^']+';/,"const artifactManifestSha256 = 'PENDING_VERIFIED_MANIFEST_SHA256';");
  if(options.pendingPin==='workflow')code=code.replace(/const artifactWorkflowRunId = '[^']+';/,"const artifactWorkflowRunId = 'PENDING_VERIFIED_WORKFLOW_RUN_ID';");
  vm.runInContext(code,context);return{run:()=>context.module.exports.rollback(),finalize:()=>context.module.exports.finalize(),checkLog:p=>context.module.exports.checkRuntimeLog(p),checkPhones:body=>context.module.exports.assertCandidatePhones(body,'/contact'),checkPins:()=>context.module.exports.assertArtifactPins(),configure:context.module.exports.configuredEnvironment,verifyDelta:context.module.exports.verifyDelta,calls,writes};
}
test('rollback restores captured release if candidate is present',async()=>{
  const f=fixture([record(newApp)]);await f.run();
  assert.deepEqual(f.calls.map(x=>x[0]),['jlist','delete','start','save']);
  assert.match(f.calls[2][1],/rollback\/ecosystem\.private\.json$/);
});
test('runtime gate checks actual PM2 suffixed log and permits non-fatal warning',()=>{
  const p=record(newApp);Object.assign(p.pm2_env,{AIS_RELEASE_ID:'902561bad931-linux-20261215',pm_err_log_path:'/root/ais-pre-arrival-902561b-20261215/runtime-error.private-0.log'});
  const f=fixture([], '[DEP0060] DeprecationWarning: util._extend');assert.equal(f.checkLog(p).fatalEntries,0);
  assert.throws(()=>fixture([], 'FATAL ERROR: Reached heap limit').checkLog(p));
  p.pm2_env.pm_err_log_path='/outside/error.log';assert.throws(()=>f.checkLog(p));
});
test('rollback restores captured release when cutover left no process',async()=>{
  const f=fixture([]);await f.run();assert.deepEqual(f.calls.map(x=>x[0]),['jlist','start','save']);
});
test('rollback restarts a captured old process left stopped',async()=>{
  const f=fixture([record(oldApp,'stopped')]);await f.run();assert.deepEqual(f.calls.map(x=>x[0]),['jlist','restart','save']);
});
test('rollback does not restart an already healthy old release',async()=>{
  const f=fixture([record(oldApp)]);await f.run();assert.deepEqual(f.calls.map(x=>x[0]),['jlist','save']);
});
test('rollback refuses unknown process topology or working directory',async()=>{
  for(const rows of [[record('/different/app')],[record(oldApp),record(newApp)]]){
    const f=fixture(rows);await assert.rejects(f.run());assert.equal(f.calls.length,1);assert.equal(f.writes.length,0);
  }
});

test('candidate phone gate accepts only the single business number and rejects stale links, text, and labels',()=>{
  const f=fixture([]),phone='<a href="tel:+18002003583">(800) 200-3583</a>';
  assert.doesNotThrow(()=>f.checkPhones(phone));
  for(const html of ['',phone+'<a href="tel:+15595376851">Call</a>',phone+' 559-366-3533',phone+' (559) 537-6851',phone+' New Customers',phone+' Existing Customers']){
    assert.throws(()=>f.checkPhones(html));
  }
});

test('pending artifact verification blocks deployment preparation without any side effects',()=>{
  assert.doesNotThrow(()=>fixture([]).checkPins());
  for(const [pendingPin,message] of [['manifest',/Verified artifact manifest SHA-256 is pending/],['workflow',/Verified artifact workflow run ID is pending/]]){
    const f=fixture([],'',{pendingPin});assert.throws(()=>f.checkPins(),message);
    assert.equal(f.calls.length,0);assert.equal(f.writes.length,0);
  }
});

test('finalization rejects browser failure before or during final smoke even with prior acceptance',async()=>{
  const p=record(newApp);p.pid=42;
  Object.assign(p.pm2_env,{restart_time:0,AIS_RELEASE_ID:'902561bad931-linux-20261215',pm_err_log_path:'/root/ais-pre-arrival-902561b-20261215/runtime-error.private-0.log'});
  for(const options of [{browserFailed:true},{failDuringSmoke:true}]){
    const f=fixture([p],'',options);await assert.rejects(f.finalize(),/Public browser check failed/);
    assert(!f.calls.some(args=>args[0]==='save'));assert.equal(f.writes.length,0);
  }
});

test('candidate private configuration preserves existing settings and refuses silent rotation',()=>{
  const f=fixture([]),synthetic='a'.repeat(64),prior='EXISTING_SETTING=retained\n';
  const next=f.configure(prior,synthetic);
  assert(next.startsWith(prior));assert(next.includes('PRE_ARRIVAL_MAGMO_ORIGIN=https://magmo.cloud\n'));
  assert.equal(next.split('PRE_ARRIVAL_BRIDGE_SECRET=').length,2);
  for(const old of ['PRE_ARRIVAL_BRIDGE_SECRET=old\n','export PRE_ARRIVAL_MAGMO_ORIGIN=https://old.invalid\n'])assert.throws(()=>f.configure(old,synthetic),/requires review/);
  assert.throws(()=>f.configure(prior,'not-a-secret'),/Invalid private configuration/);
  assert.equal(f.calls.length,0);assert.equal(f.writes.length,0);
});

test('exact lock delta accepts only the five added PDF entries and leaves old dependencies intact',()=>{
  const cp=require('node:child_process'),cwd=cp.execFileSync('git',['rev-parse','--show-toplevel'],{cwd:__dirname,encoding:'utf8'}).trim();
  const before=JSON.parse(cp.execFileSync('git',['show','45569d6514223aa2ac4dc94489dbfce34929e08c:package-lock.json'],{cwd}));
  const after=JSON.parse(cp.execFileSync('git',['show','902561bad931205a2c6512b42237a6588f89e495:package-lock.json'],{cwd}));
  const f=fixture([]);assert.equal(f.verifyDelta(JSON.stringify(before),JSON.stringify(after)).length,5);
  const changed=structuredClone(after);changed.packages['node_modules/next'].version='0.0.0';
  assert.throws(()=>f.verifyDelta(JSON.stringify(before),JSON.stringify(changed)),/Existing runtime dependency changed/);
  changed.packages['node_modules/unreviewed']={version:'1.0.0'};
  assert.throws(()=>f.verifyDelta(JSON.stringify(before),JSON.stringify(changed)),/Unexpected added runtime dependency/);
  assert(!original.includes("fs.symlinkSync(oldApp+'/node_modules',app+'/node_modules'"));
  assert(original.includes("fs.realpathSync(parent).startsWith(app+'/node_modules/')"));
});

test('RSA bridge import stays in memory and does not print or write plaintext itself',()=>{
  const crypto=require('node:crypto'),synthetic='b'.repeat(64);
  const pair=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
  const privatePem=pair.privateKey.export({type:'pkcs8',format:'pem'});
  const digest=crypto.createHash('sha256').update(pair.publicKey.export({type:'spki',format:'der'})).digest('hex');
  const encrypted=crypto.publicEncrypt({key:pair.publicKey,oaepHash:'sha256',padding:crypto.constants.RSA_PKCS1_OAEP_PADDING},Buffer.from(synthetic)).toString('base64');
  const reads=[],printed=[];
  const fakeFs={statSync:()=>({mode:0o600}),readFileSync:file=>{reads.push(file);return file.endsWith('bridge.enc')?encrypted:privatePem;}};
  const context=vm.createContext({Buffer,__dirname:'/synthetic-helper',console:{log:x=>printed.push(x)},process:{},setTimeout,require:id=>id==='node:fs'?fakeFs:require(id),module:{exports:{}}});
  const code=original.replaceAll('49fdcd0d2cb9dce16ecc323f4ba1ae2e860e9d648ee23eb3ec1f4a09aac40869',digest).replace(/main\(\)\.catch\(error=>\{console\.error\(error\.message\);process\.exitCode=1;\}\);\s*$/,'module.exports={decryptBridge};');
  assert.notEqual(code,original);vm.runInContext(code,context);
  assert.equal(context.module.exports.decryptBridge(),synthetic);assert.equal(reads.length,2);assert.deepEqual(printed,[]);
});
