import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser, signSession } from "@/lib/session";
import { APP_CONFIG } from "@/config/app.config";

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ ok: false, message: "Sesi tidak valid." }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const targetNim = (searchParams.get("nim") || user.nim).trim();
    const isOwnProfile = targetNim === user.nim;

    const supabase = createSupabaseServerClient();

    const { data: mahasiswa, error: mhsError } = await supabase
      .from("mahasiswa")
      .select("nim, nama_lengkap, fakultas_prodi, no_whatsapp, pertanyaan_keamanan")
      .eq("nim", targetNim)
      .maybeSingle();

    if (mhsError) {
      return NextResponse.json(
        { ok: false, message: "Terjadi gangguan pada server." },
        { status: 500 }
      );
    }

    if (!mahasiswa) {
      return NextResponse.json(
        { ok: false, message: "Mahasiswa tidak ditemukan." },
        { status: 404 }
      );
    }

    // Cek apakah ada transaksi aktif ('Dipesan' atau 'Sedang Dipinjam') antara viewer dan pemilik profil
    let canViewWhatsapp = isOwnProfile;
    if (!isOwnProfile) {
      const { data: barangTarget } = await supabase
        .from("barang")
        .select("id_barang")
        .eq("nim_pemilik", targetNim)
        .is("dihapus_pada", null);

      const barangIds = (barangTarget ?? []).map((b) => b.id_barang);

      const { data: trxAktif } = await supabase
        .from("transaksi_peminjaman")
        .select("id_transaksi")
        .in("status", ["Dipesan", "Sedang Dipinjam"])
        .or(
          barangIds.length > 0
            ? `nim_peminjam.eq.${user.nim},and(nim_peminjam.eq.${targetNim},id_barang.in.(${barangIds.join(",")}))`
            : `nim_peminjam.eq.${user.nim}`
        )
        .limit(1);

      canViewWhatsapp = Boolean(trxAktif && trxAktif.length > 0);
    }

    // Query barang sesuai peran peninjau
    let barangQuery = supabase
      .from("barang")
      .select(
        "id_barang, nim_pemilik, foto, nama_barang, kategori, titik_temu, jenis_pinjam, biaya_sewa, status, tampil_di_katalog, dibuat_pada"
      )
      .eq("nim_pemilik", targetNim)
      .is("dihapus_pada", null)
      .order("dibuat_pada", { ascending: false });

    if (!isOwnProfile) {
      barangQuery = barangQuery.eq("status", "Tersedia").eq("tampil_di_katalog", true);
    }

    const [{ data: barangList }, { data: ulasanRaw }] = await Promise.all([
      barangQuery,
      supabase
        .from("ulasan")
        .select("id_ulasan, id_transaksi, nim_pemberi, rating, komentar, waktu_ulasan")
        .eq("nim_dinilai", targetNim)
        .order("waktu_ulasan", { ascending: false }),
    ]);

    const pemberiNims = Array.from(new Set((ulasanRaw ?? []).map((u) => u.nim_pemberi)));
    let pemberiMap = new Map<string, string>();
    if (pemberiNims.length > 0) {
      const { data: pemberiRows } = await supabase
        .from("mahasiswa")
        .select("nim, nama_lengkap")
        .in("nim", pemberiNims);
      pemberiMap = new Map((pemberiRows ?? []).map((m) => [m.nim, m.nama_lengkap]));
    }

    const ulasanList = (ulasanRaw ?? []).map((u) => ({
      ...u,
      nama_pemberi: pemberiMap.get(u.nim_pemberi) ?? u.nim_pemberi,
    }));

    const totalUlasan = ulasanList.length;
    const avgRating =
      totalUlasan > 0
        ? Number(
            (ulasanList.reduce((acc, item) => acc + Number(item.rating), 0) / totalUlasan).toFixed(1)
          )
        : null;

    return NextResponse.json({
      ok: true,
      viewer: user,
      isOwnProfile,
      profile: {
        nim: mahasiswa.nim,
        nama_lengkap: mahasiswa.nama_lengkap,
        fakultas_prodi: mahasiswa.fakultas_prodi,
        pertanyaan_keamanan: isOwnProfile ? mahasiswa.pertanyaan_keamanan : undefined,
        no_whatsapp: canViewWhatsapp ? mahasiswa.no_whatsapp : null,
        can_view_whatsapp: canViewWhatsapp,
        avg_rating: avgRating,
        total_ulasan: totalUlasan,
      },
      barang: barangList ?? [],
      ulasan: ulasanList,
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Terjadi gangguan pada server." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ ok: false, message: "Sesi tidak valid." }, { status: 401 });
    }

    const body = await request.json();
    const { auth, messages } = APP_CONFIG;

    const namaLengkap = String(body?.nama_lengkap ?? "").trim();
    const fakultasProdi = String(body?.fakultas_prodi ?? "").trim();
    const noWhatsapp = String(body?.no_whatsapp ?? "").trim();
    const pertanyaanKeamanan = String(body?.pertanyaan_keamanan ?? "").trim();
    const jawabanKeamanan = String(body?.jawaban_keamanan ?? "");

    const fieldErrors: {
      nama_lengkap?: string;
      fakultas_prodi?: string;
      no_whatsapp?: string;
      pertanyaan_keamanan?: string;
      jawaban_keamanan?: string;
    } = {};

    if (!namaLengkap) {
      fieldErrors.nama_lengkap = messages.auth.namaRequired;
    } else if (namaLengkap.length > auth.namaMaxLength) {
      fieldErrors.nama_lengkap = `Nama lengkap maksimal ${auth.namaMaxLength} karakter`;
    }

    if (!fakultasProdi) {
      fieldErrors.fakultas_prodi = messages.auth.fakultasProdiRequired;
    }

    const waRegex = /^(\+628|08)[0-9]{8,13}$/;
    if (!noWhatsapp) {
      fieldErrors.no_whatsapp = messages.auth.whatsappRequired;
    } else if (!waRegex.test(noWhatsapp)) {
      fieldErrors.no_whatsapp = messages.auth.whatsappInvalidFormat;
    }

    const trimmedJawaban = jawabanKeamanan.trim();
    if (trimmedJawaban.length > 0 && trimmedJawaban.length < auth.jawabanMinLength) {
      fieldErrors.jawaban_keamanan = messages.auth.jawabanMinLength;
    }

    if (trimmedJawaban.length >= auth.jawabanMinLength && !pertanyaanKeamanan) {
      fieldErrors.pertanyaan_keamanan = messages.auth.pertanyaanRequired;
    }

    if (Object.keys(fieldErrors).length > 0) {
      return NextResponse.json({ ok: false, fieldErrors }, { status: 400 });
    }

    const updatePayload: Record<string, string> = {
      nama_lengkap: namaLengkap,
      fakultas_prodi: fakultasProdi,
      no_whatsapp: noWhatsapp,
    };

    if (pertanyaanKeamanan) {
      updatePayload.pertanyaan_keamanan = pertanyaanKeamanan;
    }

    if (trimmedJawaban.length >= auth.jawabanMinLength) {
      updatePayload.jawaban_keamanan_hash = await bcrypt.hash(trimmedJawaban.toLowerCase(), 10);
    }

    const supabase = createSupabaseServerClient();
    const { error: updateError } = await supabase
      .from("mahasiswa")
      .update(updatePayload)
      .eq("nim", user.nim);

    if (updateError) {
      return NextResponse.json(
        { ok: false, message: "Gagal memperbarui profil." },
        { status: 500 }
      );
    }

    // Perbarui cookie sesi agar nama/prodi di header langsung sinkron
    const updatedToken = signSession({
      nim: user.nim,
      nama_lengkap: namaLengkap,
      fakultas_prodi: fakultasProdi,
    });

    const response = NextResponse.json({
      ok: true,
      message: "Profil berhasil diperbarui",
      redirectTo: "/profil?updated=1",
    });

    response.cookies.set(APP_CONFIG.auth.sessionCookieName, updatedToken, {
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