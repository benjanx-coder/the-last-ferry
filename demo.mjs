import {spawn,execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,copyFileSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createInterface} from 'node:readline';
import assert from 'node:assert/strict';
import {readCard,checkHit,reconcile} from './till.mjs';
import {grade} from './grade.mjs';

const grading=process.argv[2]==='grade';
if(grading && process.argv.length!==4) throw Error('Usage: node demo.mjs grade answer.json');
const answerPath=grading ? resolve(process.argv[3]) : null;
process.chdir(import.meta.dirname);
mkdirSync('.scratch',{recursive:true});
const home=mkdtempSync(resolve('.scratch','run-'));
const env={HOME:home,USERPROFILE:home,PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,
  TEMP:home,TMP:home,LANG:'C',NO_COLOR:'1'};
const build=process.argv[2]==='build';
const out=resolve('evidence');
const pack=join(out,'skills.v5');
const config=join(home,'box.json');
const mount=join(home,'mount.json');
const queries=['ferryfare','wharfbook','pierbook'];
const exe=(name)=>resolve('node_modules','@knolo',name,'bin',name==='cli'?'knolo.mjs':'knolo-'+name+'.mjs');
const run=(name,...args)=>execFileSync(process.execPath,[exe(name),...args],
  {encoding:'utf8',env,timeout:30000,stdio:['ignore','pipe','pipe']});
const receipt=(action,path)=>JSON.parse(run('cli','receipt',action,path,'--pack',pack));
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const save=(path,value)=>writeFileSync(path,JSON.stringify(value,null,2)+'\n',{flag:'wx'});
const pinsFile=join(out,'pins.json');
if(build){
  assert(!existsSync(out),'Preserve existing pins. Build in a fresh copy without evidence/.');
  mkdirSync(join(home,'empty'));
  run('box','init','--skills',resolve('cards'),'--managed-skills',join(home,'empty'),
    '--agent','ferry','--config',config);
  const scopes=read(config).scopes;
  for(const scope of ['memory','transcripts','files']) assert.deepEqual(scopes[scope].roots,[]);
  run('box','build','--config',config);
  const report=JSON.parse(run('box','export','--config',config,'--out',join(home,'out'),'--license','Apache-2.0'));
  assert(report.ok && report.images.length===1 && report.findings.length===0);
  const {sha256,stateRoot,path,chunks,scope}=report.images[0];
  assert.equal(scope,'skills');assert.equal(chunks,queries.length);
  mkdirSync(out);
  copyFileSync(path,pack);
  copyFileSync(join(home,'.knolo','box','policy.json'),join(out,'policy.json'));
  save(pinsFile,{sha256,stateRoot});
}
const pins=read(pinsFile);
run('cli','verify',pack);
save(mount,{agentId:'ferry',grokHome:join(home,'box'),auditDir:join(home,'audit'),
  mounts:[{id:'skills',path:pack,...pins,policyPath:join(out,'policy.json'),agents:['ferry'],principal:'box:reader'}]});

const mcp=spawn(process.execPath,[exe('mcp'),'--config',mount],{env,stdio:['pipe','pipe','inherit']});
const lines=createInterface({input:mcp.stdout})[Symbol.asyncIterator]();
let seq=0;
async function rpc(method,params) {
  const id=++seq;
  mcp.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
  for(;;){
    const next=await lines.next();
    assert(!next.done,'MCP closed before replying');
    const msg=JSON.parse(next.value);
    if(msg.id!==id)continue;
    assert(!msg.error && !msg.result.isError,JSON.stringify(msg.error||msg.result.content));
    return msg.result;
  }
}
async function tool(name,args){
  return (await rpc('tools/call',{name,arguments:args})).structuredContent;
}
const timeout=setTimeout(()=>mcp.kill(),60000);
const cards={},checks={},objects={};
try {
  await rpc('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'ferry',version:'1.0.0'}});
  mcp.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
  for(const query of queries){
    const {hits,receipts}=await tool('knolo_search',{query,imageIds:['skills']});
    assert.equal(hits.length,1);
    const hit=hits[0];
    const file=join(out,query+'.json');
    if(build)run('cli','receipt','export',receipts[0].receiptId,'--config',mount,'--out',file);
    const verify=receipt('verify',file),cite=receipt('cite',file);
    assert(verify.ok && verify.decision==='allow');
    assert.equal(cite.pack.byteSha256,pins.sha256);
    assert.equal(cite.pack.stateRoot,pins.stateRoot);
    checkHit(read(file),hit,query);
    const {imageId,objectId,stateRoot}=hit;
    objects[query]=objectId;
    const {content}=await tool('knolo_get',{imageId,objectId,stateRoot});
    const data=readCard(content,query);
    const key={ferryfare:'tariff',wharfbook:'wharf',pierbook:'pier'}[query];
    assert.deepEqual(data,readCard(readFileSync(join('cards',key,'SKILL.md'),'utf8'),query));
    cards[query]=data;
    checks[query]={verify,cite};
    if(!grading)console.log(query,verify.integrity,cite.bundleSha256);
  }
} finally {
  clearTimeout(timeout);mcp.stdin.end();mcp.kill();
}
const result=Object.fromEntries(queries.slice(1).map(k=>[k,reconcile(cards.ferryfare,cards[k])]));
const file=join(out,'report.json');
if(build)save(file,{checks,result});
assert.deepEqual({checks,result},read(file));
assert.deepEqual(Object.values(result).map(x=>[x.gross,x.available,x.canBoard]),[[925,525,true],[925,475,false]]);
if(grading){
  const score=grade(read(answerPath),result,objects);
  console.log(JSON.stringify(score));
  if(!score.pass)process.exitCode=2;
}else{
  console.table(Object.entries(result).map(([ledger,{balances,...rest}])=>({ledger,...balances,...rest})));
}
