// District ids and approximate centres copied from apps/api/src/geo/geo.sql (ids are fixed there).
// Only districts used by the demo data. Shared by build-listings.mjs and ../validate.mjs.
/** slug -> [id, lng, lat] from geo.sql */
export const D = {
  gence: [2, 46.3606, 40.6828], abseron: [12, 49.7564, 40.4481], agcabedi: [13, 47.4594, 40.0503],
  agdas: [15, 47.4769, 40.6469], agstafa: [16, 45.4539, 41.1189], agsu: [17, 48.4008, 40.5708],
  astara: [18, 48.875, 38.4561], berde: [21, 47.1267, 40.3744], bilesuvar: [22, 48.545, 39.4583],
  celilabad: [24, 48.4986, 39.2092], gedebey: [27, 45.8106, 40.57], goranboy: [28, 46.7897, 40.6103],
  goycay: [29, 47.7406, 40.6531], goygol: [30, 46.3189, 40.5858], haciqabul: [31, 48.9372, 40.0386],
  imisli: [32, 48.06, 39.8697], ismayilli: [33, 48.1517, 40.7872], kurdemir: [35, 48.1608, 40.3456],
  lenkeran: [37, 48.8506, 38.7543], lerik: [38, 48.415, 38.7739], masalli: [39, 48.6656, 39.0342],
  neftcala: [40, 49.2469, 39.3586], oguz: [41, 47.4653, 41.0711], qax: [42, 46.9206, 41.4225],
  qazax: [43, 45.3656, 41.0925], qebele: [44, 47.8458, 40.9814], qobustan: [45, 48.9314, 40.5347],
  quba: [46, 48.5131, 41.3611], qusar: [48, 48.43, 41.4275], saatli: [49, 48.3689, 39.9322],
  sabirabad: [50, 48.4789, 40.0128], salyan: [51, 48.9847, 39.5961], samaxi: [55, 48.6414, 40.6303],
  seki: [56, 47.1706, 41.1919], semkir: [57, 46.0189, 40.8297], terter: [59, 46.9317, 40.3419],
  tovuz: [60, 45.6289, 40.9922], ucar: [61, 47.6542, 40.5186], xacmaz: [62, 48.8058, 41.4636],
  yardimli: [66, 48.24, 38.9058], zaqatala: [68, 46.6433, 41.6331], babek: [71, 45.4486, 39.1497],
  serur: [77, 44.9797, 39.5536],
};

/**
 * Districts at a border or on the Caspian coast: smaller radius and/or an allowed bearing sector
 * (degrees clockwise from north) so jittered points stay on Azerbaijani land.
 */
export const LIMITS = {
  astara: { r: 4, from: 290, to: 360 },
  lenkeran: { r: 7, from: 200, to: 340 },
  neftcala: { r: 6, from: 200, to: 340 },
  masalli: { r: 7, from: 180, to: 360 },
  serur: { r: 4, from: 0, to: 360 },
  qazax: { r: 5, from: 0, to: 360 },
  agstafa: { r: 5, from: 0, to: 360 },
  bilesuvar: { r: 5, from: 0, to: 120 },
  babek: { r: 5, from: 0, to: 360 },
};

