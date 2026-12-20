import { parseScannerRequest } from "@/lib/check-in";
import { readStaffSession, sameAdminOrigin } from "@/lib/server/admin-auth";
import { changeCheckIn, lookupCheckInTickets } from "@/lib/server/check-in-db";
import { readBoundedJson } from "@/lib/server/read-body";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function POST(request: Request) {
  if (!sameAdminOrigin(request.headers.get("origin"))) return new Response(null, { status: 403, headers });
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return new Response(null, { status: 415, headers });
  }
  const member = await readStaffSession();
  if (!member) return new Response(null, { status: 401, headers });
  const input = parseScannerRequest(await readBoundedJson(request, 4096));
  if (!input) return new Response(null, { status: 400, headers });

  try {
    if (input.operation === "lookup") {
      return Response.json(await lookupCheckInTickets(member, input.search), { headers });
    }

    const result = await changeCheckIn(member, input);
    if (result.outcome === "forbidden") return new Response(null, { status: 403, headers });
    if (result.outcome === "rate_limited") return new Response(null, { status: 429, headers: { ...headers, "Retry-After": "60" } });
    return Response.json(result, { headers });
  } catch {
    console.error("scanner_validation_unavailable");
    return new Response(null, { status: 503, headers });
  }
}
