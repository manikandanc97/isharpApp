import { NextRequest } from "next/server";
import { proxyErrorResponse, proxyJsonResponse } from "@/lib/api-proxy-response";
import { getNestApiClient } from "@/lib/nest-api";
import { getRequestAccessToken } from "@/lib/server-access-token";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ testId: string }> }
) {
  const token = await getRequestAccessToken(request);
  if (!token) {
    return proxyJsonResponse({ message: "Authentication required" }, 401);
  }

  const { testId } = await context.params;
  try {
    const payload = await getNestApiClient().request(
      `/api/exam/tests/${encodeURIComponent(testId)}/start`,
      {
        method: "POST",
        accessToken: token,
        cache: "no-store",
      },
    );
    return proxyJsonResponse(payload);
  } catch (error) {
    return proxyErrorResponse(error, "Failed to start examination");
  }
}
