import { NextRequest, NextResponse } from "next/server";
import { ApiClientError } from "@/lib/api-client";
import { getNestApiClient } from "@/lib/nest-api";
import { getRequestAccessToken } from "@/lib/server-access-token";

export type { RoleDefinition, ScreenPermission, ScreenModuleId } from "@/lib/roles-store";

export async function GET(request: NextRequest) {
  const token = await getRequestAccessToken(request);
  if (!token) {
    return NextResponse.json({ message: "Authentication required" }, { status: 401 });
  }

  try {
    const payload = await getNestApiClient().request("/api/admin/roles", {
      method: "GET",
      accessToken: token,
      cache: "no-store",
    });
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store, private" },
    });
  } catch (error) {
    const status = error instanceof ApiClientError ? error.status : 503;
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "Failed to load roles" },
      { status },
    );
  }
}

export async function POST(request: NextRequest) {
  const token = await getRequestAccessToken(request);
  if (!token) {
    return NextResponse.json({ message: "Authentication required" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const created = await getNestApiClient().request("/api/admin/roles", {
      method: "POST",
      accessToken: token,
      body,
      cache: "no-store",
    });
    return NextResponse.json(created, {
      status: 201,
      headers: { "Cache-Control": "no-store, private" },
    });
  } catch (error) {
    const status = error instanceof ApiClientError ? error.status : 400;
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "Failed to create role" },
      { status },
    );
  }
}
