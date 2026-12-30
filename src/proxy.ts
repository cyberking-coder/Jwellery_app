import { NextResponse, type NextRequest } from "next/server";

/** Fast redirect for signed-out visitors. The signature is verified in the app layout and in every server action. */
export function proxy(req: NextRequest) {
  if (!req.cookies.has("cj_session")) return NextResponse.redirect(new URL("/login", req.url));
  return NextResponse.next();
}
export const config = { matcher: ["/((?!login|api|_next|fonts|icon|.*\\.\\w+$).*)"] };
