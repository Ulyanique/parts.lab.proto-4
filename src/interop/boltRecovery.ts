import { boltPairLinks, inspectPeerBoltLink } from "./boltPair";
import { LINK_LIMITS } from "../utils/urlState";

/** Text-only proposal for the exact abbreviated preset; never infers defaults or applies state. */
export function proposeExplicitBoltHash(text: string): string | null {
  if (text.length > LINK_LIMITS.characters) return null;
  try {
    let fragment = text.trim();
    if (!fragment.startsWith("#")) {
      const url = new URL(fragment);
      if (!["http:", "https:"].includes(url.protocol) || url.search || url.username || url.password) return null;
      fragment = url.hash;
    }
    const params = new URLSearchParams(fragment.slice(fragment.indexOf("?") + 1));
    if ([...params.keys()].length !== 2 || params.get("size") !== "M10" || params.get("l") !== "40") return null;
    // Shared strict inspector is the final authority: no extra fields, IDs, material slots or unsafe keys.
    inspectPeerBoltLink(`${fragment}&grade=8.8&finish=zinc`);
    return boltPairLinks.peer;
  } catch { return null; }
}
