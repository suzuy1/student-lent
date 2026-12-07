import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { APP_CONFIG } from "@/config/app.config";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const nim = String(body?.nim ?? "").trim();

    if (!nim) {
      return NextResponse.json(
        { ok: false, fieldErrors: { nim: APP_CONFIG.messages.auth.nimRequired } },
        { status: 400 }
      );
    }

    const supabase = createSupabaseServerClient();
    const { data: mahasiswa, error } = await supabase
      .from("mahasiswa")
      .select("nim, pertanyaan_keamanan, gagal_keamanan_berturut, terkunci_keamanan_hingga")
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
        { ok: false, fieldErrors: { nim: "NIM tidak terdaftar" } },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      nim: mahasiswa.nim,
      pertanyaan_keamanan: mahasiswa.pertanyaan_keamanan,
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Permintaan tidak valid." },
      { status: 400 }
    );
  }
}