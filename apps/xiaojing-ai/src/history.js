// A malformed or stale list must never be replaced by an empty UI fallback.
export function historyList(key, limit, valid) {
  function read(storage) {
    const rows = JSON.parse(storage.getItem(key) ?? '[]');
    if (!Array.isArray(rows) || rows.length > limit || !rows.every(row=>
      row && typeof row.id==='string' && valid(row))) throw Error('Invalid history');
    return rows;
  }
  return {
    load() {
      try { return read(localStorage); } catch { return []; }
    },
    replace(previous, next, storage = localStorage) {
      if (JSON.stringify(read(storage)) !== JSON.stringify(previous)) throw Error('History changed');
      const rows = next.slice(0,limit);
      if (!rows.every(row=>row && typeof row.id==='string' && valid(row))) throw Error('Invalid row');
      storage.setItem(key,JSON.stringify(rows));
      return rows;
    }
  };
}

export const validDate = value => (typeof value==='number' || typeof value==='string') &&
  Number.isFinite(new Date(value).getTime());
