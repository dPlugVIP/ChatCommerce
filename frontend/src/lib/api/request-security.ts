import "server-only";

import { NextResponse } from "next/server";

export function rejectUntrustedMutation(request: Request, method: string) {
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return null;

  const origin = request.headers.get("origin");
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",", 1)[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",", 1)[0]?.trim();
  const host = forwardedHost || request.headers.get("host");
  const fetchSite = request.headers.get("sec-fetch-site");

  let trusted = false;
  try {
    const parsedOrigin = new URL(origin ?? "");
    trusted = Boolean(
      origin &&
      host &&
      parsedOrigin.host === host &&
      (!forwardedProto || parsedOrigin.protocol === `${forwardedProto}:`),
    );
  } catch {
    trusted = false;
  }

  if (!trusted || (fetchSite && fetchSite !== "same-origin")) {
    return NextResponse.json(
      {
        type: "about:blank",
        title: "forbidden",
        status: 403,
        detail: "Untrusted request origin.",
      },
      { status: 403 },
    );
  }
  return null;
}
