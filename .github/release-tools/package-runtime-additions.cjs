'use strict';
// Linux CI only. Existing dependencies must be byte-for-byte lock-compatible.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const base='45569d6514223aa2ac4dc94489dbfce34929e08c';
const baseHash='942c074a7c95baca7436fb72b07f275f2da9b08c4b3e95293c3f3fdd89a0f5d5';
const release='902561bad931-linux-20261215';
assert.equal(process.env.RELEASE,release);assert.equal(process.platform,'linux');assert.equal(process.arch,'x64');
const previousBytes=cp.execFileSync('git',['show',base+':package-lock.json']);
assert.equal(crypto.createHash('sha256').update(previousBytes).digest('hex'),baseHash);
const previous=JSON.parse(previousBytes),candidate=JSON.parse(fs.readFileSync('package-lock.json'));
const roots=['node_modules/@pdf-lib/standard-fonts','node_modules/@pdf-lib/upng','node_modules/pako','node_modules/pdf-lib'];
const names=[...roots,'node_modules/pdf-lib/node_modules/tslib'].sort();
assert.deepEqual(Object.keys(candidate.packages).filter(key=>!Object.hasOwn(previous.packages,key)).sort(),names);
for(const [key,value]of Object.entries(previous.packages)) {
  if(key)assert.deepEqual(candidate.packages[key],value,'Changed existing dependency: '+key);
  else {const copy=structuredClone(candidate.packages['']);assert.equal(copy.dependencies['pdf-lib'],'^1.17.1');delete copy.dependencies['pdf-lib'];assert.deepEqual(copy,value);}
}
const destination=path.resolve('.ais-runtime-additions',release);assert(!fs.existsSync(destination));
let files=0,bytes=0;
function copy(from,to) {
  const stat=fs.lstatSync(from);assert(!stat.isSymbolicLink(),'No dependency symlinks in release package');
  assert(!path.basename(from).startsWith('.env'),'Private configuration must not enter artifact');
  if(stat.isDirectory()){fs.mkdirSync(to,{recursive:true,mode:0o755});for(const name of fs.readdirSync(from))copy(path.join(from,name),path.join(to,name));}
  else {assert(stat.isFile());fs.copyFileSync(from,to,fs.constants.COPYFILE_EXCL);fs.chmodSync(to,0o644);files++;bytes+=stat.size;}
}
for(const root of roots)copy(root,path.join(destination,root));
const entries=names.map(name=>{const pkg=JSON.parse(fs.readFileSync(path.join(destination,name,'package.json')));assert.equal(pkg.version,candidate.packages[name].version);return{path:name,version:pkg.version,integrity:candidate.packages[name].integrity};});
fs.writeFileSync(path.join(process.env.RUNNER_TEMP,'runtime-additions.json'),JSON.stringify({baseSourceRevision:base,baseDependencyLockSha256:baseHash,roots,entries,files,bytes},null,2)+'\n');
console.log(JSON.stringify({runtimeAdditionFiles:files,runtimeAdditionBytes:bytes,packages:entries.map(item=>({path:item.path,version:item.version}))}));
