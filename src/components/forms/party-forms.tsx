"use client";
import { useRouter } from "next/navigation";
import { WORK_TYPES } from "@/lib/domain/schemas";
import { todayISO, useDb } from "@/lib/store";
import { closeForm, F, FormDialog, orZero, useCommandForm, type FormApi, type FormProps } from "./core";
import { RulesFields } from "./karigar-forms";

const opening = () => ({ openedOn: todayISO(), openingGold: "", openingGoldSide: "debit", openingCash: "", openingCashSide: "debit" });
const zeros = <T extends { openingGold: string; openingCash: string }>(v: T) => ({ ...v, openingGold: orZero(v.openingGold), openingCash: orZero(v.openingCash) });
type O = ReturnType<typeof opening>;

function OpeningFields<T extends O>({ f, karigar }: { f: FormApi<T>; karigar: boolean }) {
  const who = karigar ? "Karigar" : "Customer";
  const p = f as unknown as FormApi<O>;
  return (
    <fieldset className="col-span-full grid gap-x-4 gap-y-3.5 rounded-lg border p-3.5 sm:grid-cols-2">
      <legend className="px-1 text-[13px] font-medium">Opening balance from the old khata</legend>
      <F f={p} name="openingGold" label="Fine gold (g)" type="weight" placeholder="0.000" />
      <F f={p} name="openingGoldSide" label="Gold position" type="select" options={[{ value: "debit", label: karigar ? "Karigar holds our gold (Dr)" : "Customer owes gold (Dr)" }, { value: "credit", label: `Shop owes ${who.toLowerCase()} (Cr)` }]} />
      <F f={p} name="openingCash" label="Cash (₹)" type="money" placeholder="0" />
      <F f={p} name="openingCashSide" label="Cash position" type="select" options={[{ value: "debit", label: karigar ? "Advance with karigar (Dr)" : "Customer owes cash (Dr)" }, { value: "credit", label: `Shop owes ${who.toLowerCase()} (Cr)` }]} />
      <F f={p} name="openedOn" label="Account opening date" type="date" />
    </fieldset>
  );
}

export function CustomerForm({ id }: FormProps["customer"]) {
  const c = useDb().customers.find((x) => x.id === id), router = useRouter();
  const f = useCommandForm(() => ({ name: c?.name ?? "", mobile: c?.mobile ?? "", address: c?.address ?? "", notes: c?.notes ?? "", status: c?.status ?? "active", ...opening() }),
    (v) => (c ? { type: "customer.update", id: c.id, name: v.name, mobile: v.mobile, address: v.address, notes: v.notes, status: v.status } : { type: "customer.create", ...zeros(v) }),
    (r) => { closeForm(); if (!c) router.push(`/customers/${r.id}`); });
  return (
    <FormDialog f={f} title={c ? `Edit ${c.name}` : "Add customer"} submitLabel={c ? "Save changes" : "Add customer"}>
      <F f={f} name="name" label="Full name" /><F f={f} name="mobile" label="Mobile number" type="tel" placeholder="10 digits" />
      <F f={f} name="address" label="Address" className="col-span-full" />
      {!c && <OpeningFields f={f} karigar={false} />}
      <F f={f} name="status" label="Account status" type="select" options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]} />
      <F f={f} name="notes" label="Notes" type="area" />
    </FormDialog>
  );
}
export function KarigarForm({ id }: FormProps["karigar"]) {
  const db = useDb(), k = db.karigars.find((x) => x.id === id), router = useRouter();
  const f = useCommandForm(() => ({ name: k?.name ?? "", mobile: k?.mobile ?? "", address: k?.address ?? "", notes: k?.notes ?? "", status: k?.status ?? "active", workType: k?.workType ?? "General", rules: k?.rules ?? db.settings.defaultRules, ...opening() }),
    (v) => (k ? { type: "karigar.update", id: k.id, name: v.name, mobile: v.mobile, address: v.address, notes: v.notes, status: v.status, workType: v.workType, rules: v.rules } : { type: "karigar.create", ...zeros(v) }),
    (r) => { closeForm(); if (!k) router.push(`/karigars/${r.id}`); });
  return (
    <FormDialog f={f} title={k ? `Edit ${k.name}` : "Add karigar"} submitLabel={k ? "Save changes" : "Add karigar"}>
      <F f={f} name="name" label="Full name" /><F f={f} name="mobile" label="Mobile number" type="tel" placeholder="10 digits" />
      <F f={f} name="workType" label="Work type" type="select" options={WORK_TYPES} />
      <F f={f} name="status" label="Account status" type="select" options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]} />
      <F f={f} name="address" label="Address" className="col-span-full" />
      <RulesFields rules={f.v.rules} onChange={(rules) => f.set({ rules })} errors={f.errors} />
      {!k && <OpeningFields f={f} karigar />}
      <F f={f} name="notes" label="Notes" type="area" />
    </FormDialog>
  );
}
export function OpeningForm({ partyType, partyId }: FormProps["opening"]) {
  const db = useDb(), p = [...db.customers, ...db.karigars].find((x) => x.id === partyId)!;
  const f = useCommandForm(() => ({ ...opening(), openedOn: p.openedOn }), (v) => ({ type: "party.opening", partyType, partyId, ...zeros(v) }), closeForm);
  return <FormDialog f={f} title="Set opening balance" description={p.name}><OpeningFields f={f} karigar={partyType === "karigar"} /></FormDialog>;
}
