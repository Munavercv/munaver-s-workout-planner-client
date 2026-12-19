import { api } from '@/lib/api';

/**
 * Upload a video straight from the browser to Cloudinary using a short-lived
 * signature from our API. Reports progress 0–100. Returns { url, publicId }.
 */
export async function uploadVideo(file, onProgress) {
  const sig = await api.post('/media/sign');
  const form = new FormData();
  form.append('file', file);
  form.append('api_key', sig.apiKey);
  form.append('timestamp', String(sig.timestamp));
  form.append('signature', sig.signature);
  form.append('folder', sig.folder);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', sig.uploadUrl);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let body = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300 && body?.secure_url) {
        resolve({ url: body.secure_url, publicId: body.public_id });
      } else {
        reject(new Error(body?.error?.message || 'Upload failed'));
      }
    };
    xhr.onerror = () => reject(new Error('Network error during upload'));
    xhr.send(form);
  });
}
