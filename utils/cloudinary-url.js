const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

function parseBizagistCloudinaryUrl(value, cloudName) {
  if (typeof value !== 'string' || !cloudName) return null;
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== 'https:' || url.hostname !== 'res.cloudinary.com' || url.port || url.username || url.password) return null;

  let segments;
  try { segments = url.pathname.split('/').filter(Boolean).map((part) => decodeURIComponent(part)); }
  catch { return null; }
  if (segments[0] !== cloudName || segments[1] !== 'image' || segments[2] !== 'upload') return null;

  const versionIndex = segments.findIndex((part, index) => index > 2 && /^v\d+$/.test(part));
  if (versionIndex < 0 || segments[versionIndex + 1] !== 'bizagist' || segments[versionIndex + 2] !== 'posts') return null;
  const assetParts = segments.slice(versionIndex + 1);
  if (assetParts.length < 3) return null;
  const lastPart = assetParts[assetParts.length - 1];
  const extensionAt = lastPart.lastIndexOf('.');
  if (extensionAt <= 0 || !ALLOWED_EXTENSIONS.has(lastPart.slice(extensionAt + 1).toLowerCase())) return null;
  assetParts[assetParts.length - 1] = lastPart.slice(0, extensionAt);
  const publicId = assetParts.join('/');
  if (publicId === 'bizagist/posts') return null;
  return { publicId, cloudName };
}

function isBizagistCloudinaryUrl(value, cloudName) {
  return Boolean(parseBizagistCloudinaryUrl(value, cloudName));
}

module.exports = { parseBizagistCloudinaryUrl, isBizagistCloudinaryUrl };
