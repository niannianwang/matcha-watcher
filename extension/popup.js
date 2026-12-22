const $ = id => document.getElementById(id);
const DEFAULT_TEAS = ["1161020c1"];

chrome.storage.local.get(["topic", "teas", "status"]).then(({ topic = "", teas, status }) => {
  if (!teas) chrome.storage.local.set({ teas: teas = DEFAULT_TEAS });
  $("topic").value = topic;
  $("status").textContent = status || "Not checked yet.";
  for (const [id, name] of Object.entries(TEAS)) {
    const label = document.createElement("label"), box = document.createElement("input");
    box.type = "checkbox"; box.value = id; box.checked = teas.includes(id);
    label.append(box, " " + name);
    $("teas").append(label);
  }
});
$("topic").addEventListener("input", () => chrome.storage.local.set({ topic: $("topic").value.trim() }));
$("teas").addEventListener("change", () =>
  chrome.storage.local.set({ teas: [...document.querySelectorAll("#teas input:checked")].map(b => b.value) }));

for (const id of ["check", "test"]) $(id).addEventListener("click", async () => {
  $("status").textContent = id === "check" ? "Checking..." : "Sending...";
  const res = await chrome.runtime.sendMessage(id);
  const { status } = await chrome.storage.local.get("status");
  $("status").textContent = !res.ok ? res.error : id === "check" ? status : "Sent. Check your phone.";
});
