import { backendBaseUrl, fetchWithAuth } from '../lib/backendApi';

export type CloudinaryUploadSignature = {
  api_key: string;
  cloud_name: string;
  folder: string;
  signature: string;
  timestamp: number;
};

function isCloudinaryUploadSignature(value: unknown): value is CloudinaryUploadSignature {
  if (typeof value !== 'object' || value === null) return false;
  const signature = value as Record<string, unknown>;
  return typeof signature.api_key === 'string'
    && typeof signature.cloud_name === 'string'
    && typeof signature.folder === 'string'
    && typeof signature.signature === 'string'
    && typeof signature.timestamp === 'number';
}

export async function getCloudinaryUploadSignature(): Promise<CloudinaryUploadSignature> {
  const response = await fetchWithAuth(`${backendBaseUrl}/api/files/upload-signature`, { method: 'POST' });
  const result: unknown = await response.json();
  if (!response.ok) {
    const detail = typeof result === 'object' && result !== null && 'detail' in result
      ? String(result.detail)
      : 'Cloudinary upload тохиргоо авагдсангүй.';
    throw new Error(detail);
  }
  if (!isCloudinaryUploadSignature(result)) throw new Error('Cloudinary upload тохиргооны хариу буруу байна.');
  return result;
}
