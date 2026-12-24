import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "pinjam.in",
    short_name: "pinjam.in",
    description: "Peminjaman dan donasi barang mahasiswa UMS",
    start_url: "/",
    display: "standalone",
    orientation: "portrait-primary",
    lang: "id",
    // W3C Web App Manifest JSON cannot resolve CSS var() tokens.
    theme_color: "#1d4ed8",
    background_color: "#f8fafc",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
