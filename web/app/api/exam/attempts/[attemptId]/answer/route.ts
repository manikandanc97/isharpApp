import { NextRequest } from "next/server";
import { proxyErrorResponse, proxyJsonResponse } from "@/lib/api-proxy-response";
import { getNestApiClient } from "@/lib/nest-api";
import { getRequestAccessToken } from "@/lib/server-access-token";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ attemptId: string }> }
) {
  const token = await getRequestAccessToken(request);
  if (!token) {
    return proxyJsonResponse({ message: "Authentication required" }, 401);
  }

  const { attemptId } = await context.params;
  try {
    const body = await request.json();
    const payload = await getNestApiClient().request(
      `/api/exam/attempts/${encodeURIComponent(attemptId)}/answer`,
      {
        method: "POST",
        accessToken: token,
        body,
        cache: "no-store",
      },
    );
    return proxyJsonResponse(payload);
  } catch (error) {
    return proxyErrorResponse(error, "Failed to autosave answer");
  }
}
