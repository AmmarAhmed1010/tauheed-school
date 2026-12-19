import type { Metadata } from "next";
import "./styles.css";

export const metadata: Metadata = {
  title: "Tauheed School | Module Demo",
  description: "Interactive frontend demo of the Tauheed School module",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
