import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { PRODUCT_NAME } from "@/lib/consent";
import "./globals.css";

const sans = localFont({ src: "../fonts/Archivo.woff2", weight: "400 900", variable: "--font-sans", declarations: [{ prop: "font-stretch", value: "62% 125%" }] });
const mono = localFont({ src: "../fonts/ChivoMono.woff2", weight: "400 700", variable: "--font-mono" });

export const metadata: Metadata = {
  title: { default: PRODUCT_NAME, template: `%s · ${PRODUCT_NAME}` },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" className={`${sans.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
