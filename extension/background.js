importScripts("stock.js");

const SHOP = "https://www.marukyu-koyamaen.co.jp/english/shop/products/";
const CHECK_EVERY_MINUTES = 30;
const PAUSE_MS = 4000; // wait between pages, to go easy on the shop
const OPEN_HOUR = 9, CLOSE_HOUR = 18; // Japan time, Monday to Friday

chrome.runtime.onInstalled.addListener(schedule);
chrome.runtime.onStartup.addListener(schedule);
chrome.alarms.onAlarm.addListener(() => { if (shopHours(new Date())) return checkAll(); });
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  const job = { check: checkAll, test: () => push("🍵 Test ping", "Matcha Watcher can reach your phone.", SHOP + "1161020c1") }[msg];
  if (!job) return;
  job().then(() => reply({ ok: true }), e => reply({ ok: false, error: e.message }));
  return true;
});

function schedule() {
  chrome.alarms.create("check", { delayInMinutes: 1, periodInMinutes: CHECK_EVERY_MINUTES });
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
  const { teas = [], stock = {}, problem = "" } = await chrome.storage.local.get(["teas", "stock", "problem"]);
  if (!teas.length) return save({ status: "Pick at least one tea." });
  let unreadable = 0;
  for (const id of teas) {
    const page = await (await fetch(SHOP + id, { credentials: "include", cache: "no-store" }).then(okOrThrow)).text();
    const result = readStock(page);
    if (result.loggedOut) {
      if (problem !== "login") await push("Matcha Watcher is logged out", "Log in to the shop in Chrome to keep getting alerts.", SHOP + id);
      return save({ problem: "login", status: "Logged out. Log in to the shop in this browser." });
    }
    if (!result.sizes.length || result.sizes.some(s => s.inStock === null)) unreadable++;
    const back = result.sizes.filter(s => s.inStock && !stock[s.sku]);
    if (back.length) await push(`🍵 ${TEAS[id]} is back in stock!`, back.map(s => s.size).join(", "), SHOP + id);
    for (const s of result.sizes) if (s.inStock !== null) stock[s.sku] = s.inStock;
    await save({ stock }); // saved only after the ping worked, so a failed ping retries
    if (id !== teas.at(-1)) await new Promise(r => setTimeout(r, PAUSE_MS));
  }
  if (unreadable === teas.length) {
    if (problem !== "layout") await push("Matcha Watcher cannot read the shop", "The page layout may have changed.", SHOP + teas[0]);
    return save({ problem: "layout", status: "Could not read stock. The page layout may have changed." });
  }
  const now = Object.values(stock).filter(Boolean).length;
  return save({ problem: "", status: `Checked ${new Date().toLocaleString()}. Sizes in stock: ${now}.` });
}

function okOrThrow(res) {
  if (!res.ok) throw new Error(`${new URL(res.url).hostname} answered ${res.status}`);
  return res;
}

function save(values) { return chrome.storage.local.set(values); }

async function push(title, message, click) {
  const { topic } = await chrome.storage.local.get("topic");
  if (!topic) throw new Error("Set your ntfy topic first.");
  await fetch("https://ntfy.sh/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic, title, message, click, priority: 5, tags: ["tea"] }),
  }).then(okOrThrow);
}
