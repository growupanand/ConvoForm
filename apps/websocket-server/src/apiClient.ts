import {
  INTERNAL_SIGNATURE_HEADER,
  signInternalRequest,
} from "@convoform/common";

async function fetchApi<T = unknown>(
  input: RequestInfo,
  apiDomainUrl: string,
  init?: RequestInit,
): Promise<T> {
  if (apiDomainUrl.trim().length === 0) {
    throw new Error("API endpoint is not set");
  }

  const response = await fetch(input, init);
  if (!response.ok) {
    throw new Error(response.statusText);
  }

  return response.json();
}

export async function apiClient(
  method: string,
  payload: Record<string, unknown>,
  apiDomainUrl: string,
  internalSecret: string,
) {
  const body = JSON.stringify(payload);
  const url = `${apiDomainUrl}/api/webhook/websocket`;
  const signature = await signInternalRequest(
    { method, url, body },
    internalSecret,
  );

  return fetchApi(url, apiDomainUrl, {
    method,
    headers: {
      "Content-Type": "application/json",
      [INTERNAL_SIGNATURE_HEADER]: signature,
    },
    body,
  });
}
