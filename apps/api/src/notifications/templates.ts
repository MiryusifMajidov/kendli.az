import { formatAzn } from '@sifte/shared';
import { IMAGE_PREVIEW, VOICE_PREVIEW } from '../chat/chat.rules.js';
import { REPORT_REASON_LABELS } from '../moderation/moderation.constants.js';
import type { PushChannel } from './push/push-sender.js';

export type Lang = 'az' | 'ru';

/** Notification types double as notification_prefs.type keys, so keep them stable. */
export const NOTIFICATION_TYPES = [
  'listing_approved',
  'listing_rejected',
  'listing_moved',
  'comment',
  'message',
  'price_dropped',
  'promotion_expiring',
  'payment_succeeded',
  'verification',
  'saved_search',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export type TemplateParams =
  | { type: 'listing_approved'; listingTitle: string }
  | { type: 'listing_rejected'; listingTitle: string; reason?: string }
  | { type: 'listing_moved'; listingTitle: string; typeName: string }
  | { type: 'comment'; listingTitle: string }
  | { type: 'message'; senderName?: string; preview: string }
  | { type: 'price_dropped'; listingTitle: string; newTotalQ: number }
  | { type: 'promotion_expiring'; listingTitle: string }
  | { type: 'payment_succeeded' }
  | { type: 'verification'; approved: boolean; reason?: string }
  | { type: 'saved_search'; label: string; count: number };

export interface RenderedText {
  title: string;
  body: string;
}

/** Text a moderator typed stays as it is; only report codes are translated. */
function rejectionReason(lang: Lang, reason: string): string {
  const labels: Record<string, Record<Lang, string>> = REPORT_REASON_LABELS;
  return Object.hasOwn(labels, reason) ? labels[reason][lang] : reason;
}

/** Chat previews of media are written in Azerbaijani by buildPreview. */
const MEDIA_PREVIEW_RU = new Map([[VOICE_PREVIEW, 'Голосовое сообщение'], [IMAGE_PREVIEW, 'Фото']]);

const TITLE_MAX = 120;
const BODY_MAX = 300;

/** Cuts to the column limit on a code-point boundary so Azerbaijani/Cyrillic letters never split. */
export function clip(text: string, max: number): string {
  const chars = Array.from(text.trim());
  return chars.length <= max ? chars.join('') : chars.slice(0, max - 1).join('') + '…';
}

function quoted(lang: Lang, s: string) {
  return lang === 'az' ? `“${s}”` : `«${s}»`;
}

function renderAz(p: TemplateParams): RenderedText {
  switch (p.type) {
    case 'listing_approved':
      return { title: 'Elanınız dərc olundu', body: `${quoted('az', p.listingTitle)} elanı artıq hamıya görünür.` };
    case 'listing_rejected':
      return {
        title: 'Elanınız gizlədildi',
        body: `${quoted('az', p.listingTitle)} elanı saytda görünmür.${p.reason ? ` Səbəb: ${rejectionReason('az', p.reason)}` : ''} Düzəldib yenidən göndərə bilərsiniz.`,
      };
    case 'listing_moved':
      return {
        title: 'Elanınızın bölməsi dəyişdi',
        body: `${quoted('az', p.listingTitle)} elanı “${p.typeName}” bölməsinə köçürüldü.`,
      };
    case 'comment':
      return { title: 'Yeni şərh', body: `${quoted('az', p.listingTitle)} elanınıza şərh yazıldı.` };
    case 'message':
      return { title: p.senderName ? `${p.senderName} sizə yazdı` : 'Yeni mesaj', body: p.preview || 'Yeni mesajınız var.' };
    case 'price_dropped':
      return {
        title: 'Qiymət endi',
        body: `Saxladığınız ${quoted('az', p.listingTitle)} elanının qiyməti ${formatAzn(p.newTotalQ)} oldu.`,
      };
    case 'promotion_expiring':
      return {
        title: 'VIP müddəti bitir',
        body: `${quoted('az', p.listingTitle)} elanının VIP müddəti tezliklə bitəcək. İstəsəniz uzada bilərsiniz.`,
      };
    case 'payment_succeeded':
      return { title: 'Ödəniş qəbul olundu', body: 'Təşəkkür edirik! Ödənişiniz uğurla tamamlandı.' };
    case 'verification':
      return p.approved
        ? { title: 'Şəxsiyyətiniz təsdiqləndi', body: 'Profilinizdə artıq təsdiq nişanı görünür.' }
        : {
            title: 'Təsdiq alınmadı',
            body: `Sənədləriniz təsdiqlənmədi.${p.reason ? ` Səbəb: ${p.reason}` : ''} Yenidən göndərə bilərsiniz.`,
          };
    case 'saved_search':
      return {
        title: 'Axtarışınıza uyğun yeni elan',
        body: `${quoted('az', p.label)} axtarışınıza ${p.count} yeni elan var.`,
      };
  }
}

function renderRu(p: TemplateParams): RenderedText {
  switch (p.type) {
    case 'listing_approved':
      return { title: 'Ваше объявление опубликовано', body: `Объявление ${quoted('ru', p.listingTitle)} теперь видно всем.` };
    case 'listing_rejected':
      return {
        title: 'Объявление скрыто',
        body: `Объявление ${quoted('ru', p.listingTitle)} не видно на сайте.${p.reason ? ` Причина: ${rejectionReason('ru', p.reason)}` : ''} Исправьте его и отправьте снова.`,
      };
    case 'listing_moved':
      return {
        title: 'Раздел объявления изменён',
        body: `Объявление ${quoted('ru', p.listingTitle)} перенесено в раздел «${p.typeName}».`,
      };
    case 'comment':
      return { title: 'Новый комментарий', body: `К вашему объявлению ${quoted('ru', p.listingTitle)} оставили комментарий.` };
    case 'message':
      return { title: p.senderName ? `${p.senderName} написал(а) вам` : 'Новое сообщение', body: MEDIA_PREVIEW_RU.get(p.preview) ?? (p.preview || 'У вас новое сообщение.') };
    case 'price_dropped':
      return {
        title: 'Цена снижена',
        body: `Цена сохранённого объявления ${quoted('ru', p.listingTitle)} теперь ${formatAzn(p.newTotalQ)}.`,
      };
    case 'promotion_expiring':
      return {
        title: 'VIP скоро закончится',
        body: `VIP-размещение объявления ${quoted('ru', p.listingTitle)} скоро закончится. Его можно продлить.`,
      };
    case 'payment_succeeded':
      return { title: 'Оплата получена', body: 'Спасибо! Ваш платёж прошёл успешно.' };
    case 'verification':
      return p.approved
        ? { title: 'Личность подтверждена', body: 'В вашем профиле теперь есть значок проверки.' }
        : {
            title: 'Проверка не пройдена',
            body: `Документы не подтверждены.${p.reason ? ` Причина: ${p.reason}` : ''} Можно отправить их снова.`,
          };
    case 'saved_search':
      return {
        title: 'Новые объявления по вашему поиску',
        body: `По поиску ${quoted('ru', p.label)} новых объявлений: ${p.count}.`,
      };
  }
}

export function renderNotification(lang: Lang, params: TemplateParams): RenderedText {
  const text = lang === 'ru' ? renderRu(params) : renderAz(params);
  return { title: clip(text.title, TITLE_MAX), body: clip(text.body, BODY_MAX) };
}

/** Marketing pushes are capped per day; conversational ones (messages, comments) never are. */
const MARKETING_TYPES: ReadonlySet<NotificationType> = new Set(['price_dropped', 'saved_search']);

export function isMarketing(type: NotificationType): boolean {
  return MARKETING_TYPES.has(type);
}

/** Chat has its own Android channel; everything else shares one. */
export function pushChannel(type: NotificationType): PushChannel {
  return type === 'message' ? 'messages' : 'updates';
}
