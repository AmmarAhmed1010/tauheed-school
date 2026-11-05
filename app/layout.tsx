import type { Metadata } from "next";
import "./styles.css";

export const metadata: Metadata = {
  title: "School PK | Module Demo",
  description: "Interactive frontend demo of the School PK module",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
