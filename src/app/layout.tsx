import type { Metadata, Viewport } from "next";
import { ServiceWorker } from "@/components/service-worker";
import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Doable",
  applicationName: "Doable",
  // Opens without Safari's UI when added to the home screen on iOS.
  appleWebApp: { capable: true, title: "Doable", statusBarStyle: "default" },
};

// Tints the browser and installed app's title bar to match what's under it:
// the app bar (the theme's container color) on narrow screens, the page's
// background on wide ones. This follows the OS; ThemeColor switches it to the
// mode picked in the app.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light) and (width < 840px)", color: "#F4EDEB" },
    { media: "(prefers-color-scheme: dark) and (width < 840px)", color: "#2E2A28" },
    { media: "(prefers-color-scheme: light)", color: "#FCF9F8" },
    { media: "(prefers-color-scheme: dark)", color: "#161312" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Google+Sans+Code:ital,wght,MONO@0,300..800,1;1,300..800,1&family=Google+Sans:ital,opsz,wght@0,17..18,400..700;1,17..18,400..700&display=swap"
        />
      </head>
      <body>
        <Providers>{children}</Providers>
        <ServiceWorker />
      </body>
    </html>
  );
}
