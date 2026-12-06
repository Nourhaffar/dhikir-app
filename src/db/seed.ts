import { db } from './database';

export interface CategorySeedItem {
  category_id: number;
  name: string;
  language: number;
}

export interface AzkarSeedItem {
  azkar_id: number;
  category_id: number;
  count: number;
  is_daily: number;
  name: string | null;
  content: string;
  language: number;
}

interface CountRow {
  total: number;
}

export const CATEGORY_SEED_DATA: CategorySeedItem[] = [
  { category_id: 1, name: 'أذكار الصباح', language: 0 },
  { category_id: 2, name: 'أذكار المساء', language: 0 },
  { category_id: 3, name: 'أذكار النوم', language: 0 },
  { category_id: 4, name: 'أذكار بعد الصلاة', language: 0 },
  { category_id: 5, name: 'أذكار الاستيقاظ', language: 0 },
  { category_id: 6, name: 'الاستغفار والتسبيح', language: 0 },
];

export const AZKAR_SEED_DATA: AzkarSeedItem[] = [
  // 1: أذكار الصباح
  {
    azkar_id: 1,
    category_id: 1,
    count: 1,
    is_daily: 1,
    name: 'ذكر الصباح',
    content:
      'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذَا الْيَوْمِ وَخَيْرَ مَا بَعْدَهُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذَا الْيَوْمِ وَشَرِّ مَا بَعْدَهُ.',
    language: 0,
  },
  {
    azkar_id: 2,
    category_id: 1,
    count: 1,
    is_daily: 1,
    name: 'التوكل في الصباح',
    content:
      'اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ.',
    language: 0,
  },
  {
    azkar_id: 3,
    category_id: 1,
    count: 1,
    is_daily: 1,
    name: 'سيد الاستغفار',
    content:
      'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ.',
    language: 0,
  },
  {
    azkar_id: 4,
    category_id: 1,
    count: 3,
    is_daily: 1,
    name: 'الحفظ بالله',
    content:
      'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ.',
    language: 0,
  },
  {
    azkar_id: 5,
    category_id: 1,
    count: 3,
    is_daily: 1,
    name: 'التسبيح المضاعف',
    content:
      'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ.',
    language: 0,
  },

  // 2: أذكار المساء
  {
    azkar_id: 6,
    category_id: 2,
    count: 1,
    is_daily: 1,
    name: 'ذكر المساء',
    content:
      'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذِهِ اللَّيْلَةِ وَخَيْرَ مَا بَعْدَهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذِهِ اللَّيْلَةِ وَشَرِّ مَا بَعْدَهَا.',
    language: 0,
  },
  {
    azkar_id: 7,
    category_id: 2,
    count: 1,
    is_daily: 1,
    name: 'التوكل في المساء',
    content:
      'اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ.',
    language: 0,
  },
  {
    azkar_id: 8,
    category_id: 2,
    count: 3,
    is_daily: 1,
    name: 'الاستعاذة بكلمات الله',
    content: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ.',
    language: 0,
  },
  {
    azkar_id: 9,
    category_id: 2,
    count: 7,
    is_daily: 1,
    name: 'الكفاية والتوكل',
    content:
      'حَسْبِيَ اللَّهُ لَا إِلَهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ.',
    language: 0,
  },

  // 3: أذكار النوم
  {
    azkar_id: 10,
    category_id: 3,
    count: 1,
    is_daily: 1,
    name: 'دعاء وضع الجنب',
    content:
      'بِاسْمِكَ رَبِّي وَضَعْتُ جَنْبِي، وَبِكَ أَرْفَعُهُ، فَإِنْ أَمْسَكْتَ نَفْسِي فَارْحَمْهَا، وَإِنْ أَرْسَلْتَهَا فَاحْفَظْهَا بِمَا تَحْفَظُ بِهِ عِبَادَكَ الصَّالِحِينَ.',
    language: 0,
  },
  {
    azkar_id: 11,
    category_id: 3,
    count: 1,
    is_daily: 1,
    name: 'باسمك اللهم أموت وأحيا',
    content: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا.',
    language: 0,
  },
  {
    azkar_id: 12,
    category_id: 3,
    count: 3,
    is_daily: 1,
    name: 'الوقاية من العذاب',
    content: 'اللَّهُمَّ قِنِي عَذَابَكَ يَوْمَ تَبْعَثُ عِبَادَكَ.',
    language: 0,
  },

  // 4: أذكار بعد الصلاة
  {
    azkar_id: 13,
    category_id: 4,
    count: 1,
    is_daily: 1,
    name: 'الاستغفار بعد السلام',
    content:
      'أَسْتَغْفِرُ اللَّهَ (ثلاثًا) اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ.',
    language: 0,
  },
  {
    azkar_id: 14,
    category_id: 4,
    count: 33,
    is_daily: 1,
    name: 'التسبيح',
    content: 'سُبْحَانَ اللَّهِ.',
    language: 0,
  },
  {
    azkar_id: 15,
    category_id: 4,
    count: 33,
    is_daily: 1,
    name: 'التحميد',
    content: 'الْحَمْدُ لِلَّهِ.',
    language: 0,
  },
  {
    azkar_id: 16,
    category_id: 4,
    count: 33,
    is_daily: 1,
    name: 'التكبير',
    content: 'اللَّهُ أَكْبَرُ.',
    language: 0,
  },
  {
    azkar_id: 17,
    category_id: 4,
    count: 1,
    is_daily: 1,
    name: 'تمام المائة',
    content:
      'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ.',
    language: 0,
  },

  // 5: أذكار الاستيقاظ
  {
    azkar_id: 18,
    category_id: 5,
    count: 1,
    is_daily: 1,
    name: 'الحمد عند الاستيقاظ',
    content: 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ.',
    language: 0,
  },
  {
    azkar_id: 19,
    category_id: 5,
    count: 1,
    is_daily: 1,
    name: 'شكر العافية',
    content:
      'الْحَمْدُ لِلَّهِ الَّذِي عَافَانِي فِي جَسَدِي، وَرَدَّ عَلَيَّ رُوحِي، وَأَذِنَ لِي بِذِكْرِهِ.',
    language: 0,
  },

  // 6: الاستغفار والتسبيح
  {
    azkar_id: 20,
    category_id: 6,
    count: 100,
    is_daily: 1,
    name: 'سبحان الله وبحمده',
    content: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ.',
    language: 0,
  },
  {
    azkar_id: 21,
    category_id: 6,
    count: 100,
    is_daily: 1,
    name: 'التهليل',
    content:
      'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ.',
    language: 0,
  },
  {
    azkar_id: 22,
    category_id: 6,
    count: 3,
    is_daily: 1,
    name: 'الاستغفار العظيم',
    content:
      'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ الَّذِي لَا إِلَهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ وَأَتُوبُ إِلَيْهِ.',
    language: 0,
  },
];

export interface ReminderSeedItem {
  title: string;
  zikr_id: number | null;
  zikr_text: string;
  trigger_type: 'time' | 'address';
  time: string;
  frequency: 'daily' | 'hourly' | '3hours' | 'friday';
  address: string | null;
  sound: 'fajr' | 'takbir' | 'silent';
  enabled: number;
  icon_type: 'sun' | 'spa' | 'moon' | 'sparkles' | 'bedtime' | 'location';
  tone: 'accent' | 'primary' | 'muted';
}

export const REMINDER_SEED_DATA: ReminderSeedItem[] = [
  {
    title: 'أذكار الصباح',
    zikr_id: 1,
    zikr_text: 'أصبحنا وأصبح الملك لله، والحمد لله',
    trigger_type: 'time',
    time: '05:30',
    frequency: 'daily',
    address: null,
    sound: 'fajr',
    enabled: 1,
    icon_type: 'sun',
    tone: 'accent',
  },
  {
    title: 'تذكير الاستغفار',
    zikr_id: 3,
    zikr_text: 'أستغفر الله العظيم وأتوب إليه',
    trigger_type: 'time',
    time: '09:00',
    frequency: '3hours',
    address: null,
    sound: 'fajr',
    enabled: 1,
    icon_type: 'spa',
    tone: 'primary',
  },
  {
    title: 'أذكار المساء',
    zikr_id: 4,
    zikr_text: 'أمسينا وأمسى الملك لله، والحمد لله',
    trigger_type: 'time',
    time: '16:30',
    frequency: 'daily',
    address: null,
    sound: 'fajr',
    enabled: 1,
    icon_type: 'moon',
    tone: 'primary',
  },
  {
    title: 'الصلاة على النبي ﷺ',
    zikr_id: 5,
    zikr_text: 'اللهم صلِّ وسلم على نبينا محمد ﷺ',
    trigger_type: 'time',
    time: '17:00',
    frequency: 'hourly',
    address: null,
    sound: 'fajr',
    enabled: 1,
    icon_type: 'sparkles',
    tone: 'accent',
  },
  {
    title: 'أذكار النوم',
    zikr_id: 6,
    zikr_text: 'باسمك ربي وضعت جنبي وبك أرفعه',
    trigger_type: 'time',
    time: '22:00',
    frequency: 'daily',
    address: null,
    sound: 'silent',
    enabled: 0,
    icon_type: 'bedtime',
    tone: 'muted',
  },
];

/**
 * Seeds `category`, `azkar`, `azkar_description`, and `reminders` if empty; otherwise no-ops.
 * Categories are always inserted before azkar and descriptions to satisfy foreign key ordering.
 */
export function seedIfEmpty(): void {
  const row = db.getFirstSync<CountRow>('SELECT COUNT(*) AS total FROM category');
  if (!row || row.total === 0) {
    db.withTransactionSync(() => {
      const categoryStmt = db.prepareSync(
        'INSERT INTO category (category_id, name, language) VALUES (?, ?, ?)'
      );
      try {
        for (const cat of CATEGORY_SEED_DATA) {
          categoryStmt.executeSync([cat.category_id, cat.name, cat.language]);
        }
      } finally {
        categoryStmt.finalizeSync();
      }

      const azkarStmt = db.prepareSync(
        'INSERT INTO azkar (azkar_id, category_id, count, is_daily) VALUES (?, ?, ?, ?)'
      );
      const descStmt = db.prepareSync(
        'INSERT INTO azkar_description (azkar_id, content, name, language) VALUES (?, ?, ?, ?)'
      );
      try {
        for (const item of AZKAR_SEED_DATA) {
          azkarStmt.executeSync([
            item.azkar_id,
            item.category_id,
            item.count,
            item.is_daily,
          ]);
          descStmt.executeSync([
            item.azkar_id,
            item.content,
            item.name,
            item.language,
          ]);
        }
      } finally {
        azkarStmt.finalizeSync();
        descStmt.finalizeSync();
      }
    });
  }

  const remindersRow = db.getFirstSync<CountRow>(
    'SELECT COUNT(*) AS total FROM reminders'
  );
  if (!remindersRow || remindersRow.total === 0) {
    db.withTransactionSync(() => {
      const reminderStmt = db.prepareSync(
        'INSERT INTO reminders (title, zikr_id, zikr_text, trigger_type, time, frequency, address, sound, enabled, icon_type, tone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      );
      try {
        for (const item of REMINDER_SEED_DATA) {
          reminderStmt.executeSync([
            item.title,
            item.zikr_id,
            item.zikr_text,
            item.trigger_type,
            item.time,
            item.frequency,
            item.address,
            item.sound,
            item.enabled,
            item.icon_type,
            item.tone,
          ]);
        }
      } finally {
        reminderStmt.finalizeSync();
      }
    });
  }
}
