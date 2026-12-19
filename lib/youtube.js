/** Same rules as the API (server/src/utils/youtube.js). */
export function parseYouTubeId(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '');
  const ID = /^[A-Za-z0-9_-]{11}$/;
  if (host === 'youtu.be') {
    const id = url.pathname.slice(1).split('/')[0];
    return ID.test(id) ? id : null;
  }
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const v = url.searchParams.get('v');
    if (v && ID.test(v)) return v;
    const m = url.pathname.match(/^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})/);
    return m ? m[1] : null;
  }
  return null;
}

/** Privacy-enhanced embed URL (no cookies until play). */
export const youTubeEmbedUrl = (id) =>
  `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1`;

export const youTubeThumb = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
