import type { FullCvData, CvListItem } from "@/lib/cv/getFullCvData";

const ACADEMIC_TITLE_EN: Record<string, string> = {
  أستاذ: "Professor",
  "أستاذ مساعد": "Assistant Professor",
  مدرس: "Lecturer",
  "مدرس مساعد": "Assistant Lecturer",
};

/** ترجمة مضبوطة للكليات والتشكيلات */
const ENTITY_EN: Record<string, string> = {
  "كلية الاداب": "College of Arts",
  "كلية الادارة والاقتصاد": "College of Administration and Economics",
  "كلية الادارة والاقتصاد - القرنة": "College of Administration and Economics – Qurna",
  "كلية التربية البدنية وعلوم الرياضة": "College of Physical Education and Sport Sciences",
  "كلية التربية - القرنة": "College of Education – Qurna",
  "كلية التربية للبنات": "College of Education for Women",
  "كلية التربية للعلوم الانسانية": "College of Education for Human Sciences",
  "كلية التربية للعلوم الصرفة": "College of Education for Pure Sciences",
  "كلية التمريض": "College of Nursing",
  "كلية الزراعة": "College of Agriculture",
  "كلية الصيدلة": "College of Pharmacy",
  "كلية الطب": "College of Medicine",
  "كلية الطب البيطري": "College of Veterinary Medicine",
  "كلية العلوم": "College of Science",
  "كلية الفنون الجميلة": "College of Fine Arts",
  "كلية القانون و السياسة": "College of Law and Political Science",
  "كلية الهندسة": "College of Engineering",
  "كلية علوم الحاسوب وتكنولوجيا المعلومات": "College of Computer Science and Information Technology",
  "كلية طب الاسنان": "College of Dentistry",
  "كلية طب الزهراء": "Al-Zahraa College of Medicine",
  "كلية علوم البحار": "College of Marine Sciences",
  "المكتبة المركزية": "Central Library",
  "مركز دراسات البصرة والخليج العربي": "Basrah and Arabian Gulf Studies Center",
  "مركز علوم البحار": "Marine Science Center",
  "مركز ابحاث البوليمر": "Polymer Research Center",
  "مركز ابحاث النخيل": "Date Palm Research Center",
  "قسم النشاطات الطلابية": "Student Activities Department",
  "مركز الارشاد التربوي والصحة النفسية": "Educational Counseling and Mental Health Center",
  "مركز التطوير والتعليم المستمر": "Continuing Education and Development Center",
  "مركز تكنولوجيا المعلومات والاتصالات": "Information and Communications Technology Center",
};

const DEPARTMENT_EN: Record<string, string> = {
  "اللغة العربية": "Arabic Language",
  "اللغة الإنجليزية": "English Language",
  التاريخ: "History",
  الجغرافية: "Geography",
  الفلسفة: "Philosophy",
  الترجمة: "Translation",
  "المعلومات وتقنيات المعرفة": "Information and Knowledge Technologies",
  "إدارة الأعمال": "Business Administration",
  المحاسبة: "Accounting",
  الاقتصاد: "Economics",
  الإحصاء: "Statistics",
  "المالية والمصرفية": "Finance and Banking",
  "نظم المعلومات الادارية": "Management Information Systems",
  "إدارة المشاريع": "Project Management",
  "التمويل والاستثمار": "Finance and Investment",
  "الفرع التطبيقي": "Applied Branch",
  "الفرع النظري": "Theoretical Branch",
  الكيمياء: "Chemistry",
  "علوم الحياة": "Biology",
  "العلوم التربوية والنفسية": "Educational and Psychological Sciences",
  "علوم القرآن والتربية الاسلامية": "Qur'anic Sciences and Islamic Education",
  "الارشاد النفسي والتوجيه التربوي": "Psychological Counseling and Educational Guidance",
  الرياضيات: "Mathematics",
  الفيزياء: "Physics",
  الحاسبات: "Computer Science",
  "فرع اساسيات التمريض": "Fundamentals of Nursing Branch",
  "فرع العلوم الطبية الاساسية": "Basic Medical Sciences Branch",
  "فرع تمريض صحة المجتمع": "Community Health Nursing Branch",
  "علوم الاغذية": "Food Sciences",
  "الاسماك والثروة البحرية": "Fisheries and Marine Resources",
  "البستنة وهندسة الحدائق": "Horticulture and Landscape Engineering",
  "وقاية النبات": "Plant Protection",
  "علوم التربة والموارد المائية": "Soil Sciences and Water Resources",
  "الانتاج الحيواني": "Animal Production",
  "المكائن والآلات الزراعية": "Agricultural Machinery",
  "المحاصيل الحقلية": "Field Crops",
  "وحدة الاستزراع المائي": "Aquaculture Unit",
  "وحدة النباتات الطبية والعطرية": "Medicinal and Aromatic Plants Unit",
  "فرع الصيدلانيات": "Pharmaceutics Branch",
  "فرع الكيمياء الصيدلانية": "Pharmaceutical Chemistry Branch",
  "فرع العلوم المختبرية السريرية": "Clinical Laboratory Sciences Branch",
  "فرع الادوية والسموم": "Pharmacology and Toxicology Branch",
  "فرع العقاقير والنباتات الطبية العلوم الساندة": "Pharmacognosy and Medicinal Plants Branch",
  "فرع الصيدلة السريرية": "Clinical Pharmacy Branch",
  "فرع الطب الباطني": "Internal Medicine Branch",
  "فرع الجراحة": "Surgery Branch",
  "فرع الاحياء المجهرية": "Microbiology Branch",
  "فرع الادوية": "Pharmacology Branch",
  "فرع الامراض والطب العدلي": "Pathology and Forensic Medicine Branch",
  "فرع التشريح البشري": "Human Anatomy Branch",
  "فرع الكيمياء الحياتية": "Biochemistry Branch",
  "فرع علم وظائف الاعضاء": "Physiology Branch",
  "فرع النسائية والتوليد": "Obstetrics and Gynecology Branch",
  "فرع طب المجتمع": "Community Medicine Branch",
  "فرع طب الاطفال": "Pediatrics Branch",
  "الاحياء المجهرية": "Microbiology",
  "الفسلجة والادوية والكيمياء": "Physiology, Pharmacology and Chemistry",
  "التشريح والانسجة": "Anatomy and Histology",
  "علم الأمراض وامراض الدواجن": "Pathology and Poultry Diseases",
  "الطب الباطني والوقائي": "Internal and Preventive Medicine",
  "الجراحة والتوليد": "Surgery and Obstetrics",
  "الصحة العامة": "Public Health",
  "فرع الطفيليات": "Parasitology Branch",
  "علوم الأرض": "Earth Sciences",
  "التحليلات المرضية": "Pathological Analysis",
  "علم البيئة": "Ecology",
  "الفنون التشكيلية": "Plastic Arts",
  "الفنون المسرحية": "Theatrical Arts",
  "الفنون الموسيقية": "Musical Arts",
  "الفنون السمعية والمرئية": "Audio-Visual Arts",
  "التربية الفنية": "Art Education",
  "القانون العام": "Public Law",
  "القانون الخاص": "Private Law",
  "الهندسة المدنية": "Civil Engineering",
  "الهندسة الميكانيكية": "Mechanical Engineering",
  "الهندسة الكهربائية": "Electrical Engineering",
  "الهندسة الكيميائية": "Chemical Engineering",
  "هندسة العمارة": "Architectural Engineering",
  "هندسة النفط": "Petroleum Engineering",
  "هندسة الحاسبات": "Computer Engineering",
  "هندسة المواد": "Materials Engineering",
  "هندسة الميكاترونكس": "Mechatronics Engineering",
  "علوم الحاسوب": "Computer Science",
  "الأمن السيبراني": "Cybersecurity",
  "نظم المعلومات الحاسوبية": "Computer Information Systems",
  "الانظمة الطبية الذكية": "Intelligent Medical Systems",
  "العلوم الاساسية": "Basic Sciences",
  "التعويضات الاصطناعية": "Prosthodontics",
  "جراحة الوجه والفم والفكين": "Oral and Maxillofacial Surgery",
  "معالجة الاسنان": "Conservative Dentistry",
  "امراض ماحول الاسنان": "Periodontology",
  "تقويم الاسنان والوقاية وطب الاطفال": "Orthodontics, Prevention and Pediatric Dentistry",
  "التشخيص الفموي": "Oral Diagnosis",
  الجراحة: "Surgery",
  التشريح: "Anatomy",
  "علم وظائف الاعضاء": "Physiology",
  "الكيمياء الحياتية": "Biochemistry",
  "طب الاطفال": "Pediatrics",
  "علوم البحار التطبيقية": "Applied Marine Sciences",
  "علوم البحار الطبيعية": "Physical Marine Sciences",
  "الاحياء البحرية": "Marine Biology",
  "الكيمياء والتلوث والبيئة البحرية": "Marine Chemistry, Pollution and Environment",
  "الفقريات البحرية": "Marine Vertebrates",
  "الرسوبيات البحرية": "Marine Sedimentology",
  "فيزياء المصبات والمياه البحرية": "Estuarine and Marine Water Physics",
  "التطور الاحيائي": "Biological Evolution",
  "الدراسات الجغرافية": "Geographical Studies",
  "الدراسات التاريخية": "Historical Studies",
  "الدراسات السياسية والاستراتيجية": "Political and Strategic Studies",
  "الدراسات الاقتصادية": "Economic Studies",
  "الكيمياء وتكنولوجيا البوليمرات": "Polymer Chemistry and Technology",
  "علوم المواد": "Materials Science",
};

const COMMON_PHRASE_EN: Record<string, string> = {
  "جامعة البصرة": "University of Basrah",
  "العربية": "Arabic",
  "اللغة العربية": "Arabic",
  "الإنجليزية": "English",
  "الانجليزية": "English",
  "الانكليزية": "English",
  "الإنكليزية": "English",
  "اللغة الإنجليزية": "English",
  "اللغة الانجليزية": "English",
  "اللغة الانكليزية": "English",
  "الفرنسية": "French",
  "الألمانية": "German",
  "الالمانية": "German",
  "التركية": "Turkish",
  "الفارسية": "Persian",
  "الكردية": "Kurdish",
  "الروسية": "Russian",
  "الإسبانية": "Spanish",
  "عراقي": "Iraqi",
  "عراقية": "Iraqi",
  "العراقية": "Iraqi",
  "جمهورية العراق": "Iraq",
  "بغداد": "Baghdad",
  "سوريا": "Syria",
  "الأردن": "Jordan",
  "الاردن": "Jordan",
  "لبنان": "Lebanon",
  "مصر": "Egypt",
  "تركيا": "Turkey",
  "الهند": "India",
  "ماليزيا": "Malaysia",
  "روسيا": "Russia",
  "ألمانيا": "Germany",
  "المانيا": "Germany",
  "فرنسا": "France",
  "بريطانيا": "United Kingdom",
  "المملكة المتحدة": "United Kingdom",
  "أمريكا": "United States",
  "الولايات المتحدة": "United States",
  "الولايات المتحدة الأمريكية": "United States",
  "أستراليا": "Australia",
  "استراليا": "Australia",
  "الصين": "China",
  "أوكرانيا": "Ukraine",
  "السعودية": "Saudi Arabia",
  "الكويت": "Kuwait",
  "قطر": "Qatar",
  "الإمارات": "United Arab Emirates",
  "تونس": "Tunisia",
  "المغرب": "Morocco",
  "جامعة بغداد": "University of Baghdad",
  "جامعة الموصل": "University of Mosul",
  "جامعة الكوفة": "University of Kufa",
  "جامعة بابل": "University of Babylon",
  "جامعة المستنصرية": "Mustansiriyah University",
  "الجامعة المستنصرية": "Mustansiriyah University",
  "الجامعة التكنولوجية": "University of Technology, Iraq",
  "رئاسة جامعة البصرة": "Presidency of the University of Basrah",
  "وزارة التعليم العالي والبحث العلمي": "Ministry of Higher Education and Scientific Research",
  "وزير التعليم العالي والبحث العلمي": "Minister of Higher Education and Scientific Research",
  "رئيس جامعة البصرة": "President of the University of Basrah",
  "عميد الكلية": "Dean of the College",
  "قسم الكيمياء": "Department of Chemistry",
  "الكيمياء": "Chemistry",
  العراق: "Iraq",
  البصرة: "Basrah",
  ايران: "Iran",
  إيران: "Iran",
  ذكر: "Male",
  أنثى: "Female",
  مستمر: "Present",
  "كتاب شكر": "Letter of appreciation",
  "زيارة ميدانية": "Field visit",
  رابط: "Link",
  "رابط إضافي": "Additional link",
  "علوم الكيمياء": "Chemistry Sciences",
  "قسم علوم الكيمياء": "Department of Chemistry",
  "الكيمياء العضوية": "Organic Chemistry",
  "الكيمياء التحليلية": "Analytical Chemistry",
  "الكيمياء غير العضوية": "Inorganic Chemistry",
  "الكيمياء الفيزيائية": "Physical Chemistry",
  "الكيمياء الحياتية": "Biochemistry",
};

const memoryCache = new Map<string, string>();

function containsArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function normalizeKey(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

/**
 * تنظيف بقايا واجهات الترجمة الآلية مثل:
 * <g id="1">Department of Chemistry</g>
 */
export function sanitizeMachineTranslation(text: string): string {
  let out = text;

  // وسوم Google/MyMemory الشائعة
  out = out.replace(/<\/?g\b[^>]*>/gi, "");
  out = out.replace(/<\/?font\b[^>]*>/gi, "");
  out = out.replace(/<\/?span\b[^>]*>/gi, "");
  out = out.replace(/<\/?b\b[^>]*>/gi, "");
  out = out.replace(/<\/?i\b[^>]*>/gi, "");
  out = out.replace(/<\/?em\b[^>]*>/gi, "");
  out = out.replace(/<\/?strong\b[^>]*>/gi, "");

  // أي وسم HTML متبقٍ بسيط
  out = out.replace(/<\/?[a-zA-Z][^>]*>/g, "");

  // كيانات HTML شائعة
  out = out
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");

  // علامات ترقيم زائدة شائعة من الترجمة
  out = out.replace(/\s+([!?.,;:])/g, "$1");
  out = out.replace(/([!?]){2,}/g, "$1");
  // علامة تعجب زائدة في نهاية أسماء قصيرة (مثل Iran!)
  out = out.replace(/([A-Za-z\u0600-\u06FF])!+$/g, "$1");
  out = out.replace(/\s{2,}/g, " ").trim();

  return out;
}

/** ترجمة معجمية فورية للحقول المعروفة */
export function dictionaryTranslate(text: string | null | undefined): string | null {
  if (!text) return null;
  const key = normalizeKey(text);
  if (!key) return null;
  if (!containsArabic(key)) return key;

  if (ACADEMIC_TITLE_EN[key]) return ACADEMIC_TITLE_EN[key];
  if (ENTITY_EN[key]) return ENTITY_EN[key];
  if (DEPARTMENT_EN[key]) return DEPARTMENT_EN[key];
  if (COMMON_PHRASE_EN[key]) return COMMON_PHRASE_EN[key];

  // تطابق جزئي بسيط لعبارات مركّبة مفصولة بـ · أو —
  for (const sep of [" · ", " — ", " - ", " / "]) {
    if (key.includes(sep)) {
      const parts = key.split(sep).map((p) => dictionaryTranslate(p) || p);
      if (parts.every((p, i) => p !== key.split(sep)[i] || !containsArabic(p))) {
        const translated = parts.join(sep.trim() === "—" ? " — " : sep);
        if (!containsArabic(translated)) return translated;
      }
    }
  }

  return null;
}

/** بعد فشل الخدمة نتوقف قليلاً كي لا ينتظر كل زائر مهلة الاتصال. */
const TRANSLATE_PAUSE_MS = 10 * 60 * 1000;
let failedUntil = 0;

/** حد الخدمة 500 بايت للطلب، والحرف العربي بايتان. */
const MAX_QUERY_BYTES = 480;
const byteLength = (s: string) => new TextEncoder().encode(s).length;

export function splitForTranslation(text: string): string[] {
  const chunks: string[] = [];
  let current = "";
  const push = (piece: string) => {
    const next = current ? `${current} ${piece}` : piece;
    if (byteLength(next) <= MAX_QUERY_BYTES) {
      current = next;
      return;
    }
    if (current) chunks.push(current);
    current = piece;
  };
  for (const sentence of text.split(/(?<=[.!?؟؛،])\s+/)) {
    if (byteLength(sentence) <= MAX_QUERY_BYTES) push(sentence);
    else sentence.split(/\s+/).forEach(push);
  }
  if (current) chunks.push(current);
  return chunks;
}

async function machineTranslateArToEn(text: string): Promise<string> {
  const parts = splitForTranslation(normalizeKey(text));
  if (parts.length <= 1) return translateChunk(text);
  const out = await Promise.all(parts.map(translateChunk));
  // نص نصفه مترجم أسوأ من الأصل كاملاً.
  return out.some(containsArabic) ? text : out.join(" ");
}

async function translateChunk(text: string): Promise<string> {
  const key = normalizeKey(text);
  if (!key) return text;
  if (!containsArabic(key)) return key;

  const cached = memoryCache.get(key);
  if (cached) {
    const cleanedCached = sanitizeMachineTranslation(cached);
    if (cleanedCached !== cached) memoryCache.set(key, cleanedCached);
    return cleanedCached;
  }

  const dict = dictionaryTranslate(key);
  if (dict && !containsArabic(dict)) {
    memoryCache.set(key, dict);
    return dict;
  }

  if (Date.now() < failedUntil) return key;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(key)}&langpair=ar|en`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: "force-cache",
    });
    clearTimeout(timer);
    if (!res.ok) {
      failedUntil = Date.now() + TRANSLATE_PAUSE_MS;
      return key;
    }
    const json = (await res.json()) as {
      responseData?: { translatedText?: string };
      responseStatus?: number | string;
    };
    const translated = json.responseData?.translatedText?.trim();
    // الخدمة ترجع رسائل الخطأ والحصة اليومية مكان الترجمة نفسها.
    if (
      !translated ||
      Number(json.responseStatus ?? 200) !== 200 ||
      /^(NO QUERY SPECIFIED|MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID )/i.test(
        translated
      )
    ) {
      failedUntil = Date.now() + TRANSLATE_PAUSE_MS;
      return key;
    }
    const cleaned = sanitizeMachineTranslation(translated);
    // رفض نتائج تبدو فاشلة بنفس النص العربي
    if (!cleaned || (containsArabic(cleaned) && cleaned === key)) return key;
    memoryCache.set(key, cleaned);
    return cleaned;
  } catch {
    failedUntil = Date.now() + TRANSLATE_PAUSE_MS;
    return key;
  }
}

async function translateField(value: string | null | undefined): Promise<string | null> {
  if (!value) return null;
  const trimmed = sanitizeMachineTranslation(value.trim());
  if (!trimmed) return null;
  // إن وُجدت وسوم ترجمة قديمة في القيمة المخزّنة/المعروضة، نظّفها دائمًا
  if (!containsArabic(trimmed)) return sanitizeMachineTranslation(trimmed);
  const dict = dictionaryTranslate(trimmed);
  if (dict && !containsArabic(dict)) return sanitizeMachineTranslation(dict);
  // «الناشر · DOI»: كل جزء وحده كي لا تُفسد الترجمة المعرّفات.
  if (trimmed.includes(" · ")) {
    const parts = await Promise.all(trimmed.split(" · ").map(translateField));
    return parts.filter(Boolean).join(" · ");
  }
  return sanitizeMachineTranslation(await machineTranslateArToEn(trimmed));
}

async function translateListItems(items: CvListItem[]): Promise<CvListItem[]> {
  return Promise.all(
    items.map(async (item) => ({
      title: (await translateField(item.title)) || item.title,
      subtitle: item.subtitle
        ? (await translateField(item.subtitle)) || item.subtitle
        : undefined,
      meta: item.meta ? (await translateField(item.meta)) || item.meta : undefined,
      year: item.year,
    }))
  );
}

/**
 * يحوّل بيانات السيرة إلى نسخة إنجليزية بالكامل قدر الإمكان:
 * معاجم رسمية للكليات/الأقسام/الألقاب + ترجمة آلية للنصوص الحرة.
 */
export async function toFullyEnglishCvData(data: FullCvData): Promise<FullCvData> {
  const englishName =
    data.identity.fullNameEn?.trim() ||
    (await translateField(data.identity.fullNameAr)) ||
    "Researcher";

  const [
    academicTitle,
    entity,
    department,
    generalSpecialization,
    specificSpecialization,
    headline,
    bio,
    nationality,
    province,
    district,
    area,
    address,
    languages,
    skills,
    experiences,
    degrees,
    activities,
    links,
  ] = await Promise.all([
    translateField(data.identity.academicTitle),
    translateField(data.identity.entity),
    translateField(data.identity.department),
    translateField(data.identity.generalSpecialization),
    translateField(data.identity.specificSpecialization),
    translateField(data.identity.headline),
    translateField(data.identity.bio),
    translateField(data.personal.nationality),
    translateField(data.personal.province),
    translateField(data.personal.district),
    translateField(data.personal.area),
    translateField(data.personal.address),
    Promise.all(
      data.languages.map(async (l) => ({
        name: (await translateField(l.name)) || l.name,
        level: l.level,
      }))
    ),
    Promise.all(
      data.skills.map(async (s) => ({
        name: (await translateField(s.name)) || s.name,
        level: s.level,
      }))
    ),
    Promise.all(
      data.experiences.map(async (e) => ({
        title: (await translateField(e.title)) || e.title,
        organization: e.organization
          ? (await translateField(e.organization)) || e.organization
          : null,
        period: (await translateField(e.period)) || e.period,
        description: e.description
          ? (await translateField(e.description)) || e.description
          : null,
      }))
    ),
    Promise.all(
      data.degrees.map(async (d) => ({
        degree: d.degree,
        university: (await translateField(d.university)) || d.university,
        country: (await translateField(d.country)) || d.country,
        year: d.year,
        majorGeneral: (await translateField(d.majorGeneral)) || d.majorGeneral,
        majorSpecific: d.majorSpecific
          ? (await translateField(d.majorSpecific)) || d.majorSpecific
          : null,
      }))
    ),
    (async () => {
      const entries = await Promise.all(
        (Object.keys(data.activities) as Array<keyof FullCvData["activities"]>).map(
          async (key) => [key, await translateListItems(data.activities[key])] as const
        )
      );
      return Object.fromEntries(entries) as FullCvData["activities"];
    })(),
    data.links
      ? (async () => {
          const otherLinks = await Promise.all(
            (data.links?.otherLinks ?? []).map(async (link) => ({
              label: (await translateField(link.label)) || link.label,
              url: link.url,
            }))
          );
          return { ...data.links!, otherLinks };
        })()
      : Promise.resolve(null),
  ]);

  // محسوب مسبقاً من كل الشهادات؛ إعادة حسابه هنا تُسقط Dr. عند إخفاء قسم المؤهلات.
  const nameHonorific = data.identity.nameHonorific;

  return {
    ...data,
    identity: {
      ...data.identity,
      // إخفاء الاسم العربي تمامًا في النسخة الإنجليزية
      fullNameAr: null,
      fullNameEn: englishName,
      nameHonorific,
      academicTitle,
      entity,
      department,
      generalSpecialization,
      specificSpecialization,
      headline,
      bio,
    },
    personal: {
      ...data.personal,
      nationality,
      province,
      district,
      area,
      address,
    },
    languages,
    skills,
    experiences,
    degrees,
    links,
    activities,
  };
}
