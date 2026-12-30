import {after, before, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {startServer} from './server-helper.js';

function localIsoDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

describe('Booking API characterization', () => {
  let server;

  before(async () => {
    server = await startServer();
  });

  after(async () => {
    await server.stop();
  });

  it('lists all seeded bookings unfiltered, returns empty for unknown owner, and omits bookedSlots from /api/rooms without date', async () => {
    const allRes = await server.api('/api/bookings');
    assert.equal(allRes.status, 200);
    assert.equal(allRes.body.length, 3);
    assert.deepEqual(
      allRes.body.map((b) => ({
        roomId: b.roomId,
        roomName: b.roomName,
        owner: b.owner,
        title: b.title,
        date: b.date,
        startTime: b.startTime,
        endTime: b.endTime,
        status: b.status,
        seriesId: b.seriesId,
      })),
      [
        {
          roomId: 1,
          roomName: 'Phòng Sen',
          owner: 'Nam',
          title: 'Họp nhóm tuần',
          date: '2027-03-15',
          startTime: '09:00',
          endTime: '10:00',
          status: 'booked',
          seriesId: null,
        },
        {
          roomId: 2,
          roomName: 'Phòng Trúc',
          owner: 'Hà',
          title: 'Phỏng vấn',
          date: '2027-03-15',
          startTime: '13:30',
          endTime: '14:30',
          status: 'booked',
          seriesId: null,
        },
        {
          roomId: 3,
          roomName: 'Phòng Mai',
          owner: 'Nam',
          title: 'Demo cho khách',
          date: '2027-03-16',
          startTime: '14:00',
          endTime: '15:30',
          status: 'booked',
          seriesId: null,
        },
      ],
    );
    for (const row of allRes.body) {
      assert.deepEqual(
        Object.keys(row).sort(),
        ['date', 'endTime', 'id', 'owner', 'roomId', 'roomName', 'seriesId', 'startTime', 'status', 'title'],
      );
    }

    const unknownOwnerRes = await server.api('/api/bookings?owner=KhongTonTai');
    assert.equal(unknownOwnerRes.status, 200);
    assert.deepEqual(unknownOwnerRes.body, []);

    const roomsRes = await server.api('/api/rooms');
    assert.equal(roomsRes.status, 200);
    assert.equal(roomsRes.body.length, 3);
    assert.deepEqual(
      roomsRes.body.map((r) => r.id),
      [1, 2, 3],
    );
    for (const room of roomsRes.body) {
      assert.equal('bookedSlots' in room, false);
    }
  });

  it('validates recurring weeks boundaries, whitespace owner, and all-week conflicts on POST /api/bookings', async () => {
    const invalidWeeksCases = [
      {weeks: 13},
      {weeks: 2.5},
      {},
    ];
    for (const extra of invalidWeeksCases) {
      const res = await server.api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          roomId: 1,
          owner: 'Nam',
          title: 'Kiểm tra số tuần lặp',
          date: '2031-04-01',
          startTime: '08:00',
          endTime: '09:00',
          repeatWeekly: true,
          ...extra,
        }),
      });
      assert.equal(res.status, 400);
      assert.deepEqual(res.body, {error: 'Số tuần lặp phải là số nguyên từ 2 đến 12'});
    }

    const blankOwnerRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: '   ',
        title: 'Chủ phòng rỗng',
        date: '2031-04-01',
        startTime: '08:00',
        endTime: '09:00',
      }),
    });
    assert.equal(blankOwnerRes.status, 400);
    assert.deepEqual(blankOwnerRes.body, {error: 'Thông tin chưa hợp lệ'});

    // Block both candidate weeks
    for (const date of ['2031-04-01', '2031-04-08']) {
      const blockRes = await server.api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          roomId: 1,
          owner: 'Hà',
          title: 'Lịch chặn toàn bộ chuỗi',
          date,
          startTime: '10:00',
          endTime: '11:00',
        }),
      });
      assert.equal(blockRes.status, 201);
    }

    for (const skipConflicts of [false, true]) {
      const conflictRes = await server.api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          roomId: 1,
          owner: 'Nam',
          title: 'Chuỗi trùng toàn bộ',
          date: '2031-04-01',
          startTime: '10:00',
          endTime: '11:00',
          repeatWeekly: true,
          weeks: 2,
          skipConflicts,
        }),
      });
      assert.equal(conflictRes.status, 409);
      assert.deepEqual(conflictRes.body, {error: 'Tất cả các tuần được chọn đều đã có lịch đặt'});
    }
  });

  it('supports POST /api/bookings/:id/cancel with empty body and idempotent re-cancel of future cancelled booking', async () => {
    const createRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Hủy bằng POST body rỗng',
        date: '2031-05-01',
        startTime: '09:00',
        endTime: '10:00',
      }),
    });
    assert.equal(createRes.status, 201);

    const created = (await server.api('/api/bookings?owner=Nam')).body.find(
      (b) => b.title === 'Hủy bằng POST body rỗng' && b.date === '2031-05-01',
    );
    assert.ok(created);

    const cancelByPost = await server.api(`/api/bookings/${created.id}/cancel`, {
      method: 'POST',
      body: '',
    });
    assert.equal(cancelByPost.status, 200);
    assert.deepEqual(cancelByPost.body, {
      ok: true,
      id: created.id,
      status: 'cancelled',
      cancelledIds: [created.id],
    });

    const recancel = await server.api(`/api/bookings/${created.id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'single'}),
    });
    assert.equal(recancel.status, 200);
    assert.deepEqual(recancel.body, {
      ok: true,
      id: created.id,
      status: 'cancelled',
      cancelledIds: [],
    });
  });

  it('handles scope=following on past series, non-series booking, and unknown scope falling back to single', async () => {
    // 1) Past 2-week series: all remaining occurrences already started/passed -> 409
    const pastStart = localIsoDate(-14);
    const pastSeriesRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Chuỗi quá khứ hoàn toàn',
        date: pastStart,
        startTime: '09:00',
        endTime: '10:00',
        repeatWeekly: true,
        weeks: 2,
      }),
    });
    assert.equal(pastSeriesRes.status, 201);
    const pastOccurrences = (await server.api('/api/bookings?owner=Nam')).body.filter(
      (b) => b.seriesId === pastSeriesRes.body.seriesId,
    );
    assert.equal(pastOccurrences.length, 2);

    const cancelPastSeries = await server.api(`/api/bookings/${pastOccurrences[0].id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'following'}),
    });
    assert.equal(cancelPastSeries.status, 409);
    assert.deepEqual(cancelPastSeries.body, {error: 'Không thể hủy lịch đã bắt đầu hoặc đã qua'});

    const pastAfter = (await server.api('/api/bookings?owner=Nam')).body.filter(
      (b) => b.seriesId === pastSeriesRes.body.seriesId,
    );
    assert.deepEqual(
      pastAfter.map((b) => b.status),
      ['booked', 'booked'],
    );

    // 2) Non-series future booking with scope: 'following' -> cancels just that booking
    const singleCreate = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 2,
        owner: 'Nam',
        title: 'Lịch đơn hủy với scope following',
        date: '2031-05-15',
        startTime: '10:00',
        endTime: '11:00',
      }),
    });
    assert.equal(singleCreate.status, 201);
    const single = (await server.api('/api/bookings?owner=Nam')).body.find(
      (b) => b.title === 'Lịch đơn hủy với scope following' && b.date === '2031-05-15',
    );
    assert.ok(single);
    assert.equal(single.seriesId, null);

    const cancelSingleFollowing = await server.api(`/api/bookings/${single.id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'following'}),
    });
    assert.equal(cancelSingleFollowing.status, 200);
    assert.deepEqual(cancelSingleFollowing.body, {
      ok: true,
      id: single.id,
      status: 'cancelled',
      cancelledIds: [single.id],
    });

    // 3) Future 2-week series with unknown scope -> silently treated as 'single'
    const futureSeriesRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 3,
        owner: 'Nam',
        title: 'Chuỗi hủy scope lạ',
        date: '2031-05-20',
        startTime: '14:00',
        endTime: '15:00',
        repeatWeekly: true,
        weeks: 2,
      }),
    });
    assert.equal(futureSeriesRes.status, 201);
    const futureOccurrences = (await server.api('/api/bookings?owner=Nam')).body.filter(
      (b) => b.seriesId === futureSeriesRes.body.seriesId,
    );
    assert.equal(futureOccurrences.length, 2);

    const cancelUnknownScope = await server.api(`/api/bookings/${futureOccurrences[0].id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'all'}),
    });
    assert.equal(cancelUnknownScope.status, 200);
    assert.deepEqual(cancelUnknownScope.body, {
      ok: true,
      id: futureOccurrences[0].id,
      status: 'cancelled',
      cancelledIds: [futureOccurrences[0].id],
    });

    const futureAfter = (await server.api('/api/bookings?owner=Nam')).body.filter(
      (b) => b.seriesId === futureSeriesRes.body.seriesId,
    );
    assert.deepEqual(
      futureAfter.map((b) => b.status),
      ['cancelled', 'booked'],
    );
  });

  it('handles malformed JSON, response payload, persistence, and moving onto a cancelled slot on PATCH /api/bookings/:id/reschedule', async () => {
    const brokenJson = await server.api('/api/bookings/1/reschedule', {
      method: 'PATCH',
      body: '{bad',
    });
    assert.equal(brokenJson.status, 400);
    assert.deepEqual(brokenJson.body, {error: 'Dữ liệu không hợp lệ'});

    const targetDate = '2031-05-10';
    const firstCreate = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 2,
        owner: 'Nam',
        title: 'Lịch cần đổi giờ',
        date: targetDate,
        startTime: '09:00',
        endTime: '10:00',
      }),
    });
    assert.equal(firstCreate.status, 201);

    const secondCreate = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 2,
        owner: 'Nam',
        title: 'Lịch sẽ hủy trước khi đổi',
        date: targetDate,
        startTime: '11:00',
        endTime: '12:00',
      }),
    });
    assert.equal(secondCreate.status, 201);

    const list = (await server.api('/api/bookings?owner=Nam')).body;
    const first = list.find((b) => b.title === 'Lịch cần đổi giờ' && b.date === targetDate);
    const second = list.find((b) => b.title === 'Lịch sẽ hủy trước khi đổi' && b.date === targetDate);
    assert.ok(first);
    assert.ok(second);

    const cancelSecond = await server.api(`/api/bookings/${second.id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'single'}),
    });
    assert.equal(cancelSecond.status, 200);

    const rescheduleRes = await server.api(`/api/bookings/${first.id}/reschedule`, {
      method: 'PATCH',
      body: JSON.stringify({startTime: '11:00', endTime: '12:00'}),
    });
    assert.equal(rescheduleRes.status, 200);
    assert.deepEqual(rescheduleRes.body, {
      ok: true,
      id: first.id,
      startTime: '11:00',
      endTime: '12:00',
    });

    const updated = (await server.api('/api/bookings?owner=Nam')).body.find((b) => b.id === first.id);
    assert.equal(updated.startTime, '11:00');
    assert.equal(updated.endTime, '12:00');

    const roomState = (await server.api(`/api/rooms?date=${targetDate}`)).body.find((r) => r.id === 2);
    assert.deepEqual(roomState.bookedSlots, [{startTime: '11:00', endTime: '12:00'}]);
  });

  it('returns generic 404 for unsupported booking methods and non-numeric booking IDs', async () => {
    const unsupportedCases = [
      {path: '/api/bookings/1', method: 'DELETE'},
      {path: '/api/bookings/abc/cancel', method: 'PATCH'},
      {path: '/api/bookings/1/reschedule', method: 'POST'},
    ];
    for (const {path, method} of unsupportedCases) {
      const res = await server.api(path, {method});
      assert.equal(res.status, 404);
      assert.deepEqual(res.body, {error: 'Không tìm thấy'});
    }
  });

  it('preserves untrimmed whitespace in owner and title on POST /api/bookings', async () => {
    const createRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: '  Nam  ',
        title: '  Họp giữ khoảng trắng  ',
        date: '2031-06-01',
        startTime: '09:00',
        endTime: '10:00',
      }),
    });
    assert.equal(createRes.status, 201);
    assert.deepEqual(createRes.body, {ok: true});

    const rows = (await server.api('/api/bookings')).body.filter((b) => b.date === '2031-06-01');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].owner, '  Nam  ');
    assert.equal(rows[0].title, '  Họp giữ khoảng trắng  ');
  });
});
