/**
 * Android version and phone model sent with each request (Device-Os / Device-Model headers), so
 * that the dashboard knows the Android versions and phones in use in the field. Nothing personal:
 * no identifier of the phone, only its brand, model and Android level.
 */
import { Platform } from 'react-native';

export function deviceOs(): string {
  return `${Platform.OS} ${Platform.Version ?? ''}`.trim();
}

export function deviceModel(): string {
  const constants: any = (Platform as any).constants ?? {};
  const brand = String(constants.Brand ?? constants.Manufacturer ?? '').trim();
  const model = String(constants.Model ?? '').trim();
  // ASCII only: an HTTP header refuses other characters
  return `${brand} ${model}`.replace(/[^\x20-\x7E]/g, '').trim().slice(0, 64);
}
