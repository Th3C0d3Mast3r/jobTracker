import type React from "react"
import type { Metadata } from "next"
import { GeistSans } from "geist/font/sans"
import { GeistMono } from "geist/font/mono"
import { Instrument_Serif } from "next/font/google"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/sonner"
import "./globals.css"

const serif = Instrument_Serif({ weight: "400", style: ["normal", "italic"], subsets: ["latin"], variable: "--font-instrument-serif" })

const description =
  "Search the careers pages of 87 companies at once and track every application from saved to offer. Runs in your browser with no account, or self-hosted with Docker."

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL || "https://apply-d.vercel.app"),
  title: { default: "Applyd: every application, accounted for", template: "%s · Applyd" },
  description,
  applicationName: "Applyd",
  authors: [{ name: "Devesh Acharya" }],
  generator: "Devesh",
  icons: "/favicon.svg",
  openGraph: { type: "website", siteName: "Applyd", title: "Applyd: every application, accounted for", description },
  twitter: { card: "summary", title: "Applyd", description },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable} ${serif.variable}`}>
      <head>
        <style>{`
html {
  font-family: ${GeistSans.style.fontFamily};
}
        `}</style>
      </head>
      <body>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          {children}
          <Toaster richColors position="bottom-right" />
        </ThemeProvider>
      </body>
    </html>
  )
}
