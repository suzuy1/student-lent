import { createSupabaseServerClient } from "@/lib/supabase/server";

type ServerSupabaseClient = ReturnType<typeof createSupabaseServerClient>;

let lastReminderCheckMs = 0;
const CHECK_COOLDOWN_MS = 60_000; // Jalankan maksimal 1x per menit per instance

function getWibDateString(offsetDays = 0): string {
  const now = new Date();
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const target = new Date(now.getTime() + wibOffsetMs + offsetDays * 24 * 60 * 60 * 1000);

  const year = target.getUTCFullYear();
  const month = String(target.getUTCMonth() + 1).padStart(2, "0");
  const day = String(target.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export async function processLoanReminders(
  supabase: ServerSupabaseClient,
  force = false
): Promise<void> {
  const nowMs = Date.now();
  if (!force && nowMs - lastReminderCheckMs < CHECK_COOLDOWN_MS) {
    return;
  }
  lastReminderCheckMs = nowMs;

  try {
    const nowIso = new Date(nowMs).toISOString();
    const todayWib = getWibDateString(0);
    const tomorrowWib = getWibDateString(1);

    // 1. Auto-batalkan pengajuan Menunggu Konfirmasi yang melewati batas_respons 24 jam
    const { data: expiredRows } = await supabase
      .from("transaksi_peminjaman")
      .update({
        status: "Dibatalkan",
        alasan_batal_tolak: "Melewati batas waktu respons pemilik (24 jam).",
      })
      .eq("status", "Menunggu Konfirmasi")
      .lt("batas_respons", nowIso)
      .select("id_transaksi, id_barang, nim_peminjam");

    // 2. Pengingat H-1 sebelum tanggal kembali (status: Sedang Dipinjam)
    const { data: dueTomorrowRows } = await supabase
      .from("transaksi_peminjaman")
      .update({ pengingat_h1_terkirim: true })
      .eq("status", "Sedang Dipinjam")
      .eq("pengingat_h1_terkirim", false)
      .eq("tanggal_kembali", tomorrowWib)
      .select("id_transaksi, id_barang, nim_peminjam, tanggal_kembali");

    // 3. Peringatan keterlambatan melewati tanggal kembali (status: Sedang Dipinjam)
    const { data: overdueRows } = await supabase
      .from("transaksi_peminjaman")
      .update({ peringatan_h1_terlambat_terkirim: true })
      .eq("status", "Sedang Dipinjam")
      .eq("peringatan_h1_terlambat_terkirim", false)
      .lt("tanggal_kembali", todayWib)
      .select("id_transaksi, id_barang, nim_peminjam, tanggal_kembali");

    const allAffectedBarangIds = Array.from(
      new Set([
        ...(expiredRows ?? []).map((r) => r.id_barang),
        ...(dueTomorrowRows ?? []).map((r) => r.id_barang),
        ...(overdueRows ?? []).map((r) => r.id_barang),
      ])
    );

    if (allAffectedBarangIds.length === 0) return;

    const { data: barangRows } = await supabase
      .from("barang")
      .select("id_barang, nim_pemilik, nama_barang")
      .in("id_barang", allAffectedBarangIds);

    const barangMap = new Map((barangRows ?? []).map((b) => [b.id_barang, b]));

    const notificationsToInsert: Array<{
      nim_penerima: string;
      id_transaksi: number;
      jenis: string;
      isi: string;
      waktu_kirim: string;
      sudah_dibaca: boolean;
    }> = [];

    // Notifikasi untuk pengajuan kedaluwarsa
    for (const row of expiredRows ?? []) {
      const barang = barangMap.get(row.id_barang);
      const namaBarang = barang?.nama_barang ?? "barang";
      notificationsToInsert.push({
        nim_penerima: row.nim_peminjam,
        id_transaksi: row.id_transaksi,
        jenis: "transaksi_dibatalkan",
        isi: `Pengajuan peminjaman "${namaBarang}" otomatis dibatalkan karena melewati batas waktu respons 24 jam.`,
        waktu_kirim: nowIso,
        sudah_dibaca: false,
      });
    }

    // Notifikasi H-1 untuk peminjam
    for (const row of dueTomorrowRows ?? []) {
      const barang = barangMap.get(row.id_barang);
      const namaBarang = barang?.nama_barang ?? "barang";
      notificationsToInsert.push({
        nim_penerima: row.nim_peminjam,
        id_transaksi: row.id_transaksi,
        jenis: "pengingat_pengembalian",
        isi: `Pengingat H-1: Jadwal pengembalian "${namaBarang}" adalah besok (${row.tanggal_kembali}).`,
        waktu_kirim: nowIso,
        sudah_dibaca: false,
      });
    }

    // Notifikasi terlambat untuk peminjam dan pemilik
    for (const row of overdueRows ?? []) {
      const barang = barangMap.get(row.id_barang);
      const namaBarang = barang?.nama_barang ?? "barang";

      notificationsToInsert.push({
        nim_penerima: row.nim_peminjam,
        id_transaksi: row.id_transaksi,
        jenis: "peringatan_terlambat",
        isi: `Peringatan terlambat: Batas pengembalian "${namaBarang}" (${row.tanggal_kembali}) telah terlewati. Segera kembalikan ke pemilik.`,
        waktu_kirim: nowIso,
        sudah_dibaca: false,
      });

      if (barang?.nim_pemilik) {
        notificationsToInsert.push({
          nim_penerima: barang.nim_pemilik,
          id_transaksi: row.id_transaksi,
          jenis: "peringatan_terlambat",
          isi: `Peringatan terlambat: Peminjaman "${namaBarang}" telah melewati tanggal kembali (${row.tanggal_kembali}).`,
          waktu_kirim: nowIso,
          sudah_dibaca: false,
        });
      }
    }

    if (notificationsToInsert.length > 0) {
      await supabase.from("notifikasi").insert(notificationsToInsert);
    }
  } catch {
    // Jangan ganggu permintaan utama bila pengecekan pengingat gagal
  }
}