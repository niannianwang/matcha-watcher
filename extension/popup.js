const $ = id => document.getElementById(id);
const api = globalThis.browser ?? globalThis.chrome;
const SITES = { origins: ["https://www.marukyu-koyamaen.co.jp/*", "https://ntfy.sh/*"] };
const DEFAULT_TEAS = ["1161020c1"];

api.storage.local.get(["topic", "teas", "status"]).then(({ topic = "", teas, status }) => {
  if (!teas) api.storage.local.set({ teas: teas = DEFAULT_TEAS });
  $("topic").value = topic;
  $("status").textContent = status || "Not checked yet.";
  for (const [id, name] of Object.entries(TEAS)) {
    const label = document.createElement("label"), box = document.createElement("input");
    box.type = "checkbox"; box.value = id; box.checked = teas.includes(id);
    label.append(box, " " + name);
    $("teas").append(label);
  }
});
$("topic").addEventListener("input", () => api.storage.local.set({ topic: $("topic").value.trim() }));
$("teas").addEventListener("change", () =>
  api.storage.local.set({ teas: [...document.querySelectorAll("#teas input:checked")].map(b => b.value) }));

api.storage.onChanged.addListener(changes => {
  if (changes.progress) $("status").textContent = changes.progress.newValue;
});

for (const id of ["check", "test"]) $(id).addEventListener("click", async () => {
  // Firefox and Zen let you turn site access off, so ask for it if it is missing.
  if (!(await api.permissions.request(SITES))) {
    $("status").textContent = "Allow access to the shop and ntfy first.";
    return;
  }
  $("status").textContent = id === "check" ? "Checking..." : "Sending...";
  const res = await api.runtime.sendMessage(id).catch(() => null) ??
    { ok: false, error: "The check was stopped before it finished. Press Check now to try again." };
  const { status } = await api.storage.local.get("status");
  $("status").textContent = !res.ok ? res.error : id === "check" ? status : "Sent. Check your phone.";
});
