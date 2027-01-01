"use client";
import { useSyncExternalStore } from "react";
import { Smartphone } from "lucide-react";
import { Button } from "@/components/ui";
import { setView } from "@/lib/view";

const none = () => () => {};
/** Goes back to the phone frame. Shown only in the full view on a computer: not inside the frame, and not on a real phone. */
export function PhoneViewButton({ className }: { className?: string }) {
  const show = useSyncExternalStore(none, () => window.parent === window && !/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent), () => false);
  return show && <Button variant="gold" className={className} onClick={() => setView("phone")}><Smartphone />Phone view</Button>;
}
