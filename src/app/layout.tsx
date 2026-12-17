import type { Metadata, Viewport } from "next";
import { Inter, Lora } from "next/font/google";
import AccountSync from "@/components/AccountSync";
import BottomNav from "@/components/BottomNav";
import DailyCheckIn from "@/components/DailyCheckIn";
import WaveBackground from "@/components/WaveBackground";
import Welcome from "@/components/Welcome";
import "./liftkit-spacing.css";
import "./globals.css";

// Italic faces are loaded too: work titles and journal excerpts are italic,
// and a browser-slanted upright face looks wrong.
const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

const lora = Lora({
  variable: "--font-serif",
  subsets: ["latin"],
  style: ["normal", "italic"],
  fallback: ["Georgia", "serif"],
});

export const metadata: Metadata = {
  title: "MoodLift",
  description: "Uplifting quotes, a private journal and a daily mood check-in.",
};

export const viewport: Viewport = {
  themeColor: "#061315", // keep in sync with --bg-top in globals.css
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className={`${inter.variable} ${lora.variable}`}>
      <body>
        {/* Shared by every page, so kept-alive routes don't each run a canvas. */}
        <WaveBackground />
        {children}
        <BottomNav />
        <AccountSync />
        <Welcome />
        <DailyCheckIn />
      </body>
    </html>
  );
}
