import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { APP_CONFIG } from "@/config/app.config";

export interface RegisterFieldErrors {
  nim?: string;
  nama_lengkap?: string;
  fakultas_prodi?: string;
  no_whatsapp?: string;
  pertanyaan_keamanan?: string;
  jawaban_keamanan?: string;
  kata_sandi?: string;
  konfirmasi_kata_sandi?: string;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const nim = String(body?.nim ?? "").trim();
    const namaLengkap = String(body?.nama_lengkap ?? "").trim();
    const fakultasProdi = String(body?.fakultas_prodi ?? "").trim();
    const noWhatsapp = String(body?.no_whatsapp ?? "").trim();
    const pertanyaanKeamanan = String(body?.pertanyaan_keamanan ?? "").trim();
    const jawabanKeamanan = String(body?.jawaban_keamanan ?? "");
    const kataSandi = String(body?.kata_sandi ?? "");
    const konfirmasiKataSandi = String(body?.konfirmasi_kata_sandi ?? "");

    const fieldErrors: RegisterFieldErrors = {};
    const { auth, messages } = APP_CONFIG;

    // 1. Validasi NIM
    const nimRegex = new RegExp(`^[0-9]{${auth.nimMinDigits},${auth.nimMaxDigits}}$`);
    if (!nim) {
      fieldErrors.nim = messages.auth.nimRequired;
    } else if (!nimRegex.test(nim)) {
      fieldErrors.nim = messages.auth.nimInvalidFormat;
    }

    // 2. Validasi Nama Lengkap
    if (!namaLengkap) {
      fieldErrors.nama_lengkap = messages.auth.namaRequired;
    } else if (namaLengkap.length > auth.namaMaxLength) {
      fieldErrors.nama_lengkap = `Nama lengkap maksimal ${auth.namaMaxLength} karakter`;
    }

    // 3. Validasi Fakultas / Prodi
    if (!fakultasProdi) {
      fieldErrors.fakultas_prodi = messages.auth.fakultasProdiRequired;
    }

    // 4. Validasi Nomor WhatsApp (08 atau +628, total 10-15 karakter/digit sesuai format seluler Indonesia)
    const waRegex = /^(\+628|08)[0-9]{8,13}$/;
    if (!noWhatsapp) {
      fieldErrors.no_whatsapp = messages.auth.whatsappRequired;
    } else if (!waRegex.test(noWhatsapp)) {
      fieldErrors.no_whatsapp = messages.auth.whatsappInvalidFormat;
    }

    // 5. Validasi Pertanyaan & Jawaban Keamanan
    if (!pertanyaanKeamanan) {
      fieldErrors.pertanyaan_keamanan = messages.auth.pertanyaanRequired;
    }

    const trimmedJawaban = jawabanKeamanan.trim();
    if (!trimmedJawaban) {
      fieldErrors.jawaban_keamanan = messages.auth.jawabanRequired;
    } else if (trimmedJawaban.length < auth.jawabanMinLength) {
      fieldErrors.jawaban_keamanan = messages.auth.jawabanMinLength;
    } else if (trimmedJawaban.length > auth.jawabanMaxLength) {
      fieldErrors.jawaban_keamanan = `Jawaban keamanan maksimal ${auth.jawabanMaxLength} karakter`;
    }

    // 6. Validasi Kata Sandi & Konfirmasi
    if (!kataSandi) {
      fieldErrors.kata_sandi = messages.auth.passwordRequired;
    } else if (kataSandi.length < auth.passwordMinLength) {
      fieldErrors.kata_sandi = messages.auth.passwordMinLength;
    }

    if (!konfirmasiKataSandi) {
      fieldErrors.konfirmasi_kata_sandi = messages.auth.confirmPasswordRequired;
    } else if (kataSandi !== konfirmasiKataSandi) {
      fieldErrors.konfirmasi_kata_sandi = messages.auth.confirmPasswordMismatch;
    }

    if (Object.keys(fieldErrors).length > 0) {
      return NextResponse.json({ ok: false, fieldErrors }, { status: 400 });
    }

    const supabase = createSupabaseServerClient();

    // Cek keunikan NIM (BR-02)
    const { data: existing, error: selectError } = await supabase
      .from("mahasiswa")
      .select("nim")
      .eq("nim", nim)
      .maybeSingle();

    if (selectError) {
      return NextResponse.json(
        { ok: false, message: "Terjadi gangguan pada server." },
        { status: 500 }
      );
    }

    if (existing) {
      return NextResponse.json(
        {
          ok: false,
          fieldErrors: { nim: messages.auth.nimAlreadyRegistered },
        },
        { status: 409 }
      );
    }

    // Hash kata sandi & jawaban keamanan (dinormalisasi ke huruf kecil & di-trim)
    const kataSandiHash = await bcrypt.hash(kataSandi, 10);
    const jawabanKeamananHash = await bcrypt.hash(trimmedJawaban.toLowerCase(), 10);

    const { error: insertError } = await supabase.from("mahasiswa").insert({
      nim,
      nama_lengkap: namaLengkap,
      fakultas_prodi: fakultasProdi,
      no_whatsapp: noWhatsapp,
      pertanyaan_keamanan: pertanyaanKeamanan,
      jawaban_keamanan_hash: jawabanKeamananHash,
      kata_sandi_hash: kataSandiHash,
    });

    if (insertError) {
      if (insertError.code === "23505") {
        return NextResponse.json(
          {
            ok: false,
            fieldErrors: { nim: messages.auth.nimAlreadyRegistered },
          },
          { status: 409 }
        );
      }

      return NextResponse.json(
        { ok: false, message: "Gagal menyimpan pendaftaran akun." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        message: messages.auth.registerSuccess,
        redirectTo: "/login?status=registered",
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, message: "Permintaan tidak valid." },
      { status: 400 }
    );
  }
}