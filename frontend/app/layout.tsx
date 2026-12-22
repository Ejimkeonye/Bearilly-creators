
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Bearilly Creators | Turn Your Ideas Into Digital Products",
    template: "%s | Bearilly Creators",
  },
  description:
    "Turn your knowledge, ideas and documents into digital products with the help of AI. Create, customise and share your products with Bearilly Creators.",
  applicationName: "Bearilly Creators",
  keywords: [
    "Bearilly Creators",
    "AI creator platform",
    "digital products",
    "AI product generation",
    "online courses",
    "ebooks",
    "creator marketplace",
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
