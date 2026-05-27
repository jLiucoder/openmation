const DEFAULT_SIDECAR_BASE_URL = "http://127.0.0.1:32123";

export interface SidecarStatus {
  available: boolean;
  service?: string;
  version?: string;
  error?: string;
}

interface SidecarHealthResponse {
  ok?: boolean;
  service?: string;
  version?: string;
}

export async function checkPlaywrightSidecar(
  baseUrl = DEFAULT_SIDECAR_BASE_URL
): Promise<SidecarStatus> {
  try {
    const response = await fetch(`${baseUrl}/health`);

    if (!response.ok) {
      return {
        available: false,
        error: `Sidecar health check failed with HTTP ${response.status}`,
      };
    }

    const body = (await response.json()) as SidecarHealthResponse;

    if (body.ok !== true || body.service !== "playwright-sidecar") {
      return {
        available: false,
        error: "Sidecar health response did not match playwright-sidecar",
      };
    }

    return {
      available: true,
      service: body.service,
      version: body.version,
    };
  } catch (error) {
    return {
      available: false,
      error: error instanceof Error ? error.message : "Sidecar unavailable",
    };
  }
}
