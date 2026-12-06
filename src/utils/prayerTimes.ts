export interface NextPrayerInfo {
  name: string;
  formattedTime: string;
  remainingText: string;
}

interface PrayerDefinition {
  name: string;
  hour: number;
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

function fixAngle(angle: number): number {
  const modded = angle % 360;
  return modded < 0 ? modded + 360 : modded;
}

function fixHour(hour: number): number {
  const modded = hour % 24;
  return modded < 0 ? modded + 24 : modded;
}

function sinD(deg: number): number {
  return Math.sin(deg * DEG_TO_RAD);
}

function cosD(deg: number): number {
  return Math.cos(deg * DEG_TO_RAD);
}

function tanD(deg: number): number {
  return Math.tan(deg * DEG_TO_RAD);
}

function asinD(val: number): number {
  return Math.asin(Math.max(-1, Math.min(1, val))) * RAD_TO_DEG;
}

function acosD(val: number): number {
  return Math.acos(Math.max(-1, Math.min(1, val))) * RAD_TO_DEG;
}

function atanD(val: number): number {
  return Math.atan(val) * RAD_TO_DEG;
}

function atan2D(y: number, x: number): number {
  return Math.atan2(y, x) * RAD_TO_DEG;
}

function getJulianDate(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return (
    Math.floor(365.25 * (y + 4716)) +
    Math.floor(30.6001 * (m + 1)) +
    day +
    b -
    1524.5
  );
}

/**
 * Computes the 5 daily prayer hours (local decimal hours) using Umm al-Qura parameters.
 */
function computeDailyPrayerHours(
  date: Date,
  latitude: number,
  longitude: number
): PrayerDefinition[] {
  const jd = getJulianDate(
    date.getFullYear(),
    date.getMonth() + 1,
    date.getDate()
  );
  const d = jd - 2451545.0;

  const g = fixAngle(357.529 + 0.98560028 * d);
  const q = fixAngle(280.459 + 0.98564736 * d);
  const eclipticLon = fixAngle(q + 1.915 * sinD(g) + 0.02 * sinD(2 * g));
  const obliquity = 23.439 - 0.00000036 * d;

  const ra =
    fixHour(atan2D(cosD(obliquity) * sinD(eclipticLon), cosD(eclipticLon)) / 15);
  const decl = asinD(sinD(obliquity) * sinD(eclipticLon));
  const eqTime = q / 15 - ra;

  const timezoneHours = -date.getTimezoneOffset() / 60;
  const noon = fixHour(12 + timezoneHours - longitude / 15 - eqTime);

  const hourAngleFor = (angleDeg: number): number => {
    const cosHa =
      (-sinD(angleDeg) - sinD(latitude) * sinD(decl)) /
      (cosD(latitude) * cosD(decl));
    return acosD(cosHa) / 15;
  };

  const fajr = noon - hourAngleFor(18.5);
  const dhuhr = noon + 1 / 60;
  const asrShadowAngle = -atanD(1 / (1 + tanD(Math.abs(latitude - decl))));
  const asr = noon + hourAngleFor(asrShadowAngle);
  const maghrib = noon + hourAngleFor(0.833);
  const isha = maghrib + 1.5;

  return [
    { name: 'الفجر', hour: fajr },
    { name: 'الظهر', hour: dhuhr },
    { name: 'العصر', hour: asr },
    { name: 'المغرب', hour: maghrib },
    { name: 'العشاء', hour: isha },
  ];
}

function buildDateAtDecimalHour(baseDate: Date, decimalHour: number): Date {
  const normalized = fixHour(decimalHour);
  const hours = Math.floor(normalized);
  const minutes = Math.round((normalized - hours) * 60);
  return new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate(),
    hours,
    minutes,
    0,
    0
  );
}

function formatArabicClockTime(date: Date): string {
  const hours24 = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const period = hours24 >= 12 ? 'م' : 'ص';
  const hours12 = hours24 % 12 || 12;
  return `${hours12}:${minutes} ${period}`;
}

function formatRemainingCountdown(diffMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(diffMs / 1000));
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(
    2,
    '0'
  );
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

/**
 * Returns the upcoming prayer name, formatted local time, and live countdown string.
 */
export function getNextPrayerInfo(
  now: Date,
  latitude: number,
  longitude: number
): NextPrayerInfo {
  const todayPrayers = computeDailyPrayerHours(now, latitude, longitude);

  for (const prayer of todayPrayers) {
    const prayerDate = buildDateAtDecimalHour(now, prayer.hour);
    if (prayerDate.getTime() > now.getTime()) {
      return {
        name: prayer.name,
        formattedTime: formatArabicClockTime(prayerDate),
        remainingText: formatRemainingCountdown(
          prayerDate.getTime() - now.getTime()
        ),
      };
    }
  }

  // After Isha, point to tomorrow's Fajr
  const tomorrow = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1
  );
  const tomorrowFajr = computeDailyPrayerHours(tomorrow, latitude, longitude)[0];
  const tomorrowFajrDate = buildDateAtDecimalHour(tomorrow, tomorrowFajr.hour);

  return {
    name: tomorrowFajr.name,
    formattedTime: formatArabicClockTime(tomorrowFajrDate),
    remainingText: formatRemainingCountdown(
      tomorrowFajrDate.getTime() - now.getTime()
    ),
  };
}

/**
 * Formats a Date into an Arabic Hijri date string with safe fallbacks.
 */
export function formatArabicHijriDate(date: Date): string {
  const locales = [
    'ar-SA-u-ca-islamic-umalqura',
    'ar-SA-u-ca-islamic',
    'ar-SA',
  ];

  for (const locale of locales) {
    try {
      return new Intl.DateTimeFormat(locale, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(date);
    } catch {
      // Try next fallback locale if ICU calendar is unavailable
    }
  }

  return date.toLocaleDateString('ar');
}
