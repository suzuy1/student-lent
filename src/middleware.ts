import { NextResponse, type NextRequest } from "next/server";
import { APP_CONFIG } from "@/config/app.config";

const PROTECTED_PREFIXES = [
  "/beranda",
  "/eksplorasi",
  "/barang",
  "/transaksi",
  "/pesan",
  "/notifikasi",
  "/profil",
  "/mahasiswa",
] as const;

const GUEST_ONLY_PATHS = ["/login", "/daftar", "/lupa-kata-sandi"] as const;

function base64UrlToUint8Array(base64Url: string): Uint8Array {
  const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function hexToUint8Array(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> | null {
  try {
    const bytes = base64UrlToUint8Array(segment);
    const jsonText = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(jsonText);
    return typeof parsed === "object" && parsed !== null ? parsed : null;
  } catch {
    return null;
  }
}

async function isValidSessionToken(token: string, secret: string): Promise<boolean> {
  if (!token || !secret) return false;

  const parts = token.split(".");
  let signedContent = "";
  let payloadSegment = "";
  let signatureSegment = "";

  if (parts.length === 2) {
    [payloadSegment, signatureSegment] = parts;
    signedContent = payloadSegment;
  } else if (parts.length === 3) {
    const [headerSegment, bodySegment, sigSegment] = parts;
    payloadSegment = bodySegment;
    signatureSegment = sigSegment;
    signedContent = `${headerSegment}.${bodySegment}`;
  } else {
    return false;
  }

  try {
    const encoder = new TextEncoder();
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const signatureBytes =
      hexToUint8Array(signatureSegment) ?? base64UrlToUint8Array(signatureSegment);

    const isSignatureValid = await crypto.subtle.verify(
      "HMAC",
      cryptoKey,
      new Uint8Array(signatureBytes),
      encoder.encode(signedContent)
    );

    if (!isSignatureValid) return false;

    const payload = decodeBase64UrlJson(payloadSegment);
    if (!payload || typeof payload.nim !== "string" || !payload.nim) {
      return false;
    }

    if (typeof payload.exp === "number") {
      const expMs = payload.exp > 1e12 ? payload.exp : payload.exp * 1000;
      if (Date.now() >= expMs) return false;
    }

    return true;
  } catch {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isProtectedRoute = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const isGuestOnlyRoute = GUEST_ONLY_PATHS.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );

  if (!isProtectedRoute && !isGuestOnlyRoute) {
    return NextResponse.next();
  }

  const cookieName = APP_CONFIG.auth.sessionCookieName;
  const rawToken = request.cookies.get(cookieName)?.value ?? "";
  const sessionSecret = process.env.SESSION_SECRET ?? "";
  const hasValidSession = await isValidSessionToken(rawToken, sessionSecret);

  if (isProtectedRoute && !hasValidSession) {
    const loginUrl = new URL("/login", request.url);
    const response = NextResponse.redirect(loginUrl);
    if (rawToken) {
      response.cookies.delete(cookieName);
    }
    return response;
  }

  if (isGuestOnlyRoute && hasValidSession) {
    return NextResponse.redirect(new URL("/beranda", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/beranda/:path*",
    "/eksplorasi/:path*",
    "/barang/:path*",
    "/transaksi/:path*",
    "/pesan/:path*",
    "/notifikasi/:path*",
    "/profil/:path*",
    "/mahasiswa/:path*",
    "/login",
    "/daftar",
    "/lupa-kata-sandi",
  ],
};