import {
  BatteryLow,
  Brain,
  CalendarClock,
  CircleCheck,
  CircleHelp,
  Cloud,
  CloudDrizzle,
  CloudLightning,
  CloudRain,
  CloudSun,
  Footprints,
  HeartCrack,
  Layers,
  Moon,
  Smile,
  Sparkles,
  Sun,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Level } from "@/lib/mood";

/** Weather for how someone feels overall: one consistent family of icons. */
export const LEVEL_ICONS: Record<Level, LucideIcon> = {
  great: Sun,
  good: CloudSun,
  okay: Cloud,
  low: CloudDrizzle,
  rough: CloudLightning,
};

export const REASON_ICONS: Record<string, LucideIcon> = {
  racing: Brain,
  worried: CalendarClock,
  empty: BatteryLow,
  plate: Layers,
  lonely: CloudRain,
  wrong: HeartCrack,
  unsure: CircleHelp,
  slept: Moon,
  people: Users,
  done: CircleCheck,
  moved: Footprints,
  "good-news": Sparkles,
  "good-day": Smile,
};
