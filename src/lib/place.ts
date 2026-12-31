"use client";
import * as React from "react";
import { create } from "zustand";
import type { Place } from "./guide";

const EVENT = "chandni:place";
/** The tab that is open on the current screen, as "<tab group>/<tab id>". */
export const useOpenTab = create<{ tab: string }>(() => ({ tab: "" }));
export function useGuideTab(group: string, id: string) {
  React.useEffect(() => { const tab = `${group}/${id}`; useOpenTab.setState({ tab }); return () => { if (useOpenTab.getState().tab === tab) useOpenTab.setState({ tab: "" }); }; }, [group, id]);
}
/** App side: tells the page around the phone frame what is open. */
let last: Place | null = null;
export function announcePlace(place: Place) {
  if (window.parent === window) return;
  const send = () => window.parent.postMessage({ type: EVENT, place: last }, location.origin);
  // The frame asks once when it is ready, in case the app loaded first.
  if (!last) window.addEventListener("message", (e) => { if (e.origin === location.origin && e.data?.type === `${EVENT}:ask`) send(); });
  last = place; send();
}
/** Frame side: follows what is open in the app. */
export function usePlace(path: string) {
  const [place, setPlace] = React.useState<Place>({ path: path.split("?")[0], form: "", tab: "", sheet: "" });
  React.useEffect(() => {
    const on = (e: MessageEvent) => { if (e.origin === location.origin && e.data?.type === EVENT) setPlace(e.data.place); };
    window.addEventListener("message", on);
    window.frames[0]?.postMessage({ type: `${EVENT}:ask` }, location.origin);
    return () => window.removeEventListener("message", on);
  }, []);
  return place;
}
