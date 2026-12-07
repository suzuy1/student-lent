import { NextResponse } from "next/server";
import { APP_CONFIG } from "@/config/app.config";

export async function POST() {
  const response = NextResponse.json({
    ok: true,
    redirectTo: "/login",
  });

  response.cookies.set(APP_CONFIG.auth.sessionCookieName, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });

  return response;
}