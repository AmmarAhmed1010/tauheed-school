import type { Metadata } from "next";
import "./styles.css";
import "./workspace.css";
import "./records.css";
import "./pages.css";

export const metadata: Metadata = {
  title: "Tauheed School",
  description: "Tauheed School workspace",
};

// Set the host before the first paint so the desktop header never shows the web navigation.
const hostScript = `(function(){try{if("__TAURI_INTERNALS__" in window${process.env.NODE_ENV === "development" ? ' || new URLSearchParams(location.search).get("desktop-preview")==="1"' : ""})document.documentElement.dataset.schoolHost="desktop"}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: hostScript }} /></head><body>{children}</body></html>;
}
