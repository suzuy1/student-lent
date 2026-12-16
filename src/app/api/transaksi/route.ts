import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { APP_CONFIG } from "@/config/app.config";
import { processLoanReminders } from "@/lib/reminders";

export interface AjukanPinjamFieldErrors {
  tanggal_mulai?: string;
  tanggal_kembali?: string;
  catatan_keperluan?: string;
}

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ ok: false, message: "Sesi tidak valid." }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const roleFilter = (searchParams.get("role") ?? "semua").trim(); // semua | peminjam | pemilik
    const tabFilter = (searchParams.get("tab") ?? "berlangsung").trim(); // berlangsung | riwayat | semua

    const supabase = createSupabaseServerClient();
    await processLoanReminders(supabase, true);

    // Ambil daftar id_barang milik user
    const { data: ownedBarang } = await supabase
      .from("barang")
      .select("id_barang")
      .eq("nim_pemilik", user.nim);

    const ownedBarangIds = (ownedBarang ?? []).map((b) => b.id_barang);

    let trxQuery = supabase
      .from("transaksi_peminjaman")
      .select(
        "id_transaksi, id_barang, nim_peminjam, tanggal_mulai, tanggal_kembali, catatan_keperluan, status, alasan_batal_tolak, waktu_pengajuan, batas_respons, waktu_diserahkan, waktu_dikembalikan"
      )
      .order("waktu_pengajuan", { ascending: false });

    if (roleFilter === "peminjam") {
      trxQuery = trxQuery.eq("nim_peminjam", user.nim);
    } else if (roleFilter === "pemilik") {
      if (ownedBarangIds.length === 0) {
        return NextResponse.json({
          ok: true,
          viewer: user,
          transactions: [],
        });
      }
      trxQuery = trxQuery.in("id_barang", ownedBarangIds);
    } else {
      if (ownedBarangIds.length > 0) {
        trxQuery = trxQuery.or(
          `nim_peminjam.eq.${user.nim},id_barang.in.(${ownedBarangIds.join(",")})`
        );
      } else {
        trxQuery = trxQuery.eq("nim_peminjam", user.nim);
      }
    }

    if (tabFilter === "berlangsung") {
      trxQuery = trxQuery.in("status", [
        "Menunggu Konfirmasi",
        "Dipesan",
        "Sedang Dipinjam",
      ]);
    } else if (tabFilter === "riwayat") {
      trxQuery = trxQuery.in("status", ["Selesai", "Ditolak", "Dibatalkan"]);
    }

    const [{ data: trxList, error: trxError }, { count: unreadCount }] = await Promise.all([
      trxQuery,
      supabase
        .from("notifikasi")
        .select("*", { count: "exact", head: true })
        .eq("nim_penerima", user.nim)
        .eq("sudah_dibaca", false),
    ]);

    if (trxError) {
      return NextResponse.json(
        { ok: false, message: "Gagal memuat daftar transaksi." },
        { status: 500 }
      );
    }

    const rows = trxList ?? [];
    if (rows.length === 0) {
      return NextResponse.json({
        ok: true,
        viewer: user,
        unreadNotifications: unreadCount ?? 0,
        transactions: [],
      });
    }

    const barangIds = Array.from(new Set(rows.map((r) => r.id_barang)));
    const { data: barangRows } = await supabase
      .from("barang")
      .select("id_barang, nim_pemilik, foto, nama_barang, kategori, titik_temu, jenis_pinjam, biaya_sewa")
      .in("id_barang", barangIds);

    const barangMap = new Map((barangRows ?? []).map((b) => [b.id_barang, b]));

    const allNims = Array.from(
      new Set([
        ...rows.map((r) => r.nim_peminjam),
        ...(barangRows ?? []).map((b) => b.nim_pemilik),
      ])
    );

    const { data: mhsRows } = await supabase
      .from("mahasiswa")
      .select("nim, nama_lengkap, fakultas_prodi")
      .in("nim", allNims);

    const mhsMap = new Map((mhsRows ?? []).map((m) => [m.nim, m]));

    const enriched = rows.map((trx) => {
      const barang = barangMap.get(trx.id_barang);
      const isPeminjam = trx.nim_peminjam === user.nim;
      const counterpartNim = isPeminjam
        ? barang?.nim_pemilik ?? ""
        : trx.nim_peminjam;
      const counterpart = mhsMap.get(counterpartNim);

      return {
        ...trx,
        peran: isPeminjam ? ("peminjam" as const) : ("pemilik" as const),
        barang: barang ?? {
          id_barang: trx.id_barang,
          nim_pemilik: "",
          foto: "",
          nama_barang: "Barang",
          kategori: "-",
          titik_temu: "-",
          jenis_pinjam: "Gratis",
          biaya_sewa: null,
        },
        pihak_lain: {
          nim: counterpartNim,
          nama_lengkap: counterpart?.nama_lengkap ?? counterpartNim,
          fakultas_prodi: counterpart?.fakultas_prodi ?? "",
        },
      };
    });

    return NextResponse.json({
      ok: true,
      viewer: user,
      unreadNotifications: unreadCount ?? 0,
      transactions: enriched,
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Terjadi gangguan pada server." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ ok: false, message: "Sesi tidak valid." }, { status: 401 });
    }

    const body = await request.json();
    const { transaction, messages } = APP_CONFIG;

    const idBarang = Number(body?.id_barang);
    const tanggalMulai = String(body?.tanggal_mulai ?? "").trim();
    const tanggalKembali = String(body?.tanggal_kembali ?? "").trim();
    const catatanKeperluan = String(body?.catatan_keperluan ?? "").trim();

    if (!Number.isInteger(idBarang) || idBarang <= 0) {
      return NextResponse.json(
        { ok: false, message: "ID barang tidak valid." },
        { status: 400 }
      );
    }

    const fieldErrors: AjukanPinjamFieldErrors = {};
    const todayStr = getTodayDateString();

    if (!tanggalMulai) {
      fieldErrors.tanggal_mulai = messages.transaction.tanggalMulaiRequired;
    } else if (tanggalMulai < todayStr) {
      fieldErrors.tanggal_mulai = messages.transaction.tanggalMulaiPast;
    }

    if (!tanggalKembali) {
      fieldErrors.tanggal_kembali = messages.transaction.tanggalKembaliRequired;
    } else if (tanggalMulai && tanggalKembali < tanggalMulai) {
      fieldErrors.tanggal_kembali = messages.transaction.tanggalKembaliBeforeMulai;
    } else if (tanggalMulai && tanggalKembali >= tanggalMulai) {
      const startMs = new Date(`${tanggalMulai}T00:00:00Z`).getTime();
      const endMs = new Date(`${tanggalKembali}T00:00:00Z`).getTime();
      const diffDays = Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)) + 1;
      if (diffDays > transaction.maxBorrowDays) {
        fieldErrors.tanggal_kembali = messages.transaction.maxDurationExceeded;
      }
    }

    if (!catatanKeperluan) {
      fieldErrors.catatan_keperluan = messages.transaction.catatanRequired;
    } else if (catatanKeperluan.length < transaction.catatanMinLength) {
      fieldErrors.catatan_keperluan = messages.transaction.catatanMinLength;
    } else if (catatanKeperluan.length > transaction.catatanMaxLength) {
      fieldErrors.catatan_keperluan = messages.transaction.catatanMaxLength;
    }

    if (Object.keys(fieldErrors).length > 0) {
      return NextResponse.json({ ok: false, fieldErrors }, { status: 400 });
    }

    const supabase = createSupabaseServerClient();

    const { data: barang, error: barangError } = await supabase
      .from("barang")
      .select("id_barang, nim_pemilik, nama_barang, status, tampil_di_katalog, dihapus_pada")
      .eq("id_barang", idBarang)
      .maybeSingle();

    if (barangError) {
      return NextResponse.json(
        { ok: false, message: "Terjadi gangguan pada server." },
        { status: 500 }
      );
    }

    if (!barang || barang.dihapus_pada !== null) {
      return NextResponse.json(
        { ok: false, message: "Barang tidak ditemukan." },
        { status: 404 }
      );
    }

    if (barang.nim_pemilik === user.nim) {
      return NextResponse.json(
        { ok: false, message: "Anda tidak dapat meminjam barang milik sendiri." },
        { status: 400 }
      );
    }

    if (barang.status !== "Tersedia" || !barang.tampil_di_katalog) {
      return NextResponse.json(
        { ok: false, message: messages.catalog.unavailable },
        { status: 409 }
      );
    }

    // Cegah pengajuan ganda dari peminjam yang sama pada barang yang sama
    const { data: existingReq } = await supabase
      .from("transaksi_peminjaman")
      .select("id_transaksi")
      .eq("id_barang", idBarang)
      .eq("nim_peminjam", user.nim)
      .in("status", ["Menunggu Konfirmasi", "Dipesan", "Sedang Dipinjam"])
      .limit(1);

    if (existingReq && existingReq.length > 0) {
      return NextResponse.json(
        { ok: false, message: messages.transaction.alreadyRequested },
        { status: 409 }
      );
    }

    const now = new Date();
    const batasRespons = new Date(
      now.getTime() + transaction.responseDeadlineHours * 60 * 60 * 1000
    );

    const { data: insertedTrx, error: insertError } = await supabase
      .from("transaksi_peminjaman")
      .insert({
        id_barang: idBarang,
        nim_peminjam: user.nim,
        tanggal_mulai: tanggalMulai,
        tanggal_kembali: tanggalKembali,
        catatan_keperluan: catatanKeperluan,
        status: "Menunggu Konfirmasi",
        waktu_pengajuan: now.toISOString(),
        batas_respons: batasRespons.toISOString(),
      })
      .select("id_transaksi")
      .single();

    if (insertError || !insertedTrx) {
      return NextResponse.json(
        { ok: false, message: "Gagal mengirim pengajuan peminjaman." },
        { status: 500 }
      );
    }

    // Kirim notifikasi pengajuan baru ke pemilik barang dan konfirmasi ke peminjam
    const { error: notifError } = await supabase.from("notifikasi").insert([
      {
        nim_penerima: barang.nim_pemilik,
        id_transaksi: insertedTrx.id_transaksi,
        jenis: "pengajuan_baru",
        isi: `${user.nama_lengkap} mengajukan peminjaman untuk "${barang.nama_barang}".`,
        waktu_kirim: now.toISOString(),
        sudah_dibaca: false,
      },
      {
        nim_penerima: user.nim,
        id_transaksi: insertedTrx.id_transaksi,
        jenis: "pengajuan_baru",
        isi: `Pengajuan peminjaman untuk "${barang.nama_barang}" berhasil dikirim. Menunggu konfirmasi pemilik.`,
        waktu_kirim: now.toISOString(),
        sudah_dibaca: false,
      },
    ]);

    if (notifError) {
      console.error("[notifikasi] gagal insert pengajuan_baru:", notifError);
    }

    return NextResponse.json(
      {
        ok: true,
        message: messages.transaction.submitSuccess,
        id_transaksi: insertedTrx.id_transaksi,
        redirectTo: `/transaksi/${insertedTrx.id_transaksi}?submitted=1`,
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