import PageLoader from "@/components/PageLoader";

export default function GlobalLoading() {
  return (
    <PageLoader
      label="Memuat halaman..."
      sublabel="Mohon tunggu sebentar"
      fullScreen
    />
  );
}