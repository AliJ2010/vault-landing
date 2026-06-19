const express = require("express");
const path = require("path");
const crypto = require("crypto");
const cookieParser = require("cookie-parser");
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 3838;

const ADMIN_USER = process.env.ADMIN_USER || "vault.admin";
const ADMIN_PASS = process.env.ADMIN_PASS || "V@ult2026#DALVE!xQ9";
const ADMIN_SESSIONS = new Set();

const DATA_DIR = process.env.RAILWAY_VOLUME_MOUNT_PATH || __dirname;
const DB_FILE = path.join(DATA_DIR, "waitlist.json");

function readDB() {
  try { return JSON.parse(fs.readFileSync(DB_FILE, "utf8")); } catch { return []; }
}
function writeDB(rows) {
  fs.writeFileSync(DB_FILE, JSON.stringify(rows, null, 2));
}

app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

function genToken() { return crypto.randomBytes(32).toString("hex"); }
function requireAuth(req, res, next) {
  const token = req.cookies && req.cookies.vault_admin;
  if (token && ADMIN_SESSIONS.has(token)) return next();
  res.redirect("/admin/login");
}

// ── Public API ────────────────────────────────────────────────────────────
app.post("/api/waitlist", (req, res) => {
  const { name, email } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ ok: false, error: "Name is required." });
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
    return res.status(400).json({ ok: false, error: "A valid email is required." });

  const rows = readDB();
  const normEmail = email.trim().toLowerCase();
  if (rows.find(r => r.email === normEmail)) return res.json({ ok: true, duplicate: true });

  const entry = { id: Date.now(), name: name.trim(), email: normEmail, joined_at: new Date().toISOString() };
  rows.push(entry);
  writeDB(rows);
  res.json({ ok: true, position: rows.length });
});

app.get("/api/waitlist/count", (req, res) => {
  res.json({ count: readDB().length });
});

// ── Admin login ───────────────────────────────────────────────────────────
app.get("/admin/login", (req, res) => {
  const err = req.query.err ? `<p style="color:#C0392B;font-size:14px;margin-bottom:16px">Incorrect credentials.</p>` : "";
  res.send(`<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>VAULT Admin</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#0A0A0A;min-height:100vh;display:flex;align-items:center;justify-content:center}
  .card{background:#fff;border-radius:16px;padding:40px;width:100%;max-width:360px}
  .logo{font-size:24px;font-weight:800;letter-spacing:.12em;margin-bottom:4px}
  .logo span{color:#C9A84C}
  .sub{font-size:13px;color:#AAA;margin-bottom:28px}
  label{display:block;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:#666;margin-bottom:6px}
  input{width:100%;padding:11px 14px;border:1.5px solid #E0DDD7;border-radius:8px;font-size:15px;font-family:inherit;outline:none;margin-bottom:14px}
  input:focus{border-color:#C9A84C}
  button{width:100%;padding:12px;background:#0A0A0A;color:#fff;border:none;border-radius:8px;font-size:15px;font-weight:600;cursor:pointer;font-family:inherit}
</style>
</head><body><div class="card">
  <div class="logo">VAU<span>LT</span></div>
  <div class="sub">Waitlist admin</div>
  ${err}
  <form method="POST" action="/admin/login">
    <label>Username</label><input type="text" name="username" required autofocus/>
    <label>Password</label><input type="password" name="password" required/>
    <button>Sign in</button>
  </form>
</div></body></html>`);
});

app.post("/admin/login", (req, res) => {
  const { username, password } = req.body;
  if (username === ADMIN_USER && password === ADMIN_PASS) {
    const token = genToken();
    ADMIN_SESSIONS.add(token);
    res.cookie("vault_admin", token, { httpOnly: true, sameSite: "lax", maxAge: 8 * 60 * 60 * 1000 });
    return res.redirect("/admin");
  }
  res.redirect("/admin/login?err=1");
});

app.post("/admin/logout", (req, res) => {
  const token = req.cookies && req.cookies.vault_admin;
  if (token) ADMIN_SESSIONS.delete(token);
  res.clearCookie("vault_admin");
  res.redirect("/admin/login");
});

// ── Admin dashboard ───────────────────────────────────────────────────────
app.get("/admin", requireAuth, (req, res) => {
  const rows = readDB().slice().reverse();

  res.send(`<!DOCTYPE html><html lang="en"><head>
<meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>VAULT Waitlist Admin</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#F2EFE9;min-height:100vh}
  .header{background:#0A0A0A;padding:16px 36px;display:flex;align-items:center;gap:12px}
  .logo{font-size:18px;font-weight:800;letter-spacing:.12em;color:#fff}
  .logo span{color:#C9A84C}
  .badge{font-size:12px;color:#666;background:#1C1C1C;padding:3px 12px;border-radius:20px}
  .main{max-width:860px;margin:0 auto;padding:36px 24px}
  .stat-row{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:28px}
  .stat{background:#fff;border:1px solid #E0DDD7;border-radius:10px;padding:20px}
  .stat-num{font-size:28px;font-weight:700;color:#C9A84C}
  .stat-lbl{font-size:12px;color:#999;margin-top:2px}
  table{width:100%;border-collapse:collapse;font-size:14px;background:#fff;border:1px solid #E0DDD7;border-radius:10px;overflow:hidden}
  th{padding:11px 16px;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#999;font-weight:600;background:#F9F7F3;border-bottom:1px solid #E8E5DF}
  td{padding:13px 16px;border-bottom:1px solid #F0EDE6;color:#1A1A1A}
  tr:last-child td{border-bottom:none}
  .export{padding:9px 20px;background:#0A0A0A;color:#fff;border-radius:8px;font-size:13px;font-weight:600;text-decoration:none}
  .signout{font-size:13px;color:#888;border:1px solid #333;padding:6px 14px;border-radius:6px;background:transparent;cursor:pointer;font-family:inherit;color:#AAA}
</style>
</head><body>
<div class="header">
  <div class="logo">VAU<span>LT</span></div>
  <div class="badge">Waitlist</div>
  <div style="margin-left:auto;display:flex;gap:8px;align-items:center">
    <a href="/admin/export.csv" class="export">⬇ Export CSV</a>
    <form method="POST" action="/admin/logout" style="margin:0"><button type="submit" class="signout">Sign out</button></form>
  </div>
</div>
<div class="main">
  <div class="stat-row">
    <div class="stat"><div class="stat-num">${rows.length}</div><div class="stat-lbl">Total signups</div></div>
    <div class="stat"><div class="stat-num">${rows.filter(r => r.joined_at >= new Date(Date.now() - 7*86400000).toISOString().slice(0,10)).length}</div><div class="stat-lbl">This week</div></div>
    <div class="stat"><div class="stat-num">${rows.filter(r => r.joined_at >= new Date(Date.now() - 30*86400000).toISOString().slice(0,10)).length}</div><div class="stat-lbl">Last 30 days</div></div>
  </div>
  <table>
    <thead><tr>
      <th>#</th><th>Name</th><th>Email</th><th>Joined</th>
    </tr></thead>
    <tbody>
      ${rows.map((r, i) => `<tr>
        <td style="color:#AAA">${rows.length - i}</td>
        <td style="font-weight:600">${r.name}</td>
        <td><a href="mailto:${r.email}" style="color:#C9A84C;text-decoration:none">${r.email}</a></td>
        <td style="color:#888">${r.joined_at.slice(0, 16)}</td>
      </tr>`).join("")}
      ${rows.length === 0 ? `<tr><td colspan="4" style="text-align:center;color:#CCC;padding:40px">No signups yet.</td></tr>` : ""}
    </tbody>
  </table>
</div>
</body></html>`);
});

app.get("/admin/export.csv", requireAuth, (req, res) => {
  const rows = readDB();
  const esc = v => `"${String(v || "").replace(/"/g, '""')}"`;
  const csv = ["id,name,email,joined_at", ...rows.map(r => [r.id, r.name, r.email, r.joined_at].map(esc).join(","))].join("\n");
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", `attachment; filename="vault-waitlist-${new Date().toISOString().slice(0,10)}.csv"`);
  res.send(csv);
});

app.listen(PORT, () => console.log(`VAULT landing running at http://localhost:${PORT}`));
