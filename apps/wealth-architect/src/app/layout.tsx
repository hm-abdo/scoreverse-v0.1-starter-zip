import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = { title: { default: "Wealth Architect 2036", template: "%s | Wealth Architect 2036" }, description: "From skills to income. From income to assets. From assets to financial freedom.", robots: { index: false } };
export const viewport: Viewport = { themeColor: "#0a1424" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body className="font-sans">{children}</body></html>;
}
