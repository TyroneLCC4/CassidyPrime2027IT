import { getStore } from "@netlify/blobs";
import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
export const config = { path: "/api/*" };

const J = (d, s = 200, h = {}) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store", ...h } });
const T = () => getStore("tickets"), C = () => getStore("clients"), A = () => getStore("audit"), R = () => getStore("ratelimit");
const STATUSES = ["new", "in_progress", "resolved", "reopened", "closed"];
const SLA = { P1: 30, P2: 120, P3: 480, P4: 1440 };
const clip = (v, n) => String(v ?? "").trim().slice(0, n);
const secret = () => { const s = process.env.SESSION_SECRET; if (!s || s.length < 16) throw new Error("SESSION_SECRET env var (16+ chars) is not set"); return s; };
const sign = p => { const b = Buffer.from(JSON.stringify(p)).toString("base64url"); return b + "." + createHmac("sha256", secret()).update(b).digest("base64url"); };
const verify = t => { try { const [b, m] = t.split("."); const e = createHmac("sha256", secret()).update(b).digest("base64url"); if (m.length !== e.length || !timingSafeEqual(Buffer.from(m), Buffer.from(e))) return null; const p = JSON.parse(Buffer.from(b, "base64url")); return p.exp > Date.now() ? p : null; } catch { return null; } };
const same = (a, b) => { const k = "cpt"; return timingSafeEqual(createHmac("sha256", k).update(String(a)).digest(), createHmac("sha256", k).update(String(b)).digest()); };
const adminOf = req => { const m = (req.headers.get("cookie") || "").match(/cpt_s=([^;]+)/); return m ? verify(m[1]) : null; };
const audit = (who, action, target, detail = "") => { const at = new Date().toISOString(); return A().setJSON(`${at}_${randomUUID().slice(0, 6)}`, { at, who, action, target, detail }); };

async function limited(req, bucket, max, windowMs, peek = false) {
  const ip = req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for") || "local";
  const key = `${bucket}_${ip}`.replace(/[^\w.-]/g, "_"), now = Date.now();
  let r = await R().get(key, { type: "json" });
  if (!r || now - r.start > windowMs) r = { n: 0, start: now };
  if (r.n >= max) return true;
  if (!peek) { r.n++; await R().setJSON(key, r); }
  return false;
}
const bump = async (req, bucket, windowMs) => {
  const ip = req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for") || "local";
  const key = `${bucket}_${ip}`.replace(/[^\w.-]/g, "_"), now = Date.now();
  let r = await R().get(key, { type: "json" });
  if (!r || now - r.start > windowMs) r = { n: 0, start: now };
  r.n++; await R().setJSON(key, r);
};

const pub = t => ({ id: t.id, status: t.status, priority: t.priority, category: t.category, title: t.title, name: t.name, company: t.company, location: t.location, created: t.created, updated: t.updated, slaDue: t.slaDue, resolvedAt: t.resolvedAt, reopenCount: t.reopenCount || 0, csat: t.csat || null, assignee: t.assignee || "", timeline: (t.timeline || []).filter(e => e.public) });
const getTicket = async id => T().get(clip(id, 30).toUpperCase(), { type: "json" });

export default async (req) => {
  try {
    const r = new URL(req.url).pathname.replace(/^\/api\/?/, "").replace(/\/$/, ""), p = r.split("/"), m = req.method;
    const body = async () => (m === "GET" ? {} : await req.json().catch(() => ({})));

    // ---------- PUBLIC ----------
    if (r === "tickets" && m === "POST") {
      const b = await body();
      if (b.website) return J({ ok: true });
      if (await limited(req, "new", 10, 3600e3)) return J({ error: "Too many tickets from this connection. Please call or WhatsApp us." }, 429);
      const d = { name: clip(b.name, 100), email: clip(b.email, 120).toLowerCase(), phone: clip(b.phone, 30), company: clip(b.company, 100), location: clip(b.location, 60), category: clip(b.category, 60), priority: SLA[b.priority] ? b.priority : "P3", title: clip(b.title, 140), description: clip(b.description, 3000) };
      if (!d.name || !/^\S+@\S+\.\S+$/.test(d.email) || !d.title || !d.description) return J({ error: "Please complete name, a valid email, a title and a description." }, 400);
      const now = new Date(), iso = now.toISOString(), yr = now.getFullYear();
      let n = ((await T().get("_counter", { type: "json" })) || { n: 8040 }).n + 1, t;
      for (let i = 0; i < 25; i++, n++) {
        t = { ...d, id: `CPT-${yr}-${n}`, status: "new", created: iso, updated: iso, slaDue: new Date(now.getTime() + SLA[d.priority] * 60e3).toISOString(), assignee: "", hours: 0, reopenCount: 0, timeline: [{ at: iso, by: "System", public: true, text: "Ticket logged and queued for triage." }] };
        const w = await T().setJSON(t.id, t, { onlyIfNew: true });
        if (w.modified) break; t = null;
      }
      if (!t) return J({ error: "Could not allocate a ticket number, please retry." }, 503);
      await T().setJSON("_counter", { n });
      const c = (await C().get(d.email, { type: "json" })) || { email: d.email, firstSeen: iso, tickets: [] };
      Object.assign(c, { name: d.name, phone: d.phone || c.phone || "", company: d.company || c.company || "", location: d.location || c.location || "", tickets: [...c.tickets, t.id] });
      await C().setJSON(d.email, c);
      await audit(d.email, "ticket.created", t.id, `${d.priority} ${d.category}`);
      return J({ id: t.id, slaDue: t.slaDue }, 201);
    }
    if (r === "track" && m === "POST") {
      if (await limited(req, "track", 40, 3600e3)) return J({ error: "Too many lookups. Try again later." }, 429);
      const b = await body(), t = await getTicket(b.id);
      if (!t || t.email !== clip(b.email, 120).toLowerCase()) return J({ error: "No ticket found for that ID and email." }, 404);
      return J(pub(t));
    }
    if (r === "respond" && m === "POST") {
      if (await limited(req, "respond", 20, 3600e3)) return J({ error: "Too many requests." }, 429);
      const b = await body(), t = await getTicket(b.id);
      if (!t || t.email !== clip(b.email, 120).toLowerCase()) return J({ error: "Ticket not found." }, 404);
      if (t.status !== "resolved") return J({ error: "This ticket is not awaiting your confirmation." }, 409);
      const now = new Date().toISOString();
      if (b.action === "reopen") {
        const why = clip(b.reason, 1000); if (!why) return J({ error: "Please tell us what is still wrong." }, 400);
        Object.assign(t, { status: "reopened", reopenCount: (t.reopenCount || 0) + 1, updated: now, resolvedAt: null, slaDue: new Date(Date.now() + SLA.P2 * 60e3).toISOString() });
        t.timeline.push({ at: now, by: t.name, public: true, text: "Client reopened the ticket: " + why }, { at: now, by: "System", public: true, text: "Re-dispatched to the L3 queue (2h target)." });
        await audit(t.email, "ticket.reopened", t.id, why);
      } else if (b.action === "confirm") {
        const rating = Math.round(Number(b.rating)); if (!(rating >= 1 && rating <= 5)) return J({ error: "Please choose a rating from 1 to 5." }, 400);
        t.csat = { rating, comment: clip(b.comment, 1000), at: now }; t.status = "closed"; t.updated = now;
        t.timeline.push({ at: now, by: t.name, public: true, text: `Resolution confirmed with a ${rating}/5 satisfaction rating.` });
        await audit(t.email, "ticket.csat", t.id, `${rating}/5`);
      } else return J({ error: "Unknown action." }, 400);
      await T().setJSON(t.id, t); return J(pub(t));
    }

    // ---------- ADMIN AUTH ----------
    if (r === "admin/login" && m === "POST") {
      if (await limited(req, "login", 5, 900e3, true)) return J({ error: "Too many failed attempts. Try again in 15 minutes." }, 429);
      const b = await body(), emails = (process.env.ADMIN_EMAIL || "").toLowerCase().split(",").map(s => s.trim()).filter(Boolean), pw = process.env.ADMIN_PASSWORD || "";
      const ok = pw.length >= 10 && emails.includes(clip(b.email, 120).toLowerCase()) && same(b.password || "", pw);
      if (!ok) { await bump(req, "login", 900e3); await audit(clip(b.email, 120) || "unknown", "login.failed", "-"); return J({ error: "Invalid credentials." }, 401); }
      const email = clip(b.email, 120).toLowerCase(), tok = sign({ email, exp: Date.now() + 8 * 3600e3 });
      await audit(email, "login.ok", "-");
      return J({ email }, 200, { "set-cookie": `cpt_s=${tok}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800` });
    }
    if (r === "admin/logout") return J({ ok: true }, 200, { "set-cookie": "cpt_s=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0" });

    if (p[0] === "admin") {
      const me = adminOf(req); if (!me) return J({ error: "Not signed in." }, 401);
      if (r === "admin/me") return J({ email: me.email });
      if (r === "admin/tickets" && m === "GET") {
        const { blobs } = await T().list({ prefix: "CPT-" });
        const all = (await Promise.all(blobs.map(b => T().get(b.key, { type: "json" })))).filter(Boolean);
        return J(all.sort((a, b) => b.created.localeCompare(a.created)));
      }
      if (p[1] === "tickets" && p[2] && m === "PATCH") {
        const t = await getTicket(p[2]); if (!t) return J({ error: "Not found." }, 404);
        const b = await body(), now = new Date().toISOString(), ch = [];
        if (b.status && b.status !== t.status) {
          if (!STATUSES.includes(b.status)) return J({ error: "Bad status." }, 400);
          t.timeline.push({ at: now, by: me.email, public: true, text: `Status changed to ${b.status.replace("_", " ")}.` }); ch.push(`status ${t.status}→${b.status}`);
          t.status = b.status; t.resolvedAt = b.status === "resolved" ? now : t.resolvedAt;
        }
        if (SLA[b.priority] && b.priority !== t.priority) { ch.push(`priority ${t.priority}→${b.priority}`); t.priority = b.priority; t.slaDue = new Date(new Date(t.created).getTime() + SLA[b.priority] * 60e3).toISOString(); }
        if (typeof b.assignee === "string" && b.assignee !== t.assignee) { t.assignee = clip(b.assignee, 80); ch.push("assignee " + t.assignee); t.timeline.push({ at: now, by: me.email, public: true, text: t.assignee ? `Assigned to ${t.assignee}.` : "Unassigned." }); }
        if (Number(b.addHours) > 0) { t.hours = Math.round((t.hours + Math.min(Number(b.addHours), 24)) * 100) / 100; ch.push(`+${b.addHours}h`); }
        if (clip(b.note, 2000)) { t.timeline.push({ at: now, by: me.email, public: !!b.notePublic, text: clip(b.note, 2000) }); ch.push(b.notePublic ? "public note" : "internal note"); }
        t.updated = now; await T().setJSON(t.id, t);
        if (ch.length) await audit(me.email, "ticket.updated", t.id, ch.join("; "));
        return J(t);
      }
      if (r === "admin/clients") {
        const { blobs } = await C().list();
        return J((await Promise.all(blobs.map(b => C().get(b.key, { type: "json" })))).filter(Boolean).sort((a, b) => b.tickets.length - a.tickets.length));
      }
      if (r === "admin/audit") {
        const { blobs } = await A().list();
        const keys = blobs.map(b => b.key).sort().reverse().slice(0, 200);
        return J(await Promise.all(keys.map(k => A().get(k, { type: "json" }))));
      }
    }
    return J({ error: "Not found." }, 404);
  } catch (e) {
    console.error(e); return J({ error: e.message.includes("SESSION_SECRET") ? e.message : "Server error." }, 500);
  }
};
