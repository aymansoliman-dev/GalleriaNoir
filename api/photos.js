import { isAppropriateQuery } from "../queryPolicy.js";

const UPSTREAM_URL = "https://api.unsplash.com/search/photos";
const MAX_QUERY_LENGTH = 80;
const PER_PAGE = 20;

function sendJson(res, status, payload, cacheControl = "no-store") {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", cacheControl);
  res.end(JSON.stringify(payload));
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    sendJson(res, 405, { error: "method-not-allowed" });
    return;
  }

  const rawQuery = typeof req.query?.query === "string" ? req.query.query : "";
  const query = rawQuery.replace(/\s+/g, " ").trim();

  if (!query || query.length > MAX_QUERY_LENGTH || !isAppropriateQuery(query)) {
    sendJson(res, 400, { error: "invalid-query" });
    return;
  }

  const accessKey = (process.env.UNSPLASH_ACCESS_KEY || process.env.VITE_UNSPLASH_ACCESS_KEY || "").trim();
  if (!accessKey) {
    sendJson(res, 500, { error: "missing-access-key" });
    return;
  }

  try {
    const params = new URLSearchParams({
      query,
      per_page: String(PER_PAGE),
      content_filter: "high",
    });

    const upstream = await fetch(`${UPSTREAM_URL}?${params.toString()}`, {
      headers: { Authorization: `Client-ID ${accessKey}` },
      signal: AbortSignal.timeout(8000),
    });

    if (!upstream.ok) {
      const status = upstream.status === 403 ? 429 : 502;
      sendJson(res, status, { error: "upstream-error", upstreamStatus: upstream.status });
      return;
    }

    const data = await upstream.json();
    const results = (Array.isArray(data?.results) ? data.results : [])
      .filter((photo) => typeof photo?.urls?.regular === "string")
      .map((photo) => ({
        id: photo.id,
        urls: { regular: photo.urls.regular },
        alt_description: photo.alt_description || "",
        user: { name: photo.user?.name || "Unsplash" },
      }));

    sendJson(res, 200, { results }, "public, s-maxage=300, stale-while-revalidate=3600");
  } catch {
    sendJson(res, 502, { error: "upstream-unreachable" });
  }
}
