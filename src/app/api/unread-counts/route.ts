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

    const [{ count: unreadMessages, error: msgErr }, { count: unreadNotifications, error: notifErr }] =
      await Promise.all([
        supabase
          .from("pesan")
          .select("*", { count: "exact", head: true })
          .eq("nim_penerima", user.nim)
          .eq("sudah_dibaca", false),
        supabase
          .from("notifikasi")
          .select("*", { count: "exact", head: true })
          .eq("nim_penerima", user.nim)
          .eq("sudah_dibaca", false),
      ]);

    if (msgErr || notifErr) {
      return NextResponse.json(
        { ok: false, message: "Gagal memuat jumlah notifikasi." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      unreadMessages: unreadMessages ?? 0,
      unreadNotifications: unreadNotifications ?? 0,
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Terjadi gangguan pada server." },
      { status: 500 }
    );
  }
}