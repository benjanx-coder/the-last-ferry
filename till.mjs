import assert from 'node:assert/strict';

const cents = x => Number.isSafeInteger(x) && x >= 0;
function add(x,y) {
  assert(cents(x+y), 'amount out of range');
  return x+y;
}

// Calculate once per job, then once per till, then once per passenger.
export function reconcile(rule, book) {
  assert(rule?.id === 'ferryfare' && rule.currency === 'USD' &&
    cents(rule.minimum) && cents(rule.fee) && rule.minimum > rule.fee &&
    cents(rule.ticket) && rule.ticket > 0, 'invalid tariff');
  assert(book && rule.currency === book.currency && Array.isArray(book.rows) &&
    book.rows.length, 'missing ledger or currency mismatch');
  const jobs = new Map(), seen = new Map();
  let duplicate = 0;
  for(const row of book.rows) {
    assert(Array.isArray(row) && row.length === 5, 'invalid row');
    const [job,rev,till,state,amount] = row;
    assert(typeof job === 'string' && /^[a-z]+$/.test(job) && Number.isSafeInteger(rev)
      && rev > 0 && ['red','blue'].includes(till) && cents(amount)
      && ['held','bid','cleared','reversed'].includes(state),'unknown or invalid field');
    const key = job + ':' + rev;
    if(seen.has(key)) {
      assert.deepEqual(row,seen.get(key),'conflicting revision');
      duplicate++;
      continue;
    }
    seen.set(key,row);
    if(!jobs.has(job) || jobs.get(job)[1] < rev) jobs.set(job,row);
  }
  const balances = {blue:0,red:0};
  for(const [, ,till,state,amount] of jobs.values()) {
    if(state === 'cleared') balances[till] = add(balances[till],amount);
  }
  const gross = add(balances.red,balances.blue);
  const available = Object.values(balances).reduce((total,balance) =>
    balance < rule.minimum ? total : add(total,balance-rule.fee),0);
  return {balances,gross,available,duplicate,canBoard:available >= rule.ticket};
}

export function readCard(content,expected) {
  const rows = content.split(/\r?\n/).filter(line=>line.startsWith('DATA '));
  assert.equal(rows.length,1,'missing or ambiguous data');
  const data = JSON.parse(rows[0].slice(5));
  assert.equal(data.id,expected,'wrong card');
  return data;
}

export function checkHit(bundle,hit,query) {
  const receipt=bundle.receipt;
  assert.equal(receipt.query,query,'wrong query');
  assert.equal(receipt.imageId,hit.imageId,'wrong mount');
  assert.equal(receipt.stateRoot,hit.stateRoot,'wrong root');
  assert.equal(receipt.queryResult.hits.length,1,'ambiguous receipt');
  assert.equal(receipt.queryResult.hits[0].objectId,hit.objectId,'wrong source');
  assert.equal(receipt.authorization.decision,'allow');
}
