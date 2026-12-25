import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to CampusSync to upload, review or look up certificates.",
  openGraph: {
    title: "Sign in",
    description: "Sign in to CampusSync to upload, review or look up certificates.",
  },
  twitter: {
    title: "Sign in",
    description: "Sign in to CampusSync to upload, review or look up certificates.",
  },
};

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
