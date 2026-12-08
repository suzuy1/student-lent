import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";

interface RawPesanRow {
  id_pesan: number;
  id_barang: number;
  nim_pengirim: string;
  nim_penerima: string;
  isi_pesan: string;
  waktu_kirim: string;
  sudah_dibaca: boolean;
}

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ ok: false, message: "Sesi tidak valid." }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const queryBarangId = Number(searchParams.get("barang") ?? "0");
    const queryToNim = (searchParams.get("to") ?? "").trim();

    const supabase = createSupabaseServerClient();

    const [{ data: allMessages, error: msgError }, { count: unreadNotifCount }] =
      await Promise.all([
        supabase
          .from("pesan")
          .select(
            "id_pesan, id_barang, nim_pengirim, nim_penerima, isi_pesan, waktu_kirim, sudah_dibaca"
          )
          .or(`nim_pengirim.eq.${user.nim},nim_penerima.eq.${user.nim}`)
          .order("waktu_kirim", { ascending: false }),
        supabase
          .from("notifikasi")
          .select("*", { count: "exact", head: true })
          .eq("nim_penerima", user.nim)
          .eq("sudah_dibaca", false),
      ]);

    if (msgError) {
      return NextResponse.json(
        { ok: false, message: "Gagal memuat daftar pesan." },
        { status: 500 }
      );
    }

    const rows = (allMessages ?? []) as RawPesanRow[];

    const threadMap = new Map<
      string,
      {
        key: string;
        id_barang: number;
        counterpart_nim: string;
        last_message: string;
        last_time: string;
        unread_count: number;
      }
    >();

    for (const row of rows) {
      const counterpartNim =
        row.nim_pengirim === user.nim ? row.nim_penerima : row.nim_pengirim;
      const key = `${row.id_barang}:${counterpartNim}`;

      const existing = threadMap.get(key);
      const isIncomingUnread = row.nim_penerima === user.nim && !row.sudah_dibaca;

      if (!existing) {
        threadMap.set(key, {
          key,
          id_barang: row.id_barang,
          counterpart_nim: counterpartNim,
          last_message: row.isi_pesan,
          last_time: row.waktu_kirim,
          unread_count: isIncomingUnread ? 1 : 0,
        });
      } else if (isIncomingUnread) {
        existing.unread_count += 1;
      }
    }

    const activeBarangId =
      Number.isInteger(queryBarangId) && queryBarangId > 0 ? queryBarangId : 0;
    const activeCounterpartNim =
      queryToNim && queryToNim !== user.nim ? queryToNim : "";

    if (activeBarangId > 0 && activeCounterpartNim) {
      const requestedKey = `${activeBarangId}:${activeCounterpartNim}`;
      if (!threadMap.has(requestedKey)) {
        threadMap.set(requestedKey, {
          key: requestedKey,
          id_barang: activeBarangId,
          counterpart_nim: activeCounterpartNim,
          last_message: "Mulai percakapan baru...",
          last_time: new Date().toISOString(),
          unread_count: 0,
        });
      }
    }

    const threadSummaries = Array.from(threadMap.values());

    const barangIds = Array.from(new Set(threadSummaries.map((t) => t.id_barang)));
    const counterpartNims = Array.from(
      new Set(threadSummaries.map((t) => t.counterpart_nim))
    );

    const [{ data: barangRows }, { data: mhsRows }] = await Promise.all([
      barangIds.length > 0
        ? supabase
            .from("barang")
            .select("id_barang, nim_pemilik, foto, nama_barang, status, jenis_pinjam, biaya_sewa")
            .in("id_barang", barangIds)
        : Promise.resolve({ data: [] }),
      counterpartNims.length > 0
        ? supabase
            .from("mahasiswa")
            .select("nim, nama_lengkap, fakultas_prodi")
            .in("nim", counterpartNims)
        : Promise.resolve({ data: [] }),
    ]);

    const barangMap = new Map((barangRows ?? []).map((b) => [b.id_barang, b]));
    const mhsMap = new Map((mhsRows ?? []).map((m) => [m.nim, m]));

    const threads = threadSummaries
      .filter((t) => barangMap.has(t.id_barang) && mhsMap.has(t.counterpart_nim))
      .map((t) => ({
        ...t,
        barang: barangMap.get(t.id_barang)!,
        counterpart: mhsMap.get(t.counterpart_nim)!,
      }));

    let activeMessages: RawPesanRow[] = [];
    if (activeBarangId > 0 && activeCounterpartNim) {
      await supabase
        .from("pesan")
        .update({ sudah_dibaca: true })
        .eq("id_barang", activeBarangId)
        .eq("nim_pengirim", activeCounterpartNim)
        .eq("nim_penerima", user.nim)
        .eq("sudah_dibaca", false);

      activeMessages = rows
        .filter(
          (r) =>
            r.id_barang === activeBarangId &&
            ((r.nim_pengirim === user.nim && r.nim_penerima === activeCounterpartNim) ||
              (r.nim_pengirim === activeCounterpartNim && r.nim_penerima === user.nim))
        )
        .reverse();

      const opened = threads.find(
        (t) => t.id_barang === activeBarangId && t.counterpart_nim === activeCounterpartNim
      );
      if (opened) opened.unread_count = 0;
    }

    return NextResponse.json({
      ok: true,
      viewer: user,
      unreadNotifications: unreadNotifCount ?? 0,
      threads,
      activeKey:
        activeBarangId > 0 && activeCounterpartNim
          ? `${activeBarangId}:${activeCounterpartNim}`
          : null,
      messages: activeMessages,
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
    const idBarang = Number(body?.id_barang);
    const nimPenerima = String(body?.nim_penerima ?? "").trim();
    const isiPesan = String(body?.isi_pesan ?? "").trim();

    if (!Number.isInteger(idBarang) || idBarang <= 0) {
      return NextResponse.json(
        { ok: false, message: "ID barang tidak valid." },
        { status: 400 }
      );
    }

    if (!nimPenerima || nimPenerima === user.nim) {
      return NextResponse.json(
        { ok: false, message: "Penerima pesan tidak valid." },
        { status: 400 }
      );
    }

    if (!isiPesan) {
      return NextResponse.json(
        { ok: false, message: "Isi pesan tidak boleh kosong." },
        { status: 400 }
      );
    }

    if (isiPesan.length > 1000) {
      return NextResponse.json(
        { ok: false, message: "Pesan maksimal 1000 karakter." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseServerClient();

    const [{ data: barang }, { data: receiver }] = await Promise.all([
      supabase
        .from("barang")
        .select("id_barang")
        .eq("id_barang", idBarang)
        .is("dihapus_pada", null)
        .maybeSingle(),
      supabase
        .from("mahasiswa")
        .select("nim")
        .eq("nim", nimPenerima)
        .maybeSingle(),
    ]);

    if (!barang || !receiver) {
      return NextResponse.json(
        { ok: false, message: "Barang atau penerima pesan tidak ditemukan." },
        { status: 404 }
      );
    }

    const { data: inserted, error: insertError } = await supabase
      .from("pesan")
      .insert({
        id_barang: idBarang,
        nim_pengirim: user.nim,
        nim_penerima: nimPenerima,
        isi_pesan: isiPesan,
        waktu_kirim: new Date().toISOString(),
        sudah_dibaca: false,
      })
      .select("id_pesan, id_barang, nim_pengirim, nim_penerima, isi_pesan, waktu_kirim, sudah_dibaca")
      .single();

    if (insertError || !inserted) {
      return NextResponse.json(
        { ok: false, message: "Gagal mengirim pesan." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        message: inserted,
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