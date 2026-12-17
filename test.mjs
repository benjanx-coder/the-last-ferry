import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {reconcile,readCard,checkHit} from './till.mjs';
process.chdir(import.meta.dirname);
const json=file=>JSON.parse(readFileSync(file,'utf8'));
const card=(folder,key)=>readCard(readFileSync('cards/'+folder+'/SKILL.md','utf8'),key);
const fare=card('tariff','ferryfare'), north=card('wharf','wharfbook'), south=card('pier','pierbook');
const settle=rows=>reconcile(fare,{...north,rows});
const cleared=(job,till,n)=>[job,1,till,'cleared',n];
const blue=n=>cleared('u','blue',n),red=n=>cleared('v','red',n);
test('one field changes, gross stays fixed, the passenger changes',()=>{
  assert.deepEqual(north.rows.map(([id,r,t,...tail])=>[id,r,id==='c'?'red':t,...tail]),south.rows);
  const a=settle(north.rows),b=settle(south.rows);
  assert.equal(a.gross,925);assert.equal(b.gross,925);
  assert.deepEqual([a.available,a.canBoard,b.available,b.canBoard],[525,true,475,false]);
  assert.equal(a.duplicate,1);
});
test('all 40,320 delivery orders give the same decision',()=>{
  const expected=settle(north.rows),rows=north.rows.slice();
  let count=0;
  function visit(k) {
    if(k===rows.length){assert.deepEqual(settle(rows),expected);count++;return}
    for(let j=k;j<rows.length;j++){
      [rows[j],rows[k]]=[rows[k],rows[j]];
      visit(k+1);
      [rows[j],rows[k]]=[rows[k],rows[j]];
    }
  }
  visit(0);assert.equal(count,40320);
});
test('all 926 ways to split 925 cents, checked against closed-form boundaries',()=>{
  let misses=0;
  for(let b=0;b<=925;b++){
    const result=settle([blue(b),red(925-b)]);
    assert.equal(result.canBoard,b<=400||b>=525);
    if(!result.canBoard) misses++;
  }
  assert.equal(misses,124);
});
test('a separate fee per eligible till, inclusive thresholds and no pooling beforehand',()=>{
  for(const [x,y,n] of [[0,0,0],[499,499,0],[500,0,475],[525,0,500],[500,500,950]])
    assert.equal(settle([blue(x),red(y)]).available,n);
});
test('receipt of a bid, hold or reversal is not cash',()=>{
  for(const s of ['bid','held','reversed'])assert.equal(settle([blue(525),['u',2,'blue',s,525]]).gross,0);
});
test('refuse conflicting revisions even when both were later superseded',()=>{
  assert.throws(()=>settle([blue(500),['u',2,'blue','held',500],blue(400)]),/conflicting/);
});
test('reject missing, malformed, unsafe and mixed-unit evidence',()=>{
  for(const rows of [[],[blue(-1)],[blue(1.5)],[blue('525')],[blue(2**53)],
    [blue(Number.MAX_SAFE_INTEGER),red(1)],[['x',1,'green','cleared',99]],[['a',1,'blue','maybe',100]]])
    assert.throws(()=>settle(rows));
  assert.throws(()=>reconcile(fare,{...north,currency:'AUD'}));
  assert.throws(()=>readCard('DATA {}','pierbook'));
  assert.throws(()=>readCard('DATA {}\nDATA {}','pierbook'));
});
test('a valid receipt for the wrong question is unusable',()=>{
  const b=json('evidence/wharfbook.json'),r=b.receipt;
  const hit={imageId:r.imageId,stateRoot:r.stateRoot,objectId:r.queryResult.hits[0].objectId};
  checkHit(b,hit,'wharfbook');
  assert.throws(()=>checkHit(b,hit,'pierbook'),/wrong query/);
  assert.throws(()=>checkHit(b,{...hit,objectId:'unrelated'},'wharfbook'),/wrong source/);
});
test('real CLI accepts the control and refuses a modified result and damaged image',()=>{
  mkdirSync('.scratch',{recursive:true});
  const dir=mkdtempSync(resolve('.scratch','reject-'));
  const bundle='evidence/wharfbook.json', image='evidence/skills.v5';
  const code=(file,pack)=>spawnSync(process.execPath,['node_modules/@knolo/cli/bin/knolo.mjs',
    'receipt','verify',file,'--pack',pack],{timeout:20000}).status;
  assert.equal(code(bundle,image),0);
  const b=json(bundle); b.receipt.queryResult.hits[0].objectId='sha256-'+'0'.repeat(64);
  const bad=join(dir,'changed.json');writeFileSync(bad,JSON.stringify(b));
  const bytes=readFileSync(image);bytes[bytes.length-1]^=1;
  const damaged=join(dir,'damaged.v5');writeFileSync(damaged,bytes);
  assert(code(bad,image)>0);assert(code(bundle,damaged)>0);
});
