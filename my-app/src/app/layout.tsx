import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";
import { OrganizationProvider } from "@/contexts/OrganizationContext";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ToastProvider } from "@/components/ui/toast";

const archivo = Archivo({
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

const title = "CampusSync: certificates anyone can check";
const description =
  "Students upload certificates, faculty check them against the original, and each approved one becomes a signed credential that anyone can verify without an account.";

export const metadata: Metadata = {
  title: { default: title, template: "%s | CampusSync" },
  description,
  metadataBase: new URL("https://campusync1.vercel.app"),
  openGraph: { type: "website", locale: "en_US", url: "/", title, description, siteName: "CampusSync" },
  twitter: { card: "summary", title, description },
  icons: { icon: { url: "/logo-clean.svg", type: "image/svg+xml" } },
};

export const viewport: Viewport = { themeColor: "#13264b" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={archivo.variable}>
      <body className="antialiased font-sans min-h-screen">
        <ErrorBoundary>
          <ToastProvider>
            <OrganizationProvider>
              {children}
            </OrganizationProvider>
          </ToastProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
