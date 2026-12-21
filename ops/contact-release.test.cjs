const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const original=fs.readFileSync(path.join(__dirname,'contact-release-20261221.cjs'),'utf8');
const oldApp='/root/ais-pre-arrival-902561b-20261215/app';
const newApp='/root/ais-contact-a36728b-20261221/app';
const record=(cwd,status='online')=>({name:'AIS_web',pm2_env:{pm_cwd:cwd,status}});
function fixture(initial,log='',options={}){
  let rows=initial;const calls=[],writes=[];
  const release='a36728bd0473-linux-20261221';
  const finalizationData={
    'live-result.json':{success:true,elapsedMs:1800000,release},
    'browser-acceptance.json':{release,desktop:true,mobile:true,publicHttp:true,nginxErrors:0,phoneNumber:'(800) 200-3583',phoneHref:'tel:+18002003583',noCustomerPhoneSplit:true,noForwardingNumber:true,preArrivalPrivatePages:true,preArrivalNoIndex:true,preArrivalBridgeVerified:true,repairedLinks:options.missingLinks?0:17,rentalCallback:!options.missingRental},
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
    'ready=async()=>{};smoke=async()=>{if(testOptions.failDuringSmoke)testOptions.browserFailed=true;};module.exports={assertReleaseTests,rollback,checkRuntimeLog,assertCandidatePhones,assertArtifactPins,finalize,assertRental};');
  assert.notEqual(code,original,'Entry point must be removed before isolated test');
  code=code.replace("PENDING_VERIFIED_MANIFEST_SHA256",'0'.repeat(64)).replace("PENDING_VERIFIED_WORKFLOW_RUN_ID",'12345');
  if(options.pendingPin==='manifest')code=code.replace(/const artifactManifestSha256 = '[^']+';/,"const artifactManifestSha256 = 'PENDING_VERIFIED_MANIFEST_SHA256';");
  if(options.pendingPin==='workflow')code=code.replace(/const artifactWorkflowRunId = '[^']+';/,"const artifactWorkflowRunId = 'PENDING_VERIFIED_WORKFLOW_RUN_ID';");
  vm.runInContext(code,context);return{run:()=>context.module.exports.rollback(),finalize:()=>context.module.exports.finalize(),checkLog:p=>context.module.exports.checkRuntimeLog(p),checkPhones:body=>context.module.exports.assertCandidatePhones(body,'/contact'),checkPins:()=>context.module.exports.assertArtifactPins(),checkRental:context.module.exports.assertRental,checkTests:context.module.exports.assertReleaseTests,calls,writes};
}
test('rollback restores captured release if candidate is present',async()=>{
  const f=fixture([record(newApp)]);await f.run();
  assert.deepEqual(f.calls.map(x=>x[0]),['jlist','delete','start','save']);
  assert.match(f.calls[2][1],/rollback\/ecosystem\.private\.json$/);
});
test('runtime gate checks actual PM2 suffixed log and permits non-fatal warning',()=>{
  const p=record(newApp);Object.assign(p.pm2_env,{AIS_RELEASE_ID:'a36728bd0473-linux-20261221',pm_err_log_path:'/root/ais-contact-a36728b-20261221/runtime-error.private-0.log'});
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
  Object.assign(p.pm2_env,{restart_time:0,AIS_RELEASE_ID:'a36728bd0473-linux-20261221',pm_err_log_path:'/root/ais-contact-a36728b-20261221/runtime-error.private-0.log'});
  for(const options of [{browserFailed:true},{failDuringSmoke:true}]){
    const f=fixture([p],'',options);await assert.rejects(f.finalize(),/Public browser check failed/);
    assert(!f.calls.some(args=>args[0]==='save'));assert.equal(f.writes.length,0);
  }
});

test('requires the rental-specific callback flow on both landing pages',()=>{
  const f=fixture([]),markers=['Get Rental Pricing','data-form-type="trailer_request"','Callback number','Request a Callback'];
  assert.doesNotThrow(()=>f.checkRental(markers.join(' '),'/trailers/ct'));
  for(const m of markers)assert.throws(()=>f.checkRental(markers.filter(x=>x!==m).join(' '),'/trailers/ct'));
});
test('missing rental browser verification never saves a new default',async()=>{
  const f=fixture([],'',{missingRental:true});
  await assert.rejects(f.finalize(),/Missing rental callback/);
  assert.equal(f.calls.length,0);
});
test('missing repaired-link verification never persists the candidate',async()=>{
  const f=fixture([],'',{missingLinks:true});
  await assert.rejects(f.finalize(),/Missing catalog browser verification/);
  assert.equal(f.calls.length,0);
});
test('pinned package and installer agree on exact test counts and reject stale results',()=>{
  const f=fixture([]);
  const manifest=require('./artifact/manifest.json');
  assert.doesNotThrow(()=>f.checkTests(manifest.checks.tests));
  assert.throws(()=>f.checkTests({...manifest.checks.tests,repository:238}));
  assert.throws(()=>f.checkTests({...manifest.checks.tests,recovery:0}));
});
