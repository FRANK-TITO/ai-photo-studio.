import { Capacitor } from "@capacitor/core";

/**
 * Optional HTTPS backend URL configured at build time for Android/Capacitor builds.
 * Example: VITE_API_BASE_URL=https://your-studio-backend.example.com
 * Never put API keys or secrets in VITE_* variables.
 */
const RAW_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) || "";
const NORMALIZED_BASE_URL = RAW_BASE_URL.trim().replace(/\/+$/, "");

function isValidBackendOrigin(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:") return true;
    // Allow explicit loopback/emulator HTTP only in Vite dev mode
    if (
      import.meta.env.DEV &&
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" ||
        parsed.hostname === "127.0.0.1" ||
        parsed.hostname === "10.0.2.2")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

export function getApiBaseUrl(): string {
  return isValidBackendOrigin(NORMALIZED_BASE_URL) ? NORMALIZED_BASE_URL : "";
}

export function isBackendUrlConfiguredForNative(): boolean {
  if (!Capacitor.isNativePlatform()) return true;
  return isValidBackendOrigin(NORMALIZED_BASE_URL);
}

/**
 * Returns an honest, actionable error message if a native Capacitor build
 * tries to call a server AI endpoint without VITE_API_BASE_URL configured.
 */
export function getBackendConfigurationError(): string | null {
  if (!Capacitor.isNativePlatform()) return null;
  if (!NORMALIZED_BASE_URL) {
    return "Remote AI backend is not configured in this Android build. Set VITE_API_BASE_URL to your HTTPS Express server and re-sync Capacitor. All local photo editing tools continue to work offline.";
  }
  if (!isValidBackendOrigin(NORMALIZED_BASE_URL)) {
    return "VITE_API_BASE_URL must be a valid HTTPS origin (or local dev loopback URL). Update it and rebuild the Android bundle.";
  }
  return null;
}

/**
 * Resolves a server API path (e.g., "/api/health") against VITE_API_BASE_URL
 * when running inside a native Capacitor WebView, or uses relative URLs on web.
 */
export function resolveApiUrl(apiPath: string): string {
  const cleanPath = apiPath.startsWith("/") ? apiPath : `/${apiPath}`;
  const base = getApiBaseUrl();
  if (base) {
    return `${base}${cleanPath}`;
  }
  return cleanPath;
}
