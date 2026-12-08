import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { APP_CONFIG } from "@/config/app.config";

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export interface BarangFieldErrors {
  foto?: string;
  nama_barang?: string;
  kategori?: string;
  deskripsi_kondisi?: string;
  titik_temu?: string;
  jenis_pinjam?: string;
  biaya_sewa?: string;
}

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ ok: false, message: "Sesi tidak valid." }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const { catalog } = APP_CONFIG;

    const rawQ = (searchParams.get("q") ?? "").trim().slice(0, catalog.searchMaxLength);
    const kategori = (searchParams.get("kategori") ?? "").trim();
    const jenisPinjam = (searchParams.get("jenis_pinjam") ?? "").trim();
    const statusParam = (searchParams.get("status") ?? "Tersedia").trim();
    const sortParam = (searchParams.get("sort") ?? "terbaru").trim();
    const pageRaw = Number(searchParams.get("page") ?? "1");
    const page = Number.isInteger(pageRaw) && pageRaw > 0 ? pageRaw : 1;

    const pageSize = catalog.pageSize;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const supabase = createSupabaseServerClient();

    let query = supabase
      .from("barang")
      .select(
        "id_barang, nim_pemilik, foto, nama_barang, kategori, titik_temu, jenis_pinjam, biaya_sewa, status, dibuat_pada",
        { count: "exact" }
      )
      .is("dihapus_pada", null)
      .eq("tampil_di_katalog", true)
      .neq("nim_pemilik", user.nim);

    if (
      statusParam === "Tersedia" ||
      statusParam === "Dipesan" ||
      statusParam === "Sedang Dipinjam"
    ) {
      query = query.eq("status", statusParam);
    }

    if (
      kategori &&
      catalog.categories.includes(kategori as (typeof catalog.categories)[number])
    ) {
      query = query.eq("kategori", kategori);
    }

    if (jenisPinjam === "Gratis" || jenisPinjam === "Sewa") {
      query = query.eq("jenis_pinjam", jenisPinjam);
    }

    if (rawQ) {
      const escaped = escapeLikePattern(rawQ);
      query = query.or(
        `nama_barang.ilike.%${escaped}%,deskripsi_kondisi.ilike.%${escaped}%`
      );
    }

    if (sortParam === "terlama") {
      query = query.order("dibuat_pada", { ascending: true });
    } else if (sortParam === "nama_asc") {
      query = query.order("nama_barang", { ascending: true });
    } else {
      query = query.order("dibuat_pada", { ascending: false });
    }

    const [{ data: items, count, error: listError }, { count: unreadCount }] =
      await Promise.all([
        query.range(from, to),
        supabase
          .from("notifikasi")
          .select("*", { count: "exact", head: true })
          .eq("nim_penerima", user.nim)
          .eq("sudah_dibaca", false),
      ]);

    if (listError) {
      return NextResponse.json(
        { ok: false, message: "Gagal memuat daftar katalog barang." },
        { status: 500 }
      );
    }

    const ownerNims = Array.from(new Set((items ?? []).map((item) => item.nim_pemilik)));
    let ownerMap = new Map<string, { nama_lengkap: string; fakultas_prodi: string }>();

    if (ownerNims.length > 0) {
      const { data: owners } = await supabase
        .from("mahasiswa")
        .select("nim, nama_lengkap, fakultas_prodi")
        .in("nim", ownerNims);

      ownerMap = new Map(
        (owners ?? []).map((o) => [
          o.nim,
          { nama_lengkap: o.nama_lengkap, fakultas_prodi: o.fakultas_prodi },
        ])
      );
    }

    const enrichedItems = (items ?? []).map((item) => ({
      ...item,
      pemilik_nama: ownerMap.get(item.nim_pemilik)?.nama_lengkap ?? item.nim_pemilik,
      pemilik_prodi: ownerMap.get(item.nim_pemilik)?.fakultas_prodi ?? "",
    }));

    const totalItems = count ?? 0;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

    return NextResponse.json({
      ok: true,
      viewer: user,
      unreadNotifications: unreadCount ?? 0,
      items: enrichedItems,
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages,
      },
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

    const formData = await request.formData();
    const { catalog, messages } = APP_CONFIG;

    const fotoFile = formData.get("foto");
    const namaBarang = String(formData.get("nama_barang") ?? "").trim();
    const kategori = String(formData.get("kategori") ?? "").trim();
    const deskripsiKondisi = String(formData.get("deskripsi_kondisi") ?? "").trim();
    const titikTemu = String(formData.get("titik_temu") ?? "").trim();
    const jenisPinjam = String(formData.get("jenis_pinjam") ?? "").trim();
    const biayaSewaRaw = String(formData.get("biaya_sewa") ?? "").trim();

    const fieldErrors: BarangFieldErrors = {};

    // 1. Validasi Foto (wajib, JPG/PNG, maks 5 MB)
    if (!(fotoFile instanceof File) || fotoFile.size === 0) {
      fieldErrors.foto = messages.catalog.fotoRequired;
    } else if (
      !catalog.allowedFotoTypes.includes(fotoFile.type as (typeof catalog.allowedFotoTypes)[number])
    ) {
      fieldErrors.foto = messages.catalog.fotoInvalidFormat;
    } else if (fotoFile.size > catalog.fotoMaxBytes) {
      fieldErrors.foto = messages.catalog.fotoMaxSize;
    }

    // 2. Validasi Nama Barang
    if (!namaBarang) {
      fieldErrors.nama_barang = messages.catalog.namaRequired;
    } else if (namaBarang.length > catalog.namaMaxLength) {
      fieldErrors.nama_barang = messages.catalog.namaMaxLength;
    }

    // 3. Validasi Kategori
    if (
      !kategori ||
      !catalog.categories.includes(kategori as (typeof catalog.categories)[number])
    ) {
      fieldErrors.kategori = messages.catalog.kategoriRequired;
    }

    // 4. Validasi Deskripsi Kondisi Fisik (10–500 karakter)
    if (!deskripsiKondisi || deskripsiKondisi.length < catalog.deskripsiMinLength) {
      fieldErrors.deskripsi_kondisi = messages.catalog.deskripsiMinLength;
    } else if (deskripsiKondisi.length > catalog.deskripsiMaxLength) {
      fieldErrors.deskripsi_kondisi = messages.catalog.deskripsiMaxLength;
    }

    // 5. Validasi Titik Temu
    if (!titikTemu) {
      fieldErrors.titik_temu = messages.catalog.titikTemuRequired;
    } else if (titikTemu.length > catalog.titikTemuMaxLength) {
      fieldErrors.titik_temu = messages.catalog.titikTemuMaxLength;
    }

    // 6. Validasi Jenis Peminjaman & Biaya Sewa
    if (jenisPinjam !== "Gratis" && jenisPinjam !== "Sewa") {
      fieldErrors.jenis_pinjam = messages.catalog.jenisPinjamRequired;
    } else if (jenisPinjam === "Sewa" && !biayaSewaRaw) {
      fieldErrors.biaya_sewa = messages.catalog.biayaSewaRequired;
    } else if (jenisPinjam === "Sewa" && biayaSewaRaw.length > catalog.biayaSewaMaxLength) {
      fieldErrors.biaya_sewa = `Biaya sewa maksimal ${catalog.biayaSewaMaxLength} karakter`;
    }

    if (Object.keys(fieldErrors).length > 0) {
      return NextResponse.json({ ok: false, fieldErrors }, { status: 400 });
    }

    const validFile = fotoFile as File;
    const ext = validFile.type === "image/png" ? "png" : "jpg";
    const storagePath = `${user.nim}/${Date.now()}-${randomUUID()}.${ext}`;

    const supabase = createSupabaseServerClient();
    const fileBuffer = Buffer.from(await validFile.arrayBuffer());

    const { error: uploadError } = await supabase.storage
      .from("barang-foto")
      .upload(storagePath, fileBuffer, {
        contentType: validFile.type,
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json(
        { ok: false, message: "Gagal mengunggah foto barang ke penyimpanan." },
        { status: 500 }
      );
    }

    const { data: publicUrlData } = supabase.storage
      .from("barang-foto")
      .getPublicUrl(storagePath);

    const { data: inserted, error: insertError } = await supabase
      .from("barang")
      .insert({
        nim_pemilik: user.nim,
        foto: publicUrlData.publicUrl,
        nama_barang: namaBarang,
        kategori,
        deskripsi_kondisi: deskripsiKondisi,
        titik_temu: titikTemu,
        jenis_pinjam: jenisPinjam,
        biaya_sewa: jenisPinjam === "Sewa" ? biayaSewaRaw : null,
        status: "Tersedia",
        tampil_di_katalog: true,
      })
      .select("id_barang")
      .single();

    if (insertError || !inserted) {
      // Bersihkan file di storage bila insert database gagal
      await supabase.storage.from("barang-foto").remove([storagePath]);
      return NextResponse.json(
        { ok: false, message: "Gagal menyimpan data barang." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        message: messages.catalog.addSuccess,
        id_barang: inserted.id_barang,
        redirectTo: `/barang/${inserted.id_barang}?created=1`,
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