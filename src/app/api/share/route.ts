import { NextRequest } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { isValidSummary, type ShareSummary } from "@/lib/summary";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAYLOAD_RE = /^[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$/;
const MAX_PAYLOAD_LENGTH = 100_000;
const DEFAULT_TTL = 60 * 60 * 24 * 7;
const MIN_TTL = 60;
const MAX_TTL = 60 * 60 * 24 * 30;

function json(body: unknown, status: number, extraHeaders?: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const supabase = getSupabase();
    if (!supabase) {
      return json({ error: "Sharing is not configured on this deployment." }, 503);
    }

    const body = (await req.json().catch(() => null)) as {
      payload?: unknown;
      summary?: unknown;
      ttlSeconds?: unknown;
    } | null;

    const payload = body?.payload;
    if (
      typeof payload !== "string" ||
      payload.length > MAX_PAYLOAD_LENGTH ||
      !PAYLOAD_RE.test(payload)
    ) {
      return json({ error: "Invalid or missing payload." }, 400);
    }

    const summary: ShareSummary | null = isValidSummary(body?.summary) ? body.summary : null;

    const rawTtl = Number(body?.ttlSeconds);
    const ttl =
      Number.isFinite(rawTtl) && rawTtl > 0
        ? Math.min(Math.max(Math.floor(rawTtl), MIN_TTL), MAX_TTL)
        : DEFAULT_TTL;
    const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();

    let result = await supabase
      .from("grade_shares")
      .insert({ payload, expires_at: expiresAt, ...(summary ? { summary } : {}) })
      .select("id")
      .single();

    // Gracefully support deployments that haven't run the summary column migration yet.
    if (
      result.error &&
      summary &&
      (result.error.code === "PGRST204" || /summary/i.test(result.error.message))
    ) {
      result = await supabase
        .from("grade_shares")
        .insert({ payload, expires_at: expiresAt })
        .select("id")
        .single();
    }

    if (result.error || !result.data) {
      console.error("Supabase insert error", result.error);
      return json({ error: "Could not create share." }, 500);
    }

    return json({ id: result.data.id, expiresAt }, 200);
  } catch (error) {
    console.error("Share POST error", error);
    return json({ error: "Could not create share." }, 500);
  }
}

export async function GET(req: NextRequest) {
  try {
    const supabase = getSupabase();
    if (!supabase) {
      return json({ error: "Sharing is not configured on this deployment." }, 503);
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id || !UUID_RE.test(id)) {
      return json({ error: "Invalid or missing id." }, 400);
    }

    const { data, error } = await supabase
      .from("grade_shares")
      .select("payload, expires_at")
      .eq("id", id)
      .maybeSingle();

    if (error) {
      console.error("Supabase select error", error);
      return json({ error: "Could not load share." }, 500);
    }

    if (!data) return json({ error: "Not found." }, 404);

    if (data.expires_at && new Date(data.expires_at).getTime() < Date.now()) {
      return json({ error: "Expired." }, 410);
    }

    return json({ payload: data.payload, expiresAt: data.expires_at }, 200);
  } catch (error) {
    console.error("Share GET error", error);
    return json({ error: "Could not load share." }, 500);
  }
}
