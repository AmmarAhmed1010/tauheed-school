import type { Metadata } from "next";
import "./styles.css";
import "./workspace.css";
import "./records.css";

export const metadata: Metadata = {
  title: "Tauheed School",
  description: "Tauheed School workspace",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
