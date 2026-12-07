import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { APP_CONFIG } from "@/config/app.config";
import { signSession } from "@/lib/session";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const nim = String(body?.nim ?? "").trim();
    const kataSandi = String(body?.kata_sandi ?? "");

    const fieldErrors: { nim?: string; kata_sandi?: string } = {};
    if (!nim) {
      fieldErrors.nim = APP_CONFIG.messages.auth.nimRequired;
    }
    if (!kataSandi) {
      fieldErrors.kata_sandi = APP_CONFIG.messages.auth.passwordRequired;
    }

    if (Object.keys(fieldErrors).length > 0) {
      return NextResponse.json({ ok: false, fieldErrors }, { status: 400 });
    }

    const supabase = createSupabaseServerClient();
    const { data: mahasiswa, error } = await supabase
      .from("mahasiswa")
      .select(
        "nim, nama_lengkap, fakultas_prodi, kata_sandi_hash, gagal_login_berturut, terkunci_login_hingga"
      )
      .eq("nim", nim)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { ok: false, message: "Terjadi gangguan pada server." },
        { status: 500 }
      );
    }

    // Jika NIM tidak terdaftar, kembalikan pesan seragam agar tidak membocorkan eksistensi NIM
    if (!mahasiswa) {
      return NextResponse.json(
        { ok: false, message: APP_CONFIG.messages.auth.invalidCredentials },
        { status: 401 }
      );
    }

    // Cek status lockout sementara (NFR-SEC-06)
    if (
      mahasiswa.terkunci_login_hingga &&
      new Date(mahasiswa.terkunci_login_hingga) > new Date()
    ) {
      return NextResponse.json(
        { ok: false, message: APP_CONFIG.messages.auth.accountLocked },
        { status: 429 }
      );
    }

    const isPasswordValid = await bcrypt.compare(kataSandi, mahasiswa.kata_sandi_hash);

    if (!isPasswordValid) {
      const nextFailed = (mahasiswa.gagal_login_berturut ?? 0) + 1;
      const shouldLock = nextFailed >= APP_CONFIG.auth.maxFailedAttempts;
      const lockUntil = shouldLock
        ? new Date(Date.now() + APP_CONFIG.auth.lockoutMinutes * 60 * 1000).toISOString()
        : null;

      await supabase
        .from("mahasiswa")
        .update({
          gagal_login_berturut: shouldLock ? 0 : nextFailed,
          terkunci_login_hingga: lockUntil,
        })
        .eq("nim", nim);

      return NextResponse.json(
        {
          ok: false,
          message: shouldLock
            ? APP_CONFIG.messages.auth.accountLocked
            : APP_CONFIG.messages.auth.invalidCredentials,
        },
        { status: shouldLock ? 429 : 401 }
      );
    }

    // Reset counter gagal login saat berhasil masuk
    await supabase
      .from("mahasiswa")
      .update({
        gagal_login_berturut: 0,
        terkunci_login_hingga: null,
      })
      .eq("nim", nim);

    const token = signSession({
      nim: mahasiswa.nim,
      nama_lengkap: mahasiswa.nama_lengkap,
      fakultas_prodi: mahasiswa.fakultas_prodi,
    });

    const response = NextResponse.json({
      ok: true,
      redirectTo: "/beranda",
    });

    response.cookies.set(APP_CONFIG.auth.sessionCookieName, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: APP_CONFIG.auth.sessionMaxAgeSeconds,
    });

    return response;
  } catch {
    return NextResponse.json(
      { ok: false, message: "Permintaan tidak valid." },
      { status: 400 }
    );
  }
}