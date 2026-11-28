export type PwaAppRole = 'portal' | 'admin' | 'mrf';

export const PWA_MANIFEST_URL = '/api/settings/public/manifest.webmanifest';

export const PWA_APP_LABELS: Record<PwaAppRole, string> = {
  portal: 'SORT',
  admin: 'SORT - ADMIN',
  mrf: 'SORT - MRF',
};

export function normalizePwaPath(pathname: string): string {
  return pathname.toLowerCase().replace(/\/+$/, '') || '/';
}

export function resolvePwaAppRole(pathname: string): PwaAppRole {
  const normalized = normalizePwaPath(pathname);
  if (normalized === '/admin') return 'admin';
  if (normalized === '/mrf') return 'mrf';
  return 'portal';
}

export function pwaManifestHref(role: PwaAppRole): string {
  return role === 'portal' ? PWA_MANIFEST_URL : `${PWA_MANIFEST_URL}?role=${role}`;
}

export function pwaAppLabel(role: PwaAppRole): string {
  return PWA_APP_LABELS[role];
}

export function applyPwaDocumentIdentity(pathname: string): void {
  const role = resolvePwaAppRole(pathname);

  const link = document.getElementById('sort-pwa-manifest');
  if (link instanceof HTMLLinkElement) {
    link.href = pwaManifestHref(role);
  }

  const meta = document.querySelector<HTMLMetaElement>("meta[name='apple-mobile-web-app-title']");
  if (meta) meta.setAttribute('content', pwaAppLabel(role));
}
