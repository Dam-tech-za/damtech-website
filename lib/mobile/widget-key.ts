import { createHash } from "node:crypto";
import { isWidgetKey } from "./scope.ts";

/**
 * SHA-256 (lower-case hex) of the app's widget key, as stored in
 * mobile_devices.widget_key_hash and checked by mobile_widget_data()
 * (encode(digest(key, 'sha256'), 'hex')). Throws on anything but 64 hex.
 */
export function widgetKeyHash(key: unknown): string {
  if (!isWidgetKey(key)) throw new Error("invalid widget key");
  return createHash("sha256").update(key, "utf8").digest("hex");
}
