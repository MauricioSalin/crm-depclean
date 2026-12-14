import type { MetadataRoute } from "next"
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/frotas",
    name: "Depclean Frotas",
    short_name: "Frotas",
    description: "Gestão de frota e jornada do motorista.",
    lang: "pt-BR",
    start_url: "/frotas",
    scope: "/frotas",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/pwa-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/pwa-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/pwa-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Veículos", url: "/frotas/veiculos" },
      { name: "Solicitações", url: "/frotas/solicitacoes" },
    ],
  }
}
