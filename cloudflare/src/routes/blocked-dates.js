import { jsonResponse, errorResponse } from '../utils/response.js';

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function findBlockedDate(env, date) {
  if (!date) return null;
  return env.DB.prepare('SELECT block_date AS date, reason FROM blocked_dates WHERE block_date = ?').bind(date).first();
}

export async function handlePublicBlockedDates(request, env) {
  try {
    if (!env.DB) return errorResponse(request, env, 'Calendar database unavailable', 503, 'SERVICE_UNAVAILABLE');
    const result = await env.DB.prepare('SELECT block_date AS date, reason FROM blocked_dates ORDER BY block_date').all();
    return jsonResponse(request, env, { success: true, blockedDates: result.results || [] }, 200, { 'Cache-Control': 'no-store' });
  } catch (err) {
    console.error('[BlockedDates: PublicList]', err);
    return errorResponse(request, env, 'Blocked dates are unavailable', 500, 'INTERNAL_ERROR');
  }
}

export async function handleOwnerBlockedDates(request, env) {
  try {
    if (!env.DB) return errorResponse(request, env, 'Calendar database unavailable', 503, 'SERVICE_UNAVAILABLE');
    if (request.method === 'GET') {
      const result = await env.DB.prepare('SELECT block_date AS date, reason, updated_at FROM blocked_dates ORDER BY block_date').all();
      return jsonResponse(request, env, { success: true, blockedDates: result.results || [] }, 200, { 'Cache-Control': 'private, no-store' });
    }
    const body = await request.json();
    const date = typeof body.date === 'string' ? body.date.trim() : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (!isValidDate(date) || !reason || reason.length > 200) return errorResponse(request, env, 'Choose a valid date and enter a reason up to 200 characters', 400, 'INVALID_BLOCKED_DATE');
    await env.DB.prepare(`INSERT INTO blocked_dates(block_date, reason, updated_at) VALUES(?, ?, datetime('now'))
      ON CONFLICT(block_date) DO UPDATE SET reason=excluded.reason, updated_at=datetime('now')`).bind(date, reason).run();
    return jsonResponse(request, env, { success: true, blockedDate: { date, reason } });
  } catch (err) {
    console.error('[BlockedDates: Owner]', err);
    return errorResponse(request, env, 'Blocked date could not be saved', 500, 'SAVE_FAILED');
  }
}
