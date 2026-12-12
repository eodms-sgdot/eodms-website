export function formatLocationCaption(address: string, longitude: number, latitude: number): string {
  return `${address}\n(${latitude}, ${longitude})`;
}

export async function reverseGeocode(longitude: number, latitude: number, language: string, signal: AbortSignal): Promise<string> {
  const url = new URL('https://nominatim.openstreetmap.org/reverse');
  url.search = new URLSearchParams({
    format: 'jsonv2', lon: String(longitude), lat: String(latitude), 'accept-language': language,
  }).toString();
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Reverse geocoding failed (${response.status})`);
  const data: unknown = await response.json();
  if (!data || typeof data !== 'object' || !('display_name' in data)
    || typeof data.display_name !== 'string' || !data.display_name.trim()) {
    throw new Error('Reverse geocoding returned no address');
  }
  return data.display_name;
}
