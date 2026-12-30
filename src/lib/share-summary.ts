import LZString from "lz-string";
import { decryptToBytes } from "@/lib/crypto";
import { getSupabase } from "@/lib/supabase";
import {
  isValidSummary,
  parseShareParam,
  summarizeShare,
  type ShareData,
  type ShareSummary,
} from "@/lib/summary";

/**
 * Server-side helper for link-preview metadata.
 * New share links keep the decryption key in the URL fragment (#), so the server
 * only ever sees the share id and reads the public aggregate summary. Legacy
 * ?share=<id>-<key> links and legacy ?data= links are still supported.
 */
export async function getShareSummary(params: {
  share?: string;
  data?: string;
}): Promise<ShareSummary | null> {
  try {
    if (params.data) {
      const json = LZString.decompressFromEncodedURIComponent(params.data);
      if (!json) return null;
      return summarizeShare(JSON.parse(json) as ShareData);
    }

    if (params.share) {
      const parsed = parseShareParam(params.share);
      if (!parsed) return null;

      const supabase = getSupabase();
      if (!supabase) return null;

      const { data, error } = await supabase
        .from("grade_shares")
        .select("payload, expires_at, summary")
        .eq("id", parsed.id)
        .maybeSingle();

      if (error || !data) return null;
      if (data.expires_at && new Date(data.expires_at).getTime() < Date.now()) return null;

      // New links: aggregate stats were stored at creation time, no key needed.
      if (isValidSummary(data.summary)) return data.summary;

      // Legacy links: key was in the query string, so we can decrypt for previews.
      if (parsed.keyHex && typeof data.payload === "string") {
        const bytes = await decryptToBytes(data.payload, parsed.keyHex);
        const json = LZString.decompressFromUint8Array(bytes);
        if (!json) return null;
        return summarizeShare(JSON.parse(json) as ShareData);
      }
    }
  } catch (error) {
    console.error("Failed to read share summary:", error);
  }
  return null;
}
