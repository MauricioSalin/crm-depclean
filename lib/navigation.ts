type SearchParamValue = string | string[] | undefined
type SearchParamsRecord = Record<string, SearchParamValue>

export const AUTH_REDIRECT_PARAM = "redirectTo"

export const getFirstSearchParam = (value: SearchParamValue) => (Array.isArray(value) ? value[0] : value)

export const isSafeInternalPath = (value?: string | null): value is string => {
  if (!value) return false
  if (!value.startsWith("/") || value.startsWith("//")) return false
  if (value.includes("\\") || value.includes("\u0000")) return false
  return true
}

export const getSafeReturnTo = (value: string | null | undefined, fallback: string) =>
  isSafeInternalPath(value) ? value : fallback

const isAuthPath = (value: string) => {
  const pathname = value.split(/[?#]/, 1)[0]
  return pathname === "/login" || pathname === "/resetar-senha"
}

export const getPostLoginPath = (search: string, fallback = "/") => {
  const params = new URLSearchParams(search)
  if (typeof window !== "undefined" && window.location.hostname === "login.depcleanrs.com.br") {
    const next = params.get("redirectTo")
    if (isSafeInternalPath(next) && next.startsWith("/portal?")) return next
    const portalParams = new URLSearchParams({
      target: params.get("portal") === "frotas" || next?.startsWith("/frotas") ? "frotas" : "condominios",
    })
    if (isSafeInternalPath(next) && !isAuthPath(next)) portalParams.set("redirectTo", next)
    return `/portal?${portalParams}`
  }
  const redirectTo = params.get(AUTH_REDIRECT_PARAM)

  return isSafeInternalPath(redirectTo) && !isAuthPath(redirectTo)
    ? redirectTo
    : params.get("portal") === "frotas"
      ? "/frotas"
      : fallback
}

export const buildLoginHref = (redirectTo?: string | null, options?: { sessionExpired?: boolean }) => {
  const params = new URLSearchParams()

  if (isSafeInternalPath(redirectTo) && !isAuthPath(redirectTo)) {
    params.set(AUTH_REDIRECT_PARAM, redirectTo)
  }

  if (options?.sessionExpired) {
    params.set("sessionExpired", "1")
  }

  const query = params.toString()
  if (typeof window !== "undefined" && /(^|\.)depcleanrs\.com\.br$/.test(window.location.hostname)) {
    if (
      window.location.hostname === "frotas.depcleanrs.com.br" ||
      redirectTo?.startsWith("/frotas") ||
      (redirectTo?.startsWith("/portal?") &&
        new URLSearchParams(redirectTo.slice(8)).get("target") === "frotas")
    )
      params.set("portal", "frotas")
    return `https://login.depcleanrs.com.br/login?${params}`
  }
  return `/login${query ? `?${query}` : ""}`
}

export const withReturnTo = (href: string, returnTo?: string | null) => {
  if (!isSafeInternalPath(returnTo)) return href

  const [pathAndSearch, hash = ""] = href.split("#", 2)
  const [pathname, search = ""] = pathAndSearch.split("?", 2)
  const params = new URLSearchParams(search)
  params.set("returnTo", returnTo)
  const query = params.toString()

  return `${pathname}${query ? `?${query}` : ""}${hash ? `#${hash}` : ""}`
}

export const buildPathWithSearchParams = (
  pathname: string,
  searchParams: URLSearchParams | ReadonlyURLSearchParams,
  updates?: Record<string, string | null | undefined>,
) => {
  const params = new URLSearchParams(searchParams.toString())

  for (const [key, value] of Object.entries(updates ?? {})) {
    if (value === null || value === undefined || value === "") {
      params.delete(key)
    } else {
      params.set(key, value)
    }
  }

  const query = params.toString()
  return `${pathname}${query ? `?${query}` : ""}`
}

export const buildPathWithSearchRecord = (
  pathname: string,
  searchParams: SearchParamsRecord | null | undefined,
  updates?: Record<string, string | null | undefined>,
) => {
  const params = new URLSearchParams()

  for (const [key, value] of Object.entries(searchParams ?? {})) {
    const firstValue = getFirstSearchParam(value)
    if (firstValue) params.set(key, firstValue)
  }

  for (const [key, value] of Object.entries(updates ?? {})) {
    if (value === null || value === undefined || value === "") {
      params.delete(key)
    } else {
      params.set(key, value)
    }
  }

  const query = params.toString()
  return `${pathname}${query ? `?${query}` : ""}`
}

type ReadonlyURLSearchParams = {
  toString: () => string
}
