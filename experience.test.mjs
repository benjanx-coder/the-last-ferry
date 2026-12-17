import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync, mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {runInNewContext} from 'node:vm';
import {readCard,reconcile} from './till.mjs';
import {grade} from './grade.mjs';

process.chdir(import.meta.dirname);
const read = path => readFileSync(path,'utf8').replaceAll('\r\n','\n').trim();
const report = JSON.parse(read('evidence/report.json'));
const rule = readCard(read('cards/tariff/SKILL.md'),'ferryfare');
const objects = {};
for (const id of Object.keys(report.checks)) {
  objects[id] = JSON.parse(read('evidence/'+id+'.json')).receipt.queryResult.hits[0].objectId;
}
function control() {
  return Object.fromEntries(Object.entries(report.result).map(([id,{available,canBoard}]) =>
    [id,{available,canBoard,ledger:objects[id],rule:objects.ferryfare}]));
}
test('separate incorrect claims from misattributed evidence', () => {
  const score = answer => grade(answer, report.result, objects);
  assert.equal(score(control()).pass,true);
  const swapped = control();
  swapped.wharfbook.ledger = objects.pierbook;
  swapped.pierbook.rule = objects.wharfbook;
  assert.deepEqual(score(swapped).errors,['wharfbook: wrong ledger citation','pierbook: wrong rule citation']);
  for (const bad of [null,[],{}, {wharfbook:{}}, {...control(),extra:true}]) assert.equal(score(bad).pass,false);
  for (const bad of [{available:'525'},{canBoard:1},{rule:null},{ledger:''},{extra:1}]) {
    const a = control();
    Object.assign(a.wharfbook,bad);
    assert.equal(score(a).pass,false);
  }
});
test('grade CLI replays evidence, accepts the control and catches premature pooling', () => {
  const path = join(mkdtempSync(join(tmpdir(),'ferry-test-')),'answer.json');
  function check(answer,status) {
    writeFileSync(path,JSON.stringify(answer));
    const run = spawnSync(process.execPath,['demo.mjs','grade',path],{encoding:'utf8',timeout:90000});
    assert.equal(run.status,status,run.stderr);
    return JSON.parse(run.stdout);
  }
  const a = control();
  assert.deepEqual(check(a,0),{pass:true,errors:[]});
  for(const item of Object.values(a)) Object.assign(item,{available:900,canBoard:true});
  assert.deepEqual(check(a,2),{pass:false,errors:['wharfbook: wrong available',
    'pierbook: wrong available','pierbook: wrong canBoard']});
});

const html = read('viewer.html');
const records = html.match(/id="records">([\s\S]+?)<\/script>/)[1];
test('offline illustration, ledger rows and balances match the submitted fixture', () => {
  assert(html.includes(read('harbour.svg')));
  const data = JSON.parse(records);
  assert.deepEqual(data.rule,rule);
  for (const [where,id,folder] of [['north','wharfbook','wharf'],['south','pierbook','pier']]) {
    const card = readCard(read('cards/'+folder+'/SKILL.md'),id);
    assert.deepEqual(data[where].rows,card.rows);
    assert.deepEqual(data[where].balances,reconcile(rule,card).balances);
  }
  // Rebuilt images may have new receipt IDs. The viewer represents the published edition.
  assert.deepEqual(data.ids,{
    ferryfare:'qr_73c6f569072f45b1a95b5b68',
    wharfbook:'qr_6588cc0cd6334632a45e3b0c',
    pierbook:'qr_098de12a5dd946fc984d0e93'
  });
});
test('viewer controls and all 926 displayed outcomes agree with reconciliation', () => {
  // Run the actual embedded script against a small stand-in for its document.
  const node = () => ({classList:{add(){},remove(){},toggle(){}},append(){},setAttribute(){}});
  const nodes = Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(m=>[m[1],node()]));
  nodes.records.textContent = records;
  const document = {getElementById:id=>nodes[id],createElement:node};
  runInNewContext(html.match(/<script>([\s\S]+?)<\/script>/)[1],{document},{timeout:2000});
  assert.equal(nodes.available.textContent,'$5.25');
  nodes.south.onclick();
  assert.equal(nodes.available.textContent,'$4.75');
  for(let i=0;i<25;i++) nodes.less.onclick();
  assert.equal(nodes.reason.textContent,'Exactly the $5 fare.');
  nodes.more.onclick();
  assert.equal(nodes.reason.textContent,'$0.01 short of the $5 fare.');
  nodes.north.onclick();
  nodes.edge.onclick();
  assert.equal(nodes.split.value,400);
  for(let b=0;b<=925;b++){
    nodes.split.oninput({target:{value:String(b)}});
    const rows = [['x',1,'blue','cleared',b],['y',1,'red','cleared',925-b]];
    const result = reconcile(rule,{currency:'USD',rows});
    assert.equal(nodes.available.textContent,'$'+(result.available/100).toFixed(2));
    assert.equal(nodes.stamp.textContent,result.canBoard?'BOARD':'MISSED');
  }
});
