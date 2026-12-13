import { NOTIFICATION_TYPES, clip, isMarketing, renderNotification, type TemplateParams } from './templates.js';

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

  it('formats the new price in manat', () => {
    const { body } = renderNotification('ru', { type: 'price_dropped', listingTitle: 'Alma', newTotalQ: 8_500_000 });
    expect(body).toContain('85 000 ₼');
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
