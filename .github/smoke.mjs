// Checks the PREVIEW site end to end with the test logins. Never run against the live site. Password is never printed.
import { chromium } from "playwright";
const U = "https://preview.zoneiq.pages.dev", pw = process.env.TEST_PASSWORD;
let bad = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); if (!ok) bad++; };
const browser = await chromium.launch(), errors = [];
async function user(email, w = 1366, h = 850) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } }), page = await ctx.newPage();
  page.on("pageerror", e => errors.push(e.message)); page.on("dialog", d => d.accept());
  await page.goto(U + "/login");
  const call = (path, body) => page.evaluate(async ([path, body]) => {
    const r = await fetch("/api/" + path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
    const json = (r.headers.get("content-type") || "").includes("json");
    return { s: r.status, d: json ? await r.json() : null };
  }, [path, body]);
  if (email) check("log in " + email, (await call("login", { email, password: pw })).s === 200);
  return { page, call };
}
const anon = await user();
for (const p of ["/", "/login", "/coverage", "/privacy", "/terms", "/account"]) check("page " + p, (await anon.page.request.get(U + p)).status() === 200);
check("unknown address gives 404", (await anon.page.request.get(U + "/no-such-page")).status() === 404);
check("logged out is refused", (await anon.call("requests")).s === 401);
const A = await user("admin@zoneiq.test"), B = await user("builder@zoneiq.test"), P = await user("pilot@zoneiq.test");
check("builder cannot list accounts", (await B.call("users")).s === 403);
check("sample places", (await B.call("places")).d.length >= 2);
const area = "Smoke test " + Date.now();
const made = await B.call("requests", { city: "Hyderabad", area, deliverables: "Photos", budget: 20000 });
check("builder sends a request", made.s === 200);
const id = made.d.id, pilot = (await A.call("pilots")).d.find(x => x.name === "Test Pilot");
check("SPIM prices and assigns", (await A.call(`requests/${id}/assign`, { price: 20000, fee: 14000, to: "one", pilot: pilot.id })).s === 200);
check("pilot accepts", (await P.call(`requests/${id}/accept`, {})).s === 200);
check("pilot marks shot", (await P.call(`requests/${id}/shot`, {})).s === 200);
check("SPIM approves", (await A.call(`requests/${id}/approve`, {})).s === 200);
check("SPIM adds tour link", (await A.call(`requests/${id}/tour`, { url: "https://hookbot.in/" })).s === 200);
const day = new Date().toISOString().slice(0, 10);
check("SPIM records payment", (await A.call(`requests/${id}/pay`, { kind: "builder", amount: 20000, date: day, ref: "TEST" })).s === 200);
const seen = (await B.call("requests")).d.find(r => r.id === id);
check("builder sees delivered, tour, paid", seen.status === "Delivered" && !!seen.tour_url && seen.paid === 20000 && !("fee" in seen));
const c = await B.call("requests", { city: "Hyderabad", area: area + " cancel", deliverables: "Photos" });
check("builder cancels a new request", (await B.call(`requests/${c.d.id}/cancel`, {})).s === 200);
const shot = await P.call("places/1/captures", { date: day, path: [[17.400, 78.330], [17.402, 78.336]], footprint: null, note: "smoke" });
check("pilot adds a shoot", shot.s === 200);
check("SPIM removes it", (await A.call(`captures/${shot.d.id}/delete`, {})).s === 200);
// preview picture, through the real button
await A.page.goto(U + "/coverage#place=1"); await A.page.waitForTimeout(3000);
const before = (await A.call("places")).d.find(p => p.id === 1).previews.length;
if (!before) { await A.page.locator("#info input[type=file]").setInputFiles("assets/sample-360.jpg"); await A.page.waitForTimeout(4000); }
check("preview picture stored", (await A.call("places")).d.find(p => p.id === 1).previews.length >= 1);
const shots = [["home", anon, "/"], ["spim", A, "/admin"], ["builder", B, "/builder"], ["pilot", P, "/pilot"], ["map", B, "/coverage#place=1"]];
for (const [name, who, path] of shots) {
  await who.page.goto(U + path); await who.page.waitForTimeout(5000);
  await who.page.screenshot({ path: `shot-${name}.jpg`, type: "jpeg", quality: 55 });
}
const M = await user("builder@zoneiq.test", 390, 844);
for (const [name, path] of [["phone-map", "/coverage#place=1"], ["phone-builder", "/builder"]]) {
  await M.page.goto(U + path); await M.page.waitForTimeout(5000);
  check("no sideways scroll on " + name, await M.page.evaluate(() => document.documentElement.scrollWidth <= 391));
  await M.page.screenshot({ path: `shot-${name}.jpg`, type: "jpeg", quality: 55 });
}
check("no script errors", !errors.length, errors.join(" | "));
await browser.close();
console.log(bad ? `${bad} check(s) failed` : "All checks passed");
process.exit(bad ? 1 : 0);
