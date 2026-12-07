import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { APP_CONFIG } from "@/config/app.config";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ ok: false, message: "Sesi tidak valid." }, { status: 401 });
    }

    const supabase = createSupabaseServerClient();

    const [{ data: barangList, error: barangError }, { count: unreadCount, error: notifError }] =
      await Promise.all([
        supabase
          .from("barang")
          .select(
            "id_barang, nim_pemilik, foto, nama_barang, kategori, titik_temu, jenis_pinjam, biaya_sewa, status, dibuat_pada"
          )
          .is("dihapus_pada", null)
          .eq("status", "Tersedia")
          .eq("tampil_di_katalog", true)
          .neq("nim_pemilik", user.nim)
          .order("dibuat_pada", { ascending: false })
          .limit(APP_CONFIG.catalog.recommendationLimit),
        supabase
          .from("notifikasi")
          .select("*", { count: "exact", head: true })
          .eq("nim_penerima", user.nim)
          .eq("sudah_dibaca", false),
      ]);

    if (barangError || notifError) {
      return NextResponse.json(
        { ok: false, message: "Gagal memuat data beranda." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      user,
      recommendations: barangList ?? [],
      unreadNotifications: unreadCount ?? 0,
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Terjadi gangguan pada server." },
      { status: 500 }
    );
  }
}