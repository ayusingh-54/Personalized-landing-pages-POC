import type { Notification } from "./types";

/** Posts to a Slack incoming webhook when SLACK_WEBHOOK_URL is set. */
export async function sendSlack(text: string, url?: string): Promise<Notification["slack"]> {
  const hook = process.env.SLACK_WEBHOOK_URL;
  if (!hook) return "not_configured";
  const base = process.env.PUBLIC_BASE_URL ?? "http://localhost:3000";
  const link = url ? `${base}${url}` : undefined;
  try {
    const res = await fetch(hook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({
        text: link ? `${text} ${link}` : text,
        blocks: [
          { type: "section", text: { type: "mrkdwn", text: `:sparkles: *${text}*` } },
          ...(link
            ? [{ type: "actions", elements: [{ type: "button", text: { type: "plain_text", text: "Open page" }, url: link }] }]
            : []),
        ],
      }),
    });
    return res.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
