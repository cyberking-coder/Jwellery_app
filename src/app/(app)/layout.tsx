import { redirect } from "next/navigation";
import { getSession } from "@/lib/server/session";
import { Shell } from "@/components/views/shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  return <Shell session={session}>{children}</Shell>;
}
