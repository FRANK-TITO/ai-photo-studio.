import { Capacitor } from "@capacitor/core";
import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { SplashScreen } from "@capacitor/splash-screen";
import { StatusBar, Style } from "@capacitor/status-bar";

export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

/**
 * Initializes native Android StatusBar and hides SplashScreen gracefully once React mounts.
 */
export async function initializeNativeShell(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: "#0A0B0E" });
  } catch {
    // Ignore on unsupported webviews
  }
  try {
    await SplashScreen.hide();
  } catch {
    // Ignore if already hidden
  }
}

/**
 * Opens the native Android Photo Picker (or Camera) via Capacitor Camera plugin.
 * Returns a standard File-compatible data URL payload without touching server storage.
 */
export async function pickNativePhoto(
  source: "gallery" | "camera"
): Promise<{ dataUrl: string; mimeType: string; name: string } | null> {
  if (!Capacitor.isNativePlatform()) return null;

  try {
    const permissions = await Camera.checkPermissions();
    if (source === "camera" && permissions.camera !== "granted") {
      const requested = await Camera.requestPermissions({ permissions: ["camera"] });
      if (requested.camera !== "granted") {
        throw new Error("Camera permission was denied. Enable it in Android App Settings.");
      }
    }
    if (source === "gallery" && permissions.photos === "denied") {
      const requested = await Camera.requestPermissions({ permissions: ["photos"] });
      if (requested.photos === "denied") {
        throw new Error("Photo library permission was denied. Enable it in Android App Settings.");
      }
    }

    const photo = await Camera.getPhoto({
      resultType: CameraResultType.DataUrl,
      source: source === "camera" ? CameraSource.Camera : CameraSource.Photos,
      quality: 95,
      allowEditing: false,
      correctOrientation: true,
    });

    if (!photo.dataUrl) return null;
    const format = (photo.format || "jpeg").toLowerCase();
    const mimeType =
      format === "png" ? "image/png" : format === "webp" ? "image/webp" : "image/jpeg";
    const ext = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
    const name = `${source === "camera" ? "camera" : "photo"}-${Date.now()}.${ext}`;

    return { dataUrl: photo.dataUrl, mimeType, name };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes("cancel")) {
      return null;
    }
    throw err;
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx !== -1 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to encode image bytes."));
    reader.readAsDataURL(blob);
  });
}

/**
 * Saves an exported image Blob to Android storage (Documents/AI Photo Studio)
 * and returns the native URI for optional sharing.
 */
export async function saveImageToNativeDevice(
  blob: Blob,
  fileName: string
): Promise<{ uri: string; path: string }> {
  const base64Data = await blobToBase64(blob);
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const filePath = `AI Photo Studio/${safeName}`;

  const result = await Filesystem.writeFile({
    path: filePath,
    data: base64Data,
    directory: Directory.Documents,
    recursive: true,
  });

  return { uri: result.uri, path: filePath };
}

/**
 * Opens the native Android Share Sheet for an exported image Blob.
 */
export async function shareImageNatively(
  blob: Blob,
  fileName: string,
  title: string
): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;

  const base64Data = await blobToBase64(blob);
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");

  const tempFile = await Filesystem.writeFile({
    path: safeName,
    data: base64Data,
    directory: Directory.Cache,
    recursive: true,
  });

  await Share.share({
    title,
    files: [tempFile.uri],
    dialogTitle: "Share Edited Photo",
  });
  return true;
}
