import { renderSquarePngIcon } from './logoImage';

let activeManifestBlobUrl: string | null = null;

function ensureHeadLink(rel: string): HTMLLinkElement {
  let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!link) {
    link = document.createElement('link');
    link.rel = rel;
    document.head.appendChild(link);
  }
  return link;
}

function revokePreviousManifestBlob() {
  if (activeManifestBlobUrl) {
    URL.revokeObjectURL(activeManifestBlobUrl);
    activeManifestBlobUrl = null;
  }
}

export async function applyGlobalPwaBranding(logoDataUrl: string | null): Promise<void> {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const iconLink = ensureHeadLink('icon');
  const appleLink = ensureHeadLink('apple-touch-icon');
  const manifestLink = ensureHeadLink('manifest');

  if (!logoDataUrl) {
    iconLink.type = 'image/png';
    iconLink.href = '/favicon.png';
    appleLink.href = '/apple-touch-icon.png';
    revokePreviousManifestBlob();
    manifestLink.href = '/manifest.json';
    return;
  }

  try {
    const [icon192, icon512, maskable512, apple180] = await Promise.all([
      renderSquarePngIcon(logoDataUrl, 192, 0.04, '#ffffff'),
      renderSquarePngIcon(logoDataUrl, 512, 0.04, '#ffffff'),
      renderSquarePngIcon(logoDataUrl, 512, 0.14, '#ffffff'),
      renderSquarePngIcon(logoDataUrl, 180, 0.06, '#ffffff'),
    ]);

    iconLink.type = 'image/png';
    iconLink.href = icon192;
    appleLink.href = apple180;

    const origin = window.location.origin;
    const dynamicManifest = {
      id: '/',
      name: 'Voleibol JV',
      short_name: 'Voleibol JV',
      description: 'Sistema de Control de Ingresos, Pensiones y Egresos - Voleibol JV.',
      start_url: `${origin}/`,
      scope: `${origin}/`,
      display: 'standalone',
      theme_color: '#0f172a',
      background_color: '#f8fafc',
      lang: 'es',
      icons: [
        {
          src: icon192,
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: icon512,
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: maskable512,
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
    };

    const blob = new Blob([JSON.stringify(dynamicManifest)], {
      type: 'application/manifest+json',
    });
    const nextBlobUrl = URL.createObjectURL(blob);
    revokePreviousManifestBlob();
    activeManifestBlobUrl = nextBlobUrl;
    manifestLink.href = nextBlobUrl;
  } catch {
    // Keep default manifest/icons if canvas rendering fails
  }
}
