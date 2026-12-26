// The bill's date and time: defaults to now, can be set to an earlier visit,
// can never be in the future, and reads in Indian time with AM/PM everywhere.
// The browser runs in UTC on purpose, so a zone mix-up shows as a wrong time.
//
// Usage: node e2e/bill-date.mjs   (server already running; see helpers.mjs)
import { chromium } from "playwright";
import { BASE, c, login, watchErrors } from "./helpers.mjs";

const DAY = 86_400_000;
let failed = 0;

function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function step(name, fn) {
  try {
    const note = await fn();
    console.log(`  ${c.ok("✓")} ${name}${note ? c.dim(`  ${note}`) : ""}`);
  } catch (e) {
    failed++;
    console.log(`  ${c.bad("✗")} ${name}\n      ${c.bad(e.message.split("\n")[0])}`);
  }
}

const ist = (d, opts) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", ...opts }).format(d);
/** 21 Dec 2026, in IST. */
const dateText = (d) =>
  `${ist(d, { day: "2-digit" })} ${ist(d, { month: "short" }).slice(0, 3)} ${ist(d, { year: "numeric" })}`;
/** ICU's en-IN spells September "Sept"; compare on the first three letters. */
const norm = (s) => s.replace(/Sept/g, "Sep").replace(/\s+/g, " ");

const browser = await chromium.launch();
const ctx = await browser.newContext({ timezoneId: "UTC", viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const errors = watchErrors(page);

async function openBill(p) {
  await p.goto(`${BASE}/admin/billing`, { waitUntil: "networkidle" });
  await p.click("#pos-service");
  await p.locator('[role="option"]').first().click();
}
const change = (p) => p.getByRole("button", { name: "Change bill date and time" });
const generate = (p) => p.getByRole("button", { name: "Generate Invoice" });
async function setTime(p, h, m, half) {
  await p.getByLabel("Hour").selectOption(String(h));
  await p.getByLabel("Minute").selectOption(String(m));
  await p.getByRole("button", { name: half, exact: true }).click();
}
/** Generates the bill and returns the text of its invoice page. */
async function commit(p) {
  await p.getByRole("button", { name: "Full", exact: true }).click();
  await generate(p).click();
  const link = p.getByRole("link", { name: "View / Print" });
  await link.waitFor({ timeout: 30000 });
  await p.goto(`${BASE}${await link.getAttribute("href")}`, { waitUntil: "networkidle" });
  return norm(await p.locator(".print-sheet").innerText());
}

await login(page, "ADMIN");
console.log(c.b("\nBill date and time"));

await step("a bill left alone is dated now", async () => {
  await openBill(page);
  expect(norm(await page.innerText("main")).includes(`Today, ${dateText(new Date())}`), "line does not say today");
  const text = await commit(page);
  const shown = text.match(/\d{2} \w{3} \d{4}, (\d{1,2}):(\d{2}) (AM|PM)/);
  expect(shown, "no 12-hour time on the invoice");
  const mins = ((+shown[1] % 12) + (shown[3] === "PM" ? 12 : 0)) * 60 + +shown[2];
  const now = +ist(new Date(), { hour: "2-digit", hourCycle: "h23" }) * 60 + +ist(new Date(), { minute: "2-digit" });
  expect((now - mins + 1440) % 1440 <= 2, `invoice says ${shown[0]}`);
  return shown[0];
});

const earlier = new Date(Date.now() - 2 * DAY);
let number = "";
await step("an earlier date and time is what prints on the invoice", async () => {
  await openBill(page);
  await change(page).click();
  if (ist(earlier, { month: "numeric" }) !== ist(new Date(), { month: "numeric" }))
    await page.getByRole("button", { name: "Previous month" }).click();
  await page.getByRole("button", { name: new RegExp(`^${dateText(earlier).replace(/ (\w{3}) /, " $1\\w* ")}$`) }).click();
  await setTime(page, 5, 15, "PM");
  expect((await page.innerText("main")).includes("2 days ago"), "no '2 days ago' tag");
  await page.getByRole("button", { name: "Done" }).click();
  const text = await commit(page);
  expect(text.includes(`${dateText(earlier)}, 5:15 PM`), `invoice: ${text.slice(0, 160)}`);
  number = text.match(/\w+\/\d\d-\d\d\/\d+/)[0];
  return `${number} · ${dateText(earlier)}, 5:15 PM`;
});

await step("the bill register files it under the chosen date", async () => {
  await page.goto(`${BASE}/admin/billing-history/bills?month=${ist(earlier, { year: "numeric" })}-${ist(earlier, { month: "2-digit" })}`, { waitUntil: "networkidle" });
  const row = norm(await page.locator("tr", { hasText: number }).first().innerText());
  expect(row.includes(dateText(earlier).slice(0, 6)) && row.includes("5:15 PM"), row);
});

await step("the income ledger files it under the chosen date", async () => {
  await page.goto(`${BASE}/admin/billing-history`, { waitUntil: "networkidle" });
  const row = norm(await page.locator("tr", { hasText: number }).first().innerText());
  expect(row.includes(dateText(earlier)), row);
});

// Moving to another month must move the bill with it: staff read the month on
// the calendar as the date they have chosen.
const prevMonth = (() => {
  const [y, m, d] = ist(new Date(), { year: "numeric", month: "2-digit", day: "2-digit" }).split("/").reverse().map(Number);
  const last = new Date(Date.UTC(y, m - 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 2, Math.min(d, last), 6));
})();
let backdated = "";
await step("going back a month dates the bill in that month", async () => {
  await openBill(page);
  await change(page).click();
  await page.getByRole("button", { name: "Previous month" }).click();
  await setTime(page, 5, 15, "PM");
  await page.getByRole("button", { name: "Done" }).click();
  const text = await commit(page);
  const want = `${dateText(prevMonth)}, 5:15 PM`;
  expect(text.includes(want), `wanted ${want}, invoice: ${text.slice(0, 160)}`);
  const no = text.match(/\w+\/\d\d-\d\d\/\d+/)[0];
  await page.goto(`${BASE}/admin/billing-history/bills?month=${ist(prevMonth, { year: "numeric" })}-${ist(prevMonth, { month: "2-digit" })}`, { waitUntil: "networkidle" });
  expect((await page.locator("tr", { hasText: no }).count()) === 1, `${no} is not in that month's register`);
  backdated = no;
  return want;
});

await step("a backdated bill can be opened from the dashboard and Billing History", async () => {
  expect(backdated, "no backdated bill was made");
  for (const path of ["/admin/dashboard", `/admin/billing-history?q=${encodeURIComponent(backdated)}`]) {
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    await page.getByRole("link", { name: backdated }).first().click({ timeout: 5000 });
    await page.locator(".print-sheet").waitFor({ timeout: 15000 });
    expect((await page.locator(".print-sheet").innerText()).includes(backdated), `${path} opened another bill`);
  }
});

await step("only the month on show can be picked from", async () => {
  await openBill(page);
  await change(page).click();
  for (let i = 0; i < 12; i++) {
    await page.getByRole("button", { name: "Previous month" }).click();
    const labels = await page
      .locator('[aria-label="Bill date and time"] button[aria-pressed][aria-label]')
      .evaluateAll((els) => els.filter((e) => !e.disabled).map((e) => e.ariaLabel.split(" ").slice(1).join(" ")));
    expect(new Set(labels).size === 1, `mixes ${[...new Set(labels)].join(", ")}`);
  }
});

await step("12 AM and 12 PM are midnight and noon", async () => {
  await openBill(page);
  await change(page).click();
  await page.getByRole("button", { name: "Yesterday" }).click();
  await setTime(page, 12, 5, "AM");
  await page.getByRole("button", { name: "Done" }).click();
  const day = dateText(new Date(Date.now() - DAY));
  expect(norm(await page.innerText("main")).includes(`${day}, 12:05 AM`), "12 AM wrong");
  await change(page).click();
  await setTime(page, 12, 5, "PM");
  expect(norm(await page.innerText("main")).includes(`${day}, 12:05 PM`), "12 PM wrong");
});

await step("Now puts the bill back on the current time", async () => {
  await page.getByRole("button", { name: "Now", exact: true }).click();
  const text = norm(await page.innerText("main"));
  expect(text.includes(`Today, ${dateText(new Date())}`) && !text.includes("12:05 PM"), "did not reset");
});

await step("a time later today blocks the bill", async () => {
  if (+ist(new Date(), { hour: "2-digit", hourCycle: "h23" }) === 23) return "skipped after 11 PM";
  await setTime(page, 11, 59, "PM");
  await page.getByText("This time has not come yet").waitFor({ timeout: 3000 });
  expect(await generate(page).isDisabled(), "Generate Invoice still enabled");
});

await step("days after today cannot be picked", async () => {
  const days = page.locator('[aria-label="Bill date and time"] button[aria-pressed][aria-label]');
  const todayAt = await days.evaluateAll((els) => els.findIndex((e) => e.ariaCurrent === "date"));
  const enabled = await days.evaluateAll((els) => els.map((e) => !e.disabled));
  expect(todayAt >= 0 && enabled.every((on, i) => on === i <= todayAt), "wrong days enabled");
  expect(await page.getByRole("button", { name: "Next month" }).isDisabled(), "next month open");
});

await step("the server refuses a future date from a PC with a wrong clock", async () => {
  const p2 = await ctx.newPage();
  await p2.clock.install({ time: new Date(Date.now() + 5 * DAY) });
  await openBill(p2);
  await change(p2).click();
  await p2.getByRole("button", { name: "Yesterday" }).click();
  await generate(p2).click();
  await p2.getByText("The bill date is in the future").first().waitFor({ timeout: 15000 });
  await p2.close();
});

await step("no console or server errors", async () => {
  expect(errors.all.length === 0, errors.all.slice(0, 3).join(" | "));
});

await step("nothing runs off the side, on a desk screen or a phone", async () => {
  const ctx3 = await browser.newContext({ storageState: await ctx.storageState() });
  const p3 = await ctx3.newPage();
  for (const [name, width, height] of [["desk", 1440, 900], ["phone", 375, 812]]) {
    await p3.setViewportSize({ width, height });
    await openBill(p3);
    if (process.env.E2E_SHOTS) await p3.screenshot({ path: `${process.env.E2E_SHOTS}/${name}-closed.png` });
    await change(p3).click();
    await p3.getByRole("button", { name: "Yesterday" }).click();
    await setTime(p3, 5, 15, "PM");
    const over = await p3.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (process.env.E2E_SHOTS) await p3.screenshot({ path: `${process.env.E2E_SHOTS}/${name}-open.png`, fullPage: true });
    expect(over <= 0, `${name}: page is ${over}px too wide`);
  }
  await ctx3.close();
});

await browser.close();
console.log(failed ? c.bad(`\n${failed} failed`) : c.ok("\nall passed"));
process.exit(failed ? 1 : 0);
