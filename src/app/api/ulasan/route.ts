import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ ok: false, message: "Sesi tidak valid." }, { status: 401 });
    }

    const body = await request.json();
    const idTransaksi = Number(body?.id_transaksi);
    const rating = Number(body?.rating);
    const komentarRaw = String(body?.komentar ?? "").trim();

    if (!Number.isInteger(idTransaksi) || idTransaksi <= 0) {
      return NextResponse.json(
        { ok: false, message: "ID transaksi tidak valid." },
        { status: 400 }
      );
    }

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json(
        { ok: false, message: "Pilih skor rating antara 1 sampai 5 bintang." },
        { status: 400 }
      );
    }

    if (komentarRaw.length > 300) {
      return NextResponse.json(
        { ok: false, message: "Komentar ulasan maksimal 300 karakter." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseServerClient();

    const { data: trx } = await supabase
      .from("transaksi_peminjaman")
      .select("id_transaksi, id_barang, nim_peminjam, status")
      .eq("id_transaksi", idTransaksi)
      .maybeSingle();

    if (!trx) {
      return NextResponse.json(
        { ok: false, message: "Transaksi tidak ditemukan." },
        { status: 404 }
      );
    }

    if (trx.status !== "Selesai") {
      return NextResponse.json(
        { ok: false, message: "Ulasan hanya dapat diberikan setelah transaksi Selesai." },
        { status: 409 }
      );
    }

    const { data: barang } = await supabase
      .from("barang")
      .select("nim_pemilik, nama_barang")
      .eq("id_barang", trx.id_barang)
      .maybeSingle();

    if (!barang) {
      return NextResponse.json(
        { ok: false, message: "Data barang tidak ditemukan." },
        { status: 404 }
      );
    }

    const isPeminjam = trx.nim_peminjam === user.nim;
    const isOwner = barang.nim_pemilik === user.nim;

    if (!isPeminjam && !isOwner) {
      return NextResponse.json(
        { ok: false, message: "Anda tidak terlibat dalam transaksi ini." },
        { status: 403 }
      );
    }

    const nimDinilai = isPeminjam ? barang.nim_pemilik : trx.nim_peminjam;

    const { data: existingReview } = await supabase
      .from("ulasan")
      .select("id_ulasan")
      .eq("id_transaksi", idTransaksi)
      .eq("nim_pemberi", user.nim)
      .maybeSingle();

    if (existingReview) {
      return NextResponse.json(
        { ok: false, message: "Anda sudah memberikan ulasan untuk transaksi ini." },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();

    const { error: insertError } = await supabase.from("ulasan").insert({
      id_transaksi: idTransaksi,
      nim_pemberi: user.nim,
      nim_dinilai: nimDinilai,
      rating,
      komentar: komentarRaw || null,
      waktu_ulasan: nowIso,
    });

    if (insertError) {
      return NextResponse.json(
        { ok: false, message: "Gagal menyimpan ulasan." },
        { status: 500 }
      );
    }

    await supabase.from("notifikasi").insert({
      nim_penerima: nimDinilai,
      id_transaksi: idTransaksi,
      jenis: "ulasan_baru",
      isi: `${user.nama_lengkap} memberikan rating ${rating}/5 untuk transaksi "${barang.nama_barang}".`,
      waktu_kirim: nowIso,
      sudah_dibaca: false,
    });

    return NextResponse.json(
      {
        ok: true,
        message: "Ulasan berhasil dikirim. Terima kasih!",
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, message: "Terjadi gangguan pada server." },
      { status: 500 }
    );
  }
}