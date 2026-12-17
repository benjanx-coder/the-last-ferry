// Compare claims and citations independently, only against a successful replay.
export function grade(answer, result, objects) {
  const errors = [];
  function shape(value, keys, label) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        Object.keys(value).length !== keys.length ||
        keys.some(key => !Object.hasOwn(value, key))) {
      errors.push(label + ': expected exactly ' + keys.join(', '));
      return false;
    }
    return true;
  }
  const ledgers = ['wharfbook', 'pierbook'];
  if (shape(answer, ledgers, 'answer')) {
    for (const id of ledgers) {
      const row = answer[id];
      if (!shape(row, ['available', 'canBoard', 'ledger', 'rule'], id)) continue;
      for (const field of ['available', 'canBoard']) {
        if (row[field] !== result[id][field]) errors.push(id + ': wrong ' + field);
      }
      if (row.ledger !== objects[id]) errors.push(id + ': wrong ledger citation');
      if (row.rule !== objects.ferryfare) errors.push(id + ': wrong rule citation');
    }
  }
  return {pass: errors.length === 0, errors};
}
