import { useEffect, useState } from "react";

/** Shared with proto-3: columns at >=1024px, modal panels below that breakpoint. */
export const COMPACT_LAYOUT = "(width < 1024px)";

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
}
