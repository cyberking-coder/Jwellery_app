// Client journey on a phone, then the phone frame shown on computers: BASE_URL=http://localhost:3000 node e2e/phone.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium, devices } = createRequire(import.meta.url)("playwright");
const base = process.env.BASE_URL ?? "http://localhost:3000", shots = process.env.SHOTS, browser = await chromium.launch(), problems = [];
const { defaultBrowserType: _, ...phone } = devices["iPhone 13"];
const open = async (options) => {
  const ctx = await browser.newContext({ ...options, acceptDownloads: true }), page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => problems.push(e.message)); page.on("console", (m) => m.type() === "error" && problems.push(m.text())); return page;
};
const signIn = async (l) => { await l.getByRole("button", { name: "Owner", exact: true }).click(); await l.getByRole("button", { name: "Log in" }).click(); await l.getByText("Namaste").waitFor(); };
const step = (s) => console.log("✓", s);

async function journey() {
  const page = await open(phone), dlg = page.getByRole("dialog"), tabs = page.getByRole("navigation", { name: "Quick navigation" });
  const see = (t, l = page) => l.getByText(t, { exact: false }).filter({ visible: true }).first().waitFor();
  const shot = async (n) => { await page.waitForTimeout(250); if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
  const add = async (n) => { await page.getByRole("button", { name: "New entry" }).click(); await shot("p-add"); await dlg.getByRole("button", { name: n }).click(); };
  await page.goto(base); assert.equal(await page.locator("iframe").count(), 0); await signIn(page); assert.equal(await page.getByRole("button", { name: "Phone view" }).count(), 0); await page.getByRole("button", { name: "About this screen" }).click(); await dlg.getByText("Shows the whole business").waitFor(); await shot("p-about"); await dlg.getByRole("button", { name: "हिंदी" }).click(); await dlg.getByText("पूरा कारोबार").waitFor(); await shot("p-about-hi"); await dlg.getByRole("button", { name: "English" }).click(); await dlg.getByRole("button", { name: "Close" }).click(); await dlg.waitFor({ state: "detached" }); step("phone opens the app itself, not the frame");
  await tabs.getByRole("link", { name: "Customers" }).click(); await page.getByRole("button", { name: /Ritesh CJ-C001/ }).click(); await see("11.000 g"); await shot("p-ritesh");
  await page.getByRole("button", { name: "New order" }).click(); await page.getByLabel("Item name").fill("Demo Necklace"); await page.getByLabel("Gross weight (g)").fill("20"); await page.getByLabel("Required purity").selectOption("90");
  assert.equal(await page.getByTestId("fine").innerText(), "18.000 g"); await page.getByRole("button", { name: "Create order" }).click(); await page.waitForURL(/orders\/(?!new)/); await see("29.000 g"); await shot("p-order"); step("order booked, 29 g pending");
  await page.getByRole("button", { name: "Gold deposit" }).click(); await dlg.getByLabel("Gross weight (g)").fill("10"); await dlg.getByRole("button", { name: "What is this?" }).click(); await dlg.getByText("pending gold comes down at once").waitFor(); await shot("p-deposit"); await dlg.getByRole("button", { name: "What is this?" }).click(); await dlg.getByRole("button", { name: "Save entry", exact: true }).click(); await see("19.000 g"); step("10 g deposited, 19 g pending");
  await page.getByRole("button", { name: "Assign to karigar" }).click(); await dlg.getByLabel("Karigar", { exact: true }).selectOption({ label: "Suresh · Necklace & Haar" }); await dlg.getByLabel("Gold weight (g)").fill("20"); await dlg.getByRole("button", { name: "Issue gold", exact: true }).click(); await see("In Production");
  await page.getByRole("button", { name: "Record return" }).first().click(); await dlg.getByLabel("Gross weight (g)").fill("23"); assert.equal(await dlg.getByTestId("fine").innerText(), "20.700 g"); await dlg.getByRole("button", { name: "Save return" }).click(); await see("Verify karigar difference"); await shot("p-verify");
  await dlg.getByLabel(/Cutting deduction of/).selectOption("accept"); await dlg.getByLabel("Remaining difference").selectOption("adjust"); await dlg.getByLabel("Verification note").fill("Weighed"); await dlg.getByRole("button", { name: "Verify and close job" }).click(); await dlg.waitFor({ state: "detached" }); step("karigar issue, 23 g return and verification");
  await add("Generate statement"); await shot("p-statement"); await dlg.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Search" }).click(); await page.getByLabel("Search everything").filter({ visible: true }).fill("Suresh"); await page.getByRole("option", { name: /Suresh/ }).first().click(); await page.waitForURL(/karigars\//); await shot("p-suresh"); step("+ sheet and search");
  for (const [n, h] of [["Karigar jobs", "Karigar jobs"], ["Transactions", "Transactions"], ["Gold & silver stock", "Gold & silver stock"], ["Ledgers", "Ledgers"], ["Statements", "Statements"], ["Reports", "Reports"], ["Settings", "Settings"], ["Demo guide", "Demo guide"]]) {
    await page.getByRole("button", { name: "Open menu" }).click(); if (n === "Karigar jobs") await shot("p-menu"); await dlg.getByRole("link", { name: n }).click(); await page.getByRole("heading", { name: h, exact: true, level: 1 }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${n} is wider than the phone`);
  }
  step("menu opens every section, none wider than the phone");
  await page.getByRole("button", { name: "Open menu" }).click(); await dlg.getByRole("button", { name: "Switch to Brother" }).click(); await see("Now using the Brother account"); await dlg.waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Open menu" }).click(); await dlg.getByText("Owner’s Brother").waitFor(); await dlg.getByRole("button", { name: "Log out" }).click(); await page.waitForURL(/login/); step("switch user and log out");
}
async function frame() {
  const page = await open({ viewport: { width: 1920, height: 1000 } }), app = page.frameLocator("iframe");
  await page.goto(base); await signIn(app); await app.getByRole("link", { name: "Customers", exact: true }).first().click(); await app.getByRole("button", { name: /Ritesh CJ-C001/ }).click(); await app.getByText("Current fine gold balance").waitFor();
  await page.waitForURL(/customers\/.+/); await page.reload(); await app.getByText("Current fine gold balance").waitFor(); step("computer: phone frame, refresh stays on the page");
  await app.getByRole("button", { name: "Open menu" }).click(); await app.getByRole("button", { name: "Desktop view" }).click(); await page.getByRole("link", { name: "Dashboard", exact: true }).waitFor(); assert.equal(await page.locator("iframe").count(), 0);
  const back = page.getByRole("button", { name: "Phone view" }).filter({ visible: true });
  for (const width of [1920, 1366, 1024, 800, 500]) { // the way back is in sight at every window size
    await page.setViewportSize({ width, height: 800 }); await back.waitFor(); const b = await back.boundingBox(); assert.ok(b.x >= 0 && b.x + b.width <= width, `Phone view is cut off at ${width}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `page is too wide at ${width}`); if (shots) await page.screenshot({ path: `${shots}/w-${width}.png` });
  }
  await back.click(); await page.locator("iframe").waitFor(); await page.setViewportSize({ width: 1920, height: 1000 }); await app.getByText("Current fine gold balance").waitFor(); assert.equal(await app.getByRole("button", { name: "Phone view" }).count(), 0);
  await page.context().clearCookies({ name: "cj_session" }); await page.context().addCookies([{ name: "cj_view", value: "wide", url: base }]); await page.goto(`${base}/login`); await back.click(); await app.getByRole("button", { name: "Log in" }).waitFor(); step("computer: desktop view, and back from any window size or the login page");
}
async function guide() { // the explanation beside the phone follows whatever is open
  const page = await open({ viewport: { width: 1366, height: 768 } }), app = page.frameLocator("iframe"), side = page.getByRole("region", { name: "About this screen" }), dlg = app.getByRole("dialog");
  const says = (t, level = 1) => side.getByRole(level ? "heading" : "paragraph").filter({ hasText: t }).first().waitFor(), at = async (n) => { if (shots) { await page.waitForTimeout(300); await page.screenshot({ path: `${shots}/g-${n}.png` }); } };
  const fits = async (n) => assert.ok(await side.evaluate((e) => [...e.children].every((c) => c.scrollHeight <= c.clientHeight + 1)), `${n}: explanation needs scrolling at 1366 x 768`);
  await page.setViewportSize({ width: 1920, height: 1000 }); await page.goto(base); await says("Sign in"); await signIn(app); await says("Home");
  const menu = async (n) => { await app.getByRole("button", { name: "Open menu" }).click(); await dlg.getByRole("link", { name: n }).click(); };
  for (const n of ["Customers", "Orders", "Karigars", "Karigar jobs", "Transactions", "Gold & silver stock", "Ledgers", "Statements", "Reports", "Settings", "Demo guide"]) { await menu(n); await says(n); }
  await menu("Ledgers"); await app.getByRole("tab", { name: "Cash book" }).click(); await says("All money received and paid", 0);
  await menu("Reports"); await app.getByLabel("Report", { exact: true }).selectOption("making"); await says("less making paid to karigars", 0);
  for (const [button, title] of [["Record gold deposit", "Gold deposit"], ["Issue gold to karigar", "Issue gold to karigar"], ["Record gold return", "Gold return"], ["Record delivery", "Delivery"], ["Customer cash entry", "Customer cash"], ["Karigar payment", "Karigar payment"], ["Add customer", "Customer details"], ["Add karigar", "Karigar details"], ["Generate statement", "Make a statement"]]) {
    await app.getByRole("button", { name: "New entry" }).click(); await says("New entry"); await dlg.getByRole("button", { name: button }).click(); await says(title);
    if (title === "Gold return") { await page.setViewportSize({ width: 1366, height: 768 }); await fits(title); await at("return"); await page.setViewportSize({ width: 1920, height: 1000 }); }
    await dlg.getByRole("button", { name: "Close" }).click(); await says("Reports");
  }
  await app.getByRole("link", { name: "Customers", exact: true }).first().click(); await says("Customers"); await app.getByRole("button", { name: /Ritesh CJ-C001/ }).click(); await says("Customer account"); await app.getByRole("tab", { name: /Gold transactions/ }).click(); await says("Every gold deposit, booking and delivery", 0);
  await page.setViewportSize({ width: 1366, height: 768 }); await fits("Customer account"); await at("customer");
  await side.getByRole("button", { name: "हिंदी" }).click(); await says("ग्राहक का खाता"); await says("सोने की हर जमा", 0); await fits("Customer account in Hindi"); await at("customer-hi"); await page.setViewportSize({ width: 1920, height: 1000 });
  await app.getByRole("button", { name: "New entry" }).click(); await dlg.getByRole("button", { name: "Record gold return" }).click(); await says("कारीगर से वापसी"); await page.setViewportSize({ width: 1366, height: 768 }); await fits("Gold return in Hindi"); await at("return-hi"); await page.setViewportSize({ width: 1920, height: 1000 });
  await dlg.getByRole("button", { name: "What is this?" }).click(); await dlg.getByText("मजदूरी और कटिंग").waitFor(); await dlg.getByRole("button", { name: "English" }).click(); await says("Gold return"); step("Hindi and English switch together in the panel and the phone"); step("side panel explains every section, tab and form");
}
async function smallLaptop() { // the frame is scaled down here, so click by real mouse position
  const page = await open({ viewport: { width: 1366, height: 680 } }), app = page.frameLocator("iframe"); await page.goto(base); await app.getByRole("button", { name: "Owner", exact: true }).waitFor();
  const box = await page.locator("iframe").boundingBox(), body = await page.locator(".phone-body").boundingBox(); assert.ok(body.y >= 0 && body.y + body.height <= 680, "phone fits the screen");
  const click = async (l) => { const p = await l.evaluate((e) => { const r = e.getBoundingClientRect(); return [(r.x + r.width / 2) / innerWidth, (r.y + r.height / 2) / innerHeight]; }); await page.mouse.click(box.x + p[0] * box.width, box.y + p[1] * box.height); };
  await click(app.getByRole("button", { name: "Owner", exact: true })); await click(app.getByRole("button", { name: "Log in" })); await app.getByText("Namaste").waitFor(); await page.waitForTimeout(400); if (shots) await page.screenshot({ path: `${shots}/p-laptop.png` }); step("small laptop: frame fits and takes clicks");
}
try { await Promise.all([journey(), frame(), guide(), smallLaptop()]); assert.deepEqual(problems, []); step("no browser errors"); } catch (e) { console.error("✗", e.message, problems); process.exitCode = 1; } finally { await browser.close(); }
