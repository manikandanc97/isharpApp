import { NextRequest, NextResponse } from "next/server";
import { ApiClientError } from "@/lib/api-client";
import { getNestApiClient } from "@/lib/nest-api";
import { getRequestAccessToken } from "@/lib/server-access-token";

export async function GET(request: NextRequest) {
  const token = await getRequestAccessToken(request);
  if (!token) {
    return NextResponse.json({ message: "Authentication required" }, { status: 401 });
  }

  try {
    const overview = await getNestApiClient().request("/api/admin/results", {
      method: "GET",
      accessToken: token,
      cache: "no-store",
    });
    return NextResponse.json(overview, {
      headers: { "Cache-Control": "no-store, private" },
    });
  } catch (error) {
    const status = error instanceof ApiClientError ? error.status : 503;
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "Failed to load results" },
      { status },
    );
  }
}
