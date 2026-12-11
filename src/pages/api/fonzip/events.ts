import type { NextApiRequest, NextApiResponse } from "next";
import { listUpcomingFonzipEvents } from "@/lib/fonzipClient";
import { ipBucket, rateLimit } from "@/lib/rateLimit";
import { withTimeout } from "@/lib/withTimeout";

// Server-side proxy for Fonzip's /events endpoint: keeps FONZIP_CLIENT_ID/
// SECRET off the client, caches at Vercel's edge for 5 minutes so visitors
// don't hammer Fonzip's rate-limited API, and never blocks the events page.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!(await rateLimit(ipBucket("fonzip-events", req), 60, 60))) {
    return res.status(429).json({ events: [] });
  }

  try {
    const events = await withTimeout(listUpcomingFonzipEvents(), 5000, []);
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
    return res.status(200).json({ events });
  } catch (error) {
    console.error("Fonzip events fetch failed:", error);
    res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
    return res.status(200).json({ events: [] });
  }
}
