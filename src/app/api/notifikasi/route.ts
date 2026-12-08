import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { processLoanReminders } from "@/lib/reminders";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ ok: false, message: "Sesi tidak valid." }, { status: 401 });
    }

    const supabase = createSupabaseServerClient();
    await processLoanReminders(supabase);

    const { data: rows, error } = await supabase
      .from("notifikasi")
      .select("id_notifikasi, nim_penerima, id_transaksi, jenis, isi, waktu_kirim, sudah_dibaca")
      .eq("nim_penerima", user.nim)
      .order("waktu_kirim", { ascending: false })
      .limit(50);

    if (error) {
      return NextResponse.json(
        { ok: false, message: "Gagal memuat notifikasi." },
        { status: 500 }
      );
    }

    const notifications = rows ?? [];
    const unreadNotifications = notifications.filter((n) => !n.sudah_dibaca).length;

    return NextResponse.json({
      ok: true,
      viewer: user,
      unreadNotifications,
      notifications,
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
    const markAll = Boolean(body?.markAll);
    const idNotifikasi = Number(body?.id_notifikasi);

    const supabase = createSupabaseServerClient();

    if (markAll) {
      const { error } = await supabase
        .from("notifikasi")
        .update({ sudah_dibaca: true })
        .eq("nim_penerima", user.nim)
        .eq("sudah_dibaca", false);

      if (error) {
        return NextResponse.json(
          { ok: false, message: "Gagal memperbarui status notifikasi." },
          { status: 500 }
        );
      }

      return NextResponse.json({ ok: true });
    }

    if (!Number.isInteger(idNotifikasi) || idNotifikasi <= 0) {
      return NextResponse.json(
        { ok: false, message: "ID notifikasi tidak valid." },
        { status: 400 }
      );
    }

    const { error } = await supabase
      .from("notifikasi")
      .update({ sudah_dibaca: true })
      .eq("id_notifikasi", idNotifikasi)
      .eq("nim_penerima", user.nim);

    if (error) {
      return NextResponse.json(
        { ok: false, message: "Gagal menandai notifikasi." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Permintaan tidak valid." },
      { status: 400 }
    );
  }
}