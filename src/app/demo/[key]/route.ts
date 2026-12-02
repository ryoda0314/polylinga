import { type NextRequest, NextResponse } from "next/server";
import { demoKeyFits, demoLang, demoToken } from "@/lib/demo";

// Never cached, never indexed, and the key never sent on as a referrer.
const HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" };

/**
 * /demo/<key>?lang=ko: signs this browser into that language's shared demo account (src/lib/demo.ts) and opens 浴びる,
 * through the same /auth/confirm a mailed link uses. Without the right key it is not there at all.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/demo/[key]">) {
  const { key } = await ctx.params;
  if (!demoKeyFits(key)) return new NextResponse("Not found", { status: 404, headers: HEADERS });
  const origin = request.nextUrl.origin;
  const token = await demoToken(demoLang(request.nextUrl.searchParams.get("lang")));
  const to = token
    ? `${origin}/auth/confirm?${new URLSearchParams({ token_hash: token, type: "magiclink", next: "/app" })}`
    : `${origin}/login?error=1`;
  return NextResponse.redirect(to, { headers: HEADERS });
}
