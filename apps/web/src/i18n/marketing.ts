import type { Dictionary, Lang } from "./index";

/** Landing, footer, global 404/error states and the social preview image. */
export const marketing = {
  az: {
    navLabel: "Əsas menyu",
    navWhat: "Nə satmaq olar",
    navHow: "Necə işləyir",
    navAbout: "Haqqımızda",
    navHelp: "Kömək",
    browse: "Elanlara bax",
    post: "Elan yerləşdir",

    heroTitle: "Kənd təsərrüfatı elanları, bir yerdə",
    heroText: "Torpaq, texnika, məhsul, heyvan və xidmət. Elanı 4 addımda yerləşdirin, alıcı sizə birbaşa yazsın.",
    appSoon: "Android və iOS tətbiqi tezliklə",

    catTitle: "Nə satmaq olar",
    catText: "Dörd bölmə, hər biri öz sadə forması ilə.",
    catLandTitle: "Torpaq sahələri",
    catLandText: "Əkin sahəsi, bağ, otlaq — satış və icarə. Qiymət sot və ya hektar ilə.",
    catMachineryTitle: "Texnika",
    catMachineryText: "Traktor, kombayn, kotan. Satış və ya saatlıq, günlük icarə.",
    catMarketTitle: "Bazar",
    catMarketText: "Meyvə, tərəvəz, taxıl, bal və heyvanlar. Kiloqram, ton, ədəd və ya baş ilə.",
    catServiceTitle: "Xidmətlər",
    catServiceText: "Şum, biçin, istixana quraşdırılması, baytar. Rayonunuzda işləyən ustalar.",

    stepsTitle: "Elan 3 dəqiqəyə hazırdır",
    step1Title: "Google hesabı ilə daxil olun",
    step1Text: "Google hesabınızı seçin. Ayrıca parol yaratmaq lazım deyil.",
    step2Title: "Şəkil çəkin, qiymət yazın",
    step2Text: "4 sadə addım. Tətbiq 1 sotun və ya 1 kiloqramın qiymətini özü hesablayır.",
    step3Title: "Alıcı birbaşa sizə yazır",
    step3Text: "Saytda yazılı və ya səsli mesajla danışırsınız. Vasitəçi yoxdur.",
    combineAlt: "Buğda biçini",

    trustTitle: "Etibarlı alış-veriş",
    trust1Title: "Elanlara nəzarət var",
    trust1Text: "Elan dərhal dərc olunur, sonra yoxlanılır. Moderator şübhəli elanlara baxır və qaydaya zidd olanı gizlədir.",
    trust2Title: "Təsdiqlənmiş satıcılar",
    trust2Text: "Mavi nişan: 30 günlük təmiz tarixçə və şəxsiyyət vəsiqəsi yoxlanılıb.",
    trust3Title: "Şikayət bir toxunuşla",
    trust3Text: "Elandan, şərhdən və ya yazışmadan şikayət edin. Adınız satıcıya göstərilmir.",

    ctaTitle: "Siftə sizdən, bərəkət Allahdan.",
    ctaText: "Siftə günün ilk satışıdır. Satacağınız, icarəyə verəcəyiniz və ya görəcəyiniz iş varsa, buradan başlayın. Elan yerləşdirmək pulsuzdur.",

    footerLinksLabel: "Sayt haqqında",
    footerListings: "Elanlar",
    footerRules: "Qaydalar",
    footerPrivacy: "Məxfilik",
    footerDeletion: "Hesabın silinməsi",
    contactTitle: "Əlaqə",
    contactText: "Məlumatlarınız və ya hesabınız haqqında sualınız varsa, bizə yazın:",
    languageLabel: "Dil",
    switchLanguage: "Русский",
    switchLanguageHint: "Saytı rus dilində göstər",
    photosLabel: "Şəkillər",
    creditOrchard: "Şaftalı bağı",
    creditTractor: "Traktor",
    creditGreenhouse: "İstixana",
    creditField: "Əkin sahəsi",
    creditCarrots: "Kök",
    publicDomain: "ictimai mülkiyyət",

    infoNavLabel: "Məlumat səhifələri",
    stillQuestions: "İndi elanlara baxın",
    stillQuestionsText: "Elanlara baxmaq üçün qeydiyyat lazım deyil.",

    nfTitle: "Bu səhifə tapılmadı",
    nfText: "Ola bilər ki, elan silinib, satılıb və ya ünvan səhv yazılıb.",
    nfListings: "Elanlara bax",
    nfHome: "Ana səhifə",

    ogAlt: "siftə.az — kənd təsərrüfatı elanları",
  },
  ru: {
    navLabel: "Главное меню",
    navWhat: "Что можно продать",
    navHow: "Как это работает",
    navAbout: "О нас",
    navHelp: "Помощь",
    browse: "Смотреть объявления",
    post: "Подать объявление",

    heroTitle: "Всё для села в одном месте",
    heroText: "Объявления о земле, технике, урожае, скоте и услугах. Подайте объявление за 4 шага — покупатель напишет вам напрямую.",
    appSoon: "Приложение для Android и iOS скоро",

    catTitle: "Что можно продать",
    catText: "Четыре раздела, у каждого своя простая форма.",
    catLandTitle: "Земельные участки",
    catLandText: "Пашня, сад, пастбище — продажа и аренда. Цена за сотку или за гектар.",
    catMachineryTitle: "Техника",
    catMachineryText: "Трактор, комбайн, плуг. Продажа или аренда по часам и по дням.",
    catMarketTitle: "Базар",
    catMarketText: "Фрукты, овощи, зерно, мёд и животные. За килограмм, тонну, штуку или голову.",
    catServiceTitle: "Услуги",
    catServiceText: "Вспашка, уборка урожая, установка теплиц, ветеринар. Мастера из вашего района.",

    stepsTitle: "Объявление готово за 3 минуты",
    step1Title: "Войдите через аккаунт Google",
    step1Text: "Выберите свой аккаунт Google. Отдельный пароль создавать не нужно.",
    step2Title: "Сфотографируйте и укажите цену",
    step2Text: "4 простых шага. Приложение само посчитает цену за 1 сотку или за 1 килограмм.",
    step3Title: "Покупатель пишет вам напрямую",
    step3Text: "Вы общаетесь на сайте текстом или голосовыми сообщениями. Без посредников.",
    combineAlt: "Уборка пшеницы",

    trustTitle: "Надёжные сделки",
    trust1Title: "За объявлениями следят",
    trust1Text: "Объявление публикуется сразу, а проверяется потом. Модератор смотрит подозрительные объявления и скрывает те, что нарушают правила.",
    trust2Title: "Проверенные продавцы",
    trust2Text: "Синий значок: проверены 30 дней без нарушений и удостоверение личности.",
    trust3Title: "Жалоба в одно касание",
    trust3Text: "Пожалуйтесь на объявление, комментарий или переписку. Продавец не увидит ваше имя.",

    ctaTitle: "Почин дороже денег.",
    ctaText: "По-азербайджански первая продажа дня называется «siftə». Если вам есть что продать, сдать или предложить, начните здесь. Подать объявление можно бесплатно.",

    footerLinksLabel: "О сайте",
    footerListings: "Объявления",
    footerRules: "Правила",
    footerPrivacy: "Конфиденциальность",
    footerDeletion: "Удаление аккаунта",
    contactTitle: "Контакты",
    contactText: "Если у вас есть вопрос о ваших данных или аккаунте, напишите нам:",
    languageLabel: "Язык",
    switchLanguage: "Azərbaycanca",
    switchLanguageHint: "Показать сайт на азербайджанском",
    photosLabel: "Фото",
    creditOrchard: "Персиковый сад",
    creditTractor: "Трактор",
    creditGreenhouse: "Теплица",
    creditField: "Пашня",
    creditCarrots: "Морковь",
    publicDomain: "общественное достояние",

    infoNavLabel: "Информационные страницы",
    stillQuestions: "Теперь посмотрите объявления",
    stillQuestionsText: "Чтобы смотреть объявления, регистрация не нужна.",

    nfTitle: "Страница не найдена",
    nfText: "Возможно, объявление удалено, продано или адрес набран с ошибкой.",
    nfListings: "Смотреть объявления",
    nfHome: "Главная",

    ogAlt: "siftə.az — сельскохозяйственные объявления",
  },
} satisfies Dictionary;

export type MarketingStrings = (typeof marketing)["az"];

/** Error boundary text, imported by the client error page (unused exports of this module are tree-shaken). */
export const errorText = {
  az: {
    title: "Nəsə alınmadı",
    text: "Səhifəni açmaq olmadı. İnternet bağlantısını yoxlayın və yenidən cəhd edin.",
    retry: "Yenidən yoxla",
    home: "Ana səhifə",
  },
  ru: {
    title: "Что-то пошло не так",
    text: "Не удалось открыть страницу. Проверьте подключение к интернету и попробуйте ещё раз.",
    retry: "Повторить",
    home: "Главная",
  },
} satisfies Dictionary;

/* ------------------------------------------------------------------ */
/* Long-form pages: /haqqimizda, /qaydalar, /mexfilik, /komek          */
/* ------------------------------------------------------------------ */

export interface InfoSection {
  heading: string;
  paragraphs: string[];
  list?: string[];
}

export interface InfoPage {
  title: string;
  lead: string;
  sections: InfoSection[];
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string[];
}

export interface FaqPage {
  title: string;
  lead: string;
  items: FaqItem[];
}

export interface InfoPages {
  about: InfoPage;
  rules: InfoPage;
  privacy: InfoPage;
  deletion: InfoPage;
  help: FaqPage;
}

export const infoPages: Record<Lang, InfoPages> = {
  az: {
    about: {
      title: "siftə.az haqqında",
      lead: "siftə.az kənd təsərrüfatı elanları üçün sadə bir saytdır. Burada torpaq, texnika, məhsul, heyvan və xidmət elanlarını tapmaq və yerləşdirmək olar.",
      sections: [
        {
          heading: "Bu sayt nədir",
          paragraphs: [
            "Satıcı elanını yerləşdirir, alıcı onu tapır və satıcı ilə birbaşa danışır. Biz alış-verişdə vasitəçi deyilik: pul və mal satıcı ilə alıcı arasında verilir.",
            "Elanlar dörd bölmədədir: Torpaq, Texnika, Bazar və Xidmətlər. Hər bölmənin öz sadə forması var.",
          ],
        },
        {
          heading: "Kimin üçündür",
          paragraphs: ["Kənddə yaşayan və işləyən hər kəs üçün:"],
          list: [
            "torpağını satmaq və ya icarəyə vermək istəyən sahibkar;",
            "traktorunu, kombaynını satan və ya icarəyə verən texnika sahibi;",
            "meyvə, tərəvəz, taxıl, bal və ya heyvan satan fermer;",
            "şum, biçin, baytar və başqa xidmətlər göstərən usta;",
            "bunları almaq və ya icarəyə götürmək istəyən alıcı.",
          ],
        },
        {
          heading: "Necə işləyir",
          paragraphs: [
            "Google hesabınızla daxil olursunuz, ayrıca parol yaratmaq lazım deyil. Saytdan istifadə pulsuzdur.",
            "Elan 4 addımda yerləşdirilir: kateqoriya, şəkillər, məlumat və qiymət, yer. Sayt 1 sotun, 1 kiloqramın və ya 1 saatın qiymətini özü hesablayır ki, alıcı qiymətləri rahat müqayisə etsin.",
            "Alıcı satıcıya saytda mesaj yazır. Satıcının nömrəsi varsa, ona zəng etmək və ya WhatsApp-da yazmaq da olar.",
          ],
        },
        {
          heading: "Moderasiya necə işləyir",
          paragraphs: [
            "Yeni elan dərhal hamıya görünür. Dərcdən sonra o, avtomatik yoxlanılır: qadağan olunmuş sözlər, ağlasığmaz qiymətlər və bir istifadəçinin bir gündə həddindən çox elanı axtarılır. Şübhəli elanlara moderator baxır və qaydaya zidd olanı gizlədir.",
            "İstifadəçilər elandan, şərhdən və ya yazışmadan şikayət edə bilər. Moderator şikayətə baxır və lazım olsa elanı gizlədir və ya hesabı bloklayır. Şikayət edənin adı satıcıya göstərilmir.",
          ],
        },
        {
          heading: "Təsdiqlənmiş satıcılar",
          paragraphs: [
            "Satıcının adının yanında nişan ola bilər. Bu o deməkdir ki, satıcı saytda ən azı 30 gündür və ona qarşı əsaslı şikayət olmayıb, həm də şəxsiyyət vəsiqəsi moderator tərəfindən yoxlanılıb.",
            "Nişan etibar üçün kömək edir, amma zəmanət deyil. Pulu malı görməmiş göndərməyin.",
          ],
        },
      ],
    },
    rules: {
      title: "Elan qaydaları",
      lead: "Bu qaydalar alıcını və satıcını qorumaq üçündür. Elanlar dərhal dərc olunur, qaydalara uyğun olmayanlar sonradan gizlədilir.",
      sections: [
        {
          heading: "Nə yerləşdirmək olar",
          paragraphs: ["Kənd təsərrüfatı ilə bağlı real mal və xidmətlər:"],
          list: [
            "torpaq sahələri, bağlar, otlaqlar — satış və icarə;",
            "kənd təsərrüfatı texnikası və avadanlığı — satış və icarə;",
            "meyvə, tərəvəz, taxıl, bal, süd məhsulları və başqa kənd məhsulları;",
            "ev və təsərrüfat heyvanları;",
            "kənd təsərrüfatı xidmətləri: şum, biçin, daşıma, baytar və s.",
          ],
        },
        {
          heading: "Nə qadağandır",
          paragraphs: [],
          list: [
            "qanunla satışı qadağan olan mallar, o cümlədən silah, narkotik və qadağan olunmuş kimyəvi maddələr;",
            "oğurlanmış və ya sizə məxsus olmayan əmlak;",
            "saxta elanlar, olmayan mal, başqasının şəkilləri;",
            "əvvəlcədən pul tələb edən fırıldaq təklifləri;",
            "təhqiramiz, kobud və ya ayrı-seçkilik yaradan sözlər;",
            "kənd təsərrüfatı ilə əlaqəsi olmayan reklam.",
          ],
        },
        {
          heading: "Düzgün qiymət",
          paragraphs: [
            "Malın real qiymətini yazın. Alıcını cəlb etmək üçün saxta aşağı qiymət yazmaq olmaz.",
            "Qiyməti seçdiyiniz vahidlə yazın: sot, hektar, kiloqram, ton, ədəd, baş, saat və s. Sayt bir vahidin qiymətini özü hesablayır.",
          ],
        },
        {
          heading: "Real şəkillər",
          paragraphs: [
            "Malın özünün şəklini çəkin. İnternetdən götürülmüş şəkillər, başqa elanların şəkilləri və üzərində telefon nömrəsi və ya reklam yazılmış şəkillər qəbul edilmir.",
          ],
        },
        {
          heading: "Bir mal — bir elan",
          paragraphs: [
            "Eyni malı bir neçə dəfə yerləşdirməyin. Mal satılıbsa, elanı “Satıldı” kimi qeyd edin və ya silin.",
          ],
        },
        {
          heading: "Fırıldaqçılığa qarşı",
          paragraphs: [
            "Malı görmədən pul göndərməyin. Kartınızın məlumatlarını, SMS kodlarını heç kimə deməyin. siftə.az heç vaxt sizdən kod və ya parol istəmir.",
            "Şübhəli elan və ya mesaj görsəniz, “Şikayət et” düyməsinə basın.",
          ],
        },
        {
          heading: "Sayt pulsuzdur",
          paragraphs: [
            "Elan yerləşdirmək, elanlara baxmaq və yazışmaq pulsuzdur. Hazırda saytda pullu xidmət yoxdur.",
            "Kimsə siftə.az adından sizdən pul istəsə, göndərməyin və ondan şikayət edin.",
          ],
        },
        {
          heading: "Qaydalar pozulduqda",
          paragraphs: [
            "Moderator qaydalara uyğun olmayan elanı rədd edə və ya gizlədə bilər. Təkrar və ya ağır pozuntularda hesab bloklana bilər.",
          ],
        },
      ],
    },
    privacy: {
      title: "Məxfilik siyasəti",
      lead: "Bu səhifə hansı məlumatları topladığımızı, nə üçün istifadə etdiyimizi və necə saxladığımızı sadə dillə izah edir.",
      sections: [
        {
          heading: "Hansı məlumatları toplayırıq",
          paragraphs: [],
          list: [
            "Google ilə daxil olduqda Google-dan aldığımız məlumatlar: Google hesabınızın daimi nömrəsi (ID) — sizi növbəti dəfə tanımaq üçün, e-poçt ünvanınız — hansı hesabla daxil olduğunuzu sizə göstərmək üçün, adınız — ilk girişdə saytdakı adınız kimi təklif etmək üçün;",
            "iPhone tətbiqində Apple ilə daxil olduqda Apple-dan aldığımız məlumatlar: Apple hesabınızın daimi nömrəsi (ID), e-poçt ünvanınız (və ya Apple-ın gizli ünvanı) və hesabınızı siləndə Apple ilə əlaqəni ləğv etmək üçün açar;",
            "saytda görünən adınız və profil şəkliniz, əgər özünüz əlavə etsəniz;",
            "telefon nömrəniz, əgər hesab nömrə ilə açılıbsa;",
            "elanlarınız: mətn, qiymət, şəkillər və səsli təsvir;",
            "saytda yazdığınız mesajlar və şərhlər;",
            "elan üçün özünüzün xəritədə seçdiyiniz yer (kənd və ya təxmini nöqtə);",
            "satıcı təsdiqi üçün göndərdiyiniz şəxsiyyət vəsiqəsinin şəkilləri və selfi;",
            "bəyəndiyiniz, saxladığınız elanlar və yadda saxladığınız axtarışlar;",
            "göndərdiyiniz şikayətlər: səbəb və yazdığınız qeyd;",
            "elanlara baxış, zəng və paylaşma statistikası: təkrar baxışları saymamaq üçün adınız və ya IP ünvanınız deyil, hesabınızdan və ya IP ünvanı ilə brauzer məlumatından düzəldilmiş kod yazılır; bu qeydlər 90 gündən sonra silinir;",
            "Android tətbiqində bildirişlərə icazə versəniz, telefonun bildiriş kodu (push token): yalnız Google Firebase vasitəsilə bildiriş çatdırmaq üçün istifadə olunur, hesabdan çıxanda və hesab silinəndə silinir.",
          ],
        },
        {
          heading: "Nə üçün istifadə edirik",
          paragraphs: [],
          list: [
            "hesabınızı yaratmaq və sizi tanımaq;",
            "elanlarınızı alıcılara göstərmək;",
            "alıcı ilə satıcı arasında yazışmanı çatdırmaq;",
            "fırıldaqçılığa qarşı mübarizə və şikayətlərə baxmaq;",
            "sizə yeni mesajlar və elanlarınız haqqında bildiriş göndərmək.",
          ],
        },
        {
          heading: "Kim görür",
          paragraphs: [
            "Elanınız, adınız və elanın yeri hamıya görünür. E-poçt ünvanınızı başqa istifadəçilər görmür. Hesabınızda telefon nömrəsi varsa, o, alıcı “Nömrəni göstər” və ya “WhatsApp” düyməsinə basdıqda göstərilir. Mesajlarınızı yalnız yazışmanın tərəfləri görür. Mesajdan şikayət olunsa, moderator yalnız həmin mesajı görür.",
            "Kimsə elanda və ya şərhdə “Tərcümə et” düyməsinə basanda həmin elanın və ya şərhin mətni tərcümə üçün Google Translate xidmətinə göndərilə bilər. Yazışmalardakı mesajlar göndərilmir.",
          ],
        },
        {
          heading: "Telefonun icazələri",
          paragraphs: ["Tətbiq icazəni yalnız siz həmin funksiyanı açanda istəyir. İcazə verməsəniz də, tətbiqin qalan hissəsi işləyir."],
          list: [
            "yer — elan verəndə olduğunuz yeri xəritədə tapmaq üçün; yalnız elan üçün seçdiyiniz nöqtə saxlanılır;",
            "mikrofon — səsli mesaj yazmaq üçün;",
            "kamera — elanın şəkillərini və satıcı təsdiqi üçün şəkilləri çəkmək üçün.",
          ],
        },
        {
          heading: "Harada saxlanılır",
          paragraphs: [
            "Məlumatlar Avropada yerləşən serverlərdə saxlanılır.",
            "Nasazlıq olsa məlumatı bərpa etmək üçün ehtiyat nüsxələr çıxarırıq. Serverdəki nüsxələr 14 gün, ayrıca yerdə saxlanılan nüsxələr 6 aya qədər qalır, sonra silinir. Sildiyiniz məlumat bu müddət bitənə qədər ehtiyat nüsxələrdə qala bilər.",
          ],
        },
        {
          heading: "Şəxsiyyət vəsiqəsinin şəkilləri",
          paragraphs: [
            "Şəxsiyyət vəsiqəsinin şəkillərini yalnız moderator görür. Təsdiq barədə qərar verildikdən sonra 30 gün ərzində bu şəkillər silinir. Ayrıca yerdə saxlanılan ehtiyat nüsxələrdə onlar 6 aya qədər qala bilər.",
          ],
        },
        {
          heading: "Sizin hüquqlarınız",
          paragraphs: [
            "Elanlarınızı istənilən vaxt dəyişə və silə bilərsiniz. Hesabınızı “Ayarlar” səhifəsində “Hesabı sil” düyməsi ilə silə bilərsiniz. Nəyin silindiyi “Hesabın silinməsi” səhifəsində (sifte.az/hesab-silme) yazılıb.",
          ],
        },
      ],
    },
    deletion: {
      title: "Hesabın silinməsi",
      lead: "siftə.az hesabınızı istənilən vaxt özünüz silə bilərsiniz. Hesab dərhal silinir, bunu geri qaytarmaq olmur.",
      sections: [
        {
          heading: "Tətbiqdə",
          paragraphs: ["“Profil” bölməsini, sonra “Ayarlar” səhifəsini açın, “Hesabı sil” düyməsinə basın və təsdiqləyin."],
        },
        {
          heading: "Saytda",
          paragraphs: ["sifte.az saytına həmin hesabla daxil olun, “Ayarlar” səhifəsini açın (sifte.az/ayarlar), “Hesabı sil” düyməsinə basın və təsdiqləyin. Tətbiqi telefondan silmisinizsə, bu yol da kifayətdir.", "Apple ilə daxil olmusunuzsa, hesabı tətbiqdə silin; tətbiqi silmisinizsə, onu yenidən quraşdırın."],
        },
        {
          heading: "Nə silinir",
          paragraphs: [],
          list: [
            "adınız, profil şəkliniz, telefon nömrəniz və e-poçt ünvanınız;",
            "Google və ya Apple hesabınızla əlaqə;",
            "telefonun bildiriş kodu (push token), bildirişləriniz, bəyəndiyiniz və saxladığınız elanlar, yadda saxladığınız axtarışlar.",
          ],
        },
        {
          heading: "Nə qalır",
          paragraphs: [],
          list: [
            "elanlarınız saytdan götürülür və başqalarına görünmür, amma fırıldaq və şikayətləri araşdırmaq üçün arxivdə qalır;",
            "göndərdiyiniz mesajlar qarşı tərəfdə, şərhləriniz elanın altında adınız olmadan qalır;",
            "satıcı təsdiqi üçün göndərdiyiniz şəkillər qərardan və ya hesab silinəndən sonra 30 gün ərzində silinir;",
            "ehtiyat nüsxələrdə məlumat 14 gün, ayrıca yerdə saxlanılan nüsxələrdə 6 aya qədər qala bilər, sonra silinir.",
          ],
        },
      ],
    },
    help: {
      title: "Kömək",
      lead: "Ən çox verilən suallar. Sualın üzərinə basın — cavab açılacaq.",
      items: [
        {
          id: "elan",
          question: "Elanı necə yerləşdirim?",
          answer: [
            "“Elan yerləşdir” düyməsinə basın və Google hesabınızla daxil olun. Elan yerləşdirmək pulsuzdur.",
            "Sonra 4 addım: 1) kateqoriyanı seçin, 2) şəkilləri əlavə edin, 3) məlumatı və qiyməti yazın, 4) yeri xəritədə göstərin. Elan dərhal hamıya görünəcək.",
          ],
        },
        {
          id: "qiymet",
          question: "Bir vahidin qiyməti necə hesablanır?",
          answer: [
            "Siz vahidi özünüz seçirsiniz: sot, hektar, kiloqram, ton, ədəd, baş, saat və s. Sonra ya ümumi qiyməti, ya da bir vahidin qiymətini yazırsınız. Sayt o biri qiyməti özü hesablayır.",
            "Məsələn: 10 sot torpaq 5 000 ₼-dırsa, 1 sot 500 ₼ olur. Hesablama yalnız sizin seçdiyiniz vahidlə aparılır, başqa vahidə çevrilmir.",
          ],
        },
        {
          id: "elaqe",
          question: "Satıcı ilə necə əlaqə saxlayım?",
          answer: [
            "Elanın səhifəsində “Mesaj yaz” düyməsinə basın və satıcı ilə saytda yazışın. Bunun üçün daxil olmalısınız.",
            "Satıcının telefon nömrəsi varsa, səhifədə “Nömrəni göstər” və “WhatsApp” düymələri də olur.",
          ],
        },
        {
          id: "tesdiq",
          question: "Satıcı təsdiqi necə işləyir?",
          answer: [
            "Saytda 30 gün olduqdan sonra, əgər sizə qarşı əsaslı şikayət olmayıbsa, hesabınız avtomatik olaraq ilk təsdiq səviyyəsini alır.",
            "Mavi nişan üçün kabinetdə şəxsiyyət vəsiqənizin şəkillərini göndərin. Moderator yoxlayır və qərarı sizə bildirir. Vəsiqənin şəkilləri qərardan sonra 30 gün ərzində silinir.",
          ],
        },
        {
          id: "sikayet",
          question: "Şübhəli elandan necə şikayət edim?",
          answer: [
            "Elanın səhifəsində “Elandan şikayət et” linkinə basın, səbəbi seçin və göndərin. Şərhdən və yazışmadan da şikayət etmək olar. Adınız satıcıya göstərilmir.",
          ],
        },
        {
          id: "pulsuz",
          question: "Saytdan istifadə pulludur?",
          answer: [
            "Xeyr. Elan yerləşdirmək, elanlara baxmaq və yazışmaq pulsuzdur. Hazırda saytda pullu xidmət yoxdur.",
          ],
        },
        {
          id: "satildi",
          question: "Malım satıldı. Nə edim?",
          answer: [
            "Kabinetdə elanı açın və “Satıldı” kimi qeyd edin və ya silin. Belə olduqda alıcılar malın artıq olmadığını biləcək.",
          ],
        },
      ],
    },
  },
  ru: {
    about: {
      title: "О siftə.az",
      lead: "siftə.az — простой сайт сельскохозяйственных объявлений. Здесь можно найти и подать объявления о земле, технике, урожае, животных и услугах.",
      sections: [
        {
          heading: "Что это за сайт",
          paragraphs: [
            "Продавец размещает объявление, покупатель находит его и договаривается с продавцом напрямую. Мы не посредники в сделке: деньги и товар передаются между продавцом и покупателем.",
            "Объявления разделены на четыре раздела: Земля, Техника, Базар и Услуги. У каждого раздела своя простая форма.",
          ],
        },
        {
          heading: "Для кого",
          paragraphs: ["Для всех, кто живёт и работает на селе:"],
          list: [
            "для владельца, который хочет продать или сдать землю в аренду;",
            "для владельца техники, который продаёт или сдаёт трактор, комбайн;",
            "для фермера, который продаёт фрукты, овощи, зерно, мёд или скот;",
            "для мастера, который оказывает услуги: вспашка, уборка урожая, ветеринар и другие;",
            "для покупателя, который хочет всё это купить или арендовать.",
          ],
        },
        {
          heading: "Как это работает",
          paragraphs: [
            "Вы входите через свой аккаунт Google, отдельный пароль создавать не нужно. Пользоваться сайтом можно бесплатно.",
            "Объявление подаётся за 4 шага: категория, фото, описание и цена, место. Сайт сам считает цену за 1 сотку, 1 килограмм или 1 час, чтобы покупателю было удобно сравнивать.",
            "Покупатель пишет продавцу сообщение на сайте. Если у продавца указан номер, ему можно также позвонить или написать в WhatsApp.",
          ],
        },
        {
          heading: "Как работает модерация",
          paragraphs: [
            "Новое объявление сразу видно всем. После публикации оно проверяется автоматически: запрещённые слова, нереальные цены и слишком много объявлений от одного пользователя за день. Подозрительные объявления смотрит модератор и скрывает те, что нарушают правила.",
            "Пользователи могут пожаловаться на объявление, комментарий или переписку. Модератор рассматривает жалобу и при необходимости скрывает объявление или блокирует аккаунт. Имя того, кто пожаловался, продавцу не показывается.",
          ],
        },
        {
          heading: "Проверенные продавцы",
          paragraphs: [
            "Рядом с именем продавца может стоять значок. Это значит, что продавец на сайте не меньше 30 дней и на него не было обоснованных жалоб, и модератор проверил его удостоверение личности.",
            "Значок помогает доверию, но не является гарантией. Не отправляйте деньги, не увидев товар.",
          ],
        },
      ],
    },
    rules: {
      title: "Правила объявлений",
      lead: "Эти правила защищают покупателя и продавца. Объявления публикуются сразу, а те, что не соответствуют правилам, потом скрываются.",
      sections: [
        {
          heading: "Что можно размещать",
          paragraphs: ["Реальные товары и услуги, связанные с сельским хозяйством:"],
          list: [
            "земельные участки, сады, пастбища — продажа и аренда;",
            "сельскохозяйственная техника и оборудование — продажа и аренда;",
            "фрукты, овощи, зерно, мёд, молочные и другие сельские продукты;",
            "домашние и сельскохозяйственные животные;",
            "сельскохозяйственные услуги: вспашка, уборка урожая, перевозка, ветеринар и т. д.",
          ],
        },
        {
          heading: "Что запрещено",
          paragraphs: [],
          list: [
            "товары, продажа которых запрещена законом, в том числе оружие, наркотики и запрещённые химикаты;",
            "краденое или не принадлежащее вам имущество;",
            "ложные объявления, несуществующий товар, чужие фотографии;",
            "мошеннические предложения с требованием предоплаты;",
            "оскорбительные, грубые или дискриминирующие слова;",
            "реклама, не связанная с сельским хозяйством.",
          ],
        },
        {
          heading: "Честная цена",
          paragraphs: [
            "Указывайте реальную цену товара. Нельзя ставить ложно низкую цену, чтобы привлечь покупателя.",
            "Указывайте цену в выбранной вами единице: сотка, гектар, килограмм, тонна, штука, голова, час и т. д. Сайт сам посчитает цену за единицу.",
          ],
        },
        {
          heading: "Настоящие фотографии",
          paragraphs: [
            "Фотографируйте сам товар. Фото из интернета, из чужих объявлений, а также фото с номером телефона или рекламой не принимаются.",
          ],
        },
        {
          heading: "Один товар — одно объявление",
          paragraphs: [
            "Не размещайте один и тот же товар несколько раз. Если товар продан, отметьте объявление как «Продано» или удалите его.",
          ],
        },
        {
          heading: "Против мошенничества",
          paragraphs: [
            "Не отправляйте деньги, не увидев товар. Никому не сообщайте данные карты и SMS-коды. siftə.az никогда не просит у вас код или пароль.",
            "Если вы видите подозрительное объявление или сообщение, нажмите «Пожаловаться».",
          ],
        },
        {
          heading: "Сайт бесплатный",
          paragraphs: [
            "Подавать и смотреть объявления, а также переписываться можно бесплатно. Сейчас на сайте нет платных услуг.",
            "Если кто-то просит у вас деньги от имени siftə.az, не отправляйте их и пожалуйтесь на него.",
          ],
        },
        {
          heading: "При нарушении правил",
          paragraphs: [
            "Модератор может отклонить или скрыть объявление, нарушающее правила. При повторных или грубых нарушениях аккаунт может быть заблокирован.",
          ],
        },
      ],
    },
    privacy: {
      title: "Политика конфиденциальности",
      lead: "На этой странице простыми словами объяснено, какие данные мы собираем, зачем мы их используем и как храним.",
      sections: [
        {
          heading: "Какие данные мы собираем",
          paragraphs: [],
          list: [
            "данные, которые мы получаем от Google при входе: постоянный номер (ID) вашего аккаунта Google — чтобы узнать вас в следующий раз, адрес эл. почты — чтобы показать вам, через какой аккаунт вы вошли, имя — чтобы при первом входе предложить его как имя на сайте;",
            "данные, которые мы получаем от Apple при входе в приложении для iPhone: постоянный номер (ID) вашего аккаунта Apple, адрес эл. почты (или скрытый адрес Apple) и ключ, чтобы отменить связь с Apple при удалении аккаунта;",
            "ваше имя на сайте и фото профиля, если вы сами их добавите;",
            "ваш номер телефона, если аккаунт создан по номеру;",
            "ваши объявления: текст, цена, фотографии и голосовое описание;",
            "сообщения и комментарии, которые вы пишете на сайте;",
            "место, которое вы сами выбрали на карте для объявления (село или примерная точка);",
            "фотографии удостоверения личности и селфи, которые вы отправили для проверки продавца;",
            "объявления, которые вам понравились или которые вы сохранили, и сохранённые поиски;",
            "жалобы, которые вы отправили: причина и ваша заметка;",
            "статистика просмотров, звонков и пересылок объявлений: чтобы не считать повторные просмотры, мы записываем не имя и не IP-адрес, а код, созданный из аккаунта или из IP-адреса и данных браузера; эти записи удаляются через 90 дней;",
            "если вы разрешили уведомления в приложении для Android — код уведомлений телефона (push-токен): он нужен только для доставки уведомлений через Google Firebase и удаляется при выходе из аккаунта и при удалении аккаунта.",
          ],
        },
        {
          heading: "Зачем мы их используем",
          paragraphs: [],
          list: [
            "чтобы создать ваш аккаунт и узнавать вас;",
            "чтобы показывать ваши объявления покупателям;",
            "чтобы доставлять переписку между покупателем и продавцом;",
            "чтобы бороться с мошенничеством и рассматривать жалобы;",
            "чтобы присылать вам уведомления о новых сообщениях и ваших объявлениях.",
          ],
        },
        {
          heading: "Кто это видит",
          paragraphs: [
            "Ваше объявление, имя и место объявления видны всем. Адрес вашей эл. почты другие пользователи не видят. Если в аккаунте есть номер телефона, он показывается, когда покупатель нажимает «Показать номер» или «WhatsApp». Ваши сообщения видят только участники переписки. Если на сообщение пожаловались, модератор видит только это сообщение.",
            "Когда кто-то нажимает «Перевести» в объявлении или комментарии, текст этого объявления или комментария может быть отправлен для перевода в Google Translate. Сообщения из переписки туда не отправляются.",
          ],
        },
        {
          heading: "Разрешения телефона",
          paragraphs: ["Приложение просит разрешение только тогда, когда вы открываете нужную функцию. Без разрешения остальная часть приложения работает."],
          list: [
            "местоположение — чтобы найти вас на карте при подаче объявления; сохраняется только точка, которую вы выбрали для объявления;",
            "микрофон — чтобы записать голосовое сообщение;",
            "камера — чтобы сделать фото для объявления и для проверки продавца.",
          ],
        },
        {
          heading: "Где хранятся данные",
          paragraphs: [
            "Данные хранятся на серверах, расположенных в Европе.",
            "Чтобы восстановить данные после сбоя, мы делаем резервные копии. Копии на сервере хранятся 14 дней, копии в отдельном месте — до 6 месяцев, затем удаляются. Удалённые вами данные могут оставаться в резервных копиях до конца этого срока.",
          ],
        },
        {
          heading: "Фотографии удостоверения личности",
          paragraphs: [
            "Фотографии удостоверения видит только модератор. Они удаляются в течение 30 дней после решения по проверке. В резервных копиях, которые хранятся в отдельном месте, они могут оставаться до 6 месяцев.",
          ],
        },
        {
          heading: "Ваши права",
          paragraphs: [
            "Вы можете в любое время изменить или удалить свои объявления. Аккаунт можно удалить на странице «Настройки» кнопкой «Удалить аккаунт». Что именно удаляется, написано на странице «Удаление аккаунта» (sifte.az/hesab-silme).",
          ],
        },
      ],
    },
    deletion: {
      title: "Удаление аккаунта",
      lead: "Вы можете сами удалить аккаунт siftə.az в любое время. Он удаляется сразу, отменить это нельзя.",
      sections: [
        {
          heading: "В приложении",
          paragraphs: ["Откройте раздел «Профиль», затем «Настройки», нажмите «Удалить аккаунт» и подтвердите."],
        },
        {
          heading: "На сайте",
          paragraphs: ["Войдите на sifte.az с тем же аккаунтом, откройте «Настройки» (sifte.az/ayarlar), нажмите «Удалить аккаунт» и подтвердите. Этого достаточно, даже если приложение уже удалено с телефона.", "Если вы входили через Apple, удалите аккаунт в приложении; если оно удалено, установите его снова."],
        },
        {
          heading: "Что удаляется",
          paragraphs: [],
          list: [
            "ваше имя, фото профиля, номер телефона и адрес эл. почты;",
            "связь с аккаунтом Google или Apple;",
            "код уведомлений телефона (push-токен), ваши уведомления, понравившиеся и сохранённые объявления, сохранённые поиски.",
          ],
        },
        {
          heading: "Что остаётся",
          paragraphs: [],
          list: [
            "объявления снимаются с сайта и не видны другим, но остаются в архиве для разбора мошенничества и жалоб;",
            "отправленные сообщения остаются у собеседника, а комментарии под объявлением — без вашего имени;",
            "фото для проверки продавца удаляются в течение 30 дней после решения или удаления аккаунта;",
            "в резервных копиях данные могут оставаться 14 дней, а в копиях, которые хранятся в отдельном месте, — до 6 месяцев, затем удаляются.",
          ],
        },
      ],
    },
    help: {
      title: "Помощь",
      lead: "Самые частые вопросы. Нажмите на вопрос — откроется ответ.",
      items: [
        {
          id: "elan",
          question: "Как подать объявление?",
          answer: [
            "Нажмите «Подать объявление» и войдите через аккаунт Google. Подать объявление можно бесплатно.",
            "Дальше 4 шага: 1) выберите категорию, 2) добавьте фото, 3) напишите описание и цену, 4) укажите место на карте. Объявление сразу станет видно всем.",
          ],
        },
        {
          id: "qiymet",
          question: "Как считается цена за единицу?",
          answer: [
            "Вы сами выбираете единицу: сотка, гектар, килограмм, тонна, штука, голова, час и т. д. Затем пишете либо общую цену, либо цену за единицу. Вторую цену сайт посчитает сам.",
            "Например: если 10 соток земли стоят 5 000 ₼, то 1 сотка — 500 ₼. Расчёт ведётся только в выбранной вами единице и в другие единицы не переводится.",
          ],
        },
        {
          id: "elaqe",
          question: "Как связаться с продавцом?",
          answer: [
            "На странице объявления нажмите «Написать» и переписывайтесь с продавцом на сайте. Для этого нужно войти.",
            "Если у продавца указан номер телефона, на странице есть и кнопки «Показать номер» и «WhatsApp».",
          ],
        },
        {
          id: "tesdiq",
          question: "Как работает проверка продавца?",
          answer: [
            "Через 30 дней на сайте, если на вас не было обоснованных жалоб, аккаунт автоматически получает первый уровень проверки.",
            "Для синего значка отправьте фото удостоверения личности из кабинета. Модератор проверит и сообщит вам решение. Фото удостоверения удаляются в течение 30 дней после решения.",
          ],
        },
        {
          id: "sikayet",
          question: "Как пожаловаться на подозрительное объявление?",
          answer: [
            "На странице объявления нажмите «Пожаловаться на объявление», выберите причину и отправьте. Пожаловаться можно также на комментарий и переписку. Продавец не увидит ваше имя.",
          ],
        },
        {
          id: "pulsuz",
          question: "Сайт платный?",
          answer: [
            "Нет. Подавать и смотреть объявления, а также переписываться можно бесплатно. Сейчас на сайте нет платных услуг.",
          ],
        },
        {
          id: "satildi",
          question: "Мой товар продан. Что делать?",
          answer: [
            "Откройте объявление в кабинете и отметьте его как «Продано» или удалите. Тогда покупатели увидят, что товара уже нет.",
          ],
        },
      ],
    },
  },
};
