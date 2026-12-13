-- Search: extensions, az_fold(), trigram indexes (from src/search/search.sql)
-- Search module: accent/Azerbaijani-insensitive text matching for listings.
-- The API applies az_fold() to both the column and the bound ILIKE pattern, so search terms and text fold identically.
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Azerbaijani letters are translated explicitly (also uppercase) so the result does not depend on the
-- database collation; İ is handled before lower() to avoid the combining dot some locales produce.
CREATE OR REPLACE FUNCTION az_fold(text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT public.unaccent(
    'public.unaccent'::regdictionary,
    replace(
      lower(translate($1, 'İIıƏəÖöÜüĞğŞşÇç', 'iiieeoouuggsscc')),
      U&'\0307', ''
    )
  )
$$;

CREATE INDEX IF NOT EXISTS listings_title_fold_trgm
  ON listings USING gin (az_fold(title) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS listings_description_fold_trgm
  ON listings USING gin (az_fold(description) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS listings_other_text_fold_trgm
  ON listings USING gin (az_fold(other_text) gin_trgm_ops);

--> statement-breakpoint
-- Geo: trigram indexes and district seed (from src/geo/geo.sql)
-- Geo module: SQL that Drizzle cannot express, plus the district seed. Safe to re-run.

-- Trigram index for substring search on folded village names (prefix search uses the btree
-- varchar_pattern_ops indexes declared in the Drizzle schema).
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS villages_az_folded_trgm ON villages USING gin (name_az_folded gin_trgm_ops);
CREATE INDEX IF NOT EXISTS villages_ru_folded_trgm ON villages USING gin (name_ru_folded gin_trgm_ops);

-- Cities of republican subordination and all rayons of the Republic of Azerbaijan, including the
-- Nakhchivan Autonomous Republic. Cities whose name collides with a rayon carry "şəhəri" / "г.".
-- Centres are APPROXIMATE town-centre coordinates (lng, lat) used only for reverse lookup;
-- NULL where we were not confident. Villages are not seeded: moderators and imports add them.
-- Ids are fixed: listings.district_id references them, never renumber.
INSERT INTO districts (id, slug, name_az, name_ru, kind, center, sort) VALUES
  (1, 'baki', 'Bakı', 'Баку', 'city', ST_SetSRID(ST_MakePoint(49.8671, 40.4093), 4326), 1),
  (2, 'gence', 'Gəncə', 'Гянджа', 'city', ST_SetSRID(ST_MakePoint(46.3606, 40.6828), 4326), 10),
  (3, 'sumqayit', 'Sumqayıt', 'Сумгаит', 'city', ST_SetSRID(ST_MakePoint(49.6686, 40.5897), 4326), 10),
  (4, 'mingecevir', 'Mingəçevir', 'Мингячевир', 'city', ST_SetSRID(ST_MakePoint(47.0489, 40.7700), 4326), 10),
  (5, 'lenkeran-seher', 'Lənkəran şəhəri', 'г. Ленкорань', 'city', ST_SetSRID(ST_MakePoint(48.8506, 38.7543), 4326), 10),
  (6, 'naftalan', 'Naftalan', 'Нафталан', 'city', ST_SetSRID(ST_MakePoint(46.8250, 40.5067), 4326), 10),
  (7, 'seki-seher', 'Şəki şəhəri', 'г. Шеки', 'city', ST_SetSRID(ST_MakePoint(47.1706, 41.1919), 4326), 10),
  (8, 'sirvan', 'Şirvan', 'Ширван', 'city', ST_SetSRID(ST_MakePoint(48.9206, 39.9317), 4326), 10),
  (9, 'yevlax-seher', 'Yevlax şəhəri', 'г. Евлах', 'city', ST_SetSRID(ST_MakePoint(47.1500, 40.6172), 4326), 10),
  (10, 'xankendi', 'Xankəndi', 'Ханкенди', 'city', ST_SetSRID(ST_MakePoint(46.7519, 39.8153), 4326), 10),
  (11, 'naxcivan', 'Naxçıvan', 'Нахчыван', 'city', ST_SetSRID(ST_MakePoint(45.4122, 39.2089), 4326), 10),
  (12, 'abseron', 'Abşeron', 'Апшерон', 'rayon', ST_SetSRID(ST_MakePoint(49.7564, 40.4481), 4326), 100),
  (13, 'agcabedi', 'Ağcabədi', 'Агджабеди', 'rayon', ST_SetSRID(ST_MakePoint(47.4594, 40.0503), 4326), 100),
  (14, 'agdam', 'Ağdam', 'Агдам', 'rayon', ST_SetSRID(ST_MakePoint(46.9306, 39.9911), 4326), 100),
  (15, 'agdas', 'Ağdaş', 'Агдаш', 'rayon', ST_SetSRID(ST_MakePoint(47.4769, 40.6469), 4326), 100),
  (16, 'agstafa', 'Ağstafa', 'Агстафа', 'rayon', ST_SetSRID(ST_MakePoint(45.4539, 41.1189), 4326), 100),
  (17, 'agsu', 'Ağsu', 'Агсу', 'rayon', ST_SetSRID(ST_MakePoint(48.4008, 40.5708), 4326), 100),
  (18, 'astara', 'Astara', 'Астара', 'rayon', ST_SetSRID(ST_MakePoint(48.8750, 38.4561), 4326), 100),
  (19, 'balaken', 'Balakən', 'Балакен', 'rayon', ST_SetSRID(ST_MakePoint(46.4083, 41.7258), 4326), 100),
  (20, 'beyleqan', 'Beyləqan', 'Бейлаган', 'rayon', ST_SetSRID(ST_MakePoint(47.6186, 39.7756), 4326), 100),
  (21, 'berde', 'Bərdə', 'Барда', 'rayon', ST_SetSRID(ST_MakePoint(47.1267, 40.3744), 4326), 100),
  (22, 'bilesuvar', 'Biləsuvar', 'Билясувар', 'rayon', ST_SetSRID(ST_MakePoint(48.5450, 39.4583), 4326), 100),
  (23, 'cebrayil', 'Cəbrayıl', 'Джебраил', 'rayon', ST_SetSRID(ST_MakePoint(47.0261, 39.4000), 4326), 100),
  (24, 'celilabad', 'Cəlilabad', 'Джалилабад', 'rayon', ST_SetSRID(ST_MakePoint(48.4986, 39.2092), 4326), 100),
  (25, 'daskesen', 'Daşkəsən', 'Дашкесан', 'rayon', ST_SetSRID(ST_MakePoint(46.0778, 40.5203), 4326), 100),
  (26, 'fuzuli', 'Füzuli', 'Физули', 'rayon', ST_SetSRID(ST_MakePoint(47.1453, 39.6003), 4326), 100),
  (27, 'gedebey', 'Gədəbəy', 'Гедабек', 'rayon', ST_SetSRID(ST_MakePoint(45.8106, 40.5700), 4326), 100),
  (28, 'goranboy', 'Goranboy', 'Геранбой', 'rayon', ST_SetSRID(ST_MakePoint(46.7897, 40.6103), 4326), 100),
  (29, 'goycay', 'Göyçay', 'Гёйчай', 'rayon', ST_SetSRID(ST_MakePoint(47.7406, 40.6531), 4326), 100),
  (30, 'goygol', 'Göygöl', 'Гёйгёль', 'rayon', ST_SetSRID(ST_MakePoint(46.3189, 40.5858), 4326), 100),
  (31, 'haciqabul', 'Hacıqabul', 'Гаджигабул', 'rayon', ST_SetSRID(ST_MakePoint(48.9372, 40.0386), 4326), 100),
  (32, 'imisli', 'İmişli', 'Имишли', 'rayon', ST_SetSRID(ST_MakePoint(48.0600, 39.8697), 4326), 100),
  (33, 'ismayilli', 'İsmayıllı', 'Исмаиллы', 'rayon', ST_SetSRID(ST_MakePoint(48.1517, 40.7872), 4326), 100),
  (34, 'kelbecer', 'Kəlbəcər', 'Кельбаджар', 'rayon', ST_SetSRID(ST_MakePoint(46.0386, 40.1050), 4326), 100),
  (35, 'kurdemir', 'Kürdəmir', 'Кюрдамир', 'rayon', ST_SetSRID(ST_MakePoint(48.1608, 40.3456), 4326), 100),
  (36, 'lacin', 'Laçın', 'Лачин', 'rayon', ST_SetSRID(ST_MakePoint(46.5469, 39.6364), 4326), 100),
  (37, 'lenkeran', 'Lənkəran', 'Ленкорань', 'rayon', ST_SetSRID(ST_MakePoint(48.8506, 38.7543), 4326), 100),
  (38, 'lerik', 'Lerik', 'Лерик', 'rayon', ST_SetSRID(ST_MakePoint(48.4150, 38.7739), 4326), 100),
  (39, 'masalli', 'Masallı', 'Масаллы', 'rayon', ST_SetSRID(ST_MakePoint(48.6656, 39.0342), 4326), 100),
  (40, 'neftcala', 'Neftçala', 'Нефтчала', 'rayon', ST_SetSRID(ST_MakePoint(49.2469, 39.3586), 4326), 100),
  (41, 'oguz', 'Oğuz', 'Огуз', 'rayon', ST_SetSRID(ST_MakePoint(47.4653, 41.0711), 4326), 100),
  (42, 'qax', 'Qax', 'Гах', 'rayon', ST_SetSRID(ST_MakePoint(46.9206, 41.4225), 4326), 100),
  (43, 'qazax', 'Qazax', 'Газах', 'rayon', ST_SetSRID(ST_MakePoint(45.3656, 41.0925), 4326), 100),
  (44, 'qebele', 'Qəbələ', 'Габала', 'rayon', ST_SetSRID(ST_MakePoint(47.8458, 40.9814), 4326), 100),
  (45, 'qobustan', 'Qobustan', 'Гобустан', 'rayon', ST_SetSRID(ST_MakePoint(48.9314, 40.5347), 4326), 100),
  (46, 'quba', 'Quba', 'Губа', 'rayon', ST_SetSRID(ST_MakePoint(48.5131, 41.3611), 4326), 100),
  (47, 'qubadli', 'Qubadlı', 'Губадлы', 'rayon', ST_SetSRID(ST_MakePoint(46.5797, 39.3442), 4326), 100),
  (48, 'qusar', 'Qusar', 'Гусар', 'rayon', ST_SetSRID(ST_MakePoint(48.4300, 41.4275), 4326), 100),
  (49, 'saatli', 'Saatlı', 'Саатлы', 'rayon', ST_SetSRID(ST_MakePoint(48.3689, 39.9322), 4326), 100),
  (50, 'sabirabad', 'Sabirabad', 'Сабирабад', 'rayon', ST_SetSRID(ST_MakePoint(48.4789, 40.0128), 4326), 100),
  (51, 'salyan', 'Salyan', 'Сальяны', 'rayon', ST_SetSRID(ST_MakePoint(48.9847, 39.5961), 4326), 100),
  (52, 'samux', 'Samux', 'Самух', 'rayon', NULL, 100),
  (53, 'siyezen', 'Siyəzən', 'Сиазань', 'rayon', ST_SetSRID(ST_MakePoint(49.1119, 41.0783), 4326), 100),
  (54, 'sabran', 'Şabran', 'Шабран', 'rayon', ST_SetSRID(ST_MakePoint(48.9867, 41.2156), 4326), 100),
  (55, 'samaxi', 'Şamaxı', 'Шамахы', 'rayon', ST_SetSRID(ST_MakePoint(48.6414, 40.6303), 4326), 100),
  (56, 'seki', 'Şəki', 'Шеки', 'rayon', ST_SetSRID(ST_MakePoint(47.1706, 41.1919), 4326), 100),
  (57, 'semkir', 'Şəmkir', 'Шамкир', 'rayon', ST_SetSRID(ST_MakePoint(46.0189, 40.8297), 4326), 100),
  (58, 'susa', 'Şuşa', 'Шуша', 'rayon', ST_SetSRID(ST_MakePoint(46.7486, 39.7581), 4326), 100),
  (59, 'terter', 'Tərtər', 'Тертер', 'rayon', ST_SetSRID(ST_MakePoint(46.9317, 40.3419), 4326), 100),
  (60, 'tovuz', 'Tovuz', 'Товуз', 'rayon', ST_SetSRID(ST_MakePoint(45.6289, 40.9922), 4326), 100),
  (61, 'ucar', 'Ucar', 'Уджар', 'rayon', ST_SetSRID(ST_MakePoint(47.6542, 40.5186), 4326), 100),
  (62, 'xacmaz', 'Xaçmaz', 'Хачмаз', 'rayon', ST_SetSRID(ST_MakePoint(48.8058, 41.4636), 4326), 100),
  (63, 'xizi', 'Xızı', 'Хызы', 'rayon', ST_SetSRID(ST_MakePoint(49.0711, 40.9108), 4326), 100),
  (64, 'xocali', 'Xocalı', 'Ходжалы', 'rayon', ST_SetSRID(ST_MakePoint(46.7903, 39.9133), 4326), 100),
  (65, 'xocavend', 'Xocavənd', 'Ходжавенд', 'rayon', NULL, 100),
  (66, 'yardimli', 'Yardımlı', 'Ярдымлы', 'rayon', ST_SetSRID(ST_MakePoint(48.2400, 38.9058), 4326), 100),
  (67, 'yevlax', 'Yevlax', 'Евлах', 'rayon', ST_SetSRID(ST_MakePoint(47.1500, 40.6172), 4326), 100),
  (68, 'zaqatala', 'Zaqatala', 'Закатала', 'rayon', ST_SetSRID(ST_MakePoint(46.6433, 41.6331), 4326), 100),
  (69, 'zengilan', 'Zəngilan', 'Зангилан', 'rayon', ST_SetSRID(ST_MakePoint(46.6525, 39.0856), 4326), 100),
  (70, 'zerdab', 'Zərdab', 'Зардаб', 'rayon', ST_SetSRID(ST_MakePoint(47.7083, 40.2183), 4326), 100),
  (71, 'babek', 'Babək', 'Бабек', 'rayon', ST_SetSRID(ST_MakePoint(45.4486, 39.1497), 4326), 100),
  (72, 'culfa', 'Culfa', 'Джульфа', 'rayon', ST_SetSRID(ST_MakePoint(45.6308, 38.9558), 4326), 100),
  (73, 'kengerli', 'Kəngərli', 'Кенгерли', 'rayon', NULL, 100),
  (74, 'ordubad', 'Ordubad', 'Ордубад', 'rayon', ST_SetSRID(ST_MakePoint(46.0278, 38.9081), 4326), 100),
  (75, 'sederek', 'Sədərək', 'Садарак', 'rayon', NULL, 100),
  (76, 'sahbuz', 'Şahbuz', 'Шахбуз', 'rayon', ST_SetSRID(ST_MakePoint(45.5739, 39.4072), 4326), 100),
  (77, 'serur', 'Şərur', 'Шарур', 'rayon', ST_SetSRID(ST_MakePoint(44.9797, 39.5536), 4326), 100),
  -- Şuşa is both a city of republican subordination and a rayon, like Lənkəran, Şəki and Yevlax.
  (78, 'susa-seher', 'Şuşa şəhəri', 'г. Шуша', 'city', ST_SetSRID(ST_MakePoint(46.7486, 39.7581), 4326), 10)
ON CONFLICT DO NOTHING;
