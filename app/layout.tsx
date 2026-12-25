import type { Metadata } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/inter/800.css";
import "./globals.css";
import { siteUrl } from "@/lib/site";
import { THEME_STORAGE_KEY } from "@/lib/theme";

const themeScript = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t;}}catch(e){}})();`;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: "JOTTACELL | Celulares en Perú con garantía",
    template: "%s | JOTTACELL",
  },
  description:
    "Celulares nuevos con garantía. Compara modelos, colores y capacidades, y coordina tu compra por WhatsApp.",
  applicationName: "JOTTACELL",
  keywords: [
    "celulares",
    "celulares Perú",
    "iPhone",
    "Samsung",
    "Xiaomi",
    "celulares con garantía",
    "JOTTACELL",
  ],
  authors: [{ name: "JOTTACELL" }],
  creator: "JOTTACELL",
  icons: { icon: "/jottacell-mark.svg", apple: "/jottacell-mark.svg" },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
  openGraph: {
    type: "website",
    locale: "es_PE",
    siteName: "JOTTACELL",
    title: "JOTTACELL | Celulares en Perú con garantía",
    description:
      "Elige tu próximo celular: modelos, colores y capacidades con precio en soles.",
    images: [{ url: "/jottacell-mark.svg" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "JOTTACELL | Celulares en Perú con garantía",
    description: "Celulares nuevos con garantía.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
