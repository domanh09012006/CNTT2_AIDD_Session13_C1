import {randomUUID} from 'node:crypto';
import {
  addDaysISO,
  generateWeeklyDates,
  getCurrentLocalDateTime,
  isBookingNotStarted,
  isValidTimeRange,
} from '../src/date.js';
import {db} from './db.js';

export function attachBookedSlots(rooms, date) {
  const slotStmt = db.prepare(
    "SELECT start_time AS startTime, end_time AS endTime FROM bookings WHERE room_id = ? AND date = ? AND status = 'booked' ORDER BY start_time ASC",
  );
  return rooms.map((room) => ({...room, bookedSlots: slotStmt.all(room.id, date)}));
}

async function readRawBody(request) {
  let raw = '';
  for await (const chunk of request) raw += chunk;
  return raw;
}

function handleListBookings(response, url, send) {
  const owner = url.searchParams.get('owner');
  const baseQuery = `
      SELECT b.id, b.room_id AS roomId, r.name AS roomName, b.owner, b.title, b.date,
             b.start_time AS startTime, b.end_time AS endTime, b.status, b.series_id AS seriesId
      FROM bookings b
      JOIN rooms r ON r.id = b.room_id
    `;
  const rows = owner
    ? db.prepare(`${baseQuery} WHERE b.owner = ? ORDER BY b.date ASC, b.start_time ASC, b.id ASC`).all(owner)
    : db.prepare(`${baseQuery} ORDER BY b.date ASC, b.start_time ASC, b.id ASC`).all();
  return send(response, 200, rows);
}

async function handleCreateBooking(request, response, send) {
  const raw = await readRawBody(request);
  let body;
  try {
    body = JSON.parse(raw) || {};
  } catch {
    return send(response, 400, {error: 'Dữ liệu không hợp lệ'});
  }
  const {
    roomId,
    owner,
    title,
    date,
    startTime,
    endTime,
    repeatWeekly = false,
    weeks,
    skipConflicts = false,
  } = body;

  const isValidDate = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && addDaysISO(date, 0) === date;
  const isFilled = (value) => typeof value === 'string' && value.trim() !== '';
  const room = db.prepare('SELECT id FROM rooms WHERE id = ?').get(Number(roomId) || 0);
  if (!room || !isFilled(owner) || !isFilled(title) || !isValidDate || !isValidTimeRange(startTime, endTime)) {
    return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
  }

  const clashStmt = db.prepare(
    "SELECT id FROM bookings WHERE room_id = ? AND date = ? AND status = 'booked' AND start_time < ? AND end_time > ?",
  );

  if (!repeatWeekly) {
    const clash = clashStmt.get(roomId, date, endTime, startTime);
    if (clash) return send(response, 409, {error: 'Phòng đã có người đặt trong giờ này'});
    db.prepare("INSERT INTO bookings (room_id, owner, title, date, start_time, end_time, status) VALUES (?, ?, ?, ?, ?, ?, 'booked')").run(
      roomId, owner, title, date, startTime, endTime,
    );
    return send(response, 201, {ok: true});
  }

  if (!Number.isInteger(weeks) || weeks < 2 || weeks > 12) {
    return send(response, 400, {error: 'Số tuần lặp phải là số nguyên từ 2 đến 12'});
  }

  const candidateDates = generateWeeklyDates(date, weeks);
  const conflictDates = [];
  const availableDates = [];
  for (const candidateDate of candidateDates) {
    if (clashStmt.get(roomId, candidateDate, endTime, startTime)) {
      conflictDates.push(candidateDate);
    } else {
      availableDates.push(candidateDate);
    }
  }

  if (availableDates.length === 0) {
    return send(response, 409, {error: 'Tất cả các tuần được chọn đều đã có lịch đặt'});
  }

  if (conflictDates.length > 0 && !skipConflicts) {
    return send(response, 409, {
      error: 'Một số tuần đã có lịch đặt',
      partialConflict: true,
      conflictDates,
      availableDates,
    });
  }

  const seriesId = randomUUID();
  const insertStmt = db.prepare(
    "INSERT INTO bookings (room_id, owner, title, date, start_time, end_time, status, series_id) VALUES (?, ?, ?, ?, ?, ?, 'booked', ?)",
  );
  db.exec('BEGIN');
  try {
    for (const availableDate of availableDates) {
      insertStmt.run(roomId, owner, title, availableDate, startTime, endTime, seriesId);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return send(response, 201, {
    ok: true,
    createdCount: availableDates.length,
    seriesId,
    dates: availableDates,
  });
}

async function handleCancelBooking(request, response, bookingId, send) {
  const raw = await readRawBody(request);
  let scope = 'single';
  if (raw.trim()) {
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return send(response, 400, {error: 'Dữ liệu không hợp lệ'});
    }
    if (parsed?.scope === 'following') scope = 'following';
  }

  const existing = db
    .prepare('SELECT id, status, series_id AS seriesId, date, start_time AS startTime FROM bookings WHERE id = ?')
    .get(bookingId);
  if (!existing) return send(response, 404, {error: 'Không tìm thấy lịch đặt'});

  const current = getCurrentLocalDateTime();
  let cancelledIds = [];
  if (scope === 'following' && existing.seriesId) {
    const candidates = db
      .prepare(
        "SELECT id, date, start_time AS startTime FROM bookings WHERE series_id = ? AND date >= ? AND status = 'booked' ORDER BY date ASC, id ASC",
      )
      .all(existing.seriesId, existing.date);
    cancelledIds = candidates.filter((row) => isBookingNotStarted(row, current)).map((row) => row.id);
    if (candidates.length > 0 && cancelledIds.length === 0) {
      return send(response, 409, {error: 'Không thể hủy lịch đã bắt đầu hoặc đã qua'});
    }
    if (cancelledIds.length > 0) {
      const placeholders = cancelledIds.map(() => '?').join(', ');
      db.prepare(`UPDATE bookings SET status = 'cancelled' WHERE id IN (${placeholders})`).run(...cancelledIds);
    }
  } else {
    if (!isBookingNotStarted(existing, current)) {
      return send(response, 409, {error: 'Không thể hủy lịch đã bắt đầu hoặc đã qua'});
    }
    if (existing.status === 'booked') {
      db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(bookingId);
      cancelledIds = [bookingId];
    }
  }

  return send(response, 200, {ok: true, id: bookingId, status: 'cancelled', cancelledIds});
}

async function handleRescheduleBooking(request, response, bookingId, send) {
  const raw = await readRawBody(request);
  let payload;
  try {
    payload = (raw.trim() && JSON.parse(raw)) || {};
  } catch {
    return send(response, 400, {error: 'Dữ liệu không hợp lệ'});
  }

  const {startTime, endTime} = payload;
  if (!isValidTimeRange(startTime, endTime)) {
    return send(response, 400, {error: 'Giờ kết thúc phải sau giờ bắt đầu'});
  }

  const existing = db
    .prepare('SELECT id, room_id AS roomId, status, date, start_time AS startTime, end_time AS endTime FROM bookings WHERE id = ?')
    .get(bookingId);
  if (!existing) return send(response, 404, {error: 'Không tìm thấy lịch đặt'});

  if (existing.status !== 'booked') {
    return send(response, 409, {error: 'Chỉ đổi được lịch đang ở trạng thái đã đặt'});
  }

  if (!isBookingNotStarted(existing, getCurrentLocalDateTime())) {
    return send(response, 409, {error: 'Không thể đổi giờ lịch đã bắt đầu hoặc đã qua'});
  }

  const clash = db
    .prepare(
      "SELECT id FROM bookings WHERE room_id = ? AND date = ? AND status = 'booked' AND id != ? AND start_time < ? AND end_time > ?",
    )
    .get(existing.roomId, existing.date, bookingId, endTime, startTime);
  if (clash) return send(response, 409, {error: 'Phòng đã có người đặt trong giờ này'});

  db.prepare('UPDATE bookings SET start_time = ?, end_time = ? WHERE id = ?').run(startTime, endTime, bookingId);
  return send(response, 200, {ok: true, id: bookingId, startTime, endTime});
}

export async function handleBookingRoutes(request, response, url, send) {
  if (request.method === 'GET' && url.pathname === '/api/bookings') {
    handleListBookings(response, url, send);
    return true;
  }

  if (request.method === 'POST' && url.pathname === '/api/bookings') {
    await handleCreateBooking(request, response, send);
    return true;
  }

  const cancelMatch = url.pathname.match(/^\/api\/bookings\/(\d+)\/cancel$/);
  if ((request.method === 'PATCH' || request.method === 'POST') && cancelMatch) {
    await handleCancelBooking(request, response, Number(cancelMatch[1]), send);
    return true;
  }

  const rescheduleMatch = url.pathname.match(/^\/api\/bookings\/(\d+)\/reschedule$/);
  if (request.method === 'PATCH' && rescheduleMatch) {
    await handleRescheduleBooking(request, response, Number(rescheduleMatch[1]), send);
    return true;
  }

  return false;
}
