import { NextRequest, NextResponse } from "next/server";
import { getNestApiBaseUrl } from "@/lib/nest-api";
import { getRequestAccessToken } from "@/lib/server-access-token";

export async function GET(request: NextRequest) {
  const token = await getRequestAccessToken(request);
  if (!token) {
    return NextResponse.json({ message: "Authentication required" }, { status: 401 });
  }

  const search = request.nextUrl.search;
  try {
    const baseUrl = getNestApiBaseUrl();
    const upstream = await fetch(`${baseUrl}/api/admin/audit-logs/export${search}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });

    if (!upstream.ok) {
      const text = await upstream.text().catch(() => "");
      return NextResponse.json(
        { message: text || "Failed to export audit logs" },
        { status: upstream.status },
      );
    }

    const csv = await upstream.text();
    const disposition =
      upstream.headers.get("content-disposition") ||
      `attachment; filename="isharp-audit-logs-${new Date().toISOString().slice(0, 10)}.csv"`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": disposition,
        "Cache-Control": "no-store, private",
      },
    });
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "Failed to export audit logs" },
      { status: 503 },
    );
  }
}
