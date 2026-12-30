import { NextResponse } from "next/server";
import { DEMO_MODE, getSession } from "@/lib/server/session";

export const dynamic = "force-dynamic";
/** Reports which backends have credentials. Never returns the values themselves. */
export async function GET() {
  if (!(await getSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const has = (...keys: string[]) => keys.every((k) => !!process.env[k]);
  return NextResponse.json({
    demoMode: DEMO_MODE,
    database: has("SUPABASE_URL", "SUPABASE_ANON_KEY") ? "credentials-found" : "local",
    storage: has("R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET") ? "credentials-found" : "local",
    whatsappApi: has("WHATSAPP_PHONE_ID", "WHATSAPP_TOKEN") ? "credentials-found" : "not-configured",
  });
}
