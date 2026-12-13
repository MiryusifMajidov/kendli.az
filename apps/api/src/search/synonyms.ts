import { normalizeText, stemWord, rawTokens, trigramSimilarity } from './search.normalize.js';

export type ListingCategory = 'land' | 'machinery' | 'market' | 'service';

export interface SynonymGroup {
  /** Azerbaijani, Russian and colloquial / commonly misspelled forms of one thing. */
  terms: readonly string[];
  /** Frequent misspellings: searched like the terms, and did-you-mean corrects them to terms[0]. */
  typos?: readonly string[];
  /** Where such listings usually live; used to label suggestions, never as a hard filter. */
  category?: ListingCategory;
}

/**
 * Curated agricultural vocabulary. Edit freely: terms are normalised (folded, transliterated, stemmed)
 * when the index is built, so write them as people type them. A word typed in a search matches every
 * listing containing any term of its group. Terms shorter than 3 letters after normalisation are only
 * used for lookup, never as an expansion (they would match too much).
 */
export const SYNONYM_GROUPS: readonly SynonymGroup[] = [
  // ── Vegetables ──
  { terms: ['kartof', 'kartoşka', 'kartofel', 'картофель', 'картошка', 'картошки', 'картоф'], typos: ['kartop', 'kartofl', 'kartoşqa'], category: 'market' },
  { terms: ['pomidor', 'tomat', 'помидор', 'помидоры', 'томат'], typos: ['pamidor', 'pomodor', 'памидор', 'помидр'], category: 'market' },
  { terms: ['xiyar', 'огурец', 'огурцы', 'хияр'], typos: ['xiyər', 'xyar'], category: 'market' },
  { terms: ['soğan', 'sogan', 'лук', 'репчатый лук'], category: 'market' },
  { terms: ['sarımsaq', 'sarimsaq', 'sarımsax', 'чеснок'], category: 'market' },
  { terms: ['kələm', 'kelem', 'капуста'], category: 'market' },
  { terms: ['yerkökü', 'yerkoku', 'kök', 'морковь', 'морковка'], category: 'market' },
  { terms: ['çuğundur', 'cuqundur', 'çuğundür', 'свекла', 'свёкла', 'бурак'], category: 'market' },
  { terms: ['badımcan', 'badimcan', 'badmican', 'баклажан', 'баклажаны'], category: 'market' },
  { terms: ['bibər', 'biber', 'перец', 'болгарский перец'], category: 'market' },
  { terms: ['istiot', 'acı bibər', 'острый перец'], category: 'market' },
  { terms: ['balqabaq', 'balqabax', 'тыква'], category: 'market' },
  { terms: ['qabaq', 'qabax', 'кабачок', 'кабачки'], category: 'market' },
  { terms: ['lobya', 'paxla', 'фасоль'], category: 'market' },
  { terms: ['noxud', 'нут', 'горох'], category: 'market' },
  { terms: ['mərci', 'merci', 'mercimek', 'чечевица'], category: 'market' },
  { terms: ['turp', 'редис', 'редиска', 'редька'], category: 'market' },
  { terms: ['şalğam', 'salgam', 'репа'], category: 'market' },
  { terms: ['göyərti', 'goyerti', 'göy', 'зелень'], category: 'market' },
  { terms: ['şüyüd', 'suyud', 'укроп'], category: 'market' },
  { terms: ['cəfəri', 'ceferi', 'петрушка'], category: 'market' },
  { terms: ['keşniş', 'kesnis', 'кинза', 'кориандр'], category: 'market' },
  { terms: ['reyhan', 'rehan', 'базилик'], category: 'market' },
  { terms: ['ispanaq', 'шпинат'], category: 'market' },
  { terms: ['kahı', 'kahi', 'салат'], category: 'market' },
  { terms: ['tərəvəz', 'terevez', 'tərəvez', 'овощи', 'овощ'], category: 'market' },
  { terms: ['göbələk', 'gobelek', 'грибы', 'гриб', 'шампиньон'], category: 'market' },
  // ── Fruit and nuts ──
  { terms: ['alma', 'яблоко', 'яблоки', 'яблок'], category: 'market' },
  { terms: ['armud', 'armut', 'груша', 'груши'], category: 'market' },
  { terms: ['heyva', 'ayva', 'айва'], category: 'market' },
  { terms: ['nar', 'гранат', 'гранаты'], category: 'market' },
  { terms: ['fındıq', 'findiq', 'fındıx', 'фундук', 'лесной орех'], category: 'market' },
  { terms: ['qoz', 'qoz ağacı', 'грецкий орех', 'орех', 'орехи'], category: 'market' },
  { terms: ['badam', 'миндаль'], category: 'market' },
  { terms: ['şabalıd', 'sabalid', 'каштан'], category: 'market' },
  { terms: ['üzüm', 'uzum', 'виноград'], category: 'market' },
  { terms: ['ərik', 'erik', 'абрикос', 'абрикосы'], category: 'market' },
  { terms: ['şaftalı', 'saftali', 'персик', 'персики'], category: 'market' },
  { terms: ['gilas', 'gilaz', 'черешня'], category: 'market' },
  { terms: ['albalı', 'albali', 'вишня'], category: 'market' },
  { terms: ['gavalı', 'gavali', 'alça', 'alca', 'слива', 'алыча'], category: 'market' },
  { terms: ['xurma', 'хурма'], category: 'market' },
  { terms: ['əncir', 'encir', 'инжир'], category: 'market' },
  { terms: ['tut', 'шелковица', 'тутовник'], category: 'market' },
  { terms: ['limon', 'лимон'], category: 'market' },
  { terms: ['portağal', 'portagal', 'апельсин'], category: 'market' },
  { terms: ['naringi', 'mandarin', 'мандарин', 'мандарины'], category: 'market' },
  { terms: ['feyxoa', 'feijoa', 'фейхоа'], category: 'market' },
  { terms: ['qarpız', 'qarpiz', 'arbuz', 'арбуз'], category: 'market' },
  { terms: ['yemiş', 'yemis', 'qovun', 'дыня'], category: 'market' },
  { terms: ['çiyələk', 'ciyelek', 'клубника', 'земляника'], category: 'market' },
  { terms: ['moruq', 'малина'], category: 'market' },
  { terms: ['zeytun', 'zeytin', 'оливки', 'маслины'], category: 'market' },
  { terms: ['meyvə', 'meyve', 'meyva', 'фрукты', 'фрукт'], category: 'market' },
  { terms: ['quru meyvə', 'сухофрукты'], category: 'market' },
  // ── Grain, feed and fodder ──
  { terms: ['buğda', 'пшеница'], typos: ['buqda', 'buğdə'], category: 'market' },
  { terms: ['taxıl', 'taxil', 'зерно', 'зерновые'], category: 'market' },
  { terms: ['arpa', 'ячмень'], category: 'market' },
  { terms: ['qarğıdalı', 'qargidali', 'qarğıdalı dəni', 'кукуруза'], category: 'market' },
  { terms: ['yulaf', 'овёс', 'овес'], category: 'market' },
  { terms: ['çəltik', 'celtik', 'düyü', 'duyu', 'рис'], category: 'market' },
  { terms: ['çovdar', 'covdar', 'рожь'], category: 'market' },
  { terms: ['günəbaxan', 'gunebaxan', 'подсолнечник', 'подсолнух'], category: 'market' },
  { terms: ['pambıq', 'pambiq', 'хлопок'], category: 'market' },
  { terms: ['tütün', 'tutun', 'табак'], category: 'market' },
  { terms: ['çay', 'чай'], category: 'market' },
  { terms: ['yonca', 'yonja', 'люцерна'], category: 'market' },
  { terms: ['ot', 'quru ot', 'сено'], category: 'market' },
  { terms: ['saman', 'küləş', 'kules', 'солома'], category: 'market' },
  { terms: ['senaj', 'silos', 'силос', 'сенаж'], category: 'market' },
  { terms: ['yem', 'корм', 'корма', 'комбикорм'], category: 'market' },
  { terms: ['kəpək', 'kepek', 'отруби'], category: 'market' },
  { terms: ['toxum', 'семена', 'семя'], category: 'market' },
  { terms: ['ting', 'şitil', 'sitil', 'саженцы', 'рассада', 'саженец'], category: 'market' },
  { terms: ['un', 'мука'], category: 'market' },
  // ── Livestock ──
  { terms: ['inək', 'inek', 'корова', 'коровы', 'корову'], category: 'market' },
  { terms: ['mal', 'mal-qara', 'mal qara', 'qaramal', 'крс', 'скот', 'крупный рогатый скот'], category: 'market' },
  { terms: ['düyə', 'duye', 'тёлка', 'телка', 'нетель'], category: 'market' },
  { terms: ['buzov', 'buzoq', 'dana', 'телёнок', 'теленок', 'телята'], category: 'market' },
  { terms: ['öküz', 'okuz', 'buğa', 'buga', 'бык', 'вол'], category: 'market' },
  { terms: ['camış', 'camis', 'kamış', 'буйвол', 'буйволица'], category: 'market' },
  { terms: ['qoyun', 'qoyn', 'овца', 'овцы', 'баран'], category: 'market' },
  { terms: ['quzu', 'ягнёнок', 'ягненок', 'барашек'], category: 'market' },
  { terms: ['qoç', 'qoc', 'erkək', 'баран-производитель'], category: 'market' },
  { terms: ['keçi', 'keci', 'коза', 'козы', 'козел', 'козёл'], category: 'market' },
  { terms: ['çəpiş', 'cepis', 'oğlaq', 'oglaq', 'козлёнок', 'козленок'], category: 'market' },
  { terms: ['at', 'лошадь', 'конь', 'лошади'], category: 'market' },
  { terms: ['dayça', 'dayca', 'жеребёнок', 'жеребенок'], category: 'market' },
  { terms: ['eşşək', 'essek', 'осёл', 'осел', 'ишак'], category: 'market' },
  { terms: ['dəvə', 'deve', 'верблюд'], category: 'market' },
  { terms: ['donuz', 'свинья', 'свиньи'], category: 'market' },
  { terms: ['dovşan', 'dovsan', 'кролик', 'кролики'], category: 'market' },
  { terms: ['heyvan', 'heyvanlar', 'животные', 'животное', 'живность'], category: 'market' },
  // ── Poultry and bees ──
  { terms: ['toyuq', 'курица', 'куры', 'несушка'], typos: ['toyux', 'toyuğ'], category: 'market' },
  { terms: ['cücə', 'cuce', 'cüçə', 'цыплята', 'цыпленок', 'цыплёнок'], category: 'market' },
  { terms: ['xoruz', 'петух'], category: 'market' },
  { terms: ['hindtoyuğu', 'hinduşka', 'hindusqa', 'индюк', 'индейка'], category: 'market' },
  { terms: ['ördək', 'ordek', 'утка', 'утки'], category: 'market' },
  { terms: ['qaz', 'гусь', 'гуси'], category: 'market' },
  { terms: ['bildirçin', 'bildircin', 'перепел', 'перепела'], category: 'market' },
  { terms: ['quş', 'qus', 'птица', 'птицы'], category: 'market' },
  { terms: ['yumurta', 'яйца', 'яйцо'], category: 'market' },
  { terms: ['arı', 'arı ailəsi', 'пчела', 'пчелы', 'пчёлы', 'пчелосемья'], category: 'market' },
  { terms: ['bal', 'мёд', 'мед'], category: 'market' },
  { terms: ['pətək', 'petek', 'arı pətəyi', 'улей', 'ульи'], category: 'market' },
  { terms: ['balıq', 'baliq', 'рыба'], category: 'market' },
  { terms: ['süd', 'sud', 'молоко'], category: 'market' },
  { terms: ['pendir', 'сыр', 'брынза'], category: 'market' },
  { terms: ['qatıq', 'qatiq', 'мацони', 'йогурт'], category: 'market' },
  { terms: ['kərə yağı', 'kere yagi', 'сливочное масло'], category: 'market' },
  { terms: ['ət', 'et', 'мясо'], category: 'market' },
  { terms: ['yun', 'шерсть'], category: 'market' },
  { terms: ['peyin', 'gübrə', 'gubre', 'навоз', 'удобрение', 'удобрения'], category: 'market' },
  // ── Machinery ──
  { terms: ['traktor', 'трактор', 'трактора', 'тракторы'], typos: ['tıraktor', 'diraktor', 'tiraktor', 'тирактор'], category: 'machinery' },
  { terms: ['mtz', 'мтз', 'belarus', 'беларус', 'беларусь'], category: 'machinery' },
  { terms: ['t-40', 't40', 'т-40', 'т40'], category: 'machinery' },
  { terms: ['kombayn', 'комбайн', 'комбайны'], typos: ['kombain', 'kombayin', 'kampayn'], category: 'machinery' },
  { terms: ['kotan', 'plug', 'плуг', 'плуги'], category: 'machinery' },
  { terms: ['səpən', 'sepen', 'səpici', 'сеялка'], category: 'machinery' },
  { terms: ['çiləyici', 'cileyici', 'çilayıcı', 'опрыскиватель'], category: 'machinery' },
  { terms: ['qoşqu', 'qosqu', 'pritsep', 'lafet', 'прицеп', 'телега'], category: 'machinery' },
  { terms: ['mala', 'boron', 'борона'], category: 'machinery' },
  { terms: ['kultivator', 'культиватор'], category: 'machinery' },
  { terms: ['frez', 'freza', 'фреза'], category: 'machinery' },
  { terms: ['motoblok', 'мотоблок', 'мотокультиватор'], category: 'machinery' },
  { terms: ['ot biçən', 'otbiçən', 'kosilka', 'косилка', 'сенокосилка'], category: 'machinery' },
  { terms: ['press', 'pres', 'tay basan', 'пресс-подборщик', 'тюковщик'], category: 'machinery' },
  { terms: ['aqreqat', 'aqreqatlar', 'навесное оборудование'], category: 'machinery' },
  { terms: ['ekskavator', 'ekskovator', 'экскаватор'], category: 'machinery' },
  { terms: ['yükləyici', 'yukleyici', 'pogruzcik', 'погрузчик'], category: 'machinery' },
  { terms: ['kamaz', 'камаз', 'yük maşını', 'грузовик'], category: 'machinery' },
  { terms: ['nasos', 'su nasosu', 'насос'], category: 'machinery' },
  { terms: ['generator', 'генератор'], category: 'machinery' },
  { terms: ['texnika', 'kənd təsərrüfatı texnikası', 'техника', 'сельхозтехника'], category: 'machinery' },
  { terms: ['ehtiyat hissəsi', 'zapcast', 'запчасти', 'запчасть'], category: 'machinery' },
  { terms: ['təkər', 'teker', 'şin', 'колесо', 'шины'], category: 'machinery' },
  { terms: ['mühərrik', 'muherrik', 'motor', 'двигатель'], category: 'machinery' },
  { terms: ['dəyirman', 'deyirman', 'мельница', 'дробилка'], category: 'machinery' },
  { terms: ['inkubator', 'инкубатор'], category: 'machinery' },
  { terms: ['sağım aparatı', 'sagim aparati', 'доильный аппарат', 'доилка'], category: 'machinery' },
  // ── Services ──
  { terms: ['şum', 'sum', 'şumlama', 'вспашка', 'пахота'], category: 'service' },
  { terms: ['biçin', 'bicin', 'biçim', 'уборка', 'жатва', 'уборка урожая'], category: 'service' },
  { terms: ['səpin', 'sepin', 'əkin', 'посев', 'посадка'], category: 'service' },
  { terms: ['dərmanlama', 'dermanlama', 'опрыскивание', 'обработка'], category: 'service' },
  { terms: ['suvarma', 'suvarılan', 'полив', 'орошение', 'поливной'], category: 'service' },
  { terms: ['damcı', 'damci', 'damcılı suvarma', 'капельный', 'капельное орошение', 'капельный полив'], category: 'service' },
  { terms: ['baytar', 'veterinar', 'ветеринар', 'ветврач'], category: 'service' },
  { terms: ['daşıma', 'dasima', 'yükdaşıma', 'перевозка', 'доставка'], category: 'service' },
  { terms: ['budama', 'обрезка'], category: 'service' },
  { terms: ['quyu', 'su quyusu', 'artezian', 'скважина', 'колодец'], category: 'service' },
  { terms: ['süni mayalanma', 'mayalanma', 'осеменение'], category: 'service' },
  { terms: ['qırxım', 'qirxim', 'стрижка овец'], category: 'service' },
  { terms: ['fəhlə', 'fehle', 'işçi', 'isci', 'рабочий', 'работник'], category: 'service' },
  { terms: ['usta', 'мастер'], category: 'service' },
  { terms: ['xidmət', 'xidmet', 'услуга', 'услуги'], category: 'service' },
  { terms: ['kirayə', 'kiraye', 'icarə', 'icare', 'аренда', 'арендовать', 'сдаю'] },
  // ── Land ──
  { terms: ['torpaq', 'torpax', 'torpağ', 'земля', 'земельный участок'], category: 'land' },
  { terms: ['sahə', 'sahe', 'участок', 'надел'], category: 'land' },
  { terms: ['əkin sahəsi', 'əkin yeri', 'пахотная земля', 'пашня'], category: 'land' },
  { terms: ['bağ', 'bag', 'bağça', 'сад', 'садовый участок'], category: 'land' },
  { terms: ['həyət', 'heyet', 'həyət evi', 'дом с участком', 'частный дом'], category: 'land' },
  { terms: ['otlaq', 'örüş', 'orus', 'пастбище'], category: 'land' },
  { terms: ['biçənək', 'bicenek', 'сенокос'], category: 'land' },
  { terms: ['istixana', 'teplisa', 'parnik', 'теплица', 'теплицы', 'парник'], category: 'land' },
  { terms: ['ferma', 'ферма', 'фермерское хозяйство'], category: 'land' },
  { terms: ['tövlə', 'tovle', 'pəyə', 'peye', 'хлев', 'коровник'], category: 'land' },
  { terms: ['anbar', 'склад', 'амбар'], category: 'land' },
  { terms: ['soyuducu anbar', 'xolodilnik', 'холодильный склад', 'холодильник'], category: 'land' },
  { terms: ['bağ evi', 'dacha', 'дача'], category: 'land' },
  { terms: ['meşə', 'mese', 'лес'], category: 'land' },
  { terms: ['çay kənarı', 'su kənarı', 'у реки'], category: 'land' },
  // ── Units and deal words ──
  { terms: ['sot', 'sotka', 'сотка', 'сотки', 'соток'] },
  { terms: ['hektar', 'гектар', 'гектаров'] },
  { terms: ['ton', 'тонна', 'тонн'] },
  { terms: ['kilo', 'kq', 'кг', 'килограмм'] },
  { terms: ['satılır', 'satilir', 'satıram', 'продаю', 'продается', 'продаётся'] },
  { terms: ['alıram', 'aliram', 'куплю', 'покупаю'] },
  { terms: ['ucuz', 'дешево', 'дёшево', 'недорого'] },
  { terms: ['təcili', 'tecili', 'срочно'] },
  { terms: ['sənəd', 'sened', 'çıxarış', 'cixaris', 'документ', 'документы', 'купча'] },
  { terms: ['elektrik', 'işıq', 'isiq', 'электричество', 'свет'] },
  { terms: ['su', 'вода'] },
  { terms: ['yol', 'yol kənarı', 'дорога', 'у дороги'] },
  { terms: ['qaz xətti', 'газ'] },
  { terms: ['ağac', 'agac', 'дерево', 'деревья'] },
  { terms: ['meyvə bağı', 'meyve bagi', 'фруктовый сад'], category: 'land' },
  { terms: ['üzüm bağı', 'uzum bagi', 'виноградник'], category: 'land' },
  { terms: ['fındıq bağı', 'findiq bagi', 'фундуковый сад'], category: 'land' },
  { terms: ['nar bağı', 'гранатовый сад'], category: 'land' },
];

export interface SynonymEntry {
  /** Normalised, stemmed term (the search pattern stem). */
  stem: string;
  /** The term as written in the dictionary. */
  display: string;
  group: number;
}

const MIN_EXPANSION_LENGTH = 3;

/** Normalised + stemmed form of a dictionary term; multi-word terms stem each word. */
export function termKey(term: string): string {
  return rawTokens(normalizeText(term)).map(stemWord).join(' ');
}

let index: { byStem: Map<string, number[]>; entries: SynonymEntry[] } | null = null;

function buildIndex() {
  const byStem = new Map<string, number[]>();
  const entries: SynonymEntry[] = [];
  SYNONYM_GROUPS.forEach((g, group) => {
    for (const display of [...g.terms, ...(g.typos ?? [])]) {
      const stem = termKey(display);
      if (!stem) continue;
      entries.push({ stem, display, group });
      const list = byStem.get(stem) ?? [];
      if (!list.includes(group)) list.push(group);
      byStem.set(stem, list);
    }
  });
  return { byStem, entries };
}

export function synonymIndex() {
  return (index ??= buildIndex());
}

export interface Expansion {
  /** Stems of other terms of the matching groups (never the word itself, never shorter than 3). */
  synonyms: string[];
  /** Expansions from a group that only matched approximately (a typo of a known term). */
  fuzzySynonyms: string[];
  category?: ListingCategory;
}

const FUZZY_GROUP_SIMILARITY = 0.45;
const FUZZY_GROUP_MIN_LENGTH = 5;

/** Expands one stemmed query word into its synonym stems. */
export function expandWord(stem: string, norm = stem): Expansion {
  const { byStem, entries } = synonymIndex();
  let groups = [...new Set([...(byStem.get(stem) ?? []), ...(byStem.get(norm) ?? [])])];
  let fuzzy = false;
  if (!groups.length && stem.length >= FUZZY_GROUP_MIN_LENGTH) {
    let best = 0;
    for (const e of entries) {
      const s = trigramSimilarity(stem, e.stem);
      if (s >= FUZZY_GROUP_SIMILARITY && s > best) {
        best = s;
        groups = [e.group];
      }
    }
    fuzzy = groups.length > 0;
  }
  const stems = new Set<string>();
  for (const e of entries) {
    if (groups.includes(e.group) && e.stem !== stem && e.stem.length >= MIN_EXPANSION_LENGTH) stems.add(e.stem);
  }
  const category = groups.map((g) => SYNONYM_GROUPS[g]!.category).find(Boolean);
  const list = [...stems];
  return { synonyms: fuzzy ? [] : list, fuzzySynonyms: fuzzy ? list : [], category };
}

export interface DictionaryTerm {
  /** normalizeText of the written form. */
  norm: string;
  /** What did-you-mean shows: the term itself, or for a typo the group's main term. */
  display: string;
  /** A known misspelling: typing it exactly is corrected, never treated as a known word. */
  typo?: boolean;
}

let dictionary: DictionaryTerm[] | null = null;

/** Every dictionary term and typo, for did-you-mean candidates. */
export function dictionaryTerms(): readonly DictionaryTerm[] {
  if (dictionary) return dictionary;
  const out: DictionaryTerm[] = [];
  for (const g of SYNONYM_GROUPS) {
    for (const display of g.terms) {
      const norm = normalizeText(display).trim();
      if (norm.length >= 3) out.push({ norm, display });
    }
    for (const typo of g.typos ?? []) {
      const norm = normalizeText(typo).trim();
      if (norm.length >= 3) out.push({ norm, display: g.terms[0]!, typo: true });
    }
  }
  return (dictionary = out);
}
