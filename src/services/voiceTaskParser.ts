// Parser for natural Hebrew voice task & reminder input: Title, Date, Time, Calendar Intent

export interface ParsedVoiceTask {
  title: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  rawTranscript: string;
  dateLabel?: string;
  addToCalendar?: boolean;
  isReminder?: boolean;
}

const HEBREW_HOURS_MAP: Record<string, number> = {
  'אחת עשרה': 11,
  'אחד עשר': 11,
  'שתים עשרה': 12,
  'שתיים עשרה': 12,
  'שנים עשר': 12,
  'אחת': 1,
  'אחד': 1,
  'שתיים': 2,
  'שתים': 2,
  'שניים': 2,
  'שלוש': 3,
  'שלושה': 3,
  'ארבע': 4,
  'ארבעה': 4,
  'חמש': 5,
  'חמישה': 5,
  'שש': 6,
  'שישה': 6,
  'שבע': 7,
  'שבעה': 7,
  'שמונה': 8,
  'תשע': 9,
  'עשר': 10,
  'חצות': 0,
};

// Sort keys longest-first so compound hours ("אחת עשרה", "שתיים עשרה") match before ("אחת", "שתיים")
const SORTED_HEBREW_HOURS = Object.entries(HEBREW_HOURS_MAP).sort(
  ([a], [b]) => b.length - a.length
);

const HEBREW_SMALL_NUMBERS: Record<string, number> = {
  'דקה': 1,
  'שתי': 2,
  'שלוש': 3,
  'ארבע': 4,
  'חמש': 5,
  'שש': 6,
  'שבע': 7,
  'שמונה': 8,
  'תשע': 9,
  'עשר': 10,
  'חמש עשרה': 15,
  'חמש-עשרה': 15,
  'עשרים': 20,
  'שלושים': 30,
  'ארבעים וחמש': 45,
};

const HEBREW_DAYS_MAP: Record<string, number> = {
  'ראשון': 0,
  'שני': 1,
  'שלישי': 2,
  'רביעי': 3,
  'חמישי': 4,
  'שישי': 5,
  'שבת': 6,
};

// Hebrew-safe token boundaries (ECMAScript \b only works for ASCII [A-Za-z0-9_])
const HEB_START = '(?:^|[\\s,.:;!?"\'()־-])';
const HEB_END = '(?=$|[\\s,.:;!?"\'()־-])';

/**
 * Format a Date object to YYYY-MM-DD in local time
 */
export function formatDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Calculate the next date matching a target day of the week (0=Sunday ... 6=Saturday)
 */
function getNextDayOfWeek(targetDay: number, baseDate: Date): Date {
  const result = new Date(baseDate);
  const currentDay = result.getDay();
  let diff = targetDay - currentDay;
  if (diff <= 0) {
    diff += 7; // Next occurrence
  }
  result.setDate(result.getDate() + diff);
  return result;
}

/**
 * Adjust 12-hour value to 24-hour clock based on period context
 */
function adjustHourForPeriod(
  rawHour: number,
  opts: { isAM: boolean; isPM: boolean; isNoon: boolean }
): number {
  let hour = rawHour;
  if (opts.isPM && hour < 12) {
    hour += 12;
  } else if (opts.isNoon && hour >= 1 && hour <= 6) {
    hour += 12;
  } else if (opts.isAM && hour === 12) {
    hour = 0;
  } else if (!opts.isAM && !opts.isPM && !opts.isNoon && hour >= 1 && hour <= 6) {
    // Unspecified 1..6 defaults to afternoon (e.g. "בארבע" = 16:00)
    hour += 12;
  }
  return hour;
}

/**
 * Parse Hebrew number word or digits for hour tokens in "X ל<שעה>" expressions
 */
function resolveTargetHourValue(token: string): number | null {
  const clean = token.trim();
  if (/^\d{1,2}$/.test(clean)) {
    const val = parseInt(clean, 10);
    return val >= 0 && val <= 23 ? val : null;
  }
  if (HEBREW_HOURS_MAP[clean] !== undefined) {
    return HEBREW_HOURS_MAP[clean];
  }
  return null;
}

export function parseVoiceTask(raw: string, baseDateStr?: string): ParsedVoiceTask {
  // Always anchor spoken relative dates/times ("מחר", "בעוד 10 דקות", "היום") to current moment
  const realToday = new Date();
  const realTodayStr = formatDate(realToday);

  let text = raw.trim();
  let matchedDate: string = realTodayStr;
  let dateLabel: string | undefined = undefined;
  let matchedTime: string | undefined = undefined;

  // Reminder & Calendar intent detection
  const reminderIntentRegex = new RegExp(
    `${HEB_START}(?:תזכורת|תזכיר|תזכירי|תזכרי|להזכיר|הזכר|הזכירי)${HEB_END}`,
    'i'
  );
  const isReminder = reminderIntentRegex.test(raw);

  const calendarIntentRegex =
    /(?:^|[\s,.:;!?"'()־-])(?:ב|ל|ה)?(?:יומן|יומנים|יומני|פגישה|פגישת|פגישות|אירוע|אירועים|לוח\s*שנה|לוח\s*השנה|קלנדר|calendar|תור|תורים|זימון)(?:$|[\s,.:;!?"'()־-])/i;
  const calendarPrefixRegex =
    /^\s*(?:הוסף|הוסיפי|תוסיף|תוסיפי|להוסיף|תרשום|תרשמי|לרשום|תכניס|להכניס|שים|לשים|תשימי|קבע|לקבוע|תקבע|תקבעי|תזמן|לזמן)\s+(?:לי\s+)?(?:ב|ל)?(?:יומן|יומני|לוח\s*שנה|קלנדר|פגישה|תור)/i;
  const addToCalendar = calendarIntentRegex.test(raw) || calendarPrefixRegex.test(raw);

  // 0. EXTRACT RELATIVE TIME OFFSETS FIRST ("בעוד 10 דקות", "בעוד חצי שעה", "בעוד שעה", "בעוד רבע שעה")
  let relativeOffsetMinutes: number | null = null;
  let relativeMatchedPattern: RegExp | null = null;
  let relativeLabel: string | undefined = undefined;

  const relHourAndHalfRegex = new RegExp(`${HEB_START}ב?עוד\\s+שעה\\s+וחצי${HEB_END}`, 'i');
  const relTwoHoursRegex = new RegExp(`${HEB_START}ב?עוד\\s+שעתיים${HEB_END}`, 'i');
  const relHalfHourRegex = new RegExp(`${HEB_START}ב?עוד\\s+חצי\\s+שעה${HEB_END}`, 'i');
  const relQuarterHourRegex = new RegExp(`${HEB_START}ב?עוד\\s+רבע\\s+שעה${HEB_END}`, 'i');
  const relOneHourRegex = new RegExp(`${HEB_START}ב?עוד\\s+שעה(?:\\s+אחת)?${HEB_END}`, 'i');
  const relNumHoursRegex = new RegExp(
    `${HEB_START}ב?עוד\\s+(\\d{1,2}|שלוש|ארבע|חמש|שש|שבע|שמונה|תשע|עשר)\\s+שעות${HEB_END}`,
    'i'
  );
  const relDigitsMinutesRegex = new RegExp(
    `${HEB_START}ב?עוד\\s+(\\d{1,3})\\s+דקות?${HEB_END}`,
    'i'
  );
  const relOneMinuteRegex = new RegExp(
    `${HEB_START}ב?עוד\\s+דקה(?:\\s+אחת)?${HEB_END}`,
    'i'
  );
  const relWordMinutesRegex = new RegExp(
    `${HEB_START}ב?עוד\\s+(שתי|שלוש|ארבע|חמש|שש|שבע|שמונה|תשע|עשר|חמש[\\s-]+עשרה|עשרים|שלושים|ארבעים\\s+וחמש)\\s+דקות?${HEB_END}`,
    'i'
  );

  if (relHourAndHalfRegex.test(text)) {
    relativeOffsetMinutes = 90;
    relativeMatchedPattern = relHourAndHalfRegex;
    relativeLabel = 'בעוד שעה וחצי';
  } else if (relTwoHoursRegex.test(text)) {
    relativeOffsetMinutes = 120;
    relativeMatchedPattern = relTwoHoursRegex;
    relativeLabel = 'בעוד שעתיים';
  } else if (relHalfHourRegex.test(text)) {
    relativeOffsetMinutes = 30;
    relativeMatchedPattern = relHalfHourRegex;
    relativeLabel = 'בעוד חצי שעה';
  } else if (relQuarterHourRegex.test(text)) {
    relativeOffsetMinutes = 15;
    relativeMatchedPattern = relQuarterHourRegex;
    relativeLabel = 'בעוד רבע שעה';
  } else if (relNumHoursRegex.test(text)) {
    const m = text.match(relNumHoursRegex);
    if (m && m[1]) {
      const hrs = /^\d+$/.test(m[1])
        ? parseInt(m[1], 10)
        : HEBREW_HOURS_MAP[m[1]] ?? HEBREW_SMALL_NUMBERS[m[1]];
      if (hrs && hrs > 0) {
        relativeOffsetMinutes = hrs * 60;
        relativeMatchedPattern = relNumHoursRegex;
        relativeLabel = `בעוד ${hrs} שעות`;
      }
    }
  } else if (relOneHourRegex.test(text)) {
    relativeOffsetMinutes = 60;
    relativeMatchedPattern = relOneHourRegex;
    relativeLabel = 'בעוד שעה';
  } else if (relDigitsMinutesRegex.test(text)) {
    const m = text.match(relDigitsMinutesRegex);
    if (m && m[1]) {
      const mins = parseInt(m[1], 10);
      if (mins > 0) {
        relativeOffsetMinutes = mins;
        relativeMatchedPattern = relDigitsMinutesRegex;
        relativeLabel = `בעוד ${mins} דק׳`;
      }
    }
  } else if (relWordMinutesRegex.test(text)) {
    const m = text.match(relWordMinutesRegex);
    if (m && m[1]) {
      const mins = HEBREW_SMALL_NUMBERS[m[1].trim()];
      if (mins && mins > 0) {
        relativeOffsetMinutes = mins;
        relativeMatchedPattern = relWordMinutesRegex;
        relativeLabel = `בעוד ${mins} דק׳`;
      }
    }
  } else if (relOneMinuteRegex.test(text)) {
    relativeOffsetMinutes = 1;
    relativeMatchedPattern = relOneMinuteRegex;
    relativeLabel = 'בעוד דקה';
  }

  if (relativeOffsetMinutes !== null && relativeMatchedPattern) {
    const target = new Date(realToday.getTime() + relativeOffsetMinutes * 60 * 1000);
    matchedDate = formatDate(target);
    matchedTime = `${String(target.getHours()).padStart(2, '0')}:${String(target.getMinutes()).padStart(2, '0')}`;
    dateLabel = relativeLabel;
    text = text.replace(relativeMatchedPattern, ' ');
  }

  // 1. EXTRACT ABSOLUTE OR RELATIVE DATE (if not already locked by relative offset)
  const moxrotayimRegex = /(?:^|[\s,.:;!?"'()־-])(?:ל|ב|ש)?מחרתיים(?=$|[\s,.:;!?"'()־-])/i;
  const tomorrowRegex = /(?:^|[\s,.:;!?"'()־-])(?:ל|ב|ש)?מחרת?(?=$|[\s,.:;!?"'()־-])/i;
  const todayRegex = /(?:^|[\s,.:;!?"'()־-])(?:ל|ב|ש)?היום(?=$|[\s,.:;!?"'()־-])/i;
  const inTwoDaysRegex = /(?:^|[\s,.:;!?"'()־-])(?:ב?עוד\s+(?:יומיים|2\s+ימים|שני\s+ימים))(?=$|[\s,.:;!?"'()־-])/i;
  const inThreeDaysRegex = /(?:^|[\s,.:;!?"'()־-])(?:ב?עוד\s+(?:3|שלושה)\s+ימים)(?=$|[\s,.:;!?"'()־-])/i;
  const nextWeekRegex = /(?:^|[\s,.:;!?"'()־-])(?:ל?שבוע\s+הבא|ב?עוד\s+שבוע)(?=$|[\s,.:;!?"'()־-])/i;
  const dayOfWeekRegex = /(?:^|[\s,.:;!?"'()־-])(?:ביום|ליום|יום|ב|ל)?\s*(ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)(?=$|[\s,.:;!?"'()־-])/i;

  if (relativeOffsetMinutes === null) {
    if (moxrotayimRegex.test(text)) {
      const d = new Date(realToday);
      d.setDate(d.getDate() + 2);
      matchedDate = formatDate(d);
      dateLabel = 'מחרתיים';
      text = text.replace(moxrotayimRegex, ' ');
    } else if (tomorrowRegex.test(text)) {
      const d = new Date(realToday);
      d.setDate(d.getDate() + 1);
      matchedDate = formatDate(d);
      dateLabel = 'מחר';
      text = text.replace(tomorrowRegex, ' ');
    } else if (todayRegex.test(text)) {
      matchedDate = realTodayStr;
      dateLabel = 'היום';
      text = text.replace(todayRegex, ' ');
    } else if (inTwoDaysRegex.test(text)) {
      const d = new Date(realToday);
      d.setDate(d.getDate() + 2);
      matchedDate = formatDate(d);
      dateLabel = 'בעוד יומיים';
      text = text.replace(inTwoDaysRegex, ' ');
    } else if (inThreeDaysRegex.test(text)) {
      const d = new Date(realToday);
      d.setDate(d.getDate() + 3);
      matchedDate = formatDate(d);
      dateLabel = 'בעוד 3 ימים';
      text = text.replace(inThreeDaysRegex, ' ');
    } else if (nextWeekRegex.test(text)) {
      const d = new Date(realToday);
      d.setDate(d.getDate() + 7);
      matchedDate = formatDate(d);
      dateLabel = 'שבוע הבא';
      text = text.replace(nextWeekRegex, ' ');
    } else {
      const dayMatch = text.match(dayOfWeekRegex);
      if (dayMatch && dayMatch[1]) {
        const dayName = dayMatch[1];
        const targetDay = HEBREW_DAYS_MAP[dayName];
        if (targetDay !== undefined) {
          const nextDate = getNextDayOfWeek(targetDay, realToday);
          matchedDate = formatDate(nextDate);
          dateLabel = `יום ${dayName}`;
          text = text.replace(dayOfWeekRegex, ' ');
        }
      } else {
        const explicitDateMatch = text.match(
          /(?:^|[\s,.:;!?"'()־-])([0-3]?[0-9])[\/\.]([0-1]?[0-9])(?:[\/\.](20\d{2}))?(?=$|[\s,.:;!?"'()־-])/
        );
        if (explicitDateMatch) {
          const dNum = parseInt(explicitDateMatch[1], 10);
          const mNum = parseInt(explicitDateMatch[2], 10);
          const yNum = explicitDateMatch[3]
            ? parseInt(explicitDateMatch[3], 10)
            : realToday.getFullYear();
          if (dNum >= 1 && dNum <= 31 && mNum >= 1 && mNum <= 12) {
            matchedDate = `${yNum}-${String(mNum).padStart(2, '0')}-${String(dNum).padStart(2, '0')}`;
            dateLabel = `${dNum}/${mNum}`;
            text = text.replace(explicitDateMatch[0], ' ');
          }
        } else if (baseDateStr) {
          matchedDate = baseDateStr;
        }
      }
    }
  }

  // 2. EXTRACT ABSOLUTE TIME (if not already derived from relative time offset)
  if (!matchedTime) {
    // 2A. Digital time like 14:30, ב-10:00, בשעה 09:15, 04:00 בערב
    const digitalTimeRegex = new RegExp(
      `${HEB_START}(?:בשעה\\s+|לשעה\\s+|ב-|ב\\s*)?([0-2]?[0-9]):([0-5][0-9])(?:\\s*(בבוקר|בבקר|בצהריים|בצהרים|אחר\\s+הצהריים|אחה"צ|אחה״צ|בערב|בלילה))?${HEB_END}`,
      'i'
    );
    const digitalTimeMatch = text.match(digitalTimeRegex);
    if (digitalTimeMatch) {
      let h = parseInt(digitalTimeMatch[1], 10);
      const m = parseInt(digitalTimeMatch[2], 10);
      const periodToken = digitalTimeMatch[3] || '';

      if (/(?:בערב|בלילה|אחר\s+הצהריים|אחה"צ|אחה״צ)/i.test(periodToken) && h < 12) {
        h += 12;
      } else if (/(?:בצהריים|בצהרים)/i.test(periodToken) && h >= 1 && h <= 6) {
        h += 12;
      } else if (/(?:בבוקר|בבקר)/i.test(periodToken) && h === 12) {
        h = 0;
      }

      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
        matchedTime = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
        text = text.replace(digitalTimeMatch[0], ' ');
      }
    }
  }

  // 2B. Hebrew spoken time words & expressions
  if (!matchedTime) {
    let hour: number | null = null;
    let minutes = 0;
    let isPM = false;
    let isNoon = false;
    let isAM = false;

    const pmPeriodRegex = new RegExp(
      `${HEB_START}(?:בערב|לפנות\\s+ערב|בלילה|אחר\\s+הצהריים|אחה"צ|אחה״צ)${HEB_END}`,
      'gi'
    );
    const noonPeriodRegex = new RegExp(`${HEB_START}(?:בצהריים|בצהרים)${HEB_END}`, 'gi');
    const amPeriodRegex = new RegExp(`${HEB_START}(?:בבוקר|בבקר|לפנות\\s+בוקר)${HEB_END}`, 'gi');

    if (pmPeriodRegex.test(text)) {
      isPM = true;
      text = text.replace(pmPeriodRegex, ' ');
    }
    if (noonPeriodRegex.test(text)) {
      isNoon = true;
      text = text.replace(noonPeriodRegex, ' ');
    }
    if (amPeriodRegex.test(text)) {
      isAM = true;
      text = text.replace(amPeriodRegex, ' ');
    }

    // Special "X ל<שעה>" expressions: "ברבע לשש", "חמישה לעשר", "עשרה לשמונה"
    const allHourAlternation = SORTED_HEBREW_HOURS.map(([k]) => k).join('|') + '|\\d{1,2}';
    const quarterToRegex = new RegExp(
      `${HEB_START}(?:בשעה\\s+|ב-?|ל)?רבע\\s+ל(?:-)?(${allHourAlternation})${HEB_END}`,
      'i'
    );
    const fiveToRegex = new RegExp(
      `${HEB_START}(?:בשעה\\s+|ב-?|ל)?(?:חמישה|5)\\s+ל(?:-)?(${allHourAlternation})${HEB_END}`,
      'i'
    );
    const tenToRegex = new RegExp(
      `${HEB_START}(?:בשעה\\s+|ב-?|ל)?(?:עשרה|10)\\s+ל(?:-)?(${allHourAlternation})${HEB_END}`,
      'i'
    );

    let matchedBeforeHour = false;
    const beforeRules: Array<{ regex: RegExp; mins: number }> = [
      { regex: quarterToRegex, mins: 45 },
      { regex: fiveToRegex, mins: 55 },
      { regex: tenToRegex, mins: 50 },
    ];

    for (const rule of beforeRules) {
      const m = text.match(rule.regex);
      if (m && m[1]) {
        const targetRaw = resolveTargetHourValue(m[1]);
        if (targetRaw !== null) {
          let target24 = adjustHourForPeriod(targetRaw, { isAM, isPM, isNoon });
          if (targetRaw === 12 && /לילה|חצות/i.test(raw)) {
            target24 = 24;
          }
          hour = (target24 + 23) % 24;
          minutes = rule.mins;
          matchedBeforeHour = true;
          text = text.replace(rule.regex, ' ');
          break;
        }
      }
    }

    if (!matchedBeforeHour) {
      // Minutes additions: וחצי, ורבע, ועשרים, ועשרה, וחמישה, ושלושת רבעי
      const threeQuarterRegex = new RegExp(`${HEB_START}ו?שלושת\\s+רבעי${HEB_END}`, 'gi');
      const halfRegex = new RegExp(`${HEB_START}וחצי${HEB_END}`, 'gi');
      const quarterRegex = new RegExp(`${HEB_START}ורבע${HEB_END}`, 'gi');
      const twentyRegex = new RegExp(`${HEB_START}ועשרים${HEB_END}`, 'gi');
      const tenPastRegex = new RegExp(`${HEB_START}ועשרה${HEB_END}`, 'gi');
      const fivePastRegex = new RegExp(`${HEB_START}וחמישה${HEB_END}`, 'gi');

      if (threeQuarterRegex.test(text)) {
        minutes = 45;
        text = text.replace(threeQuarterRegex, ' ');
      } else if (halfRegex.test(text)) {
        minutes = 30;
        text = text.replace(halfRegex, ' ');
      } else if (quarterRegex.test(text)) {
        minutes = 15;
        text = text.replace(quarterRegex, ' ');
      } else if (twentyRegex.test(text)) {
        minutes = 20;
        text = text.replace(twentyRegex, ' ');
      } else if (tenPastRegex.test(text)) {
        minutes = 10;
        text = text.replace(tenPastRegex, ' ');
      } else if (fivePastRegex.test(text)) {
        minutes = 5;
        text = text.replace(fivePastRegex, ' ');
      }

      const hasTimeContext = isAM || isPM || isNoon || minutes > 0;

      // Pattern A: Explicit time preposition before Hebrew hour word ("בשעה ארבע", "ב-10", "בעשר", "לשעה שלוש")
      for (const [word, num] of SORTED_HEBREW_HOURS) {
        const explicitPrefix =
          word === 'חצות'
            ? `(?:(?:בשעה|לשעה|שעה)\\s+|ב-?|ל)?`
            : `(?:(?:בשעה|לשעה|שעה)\\s+|ב-|ב)`;
        const explicitRegex = new RegExp(`${HEB_START}${explicitPrefix}${word}${HEB_END}`, 'i');
        if (explicitRegex.test(text)) {
          hour = num;
          text = text.replace(explicitRegex, ' ');
          break;
        }
      }

      // Pattern B: Bare Hebrew hour word ONLY when accompanied by time context ("שמונה בערב", "עשר וחצי")
      if (hour === null && hasTimeContext) {
        for (const [word, num] of SORTED_HEBREW_HOURS) {
          const bareRegex = new RegExp(`${HEB_START}${word}${HEB_END}`, 'i');
          if (bareRegex.test(text)) {
            hour = num;
            text = text.replace(bareRegex, ' ');
            break;
          }
        }
      }

      // Pattern C: Single numeric hour with explicit prefix ("בשעה 16", "ב-4", "ב 10", "לשעה 8")
      // Or bare numeric hour if paired with explicit period/minutes ("10 בבוקר", "8 וחצי")
      if (hour === null) {
        const numExplicitRegex = new RegExp(
          `${HEB_START}(?:(?:בשעה|לשעה)\\s+|ב-|ב\\s*)(\\d{1,2})${HEB_END}`,
          'i'
        );
        const mExplicit = text.match(numExplicitRegex);
        if (mExplicit && mExplicit[1]) {
          const val = parseInt(mExplicit[1], 10);
          if (val >= 0 && val <= 23) {
            hour = val;
            text = text.replace(numExplicitRegex, ' ');
          }
        } else if (hasTimeContext) {
          const numBareRegex = new RegExp(`${HEB_START}(\\d{1,2})${HEB_END}`, 'i');
          const mBare = text.match(numBareRegex);
          if (mBare && mBare[1]) {
            const val = parseInt(mBare[1], 10);
            if (val >= 0 && val <= 23) {
              hour = val;
              text = text.replace(numBareRegex, ' ');
            }
          }
        }
      }

      if (hour !== null) {
        hour = adjustHourForPeriod(hour, { isAM, isPM, isNoon });
      }
    }

    if (hour !== null) {
      matchedTime = `${String(hour).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    }
  }

  // 3. CLEAN UP TASK TITLE (using Hebrew-safe boundaries, never \b)
  const leftoverTimeWordsRegex = new RegExp(
    `${HEB_START}(?:בשעה|שעה|לשעה|בתאריך|ליום)${HEB_END}`,
    'gi'
  );
  text = text.replace(leftoverTimeWordsRegex, ' ').replace(/\s{2,}/g, ' ').trim();

  // Strip conversational & reminder prefixes iteratively (up to 2 passes)
  // Note: preserves attached infinitive 'ל' on verbs like "תזכורת להתקשר לדני" -> "להתקשר לדני"
  const prefixCleanupRegex =
    /^\s*(?:הוספת\s+תזכורת|הוסף\s+תזכורת|הוסיפי\s+תזכורת|תוסיף\s+תזכורת|תוסיפי\s+תזכורת|להוסיף\s+תזכורת|קבע\s+תזכורת|תקבע\s+תזכורת|תקבעי\s+תזכורת|שים\s+תזכורת|תשימי\s+תזכורת|תזכיר\s+לי|תזכירי\s+לי|תזכרי\s+לי|להזכיר\s+לי|הזכר\s+לי|הזכירי\s+לי|תזכורת|הוסף\s+ליומן|הוסיפי\s+ליומן|תוסיף\s+ליומן|תוסיפי\s+ליומן|להוסיף\s+ליומן|לרשום\s+ביומן|תרשום\s+ביומן|תרשמי\s+ביומן|תכניס\s+ליומן|להכניס\s+ליומן|שים\s+ביומן|לשים\s+ביומן|תשימי\s+ביומן|קבע\s+ביומן|תקבע\s+ביומן|תקבעי\s+ביומן|הוסף\s+משימה|הוסיפי\s+משימה|תוסיף\s+משימה|תוסיפי\s+משימה|הוסף\s+לי|הוסיפי\s+לי|תוסיף\s+לי|תוסיפי\s+לי|הוסף|הוסיפי|תוסיף|תוסיפי|להוסיף|לרשום|תרשום|תרשמי|תכניס|שים|תשימי|תפתחי\s+משימה|תפתח\s+משימה|משימה|קבע\s+פגישה|לקבוע\s+פגישה|קבע\s+תור|לקבוע\s+תור|תקבע\s+פגישה|תקבעי\s+פגישה|תקבע\s+תור|קבע|לקבוע|תקבע|תקבעי|תזמן|לזמן|יש\s+לי)(?=\s|$|:|-)(?:\s+(?:של|על|את|ליומן|ביומן|לי|ליומני))?\s*[:־-]?\s*/i;

  for (let pass = 0; pass < 2; pass++) {
    const nextText = text.replace(prefixCleanupRegex, '').trim();
    if (nextText === text) break;
    text = nextText;
  }

  // Strip standalone calendar keywords
  const calendarCleanup1 = new RegExp(
    `${HEB_START}(?:ב|ל|ה)?(?:יומן|יומני)(?:\\s+גוגל)?${HEB_END}`,
    'gi'
  );
  const calendarCleanup2 = new RegExp(
    `${HEB_START}(?:ב|ל|ה)?לוח\\s+(?:ה)?שנה${HEB_END}`,
    'gi'
  );
  const calendarCleanup3 = new RegExp(`${HEB_START}(?:ב|ל)?קלנדר${HEB_END}`, 'gi');

  text = text
    .replace(calendarCleanup1, ' ')
    .replace(calendarCleanup2, ' ')
    .replace(calendarCleanup3, ' ');

  // Clean trailing/leading punctuation and collapse whitespace
  text = text
    .replace(/^[\s,.:;־-]+|[\s,.:;־-]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // If text starts with "עם ...", make it "פגישה עם ..."
  if (addToCalendar && /^עם\s+/i.test(text)) {
    text = 'פגישה ' + text;
  }

  // Fallback title if all words were parsed as dates/times
  if (!text) {
    if (addToCalendar) {
      text = 'אירוע ביומן';
    } else if (isReminder) {
      text = 'תזכורת קולית חדשה';
    } else {
      text = 'משימה קולית חדשה';
    }
  }

  return {
    title: text,
    date: matchedDate,
    time: matchedTime,
    rawTranscript: raw,
    dateLabel,
    addToCalendar,
    isReminder,
  };
}
