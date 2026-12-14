import { NextRequest, NextResponse } from "next/server"

export function proxy(request: NextRequest) {
  const host = request.nextUrl.hostname,
    path = request.nextUrl.pathname
  if (host === "depclean-frotas-preview.vercel.app" && path === "/")
    return NextResponse.redirect(new URL("/frotas", request.url))
  if (path === "/login" && host !== "login.depcleanrs.com.br" && /(^|\.)depcleanrs\.com\.br$/.test(host)) {
    const url = new URL("https://login.depcleanrs.com.br/login")
    url.search = request.nextUrl.search
    if (host === "frotas.depcleanrs.com.br") url.searchParams.set("portal", "frotas")
    return NextResponse.redirect(url)
  }
  if (host === "login.depcleanrs.com.br" && path === "/")
    return NextResponse.redirect(new URL("/login" + request.nextUrl.search, request.url))
  if (host === "frotas.depcleanrs.com.br" && path === "/")
    return NextResponse.redirect(new URL("/frotas", request.url))
  return NextResponse.next()
}
export const config = { matcher: ["/", "/login"] }
