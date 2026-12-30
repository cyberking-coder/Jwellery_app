import { headers } from "next/headers";
import { PhoneStage } from "./stage";

/** Reached only through the rewrite in proxy.ts, which sets the path to show. */
export default async function PhonePage() {
  return <PhoneStage path={(await headers()).get("x-phone-path") ?? "/"} />;
}
