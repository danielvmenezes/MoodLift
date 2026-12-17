"use client";

import { useSyncExternalStore } from "react";
import { usePreview } from "@/lib/account";
import { dayIndex, weekKey } from "@/lib/week";
import Breathe from "./Breathe";
import SignUpCard from "./SignUpCard";
import WeekRecap from "./WeekRecap";
import WeeklyPractices from "./WeeklyPractices";
import styles from "./Week.module.css";

const noSubscribe = () => () => {};
// Read once per render pass; the key only changes at midnight.
const nowKey = () => {
  const now = new Date();
  return `${weekKey(now)}:${dayIndex(now)}`;
};

/**
 * The personal half of the week page. It depends on this device's storage
 * and clock, so it renders once React has taken over (tests wait for it).
 */
export default function WeekView() {
  const key = useSyncExternalStore(noSubscribe, nowKey, () => null);
  const preview = usePreview();
  if (!key || preview === undefined) return <div className={styles.personal} data-testid="week-personal" data-hydrated="false" />;
  const [week, day] = key.split(":");
  const today = Number(day);

  if (preview) {
    return (
      <div className={styles.personal} data-testid="week-personal" data-hydrated="true">
        <Breathe week={week} />
        <SignUpCard title="Make the week yours">
          With an account you also get one small practice a day and a recap of your week.
        </SignUpCard>
      </div>
    );
  }

  return (
    <div className={styles.personal} data-testid="week-personal" data-hydrated="true">
      <WeeklyPractices week={week} today={today} />
      <Breathe week={week} />
      <WeekRecap week={week} today={today} />
    </div>
  );
}
