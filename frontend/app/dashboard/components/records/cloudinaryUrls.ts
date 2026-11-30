export function normalizeCloudinaryUrl(url: string) {
  return url
    .replace('/upload/fl_inline/', '/upload/')
    .replace('/upload/fl_attachment/', '/upload/');
}

export function cloudinaryFlag(url: string, flag: string) {
  const normalizedUrl = normalizeCloudinaryUrl(url);
  return normalizedUrl.includes('/upload/') ? normalizedUrl.replace('/upload/', `/upload/${flag}/`) : normalizedUrl;
}

export function cloudinaryDownloadUrl(url: string, name: string) {
  const fileName = name.replace(/\\/g, '/').split('/').pop()?.trim() || 'download';
  const extensionIndex = fileName.lastIndexOf('.');
  const attachmentName = extensionIndex > 0 ? fileName.slice(0, extensionIndex) : fileName;
  const encodedName = encodeURIComponent(attachmentName).replace(/\./g, '%252E');
  return cloudinaryFlag(url, `fl_attachment:${encodedName}`);
}

export function cloudinaryPdfPreview(url: string) {
  const normalizedUrl = normalizeCloudinaryUrl(url);
  return normalizedUrl.includes('/image/upload/')
    ? normalizedUrl.replace('/image/upload/', '/image/upload/pg_1,f_jpg/')
    : normalizedUrl;
}
