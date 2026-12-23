// Chrome loads this file as a service worker. Firefox and Zen load stock.js from the manifest.
if (typeof importScripts === "function") importScripts("stock.js");
const api = globalThis.browser ?? globalThis.chrome;

const SHOP = "https://www.marukyu-koyamaen.co.jp/english/shop/products/";
const CHECK_EVERY_MINUTES = 30;
const PAUSE_MS = 4000; // wait between pages, to go easy on the shop
const OPEN_HOUR = 9, CLOSE_HOUR = 18; // Japan time, Monday to Friday

api.runtime.onInstalled.addListener(schedule);
api.runtime.onStartup.addListener(schedule);
api.alarms.onAlarm.addListener(() => { if (shopHours(new Date())) return checkAll(); });
api.runtime.onMessage.addListener((msg, _sender, reply) => {
  const job = { check: checkAll, test: () => push("🍵 Test ping", "Matcha Watcher can reach your phone.", SHOP + "1161020c1") }[msg];
  if (!job) return;
  job().then(() => reply({ ok: true }), e => reply({ ok: false, error: e.message }));
  return true;
});

function schedule() {
  api.alarms.create("check", { delayInMinutes: 1, periodInMinutes: CHECK_EVERY_MINUTES });
}

function shopHours(now) {
  const japan = new Date(now.getTime() + 9 * 3600e3);
  const day = japan.getUTCDay(), hour = japan.getUTCHours();
  return day >= 1 && day <= 5 && hour >= OPEN_HOUR && hour < CLOSE_HOUR;
}

let running = null;
function checkAll() {
  running ??= doCheck().finally(() => { running = null; });
  return running;
}

async function doCheck() {
  const { teas = [], inStock = {}, problem = "" } = await api.storage.local.get(["teas", "inStock", "problem"]);
  if (!teas.length) return save({ status: "Pick at least one tea." });
  const back = [];
  let unreadable = 0, failed = 0, lastError;
  for (const id of teas) {
    if (id !== teas[0]) await new Promise(r => setTimeout(r, PAUSE_MS));
    // Firefox and Zen stop a background script after 30 quiet seconds. This call resets that timer.
    await api.runtime.getPlatformInfo();
    await save({ progress: `Checking ${TEAS[id]} (${teas.indexOf(id) + 1} of ${teas.length})...` });
    let page;
    try {
      page = await (await fetch(SHOP + id, { credentials: "include", cache: "no-store", signal: AbortSignal.timeout(20000) }).then(okOrThrow)).text();
    } catch (e) {
      failed++; lastError = e; // keep what we knew about this tea and try again next time
      continue;
    }
    const result = readStock(page);
    if (result.loggedOut) {
      if (problem !== "login") await push("Matcha Watcher is logged out", "Log in to the shop in this browser to keep getting alerts.", SHOP + id);
      return save({ problem: "login", status: "Logged out. Log in to the shop in this browser." });
    }
    // A tea is in stock if any size is. It is sold out only if every size says so.
    const now = result.sizes.some(s => s.inStock) ? true
      : result.sizes.length && result.sizes.every(s => s.inStock === false) ? false : null;
    if (now === null) { unreadable++; continue; }
    if (now && !inStock[id]) back.push(id);
    inStock[id] = now;
  }
  if (failed === teas.length) throw lastError;
  if (unreadable && unreadable + failed === teas.length) {
    if (problem !== "layout") await push("Matcha Watcher cannot read the shop", "The page layout may have changed.", SHOP + teas[0]);
    return save({ problem: "layout", status: "Could not read stock. The page layout may have changed." });
  }
  // One ping per check, worded like the original script.
  if (back.length === 1) {
    await push(`🍵 ${TEAS[back[0]]} is back in stock!`, `${TEAS[back[0]]} just restocked on Marukyu Koyamaen. Go go go!`, SHOP + back[0]);
  } else if (back.length) {
    await push(`🍵 ${back.length} matcha products restocked!`, `Back in stock: ${back.map(id => TEAS[id]).join(", ")}`, SHOP + "catalog/matcha/principal");
  }
  const names = teas.filter(id => inStock[id]).map(id => TEAS[id]).join(", ") || "none";
  // Saved only after the ping worked, so a failed ping is sent again next time.
  return save({ inStock, problem: "", status: `Checked ${new Date().toLocaleString()}. In stock: ${names}.` });
}

function okOrThrow(res) {
  if (!res.ok) throw new Error(`${new URL(res.url).hostname} answered ${res.status}`);
  return res;
}

function save(values) { return api.storage.local.set(values); }

async function push(title, message, click) {
  const { topic } = await api.storage.local.get("topic");
  if (!topic) throw new Error("Set your ntfy topic first.");
  await fetch("https://ntfy.sh/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic, title, message, click, priority: 5, tags: ["tea", "rotating_light"] }),
  }).then(okOrThrow);
}
