// utils/avatar.ts
// Local initials-avatar as a data-URI SVG. Used as the <img> onError fallback so
// a broken/expired Strava avatar never depends on a third-party service
// (ui-avatars.com was returning a duplicated CORS header, breaking crossOrigin
// loads and looping onError). Data URIs need no network and taint no canvas, so
// they also work inside the html-to-image share-card export.
export const initialsAvatar = (name: string): string => {
  const initials =
    (name || "?")
      .trim()
      .split(/\s+/)
      .map((w) => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?";
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='128' height='128'>` +
    `<rect width='128' height='128' fill='#fc4c02'/>` +
    `<text x='50%' y='50%' dy='.35em' text-anchor='middle' ` +
    `font-family='Arial, sans-serif' font-size='56' font-weight='bold' fill='#ffffff'>` +
    `${initials}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};
