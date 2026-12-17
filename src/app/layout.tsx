import type { Metadata, Viewport } from "next";
import { Inter, Lora } from "next/font/google";
import AccountSync from "@/components/AccountSync";
import BottomNav from "@/components/BottomNav";
import DailyCheckIn from "@/components/DailyCheckIn";
import WaveBackground from "@/components/WaveBackground";
import Welcome from "@/components/Welcome";
import "./liftkit-spacing.css";
import "./globals.css";

const inter = Inter({ variable: "--font-sans", subsets: ["latin"] });

const lora = Lora({
  variable: "--font-serif",
  subsets: ["latin"],
  fallback: ["Georgia", "serif"],
});

// Real italics, because a browser-slanted upright face looks wrong. Only the
// journal and week pages use them, so they load there instead of everywhere.
const interItalic = Inter({
  variable: "--font-sans-italic",
  subsets: ["latin"],
  style: "italic",
  preload: false,
});

const loraItalic = Lora({
  variable: "--font-serif-italic",
  subsets: ["latin"],
  style: "italic",
  preload: false,
  fallback: ["Georgia", "serif"],
});

const fonts = [inter, lora, interItalic, loraItalic].map((font) => font.variable).join(" ");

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
    <html lang="en-GB" className={fonts}>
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
