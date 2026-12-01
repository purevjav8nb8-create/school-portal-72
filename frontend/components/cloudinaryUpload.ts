import { backendBaseUrl } from '../lib/backendApi';
import { getCloudinaryUploadSignature } from './cloudinaryUploadSignature';

const MAX_IMAGE_DIMENSION = 2560;
const IMAGE_QUALITY = 0.8;

export type UploadedFile = {
  name: string;
  url: string;
  file_type: 'image' | 'document';
};

async function optimizeImage(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') return file;
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) return file;
    context.drawImage(bitmap, 0, 0);
    const optimized = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', IMAGE_QUALITY));
    if (!optimized || optimized.size >= file.size) return file;
    const extension = optimized.type === 'image/webp' ? 'webp' : 'png';
    const outputName = file.name.replace(/\.[^.]+$/, `.${extension}`);
    return new File([optimized], outputName, { type: optimized.type, lastModified: file.lastModified });
  } catch {
    throw new Error(`${file.name} зургийг шахаж чадсангүй.`);
  } finally {
    bitmap?.close();
  }
}

async function compressFile(file: File): Promise<File> {
  const extension = file.name.toLowerCase().split('.').pop();
  const serverCompressed = file.type === 'application/pdf'
    || extension === 'pdf'
    || extension === 'docx'
    || extension === 'xlsx'
    || extension === 'pptx';
  if (serverCompressed) {
    const formData = new FormData();
    formData.append('file', file);
    const response = await fetch(`${backendBaseUrl}/api/files/compress`, { method: 'POST', body: formData });
    if (!response.ok) {
      if (response.status === 404) return file;
      const result = await response.json().catch(() => ({}));
      throw new Error(result.detail ?? `${file.name} PDF шахалт амжилтгүй боллоо.`);
    }
    const compressed = await response.blob();
    return new File([compressed], file.name, { type: compressed.type || file.type, lastModified: file.lastModified });
  }
  return optimizeImage(file);
}

export async function uploadCloudinaryFile(
  file: File,
  formats: string[],
  { preserveQuality = false }: { preserveQuality?: boolean } = {},
): Promise<UploadedFile> {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!formats.map((format) => format.toLowerCase()).includes(extension)) {
    throw new Error(`${file.name}: зөвшөөрөгдсөн файлын төрөл биш байна.`);
  }

  const optimizedFile = preserveQuality ? file : await compressFile(file);
  const isPdf = optimizedFile.type === 'application/pdf' || optimizedFile.name.toLowerCase().endsWith('.pdf');
  const resourceType = optimizedFile.type.startsWith('image/') || isPdf ? 'image' : 'raw';
  const signatureResult = await getCloudinaryUploadSignature();

  const formData = new FormData();
  formData.append('file', optimizedFile);
  formData.append('api_key', signatureResult.api_key);
  formData.append('timestamp', String(signatureResult.timestamp));
  formData.append('folder', signatureResult.folder);
  formData.append('signature', signatureResult.signature);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${signatureResult.cloud_name}/${resourceType}/upload`, {
    method: 'POST',
    body: formData,
  });
  const result = await response.json();
  if (!response.ok || !result.secure_url) {
    throw new Error(result.error?.message ?? 'Файл upload хийгдсэнгүй.');
  }
  return {
    name: file.name,
    url: result.secure_url,
    file_type: isPdf || resourceType === 'raw' ? 'document' : 'image',
  };
}
