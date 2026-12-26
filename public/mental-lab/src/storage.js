// Defer access to the browser Storage getter so denied storage is caught by callers.
// Some private/sandboxed contexts throw before getItem itself can run.
export const localStore = {
  getItem(key) {
    return window.localStorage.getItem(key);
  },
  setItem(key, value) {
    window.localStorage.setItem(key, value);
  },
  removeItem(key) {
    window.localStorage.removeItem(key);
  },
};

// A failed read must never become an empty history on the next write.
export function journalHistory(key, valid) {
  function load(storage) {
    const raw = storage.getItem(key);
    const rows = raw == null ? [] : JSON.parse(raw);
    if (!Array.isArray(rows) || rows.length > 100 || !rows.every(valid) ||
        new Set(rows.map(row => row.id)).size !== rows.length) {
      throw Error("无法完整读取已有记录");
    }
    return rows.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }

  return {
    read(storage = localStore) {
      try {
        return { rows: load(storage), unavailable: false };
      } catch {
        return { rows: [], unavailable: true };
      }
    },
    save(row, storage = localStore) {
      const rows = load(storage);
      if (!valid(row) || rows.some(item => item.id === row.id)) throw Error("无效记录");
      storage.setItem(key, JSON.stringify([row, ...rows].slice(0, 100)));
    },
    remove(id, storage = localStore) {
      // Re-read after confirmation so we keep changes made in other tabs.
      const rows = load(storage);
      const index = rows.findIndex(row => row.id === id);
      if (index === -1) throw Error("记录已变更");
      rows.splice(index, 1);
      storage.setItem(key, JSON.stringify(rows));
    },
  };
}
