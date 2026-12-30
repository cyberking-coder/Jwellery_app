import { NextResponse, type NextRequest } from "next/server";

/**
 * 1. A page opened directly on a computer is shown inside a phone frame (the /phone page loads the real page in an iframe).
 *    Phones, and visitors who chose the full desktop view, get the page itself.
 * 2. Fast redirect for signed-out visitors. The signature is verified in the app layout and in every server action.
 */
export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl, phone = /Mobi|Android|iPhone|iPad/i.test(req.headers.get("user-agent") ?? "");
  if (req.headers.get("sec-fetch-dest") === "document" && !phone && req.cookies.get("cj_view")?.value !== "wide") {
    const headers = new Headers(req.headers);
    headers.set("x-phone-path", pathname === "/phone" ? "/" : pathname + search);
    return NextResponse.rewrite(new URL("/phone", req.url), { request: { headers } });
  }
  if (pathname === "/phone") return NextResponse.redirect(new URL("/", req.url));
  if (pathname !== "/login" && !req.cookies.has("cj_session")) return NextResponse.redirect(new URL("/login", req.url));
  return NextResponse.next();
}
export const config = { matcher: ["/((?!api|_next|fonts|icon|.*\\.\\w+$).*)"] };
