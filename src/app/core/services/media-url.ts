import { environment } from '../../../environments/environment';

export function backendMediaUrl(path: string | undefined): string {
  if (!path) return '';
  const origin =
    environment.backendOrigin || new URL(environment.apiBaseUrl, document.baseURI).origin;
  try {
    const url = new URL(path, origin + '/');
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

export function specialistCardPhoto(path: string | undefined): string {
  const url = backendMediaUrl(path);
  // Use the transparent variants on every specialist surface; CMS replacements pass through.
  for (const name of ['bayan', 'walaa']) {
    if (url === backendMediaUrl(`/images/specialists/${name}.jpeg`)) {
      return `images/specialists/${name}-card.png`;
    }
  }
  return url;
}
