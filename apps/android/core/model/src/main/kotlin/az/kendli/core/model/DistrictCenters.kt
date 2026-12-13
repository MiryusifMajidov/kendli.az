package az.kendli.core.model

/** A map point. */
data class GeoCenter(val lat: Double, val lng: Double)

/**
 * District centers, copied from the seed (apps/api/src/geo/geo.sql; district ids are fixed across environments).
 * GET /geo/districts returns only id, name and kind, so the post wizard uses this table to center the map on the
 * chosen district. Districts the seed leaves without a center are missing here: the map then stays where it is.
 */
object DistrictCenters {
    /** Zoom that shows a whole rayon with its villages, close enough to tap a plot. */
    const val DISTRICT_ZOOM = 11.0

    fun of(districtId: Int?): GeoCenter? = districtId?.let { centers[it] }

    private val centers: Map<Int, GeoCenter> = mapOf(
        1 to GeoCenter(40.4093, 49.8671), // Bakı
        2 to GeoCenter(40.6828, 46.3606), // Gəncə
        3 to GeoCenter(40.5897, 49.6686), // Sumqayıt
        4 to GeoCenter(40.7700, 47.0489), // Mingəçevir
        5 to GeoCenter(38.7543, 48.8506), // Lənkəran şəhəri
        6 to GeoCenter(40.5067, 46.8250), // Naftalan
        7 to GeoCenter(41.1919, 47.1706), // Şəki şəhəri
        8 to GeoCenter(39.9317, 48.9206), // Şirvan
        9 to GeoCenter(40.6172, 47.1500), // Yevlax şəhəri
        10 to GeoCenter(39.8153, 46.7519), // Xankəndi
        11 to GeoCenter(39.2089, 45.4122), // Naxçıvan
        12 to GeoCenter(40.4481, 49.7564), // Abşeron
        13 to GeoCenter(40.0503, 47.4594), // Ağcabədi
        14 to GeoCenter(39.9911, 46.9306), // Ağdam
        15 to GeoCenter(40.6469, 47.4769), // Ağdaş
        16 to GeoCenter(41.1189, 45.4539), // Ağstafa
        17 to GeoCenter(40.5708, 48.4008), // Ağsu
        18 to GeoCenter(38.4561, 48.8750), // Astara
        19 to GeoCenter(41.7258, 46.4083), // Balakən
        20 to GeoCenter(39.7756, 47.6186), // Beyləqan
        21 to GeoCenter(40.3744, 47.1267), // Bərdə
        22 to GeoCenter(39.4583, 48.5450), // Biləsuvar
        23 to GeoCenter(39.4000, 47.0261), // Cəbrayıl
        24 to GeoCenter(39.2092, 48.4986), // Cəlilabad
        25 to GeoCenter(40.5203, 46.0778), // Daşkəsən
        26 to GeoCenter(39.6003, 47.1453), // Füzuli
        27 to GeoCenter(40.5700, 45.8106), // Gədəbəy
        28 to GeoCenter(40.6103, 46.7897), // Goranboy
        29 to GeoCenter(40.6531, 47.7406), // Göyçay
        30 to GeoCenter(40.5858, 46.3189), // Göygöl
        31 to GeoCenter(40.0386, 48.9372), // Hacıqabul
        32 to GeoCenter(39.8697, 48.0600), // İmişli
        33 to GeoCenter(40.7872, 48.1517), // İsmayıllı
        34 to GeoCenter(40.1050, 46.0386), // Kəlbəcər
        35 to GeoCenter(40.3456, 48.1608), // Kürdəmir
        36 to GeoCenter(39.6364, 46.5469), // Laçın
        37 to GeoCenter(38.7543, 48.8506), // Lənkəran
        38 to GeoCenter(38.7739, 48.4150), // Lerik
        39 to GeoCenter(39.0342, 48.6656), // Masallı
        40 to GeoCenter(39.3586, 49.2469), // Neftçala
        41 to GeoCenter(41.0711, 47.4653), // Oğuz
        42 to GeoCenter(41.4225, 46.9206), // Qax
        43 to GeoCenter(41.0925, 45.3656), // Qazax
        44 to GeoCenter(40.9814, 47.8458), // Qəbələ
        45 to GeoCenter(40.5347, 48.9314), // Qobustan
        46 to GeoCenter(41.3611, 48.5131), // Quba
        47 to GeoCenter(39.3442, 46.5797), // Qubadlı
        48 to GeoCenter(41.4275, 48.4300), // Qusar
        49 to GeoCenter(39.9322, 48.3689), // Saatlı
        50 to GeoCenter(40.0128, 48.4789), // Sabirabad
        51 to GeoCenter(39.5961, 48.9847), // Salyan
        53 to GeoCenter(41.0783, 49.1119), // Siyəzən
        54 to GeoCenter(41.2156, 48.9867), // Şabran
        55 to GeoCenter(40.6303, 48.6414), // Şamaxı
        56 to GeoCenter(41.1919, 47.1706), // Şəki
        57 to GeoCenter(40.8297, 46.0189), // Şəmkir
        58 to GeoCenter(39.7581, 46.7486), // Şuşa
        59 to GeoCenter(40.3419, 46.9317), // Tərtər
        60 to GeoCenter(40.9922, 45.6289), // Tovuz
        61 to GeoCenter(40.5186, 47.6542), // Ucar
        62 to GeoCenter(41.4636, 48.8058), // Xaçmaz
        63 to GeoCenter(40.9108, 49.0711), // Xızı
        64 to GeoCenter(39.9133, 46.7903), // Xocalı
        66 to GeoCenter(38.9058, 48.2400), // Yardımlı
        67 to GeoCenter(40.6172, 47.1500), // Yevlax
        68 to GeoCenter(41.6331, 46.6433), // Zaqatala
        69 to GeoCenter(39.0856, 46.6525), // Zəngilan
        70 to GeoCenter(40.2183, 47.7083), // Zərdab
        71 to GeoCenter(39.1497, 45.4486), // Babək
        72 to GeoCenter(38.9558, 45.6308), // Culfa
        74 to GeoCenter(38.9081, 46.0278), // Ordubad
        76 to GeoCenter(39.4072, 45.5739), // Şahbuz
        77 to GeoCenter(39.5536, 44.9797), // Şərur
        78 to GeoCenter(39.7581, 46.7486), // Şuşa şəhəri
    )
}
