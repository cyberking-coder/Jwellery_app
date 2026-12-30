"use client";
import { Toaster } from "sonner";
import { usePhone } from "@/lib/view";

/** Bottom corner on computers. On phones: one short message over the top bar, clear of the form being filled in. */
export function Toasts() {
  const phone = usePhone();
  return <Toaster position={phone ? "top-center" : "bottom-right"} visibleToasts={phone ? 1 : 3} duration={phone ? 2800 : 4000} mobileOffset={{ top: "max(6px, env(safe-area-inset-top))", left: 10, right: 10 }}
    toastOptions={{ classNames: { toast: "!rounded-lg !border-line !font-sans !text-ink !shadow-lg max-md:!py-2.5", description: "!text-muted" } }} />;
}
