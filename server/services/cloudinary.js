import { v2 as cloudinary } from 'cloudinary';
import { getEnv } from '../config/env.js';

let configured = null;

/** True when all three Cloudinary variables are set (configures the SDK on first call). */
export function isCloudinaryConfigured() {
  if (configured !== null) return configured;
  const env = getEnv();
  configured = Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);
  if (configured) {
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
      secure: true,
    });
  }
  return configured;
}

/** Each user uploads into their own folder; the server checks this on save. */
export const userFolder = (userId) => `planner/${userId}`;

/** Signature for a direct browser -> Cloudinary video upload. */
export function signUpload(userId) {
  const env = getEnv();
  const timestamp = Math.round(Date.now() / 1000);
  const folder = userFolder(userId);
  const signature = cloudinary.utils.api_sign_request({ timestamp, folder }, env.CLOUDINARY_API_SECRET);
  return {
    timestamp,
    folder,
    signature,
    apiKey: env.CLOUDINARY_API_KEY,
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/video/upload`,
  };
}

/** Best-effort delete of uploaded videos (never throws). */
export async function destroyVideos(publicIds) {
  if (!isCloudinaryConfigured()) return;
  await Promise.all(
    publicIds.filter(Boolean).map((id) =>
      cloudinary.uploader
        .destroy(id, { resource_type: 'video', invalidate: true })
        .catch((err) => console.warn(`Cloudinary destroy failed for ${id}:`, err.message)),
    ),
  );
}
