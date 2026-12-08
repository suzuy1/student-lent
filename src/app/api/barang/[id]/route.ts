import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { APP_CONFIG } from "@/config/app.config";
import type { BarangFieldErrors } from "@/app/api/barang/route";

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
    const idBarang = Number(id);
    if (!Number.isInteger(idBarang) || idBarang <= 0) {
      return NextResponse.json({ ok: false, message: "ID barang tidak valid." }, { status: 400 });
    }

    const supabase = createSupabaseServerClient();

    const { data: barang, error: barangError } = await supabase
      .from("barang")
      .select(
        "id_barang, nim_pemilik, foto, nama_barang, kategori, deskripsi_kondisi, titik_temu, jenis_pinjam, biaya_sewa, status, tampil_di_katalog, dibuat_pada"
      )
      .eq("id_barang", idBarang)
      .is("dihapus_pada", null)
      .maybeSingle();

    if (barangError) {
      return NextResponse.json(
        { ok: false, message: "Terjadi gangguan pada server." },
        { status: 500 }
      );
    }

    if (!barang) {
      return NextResponse.json(
        { ok: false, message: "Barang tidak ditemukan atau sudah dihapus." },
        { status: 404 }
      );
    }

    const isOwner = barang.nim_pemilik === user.nim;

    const [{ data: pemilik }, { data: ulasanRows }] = await Promise.all([
      supabase
        .from("mahasiswa")
        .select("nim, nama_lengkap, fakultas_prodi")
        .eq("nim", barang.nim_pemilik)
        .maybeSingle(),
      supabase.from("ulasan").select("rating").eq("nim_dinilai", barang.nim_pemilik),
    ]);

    const totalUlasan = (ulasanRows ?? []).length;
    const avgRating =
      totalUlasan > 0
        ? Number(
            (
              (ulasanRows ?? []).reduce((sum, row) => sum + Number(row.rating), 0) / totalUlasan
            ).toFixed(1)
          )
        : null;

    return NextResponse.json({
      ok: true,
      viewer: user,
      isOwner,
      barang,
      owner: {
        nim: pemilik?.nim ?? barang.nim_pemilik,
        nama_lengkap: pemilik?.nama_lengkap ?? barang.nim_pemilik,
        fakultas_prodi: pemilik?.fakultas_prodi ?? "-",
        avg_rating: avgRating,
        total_ulasan: totalUlasan,
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Terjadi gangguan pada server." },
      { status: 500 }
    );
  }
}

function extractStoragePath(publicUrl: string): string | null {
  const marker = "/storage/v1/object/public/barang-foto/";
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(publicUrl.slice(idx + marker.length));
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
    const idBarang = Number(id);
    if (!Number.isInteger(idBarang) || idBarang <= 0) {
      return NextResponse.json({ ok: false, message: "ID barang tidak valid." }, { status: 400 });
    }

    const supabase = createSupabaseServerClient();

    const { data: existing, error: fetchError } = await supabase
      .from("barang")
      .select("id_barang, nim_pemilik, foto, status, tampil_di_katalog")
      .eq("id_barang", idBarang)
      .is("dihapus_pada", null)
      .maybeSingle();

    if (fetchError) {
      return NextResponse.json(
        { ok: false, message: "Terjadi gangguan pada server." },
        { status: 500 }
      );
    }

    if (!existing) {
      return NextResponse.json(
        { ok: false, message: "Barang tidak ditemukan." },
        { status: 404 }
      );
    }

    if (existing.nim_pemilik !== user.nim) {
      return NextResponse.json(
        { ok: false, message: "Anda tidak memiliki akses untuk mengubah barang ini." },
        { status: 403 }
      );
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
    const tampilRaw = formData.get("tampil_di_katalog");
    const tampilDiKatalog =
      tampilRaw === null ? existing.tampil_di_katalog : String(tampilRaw) === "true";

    const fieldErrors: BarangFieldErrors = {};

    const hasNewFoto = fotoFile instanceof File && fotoFile.size > 0;
    if (hasNewFoto) {
      if (
        !catalog.allowedFotoTypes.includes(
          fotoFile.type as (typeof catalog.allowedFotoTypes)[number]
        )
      ) {
        fieldErrors.foto = messages.catalog.fotoInvalidFormat;
      } else if (fotoFile.size > catalog.fotoMaxBytes) {
        fieldErrors.foto = messages.catalog.fotoMaxSize;
      }
    }

    if (!namaBarang) {
      fieldErrors.nama_barang = messages.catalog.namaRequired;
    } else if (namaBarang.length > catalog.namaMaxLength) {
      fieldErrors.nama_barang = messages.catalog.namaMaxLength;
    }

    if (
      !kategori ||
      !catalog.categories.includes(kategori as (typeof catalog.categories)[number])
    ) {
      fieldErrors.kategori = messages.catalog.kategoriRequired;
    }

    if (!deskripsiKondisi || deskripsiKondisi.length < catalog.deskripsiMinLength) {
      fieldErrors.deskripsi_kondisi = messages.catalog.deskripsiMinLength;
    } else if (deskripsiKondisi.length > catalog.deskripsiMaxLength) {
      fieldErrors.deskripsi_kondisi = messages.catalog.deskripsiMaxLength;
    }

    if (!titikTemu) {
      fieldErrors.titik_temu = messages.catalog.titikTemuRequired;
    } else if (titikTemu.length > catalog.titikTemuMaxLength) {
      fieldErrors.titik_temu = messages.catalog.titikTemuMaxLength;
    }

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

    let nextFotoUrl = existing.foto;
    let uploadedNewPath: string | null = null;

    if (hasNewFoto) {
      const validFile = fotoFile as File;
      const ext = validFile.type === "image/png" ? "png" : "jpg";
      uploadedNewPath = `${user.nim}/${Date.now()}-${randomUUID()}.${ext}`;
      const fileBuffer = Buffer.from(await validFile.arrayBuffer());

      const { error: uploadError } = await supabase.storage
        .from("barang-foto")
        .upload(uploadedNewPath, fileBuffer, {
          contentType: validFile.type,
          upsert: false,
        });

      if (uploadError) {
        return NextResponse.json(
          { ok: false, message: "Gagal mengunggah foto baru ke penyimpanan." },
          { status: 500 }
        );
      }

      const { data: publicUrlData } = supabase.storage
        .from("barang-foto")
        .getPublicUrl(uploadedNewPath);
      nextFotoUrl = publicUrlData.publicUrl;
    }

    const { error: updateError } = await supabase
      .from("barang")
      .update({
        foto: nextFotoUrl,
        nama_barang: namaBarang,
        kategori,
        deskripsi_kondisi: deskripsiKondisi,
        titik_temu: titikTemu,
        jenis_pinjam: jenisPinjam,
        biaya_sewa: jenisPinjam === "Sewa" ? biayaSewaRaw : null,
        tampil_di_katalog: tampilDiKatalog,
      })
      .eq("id_barang", idBarang);

    if (updateError) {
      if (uploadedNewPath) {
        await supabase.storage.from("barang-foto").remove([uploadedNewPath]);
      }
      return NextResponse.json(
        { ok: false, message: "Gagal menyimpan perubahan barang." },
        { status: 500 }
      );
    }

    // Hapus foto lama di storage bila berhasil diganti
    if (uploadedNewPath) {
      const oldPath = extractStoragePath(existing.foto);
      if (oldPath) {
        await supabase.storage.from("barang-foto").remove([oldPath]);
      }
    }

    return NextResponse.json({
      ok: true,
      message: messages.catalog.updateSuccess,
      redirectTo: `/barang/${idBarang}?updated=1`,
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Terjadi gangguan pada server." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ ok: false, message: "Sesi tidak valid." }, { status: 401 });
    }

    const { id } = await context.params;
    const idBarang = Number(id);
    if (!Number.isInteger(idBarang) || idBarang <= 0) {
      return NextResponse.json({ ok: false, message: "ID barang tidak valid." }, { status: 400 });
    }

    const supabase = createSupabaseServerClient();

    const { data: existing, error: fetchError } = await supabase
      .from("barang")
      .select("id_barang, nim_pemilik, status")
      .eq("id_barang", idBarang)
      .is("dihapus_pada", null)
      .maybeSingle();

    if (fetchError) {
      return NextResponse.json(
        { ok: false, message: "Terjadi gangguan pada server." },
        { status: 500 }
      );
    }

    if (!existing) {
      return NextResponse.json(
        { ok: false, message: "Barang tidak ditemukan." },
        { status: 404 }
      );
    }

    if (existing.nim_pemilik !== user.nim) {
      return NextResponse.json(
        { ok: false, message: "Anda tidak memiliki akses untuk menghapus barang ini." },
        { status: 403 }
      );
    }

    // Cegah penghapusan jika barang sedang dalam transaksi aktif
    const { data: activeTrx } = await supabase
      .from("transaksi_peminjaman")
      .select("id_transaksi")
      .eq("id_barang", idBarang)
      .in("status", ["Menunggu Konfirmasi", "Dipesan", "Sedang Dipinjam"])
      .limit(1);

    if (existing.status !== "Tersedia" || (activeTrx && activeTrx.length > 0)) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Barang tidak dapat dihapus karena sedang dalam pengajuan atau peminjaman aktif.",
        },
        { status: 409 }
      );
    }

    const { error: deleteError } = await supabase
      .from("barang")
      .update({
        dihapus_pada: new Date().toISOString(),
        tampil_di_katalog: false,
      })
      .eq("id_barang", idBarang);

    if (deleteError) {
      return NextResponse.json(
        { ok: false, message: "Gagal menghapus barang." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: APP_CONFIG.messages.catalog.deleteSuccess,
      redirectTo: "/profil?deleted=1",
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Terjadi gangguan pada server." },
      { status: 500 }
    );
  }
}