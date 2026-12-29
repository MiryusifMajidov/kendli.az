import { buildPreview } from '../chat/chat.rules.js';
import { reportReasonEnum } from '../database/schema/index.js';
import { NOTIFICATION_TYPES, clip, isMarketing, pushChannel, renderNotification, type TemplateParams } from './templates.js';

const samples: TemplateParams[] = [
  { type: 'listing_approved', listingTitle: 'Traktor MTZ-82' },
  { type: 'listing_rejected', listingTitle: 'Traktor MTZ-82', reason: 'Şəkil aydın deyil' },
  { type: 'listing_moved', listingTitle: 'Traktor MTZ-82', typeName: 'Traktorlar' },
  { type: 'comment', listingTitle: 'Traktor MTZ-82' },
  { type: 'message', senderName: 'Əli', preview: 'Salam, hələ satılır?' },
  { type: 'price_dropped', listingTitle: 'Traktor MTZ-82', newTotalQ: 1_500_000 },
  { type: 'promotion_expiring', listingTitle: 'Traktor MTZ-82' },
  { type: 'payment_succeeded' },
  { type: 'verification', approved: true },
  { type: 'saved_search', label: 'Quba, alma', count: 3 },
];

describe('renderNotification', () => {
  it('has a sample for every notification type', () => {
    expect(samples.map((s) => s.type).sort()).toEqual([...NOTIFICATION_TYPES].sort());
  });

  it.each(samples)('renders non-empty AZ and RU text for $type within column limits', (params) => {
    for (const lang of ['az', 'ru'] as const) {
      const { title, body } = renderNotification(lang, params);
      expect(title.length).toBeGreaterThan(0);
      expect(body.length).toBeGreaterThan(0);
      expect(Array.from(title).length).toBeLessThanOrEqual(120);
      expect(Array.from(body).length).toBeLessThanOrEqual(300);
    }
  });

  it('writes Azerbaijani and Russian differently', () => {
    const az = renderNotification('az', samples[0]);
    const ru = renderNotification('ru', samples[0]);
    expect(az.title).toBe('Elanınız dərc olundu');
    expect(ru.title).toBe('Ваше объявление опубликовано');
    expect(az.body).toContain('“Traktor MTZ-82”');
    expect(ru.body).toContain('«Traktor MTZ-82»');
  });

  it('includes the rejection reason only when given', () => {
    const withReason = renderNotification('az', { type: 'listing_rejected', listingTitle: 'X', reason: 'Telefon nömrəsi var' });
    expect(withReason.body).toContain('Səbəb: Telefon nömrəsi var');
    const without = renderNotification('ru', { type: 'listing_rejected', listingTitle: 'X' });
    expect(without.body).not.toContain('Причина');
  });

  it('translates report codes in a rejection for the recipient', () => {
    const body = (lang: 'az' | 'ru', reason: string) =>
      renderNotification(lang, { type: 'listing_rejected', listingTitle: 'X', reason }).body;
    expect(body('az', 'wrong_price')).toContain('Səbəb: Qiymət səhvdir');
    expect(body('ru', 'wrong_price')).toContain('Причина: Неверная цена');
    for (const code of reportReasonEnum.enumValues) {
      expect(body('az', code)).not.toContain(code);
      expect(body('ru', code)).not.toContain(code);
    }
  });

  it('formats the new price in manat', () => {
    const { body } = renderNotification('ru', { type: 'price_dropped', listingTitle: 'Alma', newTotalQ: 8_500_000 });
    expect(body).toContain('85 000 ₼');
  });

  it('says a rejected listing is hidden, which is true whether or not it was live', () => {
    const az = renderNotification('az', samples[1]);
    const ru = renderNotification('ru', samples[1]);
    expect(az.title).toBe('Elanınız gizlədildi');
    expect(az.body).toContain('elanı saytda görünmür');
    expect(ru.title).toBe('Объявление скрыто');
    expect(ru.body).toContain('не видно на сайте');
  });

  it('translates the preview of a voice message or photo into Russian', () => {
    const body = (lang: 'az' | 'ru', type: 'voice' | 'image') =>
      renderNotification(lang, { type: 'message', preview: buildPreview(type, null) }).body;
    expect(body('ru', 'voice')).toBe('Голосовое сообщение');
    expect(body('ru', 'image')).toBe('Фото');
    expect(body('az', 'voice')).toBe('Səsli mesaj');
  });

  it('falls back to a generic message title when the sender has no name', () => {
    expect(renderNotification('az', { type: 'message', preview: 'Salam' }).title).toBe('Yeni mesaj');
    expect(renderNotification('ru', { type: 'message', senderName: 'Олег', preview: '' }).body).toBe('У вас новое сообщение.');
  });

  it('renders both verification outcomes', () => {
    expect(renderNotification('az', { type: 'verification', approved: false, reason: 'Selfi bulanıqdır' }).body).toContain(
      'Selfi bulanıqdır',
    );
    expect(renderNotification('ru', { type: 'verification', approved: true }).title).toBe('Личность подтверждена');
  });

  it('clips a long chat preview to the body column', () => {
    const { body } = renderNotification('az', { type: 'message', preview: 'ə'.repeat(500) });
    expect(Array.from(body)).toHaveLength(300);
    expect(body.endsWith('…')).toBe(true);
  });
});

describe('clip', () => {
  it('keeps short text and never splits multi-byte letters', () => {
    expect(clip('  Şəki  ', 10)).toBe('Şəki');
    expect(clip('Şəkiçiçək', 5)).toBe('Şəki…');
  });
});

describe('isMarketing', () => {
  it('caps only price drops and saved-search alerts', () => {
    expect(NOTIFICATION_TYPES.filter(isMarketing)).toEqual(['price_dropped', 'saved_search']);
  });
});

describe('pushChannel', () => {
  it('puts only chat messages on the messages channel', () => {
    expect(NOTIFICATION_TYPES.filter((t) => pushChannel(t) === 'messages')).toEqual(['message']);
  });
});
