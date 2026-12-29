import type { Metadata } from "next";
import "./globals.css";

const siteTitle = "Space World — Explorer App";
const siteDescription = "Complete a six-stage journey from Earth to Satellites, record every discovery in your Flight Log, and become a Space World explorer.";
const socialImage = "https://space-world-rosy.vercel.app/og-space-world.jpg";

export const metadata: Metadata = {
  metadataBase: new URL('https://space-world-rosy.vercel.app'),
  alternates: { canonical: '/' },
  title: siteTitle,
  description: siteDescription,
  icons: { icon: "/favicon.svg" },
  openGraph: {
    url: 'https://space-world-rosy.vercel.app/',
    type: "website",
    locale: "en_US",
    siteName: "Space World",
    title: siteTitle,
    description: siteDescription,
    images: [{
      url: socialImage,
      width: 1200,
      height: 630,
      alt: "Space World astronaut overlooking Earth, Saturn and a spiral galaxy",
    }],
  },
  twitter: {
    card: "summary_large_image",
    title: siteTitle,
    description: siteDescription,
    images: [socialImage],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
