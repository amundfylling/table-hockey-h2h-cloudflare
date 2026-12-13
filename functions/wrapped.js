// Chat and social crawlers don't run the client-side poster renderer. Give them the
// campaign cover and a player-specific title while keeping the exact poster link.
import { injectMeta, injectPreload, loadPlayerFile } from "./index.js";
import { decodeHtmlEntities } from "../public/js/utils.js";

export async function onRequest(context) {
  const response = await context.next();
  const { request, env } = context;
  const url = new URL(request.url);
  const id = url.searchParams.get("p1");
  if (request.method !== "GET" || !response.ok || !/^[1-9]\d{0,9}$/.test(id)
      || !response.headers.get("content-type")?.includes("text/html")) return response;

  const data = await loadPlayerFile(env, url, id).catch(() => null);
  const name = decodeHtmlEntities(data?.player?.name);
  if (!name) return response;
  const canonical = new URL("/wrapped", url);
  canonical.searchParams.set("p1", id);
  const group = url.searchParams.get("p1g");
  if (/^\d+(,\d+)+$/.test(group)) canonical.searchParams.set("p1g", group);
  const shared = new URL(canonical);
  const poster = url.searchParams.get("poster");
  if (["season", "goals", "rivals", "streak", "day", "opponents"].includes(poster)) {
    shared.searchParams.set("poster", poster);
  }
  if (url.searchParams.get("format") === "story") shared.searchParams.set("format", "story");
  const html = injectMeta(await response.text(), {
    title: `${name} · 2026 Wrapped · Table Hockey H2H`,
    description: `See ${name}’s year in table hockey. Find your own 2026 posters to share.`,
    url: shared.href,
    canonical: canonical.href,
    image: new URL("/wrapped-2026.jpg", url).href,
  });
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.delete("etag");
  return new Response(injectPreload(html, ["/data/players.json", `/data/h2h/${id}.json`]), {
    status: response.status, headers,
  });
}
