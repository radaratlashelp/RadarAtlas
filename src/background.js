// Serves the bundled data so pages never have to load all of it.

const cache = new Map();

function loadJson(path) {
  if (!cache.has(path)) {
    const pending = fetch(chrome.runtime.getURL(path)).then((r) => r.json());
    pending.catch(() => cache.delete(path));
    cache.set(path, pending);
  }
  return cache.get(path);
}

async function findOwner(hex) {
  const curated = await loadJson("data/curated-owners.json");
  if (curated[hex]) return curated[hex];
  // Owners are split by the first two hex digits; many prefixes have no file.
  const shard = await loadJson(`data/owners/${hex.slice(0, 2)}.json`).catch(() => ({}));
  return shard[hex] ?? null;
}

const handlers = {
  owner: ({ hex }) => findOwner(hex),
  airport: async ({ icao }) => (await loadJson("data/airports.json"))[icao] ?? null,
  filters: async () => ({
    groups: (await loadJson("data/groups.json")).filter((g) => !g.hidden),
    quick: await loadJson("data/quick-filters.json"),
  }),
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!Object.hasOwn(handlers, message.type)) return false;
  handlers[message.type](message).then(
    (result) => sendResponse({ result }),
    (error) => sendResponse({ error: String(error) }),
  );
  return true;
});

chrome.action.onClicked.addListener((tab) => {
  // Rejects on tabs that aren't a supported site; nothing to do there.
  chrome.tabs.sendMessage(tab.id, { type: "toggle" }).catch(() => {});
});
