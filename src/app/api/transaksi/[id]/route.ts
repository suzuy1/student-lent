import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { APP_CONFIG } from "@/config/app.config";

type TrxAction = "approve" | "reject" | "cancel" | "handover" | "complete";

interface NotifPayload {
  nim_penerima: string;
  id_transaksi: number;
  jenis: string;
  isi: string;
  waktu_kirim: string;
  sudah_dibaca: boolean;
}

async function insertNotifications(
  supabase: ReturnType<typeof createSupabaseServerClient>,
  rows: NotifPayload[]
) {
  if (rows.length === 0) return;
  const { error } = await supabase.from("notifikasi").insert(rows);
  if (error) {
    console.error("[notifikasi] gagal insert:", error);
  }
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ ok: false, message: "Sesi tidak valid." }, { status: 401 });
    }

    const { id } = await context.params;
    const idTransaksi = Number(id);
    if (!Number.isInteger(idTransaksi) || idTransaksi <= 0) {
      return NextResponse.json(
        { ok: false, message: "ID transaksi tidak valid." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseServerClient();

    const { data: trx, error: trxError } = await supabase
      .from("transaksi_peminjaman")
      .select(
        "id_transaksi, id_barang, nim_peminjam, tanggal_mulai, tanggal_kembali, catatan_keperluan, status, alasan_batal_tolak, waktu_pengajuan, batas_respons, waktu_diserahkan, waktu_dikembalikan"
      )
      .eq("id_transaksi", idTransaksi)
      .maybeSingle();

    if (trxError) {
      return NextResponse.json(
        { ok: false, message: "Terjadi gangguan pada server." },
        { status: 500 }
      );
    }

    if (!trx) {
      return NextResponse.json(
        { ok: false, message: "Transaksi tidak ditemukan." },
        { status: 404 }
      );
    }

    const { data: barang } = await supabase
      .from("barang")
      .select(
        "id_barang, nim_pemilik, foto, nama_barang, kategori, deskripsi_kondisi, titik_temu, jenis_pinjam, biaya_sewa, status"
      )
      .eq("id_barang", trx.id_barang)
      .maybeSingle();

    if (!barang) {
      return NextResponse.json(
        { ok: false, message: "Data barang terkait tidak ditemukan." },
        { status: 404 }
      );
    }

    // Auto-batalkan bila Menunggu Konfirmasi melewati batas_respons 24 jam
    let currentTrx = trx;
    if (
      currentTrx.status === "Menunggu Konfirmasi" &&
      new Date(currentTrx.batas_respons) < new Date()
    ) {
      const autoReason = "Melewati batas waktu respons pemilik (24 jam).";
      const nowIso = new Date().toISOString();

      await supabase
        .from("transaksi_peminjaman")
        .update({
          status: "Dibatalkan",
          alasan_batal_tolak: autoReason,
        })
        .eq("id_transaksi", idTransaksi);

      await insertNotifications(supabase, [
        {
          nim_penerima: currentTrx.nim_peminjam,
          id_transaksi: idTransaksi,
          jenis: "transaksi_dibatalkan",
          isi: `Pengajuan untuk "${barang.nama_barang}" dibatalkan otomatis karena melewati batas waktu respons pemilik (24 jam).`,
          waktu_kirim: nowIso,
          sudah_dibaca: false,
        },
        {
          nim_penerima: barang.nim_pemilik,
          id_transaksi: idTransaksi,
          jenis: "transaksi_dibatalkan",
          isi: `Pengajuan untuk "${barang.nama_barang}" dibatalkan otomatis karena belum dikonfirmasi dalam 24 jam.`,
          waktu_kirim: nowIso,
          sudah_dibaca: false,
        },
      ]);

      currentTrx = {
        ...currentTrx,
        status: "Dibatalkan",
        alasan_batal_tolak: autoReason,
      };
    }

    const isPeminjam = currentTrx.nim_peminjam === user.nim;
    const isOwner = barang.nim_pemilik === user.nim;

    if (!isPeminjam && !isOwner) {
      return NextResponse.json(
        { ok: false, message: "Anda tidak memiliki akses ke transaksi ini." },
        { status: 403 }
      );
    }

    const counterpartNim = isPeminjam ? barang.nim_pemilik : currentTrx.nim_peminjam;

    const [{ data: counterpart }, { data: ulasanRows }, { count: unreadCount }] =
      await Promise.all([
        supabase
          .from("mahasiswa")
          .select("nim, nama_lengkap, fakultas_prodi, no_whatsapp")
          .eq("nim", counterpartNim)
          .maybeSingle(),
        supabase
          .from("ulasan")
          .select("id_ulasan, nim_pemberi, nim_dinilai, rating, komentar, waktu_ulasan")
          .eq("id_transaksi", idTransaksi),
        supabase
          .from("notifikasi")
          .select("*", { count: "exact", head: true })
          .eq("nim_penerima", user.nim)
          .eq("sudah_dibaca", false),
      ]);

    // WhatsApp hanya dibuka saat transaksi Dipesan atau Sedang Dipinjam
    const canViewWhatsapp =
      currentTrx.status === "Dipesan" || currentTrx.status === "Sedang Dipinjam";

    const myReview =
      (ulasanRows ?? []).find((u) => u.nim_pemberi === user.nim) ?? null;
    const counterpartReview =
      (ulasanRows ?? []).find((u) => u.nim_pemberi === counterpartNim) ?? null;

    return NextResponse.json({
      ok: true,
      viewer: user,
      unreadNotifications: unreadCount ?? 0,
      role: isOwner ? ("pemilik" as const) : ("peminjam" as const),
      transaksi: currentTrx,
      barang,
      counterpart: {
        nim: counterpart?.nim ?? counterpartNim,
        nama_lengkap: counterpart?.nama_lengkap ?? counterpartNim,
        fakultas_prodi: counterpart?.fakultas_prodi ?? "-",
        no_whatsapp: canViewWhatsapp ? counterpart?.no_whatsapp ?? null : null,
        can_view_whatsapp: canViewWhatsapp,
      },
      reviews: {
        mine: myReview,
        theirs: counterpartReview,
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Terjadi gangguan pada server." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ ok: false, message: "Sesi tidak valid." }, { status: 401 });
    }

    const { id } = await context.params;
    const idTransaksi = Number(id);
    if (!Number.isInteger(idTransaksi) || idTransaksi <= 0) {
      return NextResponse.json(
        { ok: false, message: "ID transaksi tidak valid." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const action = String(body?.action ?? "").trim() as TrxAction;
    const alasan = String(body?.alasan ?? "").trim();

    const validActions: TrxAction[] = [
      "approve",
      "reject",
      "cancel",
      "handover",
      "complete",
    ];
    if (!validActions.includes(action)) {
      return NextResponse.json({ ok: false, message: "Aksi tidak valid." }, { status: 400 });
    }

    const supabase = createSupabaseServerClient();

    const { data: trx, error: trxError } = await supabase
      .from("transaksi_peminjaman")
      .select("id_transaksi, id_barang, nim_peminjam, status, batas_respons")
      .eq("id_transaksi", idTransaksi)
      .maybeSingle();

    if (trxError || !trx) {
      return NextResponse.json(
        { ok: false, message: "Transaksi tidak ditemukan." },
        { status: 404 }
      );
    }

    const { data: barang } = await supabase
      .from("barang")
      .select("id_barang, nim_pemilik, nama_barang, status, dihapus_pada")
      .eq("id_barang", trx.id_barang)
      .maybeSingle();

    if (!barang) {
      return NextResponse.json(
        { ok: false, message: "Barang tidak ditemukan." },
        { status: 404 }
      );
    }

    const isPeminjam = trx.nim_peminjam === user.nim;
    const isOwner = barang.nim_pemilik === user.nim;

    if (!isPeminjam && !isOwner) {
      return NextResponse.json(
        { ok: false, message: "Anda tidak memiliki akses pada transaksi ini." },
        { status: 403 }
      );
    }

    const nowIso = new Date().toISOString();
    const { transaction, messages } = APP_CONFIG;

    // 1. SETUJUI PENGAJUAN (Pemilik: Menunggu Konfirmasi -> Dipesan)
    if (action === "approve") {
      if (!isOwner) {
        return NextResponse.json(
          { ok: false, message: "Hanya pemilik barang yang dapat menyetujui pengajuan." },
          { status: 403 }
        );
      }
      if (trx.status !== "Menunggu Konfirmasi") {
        return NextResponse.json(
          { ok: false, message: "Status pengajuan sudah berubah." },
          { status: 409 }
        );
      }
      if (new Date(trx.batas_respons) < new Date()) {
        await supabase
          .from("transaksi_peminjaman")
          .update({
            status: "Dibatalkan",
            alasan_batal_tolak: "Melewati batas waktu respons pemilik (24 jam).",
          })
          .eq("id_transaksi", idTransaksi);

        await insertNotifications(supabase, [
          {
            nim_penerima: trx.nim_peminjam,
            id_transaksi: idTransaksi,
            jenis: "transaksi_dibatalkan",
            isi: `Pengajuan untuk "${barang.nama_barang}" dibatalkan otomatis karena melewati batas waktu respons pemilik (24 jam).`,
            waktu_kirim: nowIso,
            sudah_dibaca: false,
          },
          {
            nim_penerima: barang.nim_pemilik,
            id_transaksi: idTransaksi,
            jenis: "transaksi_dibatalkan",
            isi: `Pengajuan untuk "${barang.nama_barang}" dibatalkan otomatis karena melewati batas waktu 24 jam.`,
            waktu_kirim: nowIso,
            sudah_dibaca: false,
          },
        ]);

        return NextResponse.json(
          { ok: false, message: "Pengajuan sudah kedaluwarsa melewati batas 24 jam." },
          { status: 409 }
        );
      }
      if (barang.dihapus_pada !== null || barang.status !== "Tersedia") {
        return NextResponse.json(
          { ok: false, message: "Barang sudah tidak berstatus Tersedia." },
          { status: 409 }
        );
      }

      const { error: updateTrxErr } = await supabase
        .from("transaksi_peminjaman")
        .update({ status: "Dipesan" })
        .eq("id_transaksi", idTransaksi);

      if (updateTrxErr) {
        return NextResponse.json(
          { ok: false, message: "Gagal menyetujui pengajuan." },
          { status: 500 }
        );
      }

      await supabase
        .from("barang")
        .update({ status: "Dipesan" })
        .eq("id_barang", barang.id_barang);

      // Tolak otomatis pengajuan lain yang masih Menunggu Konfirmasi untuk barang yang sama
      const { data: otherPending } = await supabase
        .from("transaksi_peminjaman")
        .select("id_transaksi, nim_peminjam")
        .eq("id_barang", barang.id_barang)
        .eq("status", "Menunggu Konfirmasi")
        .neq("id_transaksi", idTransaksi);

      const notifBatch: NotifPayload[] = [
        {
          nim_penerima: trx.nim_peminjam,
          id_transaksi: idTransaksi,
          jenis: "pengajuan_disetujui",
          isi: `Pengajuan peminjaman "${barang.nama_barang}" telah disetujui pemilik.`,
          waktu_kirim: nowIso,
          sudah_dibaca: false,
        },
        {
          nim_penerima: barang.nim_pemilik,
          id_transaksi: idTransaksi,
          jenis: "pengajuan_disetujui",
          isi: `Anda menyetujui pengajuan peminjaman "${barang.nama_barang}". Status barang kini Dipesan.`,
          waktu_kirim: nowIso,
          sudah_dibaca: false,
        },
      ];

      if (otherPending && otherPending.length > 0) {
        const autoRejectReason = "Barang telah disetujui untuk peminjam lain.";
        await supabase
          .from("transaksi_peminjaman")
          .update({
            status: "Ditolak",
            alasan_batal_tolak: autoRejectReason,
          })
          .in(
            "id_transaksi",
            otherPending.map((o) => o.id_transaksi)
          );

        for (const o of otherPending) {
          notifBatch.push({
            nim_penerima: o.nim_peminjam,
            id_transaksi: o.id_transaksi,
            jenis: "pengajuan_ditolak",
            isi: `Pengajuan untuk "${barang.nama_barang}" ditolak karena barang sudah disetujui untuk peminjam lain.`,
            waktu_kirim: nowIso,
            sudah_dibaca: false,
          });
        }
      }

      await insertNotifications(supabase, notifBatch);

      return NextResponse.json({
        ok: true,
        message: "Pengajuan peminjaman disetujui. Status barang kini Dipesan.",
      });
    }

    // 2. TOLAK PENGAJUAN (Pemilik: Menunggu Konfirmasi -> Ditolak)
    if (action === "reject") {
      if (!isOwner) {
        return NextResponse.json(
          { ok: false, message: "Hanya pemilik barang yang dapat menolak pengajuan." },
          { status: 403 }
        );
      }
      if (trx.status !== "Menunggu Konfirmasi") {
        return NextResponse.json(
          { ok: false, message: "Pengajuan ini tidak dapat ditolak." },
          { status: 409 }
        );
      }
      if (!alasan) {
        return NextResponse.json(
          { ok: false, message: messages.transaction.alasanRequired },
          { status: 400 }
        );
      }
      if (alasan.length < transaction.alasanMinLength) {
        return NextResponse.json(
          { ok: false, message: messages.transaction.alasanMinLength },
          { status: 400 }
        );
      }
      if (alasan.length > transaction.alasanMaxLength) {
        return NextResponse.json(
          { ok: false, message: `Alasan maksimal ${transaction.alasanMaxLength} karakter.` },
          { status: 400 }
        );
      }

      await supabase
        .from("transaksi_peminjaman")
        .update({
          status: "Ditolak",
          alasan_batal_tolak: alasan,
        })
        .eq("id_transaksi", idTransaksi);

      await insertNotifications(supabase, [
        {
          nim_penerima: trx.nim_peminjam,
          id_transaksi: idTransaksi,
          jenis: "pengajuan_ditolak",
          isi: `Pengajuan peminjaman "${barang.nama_barang}" ditolak: ${alasan}`,
          waktu_kirim: nowIso,
          sudah_dibaca: false,
        },
        {
          nim_penerima: barang.nim_pemilik,
          id_transaksi: idTransaksi,
          jenis: "pengajuan_ditolak",
          isi: `Anda menolak pengajuan peminjaman "${barang.nama_barang}": ${alasan}`,
          waktu_kirim: nowIso,
          sudah_dibaca: false,
        },
      ]);

      return NextResponse.json({
        ok: true,
        message: "Pengajuan peminjaman telah ditolak.",
      });
    }

    // 3. BATALKAN TRANSAKSI
    if (action === "cancel") {
      const canBorrowerCancel =
        isPeminjam && (trx.status === "Menunggu Konfirmasi" || trx.status === "Dipesan");
      const canOwnerCancel = isOwner && trx.status === "Dipesan";

      if (!canBorrowerCancel && !canOwnerCancel) {
        return NextResponse.json(
          { ok: false, message: "Transaksi pada tahap ini tidak dapat dibatalkan." },
          { status: 409 }
        );
      }
      if (!alasan) {
        return NextResponse.json(
          { ok: false, message: messages.transaction.alasanRequired },
          { status: 400 }
        );
      }
      if (alasan.length > transaction.alasanMaxLength) {
        return NextResponse.json(
          { ok: false, message: `Alasan maksimal ${transaction.alasanMaxLength} karakter.` },
          { status: 400 }
        );
      }

      const wasBooked = trx.status === "Dipesan";

      await supabase
        .from("transaksi_peminjaman")
        .update({
          status: "Dibatalkan",
          alasan_batal_tolak: alasan,
        })
        .eq("id_transaksi", idTransaksi);

      if (wasBooked) {
        await supabase
          .from("barang")
          .update({ status: "Tersedia" })
          .eq("id_barang", barang.id_barang);
      }

      const recipientNim = isPeminjam ? barang.nim_pemilik : trx.nim_peminjam;
      await insertNotifications(supabase, [
        {
          nim_penerima: recipientNim,
          id_transaksi: idTransaksi,
          jenis: "transaksi_dibatalkan",
          isi: `Transaksi untuk "${barang.nama_barang}" dibatalkan oleh ${user.nama_lengkap}: ${alasan}`,
          waktu_kirim: nowIso,
          sudah_dibaca: false,
        },
        {
          nim_penerima: user.nim,
          id_transaksi: idTransaksi,
          jenis: "transaksi_dibatalkan",
          isi: `Anda membatalkan transaksi untuk "${barang.nama_barang}": ${alasan}`,
          waktu_kirim: nowIso,
          sudah_dibaca: false,
        },
      ]);

      return NextResponse.json({
        ok: true,
        message: "Transaksi berhasil dibatalkan.",
      });
    }

    // 4. KONFIRMASI SERAH TERIMA (Pemilik: Dipesan -> Sedang Dipinjam)
    if (action === "handover") {
      if (!isOwner) {
        return NextResponse.json(
          { ok: false, message: "Hanya pemilik barang yang dapat mengonfirmasi serah terima." },
          { status: 403 }
        );
      }
      if (trx.status !== "Dipesan") {
        return NextResponse.json(
          { ok: false, message: "Serah terima hanya dapat dilakukan saat status Dipesan." },
          { status: 409 }
        );
      }

      await supabase
        .from("transaksi_peminjaman")
        .update({
          status: "Sedang Dipinjam",
          waktu_diserahkan: nowIso,
        })
        .eq("id_transaksi", idTransaksi);

      await supabase
        .from("barang")
        .update({ status: "Sedang Dipinjam" })
        .eq("id_barang", barang.id_barang);

      await insertNotifications(supabase, [
        {
          nim_penerima: trx.nim_peminjam,
          id_transaksi: idTransaksi,
          jenis: "serah_terima",
          isi: `Serah terima "${barang.nama_barang}" telah dikonfirmasi. Status kini Sedang Dipinjam.`,
          waktu_kirim: nowIso,
          sudah_dibaca: false,
        },
        {
          nim_penerima: barang.nim_pemilik,
          id_transaksi: idTransaksi,
          jenis: "serah_terima",
          isi: `Anda mengonfirmasi serah terima "${barang.nama_barang}". Status barang kini Sedang Dipinjam.`,
          waktu_kirim: nowIso,
          sudah_dibaca: false,
        },
      ]);

      return NextResponse.json({
        ok: true,
        message: "Serah terima dikonfirmasi. Barang kini berstatus Sedang Dipinjam.",
      });
    }

    // 5. KONFIRMASI PENGEMBALIAN (Pemilik: Sedang Dipinjam -> Selesai)
    if (action === "complete") {
      if (!isOwner) {
        return NextResponse.json(
          {
            ok: false,
            message: "Hanya pemilik barang yang dapat mengonfirmasi pengembalian.",
          },
          { status: 403 }
        );
      }
      if (trx.status !== "Sedang Dipinjam") {
        return NextResponse.json(
          {
            ok: false,
            message: "Pengembalian hanya dapat dikonfirmasi saat status Sedang Dipinjam.",
          },
          { status: 409 }
        );
      }

      await supabase
        .from("transaksi_peminjaman")
        .update({
          status: "Selesai",
          waktu_dikembalikan: nowIso,
        })
        .eq("id_transaksi", idTransaksi);

      await supabase
        .from("barang")
        .update({ status: "Tersedia" })
        .eq("id_barang", barang.id_barang);

      await insertNotifications(supabase, [
        {
          nim_penerima: trx.nim_peminjam,
          id_transaksi: idTransaksi,
          jenis: "transaksi_selesai",
          isi: `Pengembalian "${barang.nama_barang}" telah dikonfirmasi. Silakan berikan ulasan untuk pemilik.`,
          waktu_kirim: nowIso,
          sudah_dibaca: false,
        },
        {
          nim_penerima: barang.nim_pemilik,
          id_transaksi: idTransaksi,
          jenis: "transaksi_selesai",
          isi: `Pengembalian "${barang.nama_barang}" selesai dikonfirmasi. Barang kembali Tersedia.`,
          waktu_kirim: nowIso,
          sudah_dibaca: false,
        },
      ]);

      return NextResponse.json({
        ok: true,
        message: "Pengembalian dikonfirmasi. Transaksi selesai dan barang kembali Tersedia.",
      });
    }

    return NextResponse.json({ ok: false, message: "Aksi tidak dikenali." }, { status: 400 });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Terjadi gangguan pada server." },
      { status: 500 }
    );
  }
}