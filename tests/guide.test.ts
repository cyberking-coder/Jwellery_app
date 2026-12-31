import { expect, it } from "vitest";
import { guideKeys, topicFor } from "@/lib/guide";
import { SCREENS_HI, SHEETS_HI, TABS_HI } from "@/lib/guide-hi";
import { REPORTS } from "@/lib/domain/reports";

it("every report has its own explanation", () => { for (const r of REPORTS) expect(guideKeys.tabs).toContain(`Reports/${r.id}`); });
it("a form is explained before the screen behind it", () => {
  const at = { path: "/customers/1", form: "", tab: "Customer account/gold", sheet: "" };
  expect(topicFor(at)).toMatchObject({ title: "Customer account", tab: { label: "Gold transactions" } });
  expect(topicFor({ ...at, form: "deposit" }).title).toBe("Gold deposit");
  expect(topicFor({ ...at, path: "/orders/new", tab: "" }).title).toBe("New order");
});
it("Hindi covers everything the English text does", () => {
  expect(Object.keys(SCREENS_HI).sort()).toEqual([...guideKeys.screens].sort());
  expect(Object.keys(TABS_HI).sort()).toEqual([...guideKeys.tabs].sort());
  expect(Object.keys(SHEETS_HI).sort()).toEqual([...guideKeys.sheets].sort());
  expect(topicFor({ path: "/reports", form: "", tab: "Reports/making", sheet: "" }, "hi")).toMatchObject({ title: "रिपोर्ट", english: "Reports", tab: { label: "Profit and making charges" } });
});
