import { jsonResponse, errorResponse } from '../utils/response.js';
import { CloudinaryService } from '../services/cloudinary.js';

const CONTENT_IMAGE_KEYS = new Set([
  'home.specialities.bridal.image',
  'home.specialities.blouse.image',
  'about.photo'
]);

export async function handlePublicContent(request, env) {
  try {
    if (!env.DB) return errorResponse(request, env, 'Content database unavailable', 503, 'SERVICE_UNAVAILABLE');
    const result = await env.DB.prepare('SELECT content_key, content_value FROM studio_content').all();
    return jsonResponse(request, env, { success: true, content: Object.fromEntries((result.results || []).map(row => [row.content_key, row.content_value])) }, 200, { 'Cache-Control': 'public, max-age=60' });
  } catch (err) {
    console.error('[Content: Public]', err);
    return errorResponse(request, env, 'Site content is unavailable', 500, 'INTERNAL_ERROR');
  }
}

export async function handleOwnerContent(request, env, auth) {
  try {
    if (!env.DB) return errorResponse(request, env, 'Content database unavailable', 503, 'SERVICE_UNAVAILABLE');
    if (request.method === 'GET') {
      const result = await env.DB.prepare('SELECT content_key, content_value, updated_at FROM studio_content ORDER BY content_key').all();
      return jsonResponse(request, env, { success: true, content: result.results || [] }, 200, { 'Cache-Control': 'private, no-store' });
    }
    const { key, value } = await request.json();
    if (typeof key !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,99}$/i.test(key) || typeof value !== 'string' || value.length > 2000) {
      return errorResponse(request, env, 'Content key or value is invalid', 400, 'INVALID_CONTENT');
    }
    await env.DB.prepare(`INSERT INTO studio_content(content_key, content_value, updated_at) VALUES(?, ?, datetime('now'))
      ON CONFLICT(content_key) DO UPDATE SET content_value=excluded.content_value, updated_at=datetime('now')`).bind(key, value).run();
    return jsonResponse(request, env, { success: true, key, value });
  } catch (err) {
    console.error('[Content: Owner]', err);
    return errorResponse(request, env, 'Content could not be saved', 500, 'SAVE_FAILED');
  }
}

export async function handleOwnerContentImageUpload(request, env) {
  try {
    if (!env.DB) return errorResponse(request, env, 'Content database unavailable', 503, 'SERVICE_UNAVAILABLE');
    const data = await request.formData();
    const key = data.get('key');
    const file = data.get('file');
    if (typeof key !== 'string' || !CONTENT_IMAGE_KEYS.has(key)) return errorResponse(request, env, 'This image field cannot be edited', 400, 'INVALID_CONTENT_IMAGE_KEY');
    if (!(file instanceof File) || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size < 1 || file.size > 5 * 1024 * 1024) {
      return errorResponse(request, env, 'Choose a JPG, PNG, or WebP photo up to 5 MB', 400, 'INVALID_IMAGE');
    }
    const uploaded = await CloudinaryService.uploadContentImage(env, key.replace(/[^a-z0-9._-]/gi, '-'), await file.arrayBuffer(), file.type);
    await env.DB.prepare(`INSERT INTO studio_content(content_key, content_value, updated_at) VALUES(?, ?, datetime('now'))
      ON CONFLICT(content_key) DO UPDATE SET content_value=excluded.content_value, updated_at=datetime('now')`).bind(key, uploaded.secure_url).run();
    return jsonResponse(request, env, { success: true, key, value: uploaded.secure_url });
  } catch (err) {
    console.error('[Content: OwnerImage]', err);
    return errorResponse(request, env, err.message || 'Photo could not be uploaded', 502, 'IMAGE_UPLOAD_FAILED');
  }
}
