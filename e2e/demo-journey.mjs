// Runs the client demonstration against a running server: BASE_URL=http://localhost:3000 npm run test:e2e
import { createRequire } from "node:module";
import fs from "node:fs";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const base = process.env.BASE_URL ?? "http://localhost:3000", shots = process.env.SHOTS;
const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true }), page = await ctx.newPage();
await ctx.addCookies([{ name: "cj_view", value: "wide", url: base }]); // full desktop view instead of the phone frame
page.setDefaultTimeout(6000);
const problems = [];
page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
page.on("console", (m) => m.type() === "error" && problems.push(`console: ${m.text()}`));
await ctx.route(/whatsapp\.com/, (r) => r.fulfill({ body: "stub" }));
const shot = async (n) => shots && page.screenshot({ path: `${shots}/${n}.png` });
const dlg = page.getByRole("dialog"), see = (t, l = page) => l.getByText(t, { exact: false }).first().waitFor();
const save = async (name, toast) => { await dlg.getByRole("button", { name, exact: true }).click(); await see(toast); };
const step = (s) => console.log("✓", s);
try {
  await page.goto(`${base}/customers`); assert.match(page.url(), /login/);
  await page.getByLabel("Email or mobile number").fill("owner@chandni.demo"); await page.getByLabel("Password", { exact: true }).fill("wrong");
  await page.getByRole("button", { name: "Log in" }).click(); await see("Incorrect"); await shot("00-login");
  await page.getByLabel("Password", { exact: true }).fill("owner123"); await page.getByRole("button", { name: "Log in" }).click();
  await page.getByRole("heading", { name: "Dashboard" }).waitFor(); await page.waitForTimeout(400); await shot("01-dashboard"); step("login and dashboard");

  await page.getByRole("link", { name: "Customers", exact: true }).first().click(); await page.getByRole("row", { name: /Ritesh/ }).click();
  await see("11.000 g"); await shot("02-ritesh"); step("Ritesh shows 11 g pending");

  await page.getByRole("button", { name: "New order" }).click(); await page.getByLabel("Item name").fill("Demo Necklace"); await page.getByLabel("Gross weight (g)").fill("20"); await page.getByLabel("Required purity").selectOption("90");
  assert.equal(await page.getByTestId("fine").innerText(), "18.000 g"); await page.getByLabel("Making charges (₹)").fill("15000"); await shot("03-order");
  await page.getByRole("button", { name: "Create order" }).click(); await see("18.000 g fine gold required"); await page.waitForURL(/orders\/(?!new)/); const orderUrl = page.url(); await see("29.000 g"); step("order: 18.000 g fine, balance 29 g");

  await page.getByRole("button", { name: "Gold deposit" }).click(); await dlg.getByLabel("Gross weight (g)").fill("10"); await see("19.000 g", dlg); await shot("04-deposit"); await save("Save entry", "10.000 g fine gold deposited"); await see("19.000 g"); step("deposit 10 g, balance 19 g");

  await page.getByRole("button", { name: "Assign to karigar" }).click(); await dlg.getByLabel("Karigar", { exact: true }).selectOption({ label: "Suresh · Necklace & Haar" }); await dlg.getByLabel("Gold weight (g)").fill("20"); await shot("05-issue"); await save("Issue gold", "20.000 g fine gold issued"); await see("In Production"); step("issued 20 g to Suresh");

  await page.getByRole("button", { name: "Record return" }).click(); await dlg.getByLabel("Gross weight (g)").fill("23"); assert.equal(await dlg.getByTestId("fine").innerText(), "20.700 g"); await see("Alloy 2.300 g", dlg); await see("+0.700 g", dlg); await shot("06-return");
  await dlg.getByRole("button", { name: "Save return" }).click(); await see("Verify karigar difference"); await see("0.400 g", dlg); step("return: 20.700 g fine, 2.300 g alloy, +0.700 g");
  await dlg.getByLabel(/Cutting deduction of/).selectOption("accept"); await dlg.getByLabel("Remaining difference").selectOption("adjust"); await dlg.getByLabel("Verification note").fill("Weighed with Suresh"); await shot("07-reconcile"); await save("Verify and close job", "reconciled for Suresh"); step("difference verified");
  await page.waitForTimeout(300); await shot("08-order");

  await page.getByRole("link", { name: "Ledgers" }).click(); await see("Closing balance"); await see("19.000 g Dr"); await shot("09-ledger"); step("customer ledger closes at 19 g Dr");
  const pdf = async (n) => { await page.getByRole("button", { name: "Statement", exact: true }).click(); await dlg.getByRole("button", { name: "Generate PDF" }).click(); await page.getByTestId("pdf-preview").locator("canvas").first().waitFor({ timeout: 30000 }); await page.waitForTimeout(300); await shot(n); const [d] = await Promise.all([page.waitForEvent("download"), dlg.getByRole("button", { name: "Download" }).click()]); const b = fs.readFileSync(await d.path()); assert.equal(b.subarray(0, 5).toString(), "%PDF-"); if (shots) fs.writeFileSync(`${shots}/${n}.pdf`, b); };
  await pdf("10-customer-pdf"); step("customer PDF previewed and downloaded");
  const [wa] = await Promise.all([ctx.waitForEvent("page"), dlg.getByRole("button", { name: "Open WhatsApp Web" }).click()]); const u = new URL(wa.url()); assert.equal(u.searchParams.get("phone"), "919810012345"); assert.match(u.searchParams.get("text"), /^Dear Ritesh,/); await wa.close(); await see("delivery not confirmed", dlg); step("WhatsApp opens with message, marked unconfirmed");
  await dlg.getByRole("button", { name: "Close" }).click();
  await page.getByRole("tab", { name: "Karigar gold" }).click(); await see("To receive from karigar"); await pdf("11-karigar-pdf"); await dlg.getByRole("button", { name: "Close" }).click(); step("karigar ledger and PDF");

  await page.goto(orderUrl); await page.getByRole("button", { name: "Deliver", exact: true }).click(); await see("21.700 g", dlg); await shot("12-delivery"); await save("Save delivery", "delivered to Ritesh"); await see("Delivered"); step("delivery uses actual 23 g return weight");
  await page.getByRole("button", { name: /^DLV-/ }).first().click(); await dlg.getByText("What changed").waitFor(); assert.equal(await dlg.getByRole("table").count(), 0); await dlg.getByText("For accountant").click(); await dlg.getByRole("columnheader", { name: "Debit" }).waitFor(); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/entry.png` }); await dlg.getByRole("button", { name: "Reverse entry" }).click(); await dlg.getByLabel("Reason").fill("Demo correction"); await save("Post reversal", "reversed by"); await see("Ready"); step("reversal restores the order");

  for (const [path, text] of [["/customers", "Ritesh"], ["/orders", "ORD-"], ["/karigars", "Suresh"], ["/jobs?show=verify", "Verify"], ["/transactions", "REV-"], ["/stock", "Stock by purity"], ["/statements", "STM-0001"], ["/reports", "Total"], ["/settings", "Shop details"], ["/demo", "Demo guide"]]) { await page.goto(base + path); await see(text); await page.waitForTimeout(150); await shot(`p-${path.slice(1).split("?")[0]}`); }
  step("every section opens");
  await page.goto(`${base}/reports`);
  for (const b of await page.getByRole("navigation", { name: "Reports" }).getByRole("button").all()) { await b.click(); await page.getByRole("heading", { level: 2, name: await b.innerText() }).waitFor(); }
  const [x] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export Excel" }).click()]); assert.equal(fs.readFileSync(await x.path()).subarray(0, 2).toString(), "PK");
  const [r] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export PDF" }).click()]); assert.equal(fs.readFileSync(await r.path()).subarray(0, 4).toString(), "%PDF"); if (shots) { fs.copyFileSync(await r.path(), `${shots}/report.pdf`); fs.copyFileSync(await x.path(), `${shots}/report.xlsx`); } step("12 reports, Excel and PDF export");

  await page.getByRole("button", { name: /^Account:/ }).click(); await page.getByRole("menuitem", { name: /Switch to Brother/ }).click(); await page.getByRole("button", { name: /Brother/ }).first().waitFor();
  await page.goto(`${base}/stock`); await page.getByRole("button", { name: "Inward" }).click(); await see("Permission needed"); step("Brother is blocked from stock entries");
  assert.deepEqual(problems.filter((p) => !/Incorrect/.test(p)), []); step("no browser errors");
} catch (e) { if (shots) await page.screenshot({ path: `${shots}/FAIL.png` }); console.error("✗", e.message, "\n", problems.join("\n")); process.exitCode = 1; } finally { await browser.close(); }
