// GoatCounter page-view tracking (privacy-friendly, no cookies).
// Counts SPA route changes; skipped on admin routes.
import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const MAX_RETRIES = 10; // script loads async; retry briefly if not ready yet
const RETRY_DELAY_MS = 500;

const GoatCounter = () => {
  const location = useLocation();

  useEffect(() => {
    // Don't track moderation/admin pages
    if (location.pathname.startsWith("/admin") || location.pathname.startsWith("/manage")) return;

    let retries = 0;
    let timer: ReturnType<typeof setTimeout>;

    const count = () => {
      const gc = (window as any).goatcounter;
      if (gc?.count) {
        gc.count({ path: location.pathname + location.search });
      } else if (retries < MAX_RETRIES) {
        retries += 1;
        timer = setTimeout(count, RETRY_DELAY_MS);
      }
    };
    count();

    return () => clearTimeout(timer);
  }, [location.pathname, location.search]);

  return null;
};

export default GoatCounter;
