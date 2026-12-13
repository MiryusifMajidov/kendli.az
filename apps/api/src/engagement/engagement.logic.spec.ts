import { describe, expect, it } from 'vitest';
import {
  bakuDay, decideCommentDeletion, decodeCursor, detectCommentLang, encodeCursor, fillDailySeries, lastNDays, viewerHash,
} from './engagement.logic.js';
import { CreateComment, PageQuery, RecordEvent } from './engagement.dto.js';

describe('detectCommentLang', () => {
  it('detects Azerbaijani Latin text', () => {
    expect(detectCommentLang('Qiyməti nə qədərdir? Çatdırılma var?')).toBe('az');
  });
  it('detects Russian text', () => {
    expect(detectCommentLang('Сколько стоит? Есть доставка?')).toBe('ru');
  });
  it('uses the 30% Cyrillic threshold over letters only', () => {
    expect(detectCommentLang('abcdefg ЖЗИ')).toBe('az'); // exactly 30% is not "more than"
    expect(detectCommentLang('abcdef ЖЗИК')).toBe('ru'); // 4/10
  });
  it('ignores digits, punctuation and emoji', () => {
    expect(detectCommentLang('100 ₼ !!! 👍')).toBe('az');
    expect(detectCommentLang('Да! 500 ₼ 👍')).toBe('ru');
  });
});

describe('viewerHash', () => {
  const day = '2026-12-13';
  it('is a 64-char hex digest', () => {
    expect(viewerHash({ ip: '1.2.3.4', userAgent: 'x' }, day, 's')).toMatch(/^[0-9a-f]{64}$/);
  });
  it('prefers the user id over ip and user agent', () => {
    const a = viewerHash({ userId: 'u1', ip: '1.1.1.1', userAgent: 'A' }, day, 's');
    const b = viewerHash({ userId: 'u1', ip: '2.2.2.2', userAgent: 'B' }, day, 's');
    expect(a).toBe(b);
  });
  it('separates anonymous viewers by ip and user agent', () => {
    const a = viewerHash({ ip: '1.1.1.1', userAgent: 'A' }, day, 's');
    expect(viewerHash({ ip: '1.1.1.1', userAgent: 'B' }, day, 's')).not.toBe(a);
    expect(viewerHash({ ip: '2.2.2.2', userAgent: 'A' }, day, 's')).not.toBe(a);
  });
  it('rotates daily and depends on the secret', () => {
    const v = { ip: '1.1.1.1', userAgent: 'A' };
    expect(viewerHash(v, '2026-12-14', 's')).not.toBe(viewerHash(v, day, 's'));
    expect(viewerHash(v, day, 'other')).not.toBe(viewerHash(v, day, 's'));
  });
});

describe('bakuDay / lastNDays', () => {
  it('uses Baku time (UTC+4)', () => {
    expect(bakuDay(new Date('2026-12-13T19:59:59Z'))).toBe('2026-12-13');
    expect(bakuDay(new Date('2026-12-13T20:00:00Z'))).toBe('2026-12-14');
  });
  it('lists days oldest first, across month boundaries', () => {
    expect(lastNDays('2026-03-02', 4)).toEqual(['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-02']);
  });
});

describe('fillDailySeries', () => {
  it('fills missing days with zeros and keeps order', () => {
    const days = lastNDays('2026-12-13', 7);
    const series = fillDailySeries(days, [
      { day: '2026-12-13', views: 5, phoneClicks: 1 },
      { day: '2026-12-09', views: 2, shares: 3 },
      { day: '2026-11-01', views: 99 },
    ]);
    expect(series.map((d) => d.day)).toEqual(days);
    expect(series[6]).toEqual({ day: '2026-12-13', views: 5, phoneClicks: 1, whatsappClicks: 0, messages: 0, shares: 0 });
    expect(series[2]).toEqual({ day: '2026-12-09', views: 2, phoneClicks: 0, whatsappClicks: 0, messages: 0, shares: 3 });
    expect(series[0]).toEqual({ day: '2026-12-07', views: 0, phoneClicks: 0, whatsappClicks: 0, messages: 0, shares: 0 });
  });
});

describe('decideCommentDeletion', () => {
  it('lets the author delete their own comment', () => {
    expect(decideCommentDeletion('a', 'a', 'o')).toEqual({ allowed: true, byOwner: false });
  });
  it('marks owner deletions of others’ comments', () => {
    expect(decideCommentDeletion('o', 'a', 'o')).toEqual({ allowed: true, byOwner: true });
  });
  it('treats an owner deleting their own comment as an author deletion', () => {
    expect(decideCommentDeletion('o', 'o', 'o')).toEqual({ allowed: true, byOwner: false });
  });
  it('refuses everyone else', () => {
    expect(decideCommentDeletion('x', 'a', 'o')).toEqual({ allowed: false });
  });
});

describe('cursor', () => {
  it('round-trips', () => {
    const c = { at: '2026-12-13T10:00:00.123456Z', id: '0b6f8a2e-6c55-4d1c-9a43-3f2b1f0e9d11' };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
  });
  it('rejects garbage', () => {
    expect(decodeCursor('not-a-cursor')).toBeNull();
    expect(decodeCursor(Buffer.from('{"at":"x","id":"y"}').toString('base64url'))).toBeNull();
  });
});

describe('input validation', () => {
  it('trims and bounds comment bodies', () => {
    expect(CreateComment.parse({ body: '  salam  ' }).body).toBe('salam');
    expect(CreateComment.safeParse({ body: '   ' }).success).toBe(false);
    expect(CreateComment.safeParse({ body: 'a'.repeat(501) }).success).toBe(false);
    expect(CreateComment.safeParse({ body: 'ok', parentId: 'nope' }).success).toBe(false);
    expect(CreateComment.safeParse({ body: 'a\u0000b' }).success).toBe(false);
  });
  it('accepts only known event types', () => {
    expect(RecordEvent.safeParse({ type: 'phone_click' }).success).toBe(true);
    expect(RecordEvent.safeParse({ type: 'purchase' }).success).toBe(false);
  });
  it('defaults and caps page size', () => {
    expect(PageQuery.parse({}).limit).toBe(20);
    expect(PageQuery.safeParse({ limit: '51' }).success).toBe(false);
    expect(PageQuery.safeParse({ cursor: 'bad' }).success).toBe(false);
  });
});
