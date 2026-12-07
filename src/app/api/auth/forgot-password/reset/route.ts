import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { APP_CONFIG } from "@/config/app.config";

export interface ResetPasswordFieldErrors {
  jawaban_keamanan?: string;
  kata_sandi_baru?: string;
  konfirmasi_kata_sandi_baru?: string;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const nim = String(body?.nim ?? "").trim();
    const jawabanKeamanan = String(body?.jawaban_keamanan ?? "");
    const kataSandiBaru = String(body?.kata_sandi_baru ?? "");
    const konfirmasiKataSandiBaru = String(body?.konfirmasi_kata_sandi_baru ?? "");

    const { auth, messages } = APP_CONFIG;
    const fieldErrors: ResetPasswordFieldErrors = {};

    const trimmedJawaban = jawabanKeamanan.trim();
    if (!trimmedJawaban) {
      fieldErrors.jawaban_keamanan = "Jawaban keamanan wajib diisi";
    }

    if (!kataSandiBaru) {
      fieldErrors.kata_sandi_baru = messages.auth.passwordRequired;
    } else if (kataSandiBaru.length < auth.passwordMinLength) {
      fieldErrors.kata_sandi_baru = messages.auth.passwordMinLength;
    }

    if (!konfirmasiKataSandiBaru) {
      fieldErrors.konfirmasi_kata_sandi_baru = messages.auth.confirmPasswordRequired;
    } else if (kataSandiBaru !== konfirmasiKataSandiBaru) {
      fieldErrors.konfirmasi_kata_sandi_baru = messages.auth.confirmPasswordMismatch;
    }

    if (!nim) {
      return NextResponse.json(
        { ok: false, message: "NIM tidak valid. Silakan ulangi dari awal." },
        { status: 400 }
      );
    }

    if (Object.keys(fieldErrors).length > 0) {
      return NextResponse.json({ ok: false, fieldErrors }, { status: 400 });
    }

    const supabase = createSupabaseServerClient();
    const { data: mahasiswa, error } = await supabase
      .from("mahasiswa")
      .select(
        "nim, jawaban_keamanan_hash, gagal_keamanan_berturut, terkunci_keamanan_hingga"
      )
      .eq("nim", nim)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { ok: false, message: "Terjadi gangguan pada server." },
        { status: 500 }
      );
    }

    if (!mahasiswa) {
      return NextResponse.json(
        { ok: false, fieldErrors: { jawaban_keamanan: "NIM tidak terdaftar" } },
        { status: 404 }
      );
    }

    // Cek pembatasan 5x percobaan salah berturut-turut (NFR-SEC-06)
    if (
      mahasiswa.terkunci_keamanan_hingga &&
      new Date(mahasiswa.terkunci_keamanan_hingga) > new Date()
    ) {
      return NextResponse.json(
        { ok: false, message: messages.auth.accountLocked },
        { status: 429 }
      );
    }

    // Normalisasi jawaban ke huruf kecil dan trim sebelum dicocokkan dengan hash
    const isAnswerValid = await bcrypt.compare(
      trimmedJawaban.toLowerCase(),
      mahasiswa.jawaban_keamanan_hash
    );

    if (!isAnswerValid) {
      const nextFailed = (mahasiswa.gagal_keamanan_berturut ?? 0) + 1;
      const shouldLock = nextFailed >= auth.maxFailedAttempts;
      const lockUntil = shouldLock
        ? new Date(Date.now() + auth.lockoutMinutes * 60 * 1000).toISOString()
        : null;

      await supabase
        .from("mahasiswa")
        .update({
          gagal_keamanan_berturut: shouldLock ? 0 : nextFailed,
          terkunci_keamanan_hingga: lockUntil,
        })
        .eq("nim", nim);

      if (shouldLock) {
        return NextResponse.json(
          { ok: false, message: messages.auth.accountLocked },
          { status: 429 }
        );
      }

      return NextResponse.json(
        {
          ok: false,
          fieldErrors: { jawaban_keamanan: "Jawaban keamanan tidak sesuai" },
        },
        { status: 400 }
      );
    }

    const kataSandiHashBaru = await bcrypt.hash(kataSandiBaru, 10);

    const { error: updateError } = await supabase
      .from("mahasiswa")
      .update({
        kata_sandi_hash: kataSandiHashBaru,
        gagal_keamanan_berturut: 0,
        terkunci_keamanan_hingga: null,
        gagal_login_berturut: 0,
        terkunci_login_hingga: null,
      })
      .eq("nim", nim);

    if (updateError) {
      return NextResponse.json(
        { ok: false, message: "Gagal memperbarui kata sandi." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: messages.auth.resetSuccess,
      redirectTo: "/login?status=reset",
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Permintaan tidak valid." },
      { status: 400 }
    );
  }
}