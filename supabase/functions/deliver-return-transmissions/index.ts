import { createClient } from "npm:@supabase/supabase-js@2";

// Invoke on a server schedule with a dedicated secret. Never expose these secrets in Vite.
Deno.serve(async (request: Request) => {
  const secret = Deno.env.get("RETURN_DELIVERY_SECRET");
  if (!secret || request.headers.get("Authorization") !== `Bearer ${secret}`)
    return new Response("Unauthorized", { status: 401 });
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const webhook = Deno.env.get("SLACK_WEBHOOK_URL");
  const siteUrl = Deno.env.get("FMC_SITE_URL");
  if (!webhook || !siteUrl) return new Response("Delivery is not configured", { status: 503 });
  const client = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const { data, error } = await client.rpc("claim_response_slack_deliveries");
  if (error) return new Response("Could not claim deliveries", { status: 500 });
  let delivered = 0;
  for (const reply of data ?? []) {
    try {
      // Plain text blocks prevent transcript contents being interpreted as mentions or markup.
      const blocks = [
        {
          type: "section",
          text: {
            type: "plain_text",
            text: `Return transmission · ${reply.date_slug}\n${siteUrl.replace(/\/$/, "")}/#/date/${reply.date_slug}\n${reply.video_url}${reply.spotify_url ? `\n${reply.spotify_url}` : ""}`,
          },
        },
      ];
      const transcript = Array.from(reply.transcript || "");
      for (let i = 0; i < transcript.length; i += 2500) {
        blocks.push({
          type: "section",
          text: { type: "plain_text", text: transcript.slice(i, i + 2500).join("") },
        });
      }
      const sent = await fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: `Return transmission · ${reply.date_slug}`, blocks }),
        signal: AbortSignal.timeout(15000),
      });
      if (!sent.ok || (await sent.text()).trim() !== "ok") continue;
      const { error: updateError } = await client
        .from("response_slack_deliveries")
        .update({ delivered_at: new Date().toISOString() })
        .eq("date_slug", reply.date_slug);
      if (!updateError) delivered++;
    } catch {
      // The lease expires after ten minutes so transient failures can be retried.
      console.error("Return transmission delivery failed", reply.date_slug);
    }
  }
  return Response.json({ delivered });
});
