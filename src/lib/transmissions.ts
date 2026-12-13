export function getLoomEmbedUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !["loom.com", "www.loom.com"].includes(url.hostname))
      return null;
    const id = url.pathname.match(/^\/(?:share|embed)\/([a-f0-9]{32})\/?$/i)?.[1];
    return id ? `https://www.loom.com/embed/${id}` : null;
  } catch {
    return null;
  }
}

export function getResponseReleaseTime(revealedAt: string) {
  return new Date(new Date(revealedAt).getTime() + 24 * 60 * 60 * 1000);
}
