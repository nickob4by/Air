// Compact Tabler-style 24px stroke SVG icons for Air Web (zero network, zero deps).
const P = {
  search:    '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  download:  '<path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14"/>',
  upload:    '<path d="M12 16V5m0 0-4 4m4-4 4 4M5 20h14"/>',
  refresh:   '<path d="M20 11a8 8 0 1 0 2 5.3M20 5v6h-6"/>',
  folder:    '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  check:     '<path d="m5 12 5 5 9-9"/>',
  clock:     '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 2.5"/>',
  file:      '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  sun:       '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4"/>',
  moon:      '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  filter:    '<path d="M4 5h16l-6 7v6l-4 2v-8z"/>',
}

export function icon(name, size = 16) {
  const body = P[name]
  if (!body) throw Error('unknown air icon: ' + name)
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`
}

export const iconNames = Object.keys(P)
