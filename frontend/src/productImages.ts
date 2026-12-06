export interface ProductLike {
  id?: string | number;
  name?: string;
  title?: string;
  category?: string;
  brand?: string;
  color?: string;
  image?: string;
  image_url?: string;
  img?: string;
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function pickPalette(label: string): { bg1: string; bg2: string; body: string; accent: string; badge: string } {
  const l = label.toLowerCase();
  if (l.includes('coral')) return { bg1: '#fff1f2', bg2: '#ffe4e6', body: '#fb7185', accent: '#be123c', badge: 'Coral' };
  if (l.includes('gold')) return { bg1: '#fffbeb', bg2: '#fef3c7', body: '#f59e0b', accent: '#b45309', badge: 'Gold' };
  if (l.includes('slate') || l.includes('space gray') || l.includes('gray'))
    return { bg1: '#f1f5f9', bg2: '#e2e8f0', body: '#475569', accent: '#0f172a', badge: 'Space Gray' };
  if (l.includes('matte black') || l.includes('black'))
    return { bg1: '#f8fafc', bg2: '#cbd5e1', body: '#1e293b', accent: '#020617', badge: 'Matte Black' };
  if (l.includes('white') || l.includes('silver'))
    return { bg1: '#f8fafc', bg2: '#e2e8f0', body: '#94a3b8', accent: '#334155', badge: 'Silver' };
  if (l.includes('blue')) return { bg1: '#eff6ff', bg2: '#dbeafe', body: '#3b82f6', accent: '#1d4ed8', badge: 'Blue' };
  if (l.includes('green')) return { bg1: '#ecfdf5', bg2: '#d1fae5', body: '#10b981', accent: '#047857', badge: 'Green' };

  const palettes = [
    { bg1: '#eef2ff', bg2: '#e0e7ff', body: '#4f46e5', accent: '#312e81', badge: 'Pro' },
    { bg1: '#f0fdf4', bg2: '#dcfce7', body: '#16a34a', accent: '#14532d', badge: 'Edition' },
    { bg1: '#fefce8', bg2: '#fef08a', body: '#ca8a04', accent: '#713f12', badge: 'Series' },
    { bg1: '#fdf2f8', bg2: '#fce7f3', body: '#db2777', accent: '#831843', badge: 'Studio' },
    { bg1: '#f0f9ff', bg2: '#e0f2fe', body: '#0284c7', accent: '#0c4a6e', badge: 'Max' },
  ];
  return palettes[hashStr(label) % palettes.length];
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function getProductPhotoDataUrl(product: ProductLike): string {
  const title = (product.name || product.title || 'Product').trim();
  const cat = (product.category || 'DEVICE').trim();
  const seed = `${title}|${cat}|${product.id ?? ''}`;
  const pal = pickPalette(title + ' ' + cat);
  const isPhone =
    cat.toLowerCase().includes('phone') ||
    cat.toLowerCase().includes('smart') ||
    title.toLowerCase().includes('iphone') ||
    title.toLowerCase().includes('galaxy') ||
    title.toLowerCase().includes('pixel');

  const shortTitle = escapeXml(title.slice(0, 26));
  const shortCat = escapeXml(cat.toUpperCase().slice(0, 16));
  const variantNum = (hashStr(seed) % 4) + 1;

  const deviceSvg = isPhone
    ? `
      <rect x="245" y="34" width="110" height="172" rx="18" fill="${pal.body}" stroke="${pal.accent}" stroke-width="3"/>
      <rect x="253" y="46" width="94" height="146" rx="11" fill="#0f172a"/>
      <circle cx="300" cy="40" r="2.5" fill="#ffffff" opacity="0.7"/>
      <rect x="272" y="72" width="56" height="6" rx="3" fill="${pal.bg2}" opacity="0.5"/>
      <rect x="266" y="88" width="68" height="44" rx="6" fill="${pal.body}" opacity="0.35"/>
      <circle cx="300" cy="162" r="10" fill="none" stroke="${pal.bg2}" stroke-width="2" opacity="0.6"/>
      ${variantNum === 2 ? `<circle cx="272" cy="62" r="5" fill="${pal.bg2}" opacity="0.7"/>` : ''}
      ${variantNum >= 3 ? `<rect x="264" y="56" width="22" height="22" rx="6" fill="${pal.bg2}" opacity="0.35"/>` : ''}
    `
    : `
      <rect x="195" y="52" width="210" height="132" rx="14" fill="${pal.body}" stroke="${pal.accent}" stroke-width="3"/>
      <rect x="207" y="64" width="186" height="104" rx="8" fill="#0f172a"/>
      <rect x="224" y="82" width="90" height="10" rx="5" fill="${pal.bg2}" opacity="0.65"/>
      <rect x="224" y="102" width="140" height="8" rx="4" fill="${pal.bg2}" opacity="0.35"/>
      <rect x="224" y="118" width="110" height="8" rx="4" fill="${pal.bg2}" opacity="0.35"/>
      <rect x="175" y="186" width="250" height="10" rx="5" fill="${pal.accent}" opacity="0.45"/>
    `;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="600" height="240" viewBox="0 0 600 240">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${pal.bg1}"/>
          <stop offset="100%" stop-color="${pal.bg2}"/>
        </linearGradient>
      </defs>
      <rect width="600" height="240" fill="url(#g)"/>
      <circle cx="70" cy="45" r="90" fill="${pal.body}" opacity="0.08"/>
      <circle cx="530" cy="195" r="110" fill="${pal.accent}" opacity="0.08"/>
      ${deviceSvg}
      <rect x="18" y="186" width="148" height="32" rx="10" fill="#ffffff" opacity="0.85"/>
      <text x="28" y="206" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="700" fill="${pal.accent}">${shortCat}</text>
      <rect x="18" y="16" width="564" height="22" rx="8" fill="#ffffff" opacity="0.65"/>
      <text x="28" y="31" font-family="system-ui, -apple-system, sans-serif" font-size="12" font-weight="600" fill="#1e293b">${shortTitle}</text>
    </svg>
  `.trim();

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
