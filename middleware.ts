import { NextResponse, type NextRequest } from "next/server";
export function middleware(request: NextRequest) {
  if (
    process.env.DIGEST_DESKTOP === "1" &&
    !/^127\.0\.0\.1:\d+$/.test(request.headers.get("host") || "")
  )
    return new NextResponse("Invalid host", { status: 403 });
  const response = NextResponse.next();
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
