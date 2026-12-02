import { useEffect, useState } from "react";

/** Below this width the dashboard is the swipeable phone layout (index.css has the same number). */
const PHONE_QUERY = "(max-width: 559px)";

function matchesPhone(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(PHONE_QUERY).matches;
}

/** Whether the screen is phone-width; follows the window as it is resized or rotated. */
export function useIsPhone(): boolean {
  const [phone, setPhone] = useState(matchesPhone);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(PHONE_QUERY);
    function onChange() {
      setPhone(query.matches);
    }
    onChange();
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return phone;
}
