import { expect, it } from "vitest";
import { guideKeys, topicFor } from "@/lib/guide";
import { REPORTS } from "@/lib/domain/reports";

it("every report has its own explanation", () => { for (const r of REPORTS) expect(guideKeys.tabs).toContain(`Reports/${r.id}`); });
it("a form is explained before the screen behind it", () => {
  const at = { path: "/customers/1", form: "", tab: "Customer account/gold", sheet: "" };
  expect(topicFor(at)).toMatchObject({ title: "Customer account", tab: { label: "Gold transactions" } });
  expect(topicFor({ ...at, form: "deposit" }).title).toBe("Gold deposit");
  expect(topicFor({ ...at, path: "/orders/new", tab: "" }).title).toBe("New order");
});
