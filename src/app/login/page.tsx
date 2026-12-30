import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DEMO_MODE, getSession } from "@/lib/server/session";
import { LoginForm } from "./form";

export const metadata: Metadata = { title: "Sign in" };
export default async function LoginPage() {
  if (await getSession()) redirect("/");
  return <LoginForm demo={DEMO_MODE} />;
}
