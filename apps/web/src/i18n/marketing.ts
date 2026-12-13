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

    heroTitle: "Kənd təsərrüfatı elanları, bir yerdə",
    heroText: "Torpaq, texnika, məhsul, heyvan və xidmət. Elanı 4 addımda yerləşdirin, alıcı sizə birbaşa zəng etsin.",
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
    step1Title: "Nömrə ilə daxil olun",
    step1Text: "Kodu SMS və ya WhatsApp ilə alırsınız. Parol yoxdur.",
    step2Title: "Şəkil çəkin, qiymət yazın",
    step2Text: "4 sadə addım. Tətbiq 1 sotun və ya 1 kiloqramın qiymətini özü hesablayır.",
    step3Title: "Alıcı birbaşa zəng edir",
    step3Text: "Zəng, WhatsApp və ya tətbiqdə mesaj. Vasitəçi yoxdur.",
    combineAlt: "Buğda biçini",

    trustTitle: "Etibarlı alış-veriş",
    trust1Title: "Hər elan yoxlanılır",
    trust1Text: "Moderator elanı dərcdən əvvəl yoxlayır. Şübhəli elanlar gizlədilir.",
    trust2Title: "Təsdiqlənmiş satıcılar",
    trust2Text: "Mavi nişan: nömrə, 30 günlük təmiz tarixçə və şəxsiyyət vəsiqəsi yoxlanılıb.",
    trust3Title: "Şikayət bir toxunuşla",
    trust3Text: "Elandan, şərhdən və ya yazışmadan şikayət edin. Adınız satıcıya göstərilmir.",

    ctaTitle: "Satacağınız bir şey var?",
    ctaText: "Elan yerləşdirmək pulsuzdur. Daha çox alıcı görsün deyə istəsəniz, VIP edə bilərsiniz.",

    footerLinksLabel: "Sayt haqqında",
    footerListings: "Elanlar",
    footerRules: "Qaydalar",
    footerPrivacy: "Məxfilik",
    languageLabel: "Dil",
    switchLanguage: "Русский",
    switchLanguageHint: "Saytı rus dilində göstər",
    photosLabel: "Şəkillər",
    creditOrchard: "Şaftalı bağı",
    creditTractor: "Traktor",
    creditGreenhouse: "İstixana",
    creditField: "Əkin sahəsi",
    creditCarrots: "Kök",
    creditSheep: "Qoyunlar",
    publicDomain: "ictimai mülkiyyət",

    infoNavLabel: "Məlumat səhifələri",
    stillQuestions: "Sualınız qaldı?",
    stillQuestionsText: "Tətbiqdə kabinetinizdən dəstək xidmətinə yazın. Elanlara baxmaq üçün qeydiyyat lazım deyil.",

    nfTitle: "Bu səhifə tapılmadı",
    nfText: "Ola bilər ki, elan silinib, satılıb və ya ünvan səhv yazılıb.",
    nfListings: "Elanlara bax",
    nfHome: "Ana səhifə",

    ogAlt: "kəndli.az — kənd təsərrüfatı elanları",
  },
  ru: {
    navLabel: "Главное меню",
    navWhat: "Что можно продать",
    navHow: "Как это работает",
    navAbout: "О нас",
    navHelp: "Помощь",
    browse: "Смотреть объявления",

    heroTitle: "Сельскохозяйственные объявления в одном месте",
    heroText: "Земля, техника, урожай, скот и услуги. Подайте объявление за 4 шага — покупатель позвонит вам напрямую.",
    appSoon: "Приложение для Android и iOS скоро",

    catTitle: "Что можно продать",
    catText: "Четыре раздела, у каждого своя простая форма.",
    catLandTitle: "Земельные участки",
    catLandText: "Пашня, сад, пастбище — продажа и аренда. Цена за сот или за гектар.",
    catMachineryTitle: "Техника",
    catMachineryText: "Трактор, комбайн, плуг. Продажа или аренда по часам и по дням.",
    catMarketTitle: "Базар",
    catMarketText: "Фрукты, овощи, зерно, мёд и животные. За килограмм, тонну, штуку или голову.",
    catServiceTitle: "Услуги",
    catServiceText: "Вспашка, уборка урожая, установка теплиц, ветеринар. Мастера из вашего района.",

    stepsTitle: "Объявление готово за 3 минуты",
    step1Title: "Войдите по номеру телефона",
    step1Text: "Код придёт по SMS или в WhatsApp. Пароль не нужен.",
    step2Title: "Сфотографируйте и укажите цену",
    step2Text: "4 простых шага. Приложение само посчитает цену за 1 сот или за 1 килограмм.",
    step3Title: "Покупатель звонит напрямую",
    step3Text: "Звонок, WhatsApp или сообщение в приложении. Без посредников.",
    combineAlt: "Уборка пшеницы",

    trustTitle: "Надёжные сделки",
    trust1Title: "Каждое объявление проверяется",
    trust1Text: "Модератор проверяет объявление до публикации. Подозрительные объявления скрываются.",
    trust2Title: "Проверенные продавцы",
    trust2Text: "Синий значок: проверены номер, 30 дней без нарушений и удостоверение личности.",
    trust3Title: "Жалоба в одно касание",
    trust3Text: "Пожалуйтесь на объявление, комментарий или переписку. Продавец не увидит ваше имя.",

    ctaTitle: "Есть что продать?",
    ctaText: "Подать объявление бесплатно. Если хотите, чтобы его увидело больше покупателей, сделайте его VIP.",

    footerLinksLabel: "О сайте",
    footerListings: "Объявления",
    footerRules: "Правила",
    footerPrivacy: "Конфиденциальность",
    languageLabel: "Язык",
    switchLanguage: "Azərbaycanca",
    switchLanguageHint: "Показать сайт на азербайджанском",
    photosLabel: "Фото",
    creditOrchard: "Персиковый сад",
    creditTractor: "Трактор",
    creditGreenhouse: "Теплица",
    creditField: "Пашня",
    creditCarrots: "Морковь",
    creditSheep: "Овцы",
    publicDomain: "общественное достояние",

    infoNavLabel: "Информационные страницы",
    stillQuestions: "Остались вопросы?",
    stillQuestionsText: "Напишите в службу поддержки из своего кабинета в приложении. Чтобы смотреть объявления, регистрация не нужна.",

    nfTitle: "Страница не найдена",
    nfText: "Возможно, объявление удалено, продано или адрес набран с ошибкой.",
    nfListings: "Смотреть объявления",
    nfHome: "Главная",

    ogAlt: "kəndli.az — сельскохозяйственные объявления",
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
  help: FaqPage;
}

export const infoPages: Record<Lang, InfoPages> = {
  az: {
    about: {
      title: "kəndli.az haqqında",
      lead: "kəndli.az kənd təsərrüfatı elanları üçün sadə bir saytdır. Burada torpaq, texnika, məhsul, heyvan və xidmət elanlarını tapmaq və yerləşdirmək olar.",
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
            "Telefon nömrənizlə daxil olursunuz. Kodu SMS və ya WhatsApp ilə alırsınız, parol lazım deyil.",
            "Elan 4 addımda yerləşdirilir: kateqoriya, şəkillər, məlumat və qiymət, yer. Sayt 1 sotun, 1 kiloqramın və ya 1 saatın qiymətini özü hesablayır ki, alıcı qiymətləri rahat müqayisə etsin.",
            "Alıcı satıcıya zəng edir, WhatsApp-da yazır və ya saytda mesaj göndərir.",
          ],
        },
        {
          heading: "Moderasiya necə işləyir",
          paragraphs: [
            "Hər yeni elan əvvəlcə avtomatik yoxlanılır: qadağan olunmuş sözlər, ağlasığmaz qiymətlər və eyni elanın təkrarı axtarılır. Sonra moderator elana baxır. Elan yalnız təsdiqdən sonra hamıya görünür.",
            "İstifadəçilər elandan, şərhdən və ya yazışmadan şikayət edə bilər. Moderator şikayətə baxır və lazım olsa elanı gizlədir və ya hesabı bloklayır. Şikayət edənin adı satıcıya göstərilmir.",
          ],
        },
        {
          heading: "Təsdiqlənmiş satıcılar",
          paragraphs: [
            "Satıcının adının yanında nişan ola bilər. Bu o deməkdir ki, satıcı saytda ən azı 30 gündür və ona qarşı əsaslı şikayət olmayıb, və ya şəxsiyyət vəsiqəsi moderator tərəfindən yoxlanılıb.",
            "Nişan etibar üçün kömək edir, amma zəmanət deyil. Pulu malı görməmiş göndərməyin.",
          ],
        },
      ],
    },
    rules: {
      title: "Elan qaydaları",
      lead: "Bu qaydalar alıcını və satıcını qorumaq üçündür. Qaydalara uyğun olmayan elanlar dərc edilmir və ya gizlədilir.",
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
            "Malı görmədən pul göndərməyin. Kartınızın məlumatlarını, SMS kodlarını heç kimə deməyin. kəndli.az heç vaxt sizdən telefonla kod istəmir.",
            "Şübhəli elan və ya mesaj görsəniz, “Şikayət et” düyməsinə basın.",
          ],
        },
        {
          heading: "VIP və irəli çəkmə",
          paragraphs: [
            "Elan yerləşdirmək pulsuzdur. İstəsəniz, elanınızı pullu xidmətlə daha çox alıcıya göstərə bilərsiniz: “İrəli çək” elanı siyahının yuxarısına qaldırır, VIP isə elanı müəyyən müddət ayrıca seçilmiş yerdə göstərir.",
            "Qiymət və müddət ödənişdən əvvəl açıq göstərilir. Pullu xidmət satışa zəmanət vermir. Qaydalara zidd olan elan VIP olsa belə gizlədilə bilər.",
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
            "telefon nömrəniz — daxil olmaq və alıcıların sizinlə əlaqə saxlaması üçün;",
            "adınız və profil şəkliniz, əgər özünüz əlavə etsəniz;",
            "elanlarınız: mətn, qiymət, şəkillər və səsli təsvir;",
            "saytda yazdığınız mesajlar və şərhlər;",
            "elan üçün özünüzün xəritədə seçdiyiniz yer (kənd və ya təxmini nöqtə);",
            "satıcı təsdiqi üçün göndərdiyiniz şəxsiyyət vəsiqəsinin şəkilləri.",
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
            "Elanınız, adınız və elanın yeri hamıya görünür. Telefon nömrəniz alıcı “Nömrəni göstər” düyməsinə basdıqda göstərilir. Mesajlarınızı yalnız yazışmanın tərəfləri və şikayət olduqda moderator görür.",
          ],
        },
        {
          heading: "Harada saxlanılır",
          paragraphs: [
            "Məlumatlar Avropada yerləşən serverlərdə saxlanılır.",
          ],
        },
        {
          heading: "Şəxsiyyət vəsiqəsinin şəkilləri",
          paragraphs: [
            "Şəxsiyyət vəsiqəsinin şəkillərini yalnız moderator görür. Təsdiq barədə qərar verildikdən sonra 30 gün ərzində bu şəkillər silinir.",
          ],
        },
        {
          heading: "Sizin hüquqlarınız",
          paragraphs: [
            "Elanlarınızı istənilən vaxt dəyişə və silə bilərsiniz. Hesabınızı və ya məlumatlarınızı silmək istəsəniz, tətbiqdə dəstək xidmətinə yazın.",
          ],
        },
        {
          heading: "Əlaqə",
          paragraphs: [
            "Məxfiliklə bağlı sualları tətbiqdə kabinetinizdən dəstək xidmətinə yazın.",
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
            "“Elan yerləşdir” düyməsinə basın və telefon nömrənizlə daxil olun. Kodu SMS və ya WhatsApp ilə alacaqsınız.",
            "Sonra 4 addım: 1) kateqoriyanı seçin, 2) şəkilləri əlavə edin, 3) məlumatı və qiyməti yazın, 4) yeri xəritədə göstərin. Elan moderator yoxladıqdan sonra hamıya görünəcək.",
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
            "Elanın səhifəsində üç yol var: “Nömrəni göstər” — zəng etmək üçün, “WhatsApp” — WhatsApp-da yazmaq üçün və “Mesaj yaz” — saytda yazışmaq üçün. Mesaj yazmaq üçün daxil olmalısınız.",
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
          id: "vip",
          question: "VIP və “İrəli çək” nədir?",
          answer: [
            "Elan yerləşdirmək pulsuzdur. “İrəli çək” elanınızı siyahının yuxarısına qaldırır. VIP elanı 7 və ya 30 gün ayrıca seçilmiş yerdə göstərir.",
            "Bunları kabinetdə “Elanlarım” bölməsindən edə bilərsiniz. Qiymət ödənişdən əvvəl göstərilir.",
          ],
        },
        {
          id: "satildi",
          question: "Malım satıldı. Nə edim?",
          answer: [
            "Kabinetdə elanı açın və “Satıldı” kimi qeyd edin və ya silin. Belə olduqda sizə artıq zəng etməyəcəklər.",
          ],
        },
      ],
    },
  },
  ru: {
    about: {
      title: "О kəndli.az",
      lead: "kəndli.az — простой сайт сельскохозяйственных объявлений. Здесь можно найти и подать объявления о земле, технике, урожае, животных и услугах.",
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
            "Вы входите по номеру телефона. Код приходит по SMS или в WhatsApp, пароль не нужен.",
            "Объявление подаётся за 4 шага: категория, фото, описание и цена, место. Сайт сам считает цену за 1 сот, 1 килограмм или 1 час, чтобы покупателю было удобно сравнивать.",
            "Покупатель звонит продавцу, пишет в WhatsApp или отправляет сообщение на сайте.",
          ],
        },
        {
          heading: "Как работает модерация",
          paragraphs: [
            "Каждое новое объявление сначала проверяется автоматически: запрещённые слова, нереальные цены и повторы одного и того же объявления. Затем объявление просматривает модератор. Всем оно становится видно только после одобрения.",
            "Пользователи могут пожаловаться на объявление, комментарий или переписку. Модератор рассматривает жалобу и при необходимости скрывает объявление или блокирует аккаунт. Имя того, кто пожаловался, продавцу не показывается.",
          ],
        },
        {
          heading: "Проверенные продавцы",
          paragraphs: [
            "Рядом с именем продавца может стоять значок. Это значит, что продавец на сайте не меньше 30 дней и на него не было обоснованных жалоб, или модератор проверил его удостоверение личности.",
            "Значок помогает доверию, но не является гарантией. Не отправляйте деньги, не увидев товар.",
          ],
        },
      ],
    },
    rules: {
      title: "Правила объявлений",
      lead: "Эти правила защищают покупателя и продавца. Объявления, которые им не соответствуют, не публикуются или скрываются.",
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
            "Указывайте цену в выбранной вами единице: сот, гектар, килограмм, тонна, штука, голова, час и т. д. Сайт сам посчитает цену за единицу.",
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
            "Не отправляйте деньги, не увидев товар. Никому не сообщайте данные карты и SMS-коды. kəndli.az никогда не просит код по телефону.",
            "Если вы видите подозрительное объявление или сообщение, нажмите «Пожаловаться».",
          ],
        },
        {
          heading: "VIP и поднятие",
          paragraphs: [
            "Подать объявление бесплатно. При желании объявление можно показать большему числу покупателей с помощью платной услуги: «Поднять» переносит объявление в начало списка, а VIP показывает его на отдельном выделенном месте в течение определённого срока.",
            "Цена и срок ясно показываются до оплаты. Платная услуга не гарантирует продажу. Объявление, нарушающее правила, может быть скрыто, даже если оно VIP.",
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
            "ваш номер телефона — для входа и чтобы покупатели могли с вами связаться;",
            "ваше имя и фото профиля, если вы сами их добавите;",
            "ваши объявления: текст, цена, фотографии и голосовое описание;",
            "сообщения и комментарии, которые вы пишете на сайте;",
            "место, которое вы сами выбрали на карте для объявления (село или примерная точка);",
            "фотографии удостоверения личности, которые вы отправили для проверки продавца.",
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
            "Ваше объявление, имя и место объявления видны всем. Номер телефона показывается, когда покупатель нажимает «Показать номер». Ваши сообщения видят только участники переписки, а при жалобе — модератор.",
          ],
        },
        {
          heading: "Где хранятся данные",
          paragraphs: [
            "Данные хранятся на серверах, расположенных в Европе.",
          ],
        },
        {
          heading: "Фотографии удостоверения личности",
          paragraphs: [
            "Фотографии удостоверения видит только модератор. Они удаляются в течение 30 дней после решения по проверке.",
          ],
        },
        {
          heading: "Ваши права",
          paragraphs: [
            "Вы можете в любое время изменить или удалить свои объявления. Если хотите удалить аккаунт или свои данные, напишите в службу поддержки в приложении.",
          ],
        },
        {
          heading: "Связь",
          paragraphs: [
            "Вопросы о конфиденциальности задавайте службе поддержки из своего кабинета в приложении.",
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
            "Нажмите «Подать объявление» и войдите по номеру телефона. Код придёт по SMS или в WhatsApp.",
            "Дальше 4 шага: 1) выберите категорию, 2) добавьте фото, 3) напишите описание и цену, 4) укажите место на карте. Объявление станет видно всем после проверки модератором.",
          ],
        },
        {
          id: "qiymet",
          question: "Как считается цена за единицу?",
          answer: [
            "Вы сами выбираете единицу: сот, гектар, килограмм, тонна, штука, голова, час и т. д. Затем пишете либо общую цену, либо цену за единицу. Вторую цену сайт посчитает сам.",
            "Например: если 10 сотов земли стоят 5 000 ₼, то 1 сот — 500 ₼. Расчёт ведётся только в выбранной вами единице и в другие единицы не переводится.",
          ],
        },
        {
          id: "elaqe",
          question: "Как связаться с продавцом?",
          answer: [
            "На странице объявления есть три способа: «Показать номер» — чтобы позвонить, «WhatsApp» — чтобы написать в WhatsApp, и «Написать» — чтобы переписываться на сайте. Для сообщений нужно войти.",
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
          id: "vip",
          question: "Что такое VIP и «Поднять»?",
          answer: [
            "Подать объявление бесплатно. «Поднять» переносит ваше объявление в начало списка. VIP показывает объявление на отдельном выделенном месте 7 или 30 дней.",
            "Это можно сделать в кабинете, в разделе «Мои объявления». Цена показывается до оплаты.",
          ],
        },
        {
          id: "satildi",
          question: "Мой товар продан. Что делать?",
          answer: [
            "Откройте объявление в кабинете и отметьте его как «Продано» или удалите. Тогда вам перестанут звонить.",
          ],
        },
      ],
    },
  },
};
