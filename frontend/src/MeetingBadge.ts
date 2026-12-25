import { useCallback, useEffect, useState } from "react";

type Badge = { count: number; ids: number[] };
export async function meetingBadge(ids?: number[]): Promise<Badge> {
  const response = await fetch(
    "/api/meeting-notifications",
    ids === undefined
      ? {
          cache: "no-store",
        }
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids }),
        },
  );
  if (!response.ok) throw Error("Meeting notifications unavailable.");
  const data = await response.json();
  return {
    count: data.count,
    ids: typeof data.ids === "string" ? JSON.parse(data.ids) : data.ids,
  };
}

export function useMeetingBadge(user?: number) {
  const [badge, set] = useState<{ user: number; count: number }>();
  const update = useCallback(
    (count: number) => {
      if (user) set({ user, count });
    },
    [user],
  );
  useEffect(() => {
    if (!user) return;
    let active = true;
    async function refresh() {
      try {
        const data = await meetingBadge();
        if (active) update(data.count);
      } catch {
        if (active) update(0);
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [user, update]);
  return { count: badge && badge.user === user ? badge.count : 0, update };
}
