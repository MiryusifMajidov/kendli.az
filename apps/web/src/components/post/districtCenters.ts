import type { LatLng } from "./model";

/**
 * District centers, copied from the seed (apps/api/src/geo/geo.sql; district ids are fixed across environments).
 * GET /geo/districts returns only id, name and kind, so the wizard uses this table to center the map on the chosen
 * district. Districts the seed leaves without a center are missing here: the map then stays where it is.
 */
const CENTERS: Record<number, LatLng> = {
  1: { lat: 40.4093, lng: 49.8671 }, // Bakı
  2: { lat: 40.6828, lng: 46.3606 }, // Gəncə
  3: { lat: 40.5897, lng: 49.6686 }, // Sumqayıt
  4: { lat: 40.7700, lng: 47.0489 }, // Mingəçevir
  5: { lat: 38.7543, lng: 48.8506 }, // Lənkəran şəhəri
  6: { lat: 40.5067, lng: 46.8250 }, // Naftalan
  7: { lat: 41.1919, lng: 47.1706 }, // Şəki şəhəri
  8: { lat: 39.9317, lng: 48.9206 }, // Şirvan
  9: { lat: 40.6172, lng: 47.1500 }, // Yevlax şəhəri
  10: { lat: 39.8153, lng: 46.7519 }, // Xankəndi
  11: { lat: 39.2089, lng: 45.4122 }, // Naxçıvan
  12: { lat: 40.4481, lng: 49.7564 }, // Abşeron
  13: { lat: 40.0503, lng: 47.4594 }, // Ağcabədi
  14: { lat: 39.9911, lng: 46.9306 }, // Ağdam
  15: { lat: 40.6469, lng: 47.4769 }, // Ağdaş
  16: { lat: 41.1189, lng: 45.4539 }, // Ağstafa
  17: { lat: 40.5708, lng: 48.4008 }, // Ağsu
  18: { lat: 38.4561, lng: 48.8750 }, // Astara
  19: { lat: 41.7258, lng: 46.4083 }, // Balakən
  20: { lat: 39.7756, lng: 47.6186 }, // Beyləqan
  21: { lat: 40.3744, lng: 47.1267 }, // Bərdə
  22: { lat: 39.4583, lng: 48.5450 }, // Biləsuvar
  23: { lat: 39.4000, lng: 47.0261 }, // Cəbrayıl
  24: { lat: 39.2092, lng: 48.4986 }, // Cəlilabad
  25: { lat: 40.5203, lng: 46.0778 }, // Daşkəsən
  26: { lat: 39.6003, lng: 47.1453 }, // Füzuli
  27: { lat: 40.5700, lng: 45.8106 }, // Gədəbəy
  28: { lat: 40.6103, lng: 46.7897 }, // Goranboy
  29: { lat: 40.6531, lng: 47.7406 }, // Göyçay
  30: { lat: 40.5858, lng: 46.3189 }, // Göygöl
  31: { lat: 40.0386, lng: 48.9372 }, // Hacıqabul
  32: { lat: 39.8697, lng: 48.0600 }, // İmişli
  33: { lat: 40.7872, lng: 48.1517 }, // İsmayıllı
  34: { lat: 40.1050, lng: 46.0386 }, // Kəlbəcər
  35: { lat: 40.3456, lng: 48.1608 }, // Kürdəmir
  36: { lat: 39.6364, lng: 46.5469 }, // Laçın
  37: { lat: 38.7543, lng: 48.8506 }, // Lənkəran
  38: { lat: 38.7739, lng: 48.4150 }, // Lerik
  39: { lat: 39.0342, lng: 48.6656 }, // Masallı
  40: { lat: 39.3586, lng: 49.2469 }, // Neftçala
  41: { lat: 41.0711, lng: 47.4653 }, // Oğuz
  42: { lat: 41.4225, lng: 46.9206 }, // Qax
  43: { lat: 41.0925, lng: 45.3656 }, // Qazax
  44: { lat: 40.9814, lng: 47.8458 }, // Qəbələ
  45: { lat: 40.5347, lng: 48.9314 }, // Qobustan
  46: { lat: 41.3611, lng: 48.5131 }, // Quba
  47: { lat: 39.3442, lng: 46.5797 }, // Qubadlı
  48: { lat: 41.4275, lng: 48.4300 }, // Qusar
  49: { lat: 39.9322, lng: 48.3689 }, // Saatlı
  50: { lat: 40.0128, lng: 48.4789 }, // Sabirabad
  51: { lat: 39.5961, lng: 48.9847 }, // Salyan
  53: { lat: 41.0783, lng: 49.1119 }, // Siyəzən
  54: { lat: 41.2156, lng: 48.9867 }, // Şabran
  55: { lat: 40.6303, lng: 48.6414 }, // Şamaxı
  56: { lat: 41.1919, lng: 47.1706 }, // Şəki
  57: { lat: 40.8297, lng: 46.0189 }, // Şəmkir
  58: { lat: 39.7581, lng: 46.7486 }, // Şuşa
  59: { lat: 40.3419, lng: 46.9317 }, // Tərtər
  60: { lat: 40.9922, lng: 45.6289 }, // Tovuz
  61: { lat: 40.5186, lng: 47.6542 }, // Ucar
  62: { lat: 41.4636, lng: 48.8058 }, // Xaçmaz
  63: { lat: 40.9108, lng: 49.0711 }, // Xızı
  64: { lat: 39.9133, lng: 46.7903 }, // Xocalı
  66: { lat: 38.9058, lng: 48.2400 }, // Yardımlı
  67: { lat: 40.6172, lng: 47.1500 }, // Yevlax
  68: { lat: 41.6331, lng: 46.6433 }, // Zaqatala
  69: { lat: 39.0856, lng: 46.6525 }, // Zəngilan
  70: { lat: 40.2183, lng: 47.7083 }, // Zərdab
  71: { lat: 39.1497, lng: 45.4486 }, // Babək
  72: { lat: 38.9558, lng: 45.6308 }, // Culfa
  74: { lat: 38.9081, lng: 46.0278 }, // Ordubad
  76: { lat: 39.4072, lng: 45.5739 }, // Şahbuz
  77: { lat: 39.5536, lng: 44.9797 }, // Şərur
  78: { lat: 39.7581, lng: 46.7486 }, // Şuşa şəhəri
};

/** Zoom that shows a whole rayon with its villages, close enough to tap a plot. */
export const DISTRICT_ZOOM = 11;

/** The district's center: the API's own if it sends one, else the seed table. */
export function districtCenter(district: { id: number; center?: LatLng | null } | undefined): LatLng | null {
  if (!district) return null;
  return district.center ?? CENTERS[district.id] ?? null;
}
