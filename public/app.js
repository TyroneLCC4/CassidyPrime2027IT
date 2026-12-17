export const $ = (s, r = document) => r.querySelector(s);
export function h(tag, a = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a || {})) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else if (v === true) e.setAttribute(k, "");
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
export async function api(path, method = "GET", body) {
  const r = await fetch("/api/" + path, { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined, credentials: "same-origin" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.error || "Request failed"); e.status = r.status; throw e; }
  return d;
}
export const fmt = iso => iso ? new Date(iso).toLocaleString("en-ZA", { dateStyle: "medium", timeStyle: "short" }) : "–";
export const STATUS = { new: ["Queued", "#06b6d4"], in_progress: ["In progress", "#f59e0b"], resolved: ["Resolved", "#10b981"], reopened: ["Reopened", "#ef4444"], closed: ["Closed · verified", "#10b981"] };
export const tag = s => { const [t, c] = STATUS[s] || [s, "#94a3b8"]; const e = h("span", { class: "tag" }, t); e.style.color = c; return e; };
export function stars(onPick) {
  let v = 0; const box = h("div", { class: "stars", role: "group", "aria-label": "Satisfaction rating" });
  for (let i = 1; i <= 5; i++) box.append(h("button", { type: "button", "aria-label": i + " star", "aria-pressed": "false", onclick() { v = i; [...box.children].forEach((b, j) => { b.classList.toggle("on", j < i); b.setAttribute("aria-pressed", String(j === i - 1)); }); onPick(i); } }, "★"));
  return box;
}
export const msg = (kind, text) => h("div", { class: "msg " + kind, role: kind === "err" ? "alert" : "status" }, text);
