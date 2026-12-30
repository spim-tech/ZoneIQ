// Screenshots of the PREVIEW site for the user manual. Also leaves a few sample orders there. Password is never shown.
import { chromium } from "playwright";
const U = "https://preview.zoneiq.pages.dev", pw = process.env.TEST_PASSWORD;
const browser = await chromium.launch();
async function user(email, w = 1280, h = 800) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } }), page = await ctx.newPage();
  await page.goto(U + "/login");
  const call = (path, body) => page.evaluate(async ([path, body]) => {
    const r = await fetch("/api/" + path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
    return { s: r.status, d: await r.json() };
  }, [path, body]);
  if (email) await call("login", { email, password: pw });
  return { page, call };
}
const A = await user("admin@zoneiq.test"), B = await user("builder@zoneiq.test"), P = await user("pilot@zoneiq.test");
const have = (await B.call("requests")).d.map(r => r.area);
const pid = (await A.call("pilots")).d.find(x => x.name === "Test Pilot").id;
for (const [area, n] of [["Kokapet", 4], ["Narsingi", 2], ["Financial District", 1], ["Gachibowli", 0]]) {
  if (have.includes(area)) continue;
  const id = (await B.call("requests", { city: "Hyderabad", area, deliverables: "Photos", budget: 25000, deadline: "2027-02-15" })).d.id;
  if (n > 0) await A.call(`requests/${id}/assign`, { price: 22000, fee: 15000, to: "one", pilot: pid });
  if (n > 1) await P.call(`requests/${id}/accept`, {});
  if (n > 3) { await P.call(`requests/${id}/shot`, {}); await A.call(`requests/${id}/approve`, {}); await A.call(`requests/${id}/tour`, { url: "https://hookbot.in/" }); }
}
const pending = (await P.call("places/2/captures", { date: new Date().toISOString().slice(0, 10), path: [[17.390, 78.340], [17.386, 78.348]], footprint: null, note: "example" })).d.id;
async function shot(name, who, path, act) {
  try {
    await who.page.goto("about:blank"); await who.page.goto(U + path); await who.page.waitForTimeout(3500);
    if (act) { await act(who.page); await who.page.waitForTimeout(1500); }
    await who.page.screenshot({ path: `m-${name}.jpg`, type: "jpeg", quality: 62 });
    console.log("shot " + name);
  } catch (e) { console.log("MISSED " + name + " " + e.message.split("\n")[0]); }
}
const click = sel => p => p.locator(sel).locator("visible=true").first().click({ timeout: 6000 });
const anon = await user();
await shot("home", anon, "/");
await shot("login", anon, "/login");
await shot("spim-overview", A, "/admin#overview");
await shot("spim-orders", A, "/admin#board");
await shot("spim-assign", A, "/admin#board", click("[data-as]"));
await shot("spim-payments", A, "/admin#board", async p => { await p.locator("[data-pay]").first().evaluate(el => el.click()); });
await shot("spim-shoots", A, "/admin#shoots");
await shot("spim-accounts", A, "/admin#accounts");
await shot("spim-newaccount", A, "/admin#accounts", p => p.getByRole("button", { name: /new account|add account/i }).first().click({ timeout: 6000 }));
await shot("spim-papers", A, "/admin#papers");
await shot("spim-leads", A, "/admin#leads");
await shot("builder-overview", B, "/builder#overview");
await shot("builder-request", B, "/builder#overview", click('[data-open="req-d"]'));
await shot("builder-orders", B, "/builder#requests");
await shot("builder-delivered", B, "/builder#library");
await shot("map-list", B, "/coverage");
await shot("map-place", B, "/coverage#place=1");
await shot("map-compare", B, "/coverage#place=1", click("#cmp"));
await shot("map-satellite", B, "/coverage#place=1", p => p.getByRole("button", { name: "Satellite" }).click({ timeout: 6000 }));
await shot("spim-addplace", A, "/coverage", p => p.getByRole("button", { name: /add road or site/i }).click({ timeout: 6000 }));
await shot("spim-mapplace", A, "/coverage#place=1");
await shot("pilot-overview", P, "/pilot#profile");
await shot("pilot-jobs", P, "/pilot#incoming");
await shot("pilot-upload", P, "/coverage#place=1", click("#srt"));
await shot("pilot-earnings", P, "/pilot#earn");
await shot("password", B, "/account");
const m1 = await user("builder@zoneiq.test", 390, 844), m2 = await user("admin@zoneiq.test", 390, 844);
await shot("phone-orders", m1, "/builder#requests");
await shot("phone-map", m1, "/coverage#place=1");
await shot("phone-spim", m2, "/admin#overview");
await A.call(`captures/${pending}/delete`, {});
const wide = await user(null, 1600, 900);
await shot("hero-wide", wide, "/", p => p.waitForTimeout(3000));
await browser.close();
