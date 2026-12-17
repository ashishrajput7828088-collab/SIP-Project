const DAY_MAP = {
  "0": 0, sun: 0, sunday: 0,
  "1": 1, mon: 1, monday: 1,
  "2": 2, tue: 2, tues: 2, tuesday: 2,
  "3": 3, wed: 3, weds: 3, wednesday: 3,
  "4": 4, thu: 4, thur: 4, thurs: 4, thursday: 4,
  "5": 5, fri: 5, friday: 5,
  "6": 6, sat: 6, saturday: 6,
};

const NON_CLASS_REGEX = /^(?:-|–|—|lunch(?:\s*break)?|break|recess|free|holiday|empty|none|n\/a|nil)$/i;

function normalizeDayOfWeek(value) {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 6) {
    return value;
  }
  if (typeof value === "string") {
    const key = value.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    if (key in DAY_MAP) return DAY_MAP[key];
    for (const [prefix, dayNum] of Object.entries(DAY_MAP)) {
      if (prefix.length >= 3 && key.startsWith(prefix)) return dayNum;
    }
  }
  return null;
}

function parseTimeToMinutes(raw) {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().toUpperCase().replace(/\./g, ":");
  const match = cleaned.match(/^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(AM|PM)?$/);
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = Number(match[2] ?? "0");
  const meridiem = match[3] || "";

  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || minutes < 0 || minutes > 59) {
    return null;
  }

  if (meridiem === "PM" && hours < 12) hours += 12;
  if (meridiem === "AM" && hours === 12) hours = 0;

  // Typical college/school timetables use 1:00..7:00 without PM for afternoon slots
  if (!meridiem && hours >= 1 && hours <= 7) {
    hours += 12;
  }

  if (hours < 0 || hours > 23) return null;
  return { hours, minutes, hasMeridiem: Boolean(meridiem) };
}

function formatHHMM(hours, minutes) {
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function normalizeTimePair(rawStart, rawEnd) {
  const start = parseTimeToMinutes(rawStart);
  const end = parseTimeToMinutes(rawEnd);
  if (!start || !end) return null;

  let startMins = start.hours * 60 + start.minutes;
  let endMins = end.hours * 60 + end.minutes;

  // Handle edge cases like 12:00 to 01:00 where end was parsed as 01:00 AM
  if (endMins <= startMins && !end.hasMeridiem && end.hours < 12) {
    endMins += 12 * 60;
  }

  if (endMins <= startMins || endMins >= 24 * 60) {
    return null;
  }

  return {
    startTime: formatHHMM(Math.floor(startMins / 60), startMins % 60),
    endTime: formatHHMM(Math.floor(endMins / 60), endMins % 60),
  };
}

/**
 * Extracts compact Indian-college cell annotations like:
 * "25252106(RK+VS)(RM-J117)" or "25252105(KT)(RM-J117)(SPFM)"
 */
function enrichClassFields(rawSubject, rawRoom, rawFaculty) {
  let subject = typeof rawSubject === "string" ? rawSubject.trim() : "";
  let room = typeof rawRoom === "string" ? rawRoom.trim() : "";
  let faculty = typeof rawFaculty === "string" ? rawFaculty.trim() : "";

  if (!subject) return { subject: "", room, faculty };

  const parenGroups = [...subject.matchAll(/\(([^)]+)\)/g)].map((m) => m[1].trim());
  if (parenGroups.length > 0 && (!room || !faculty)) {
    const remainingTags = [];
    let baseSubject = subject.replace(/\s*\([^)]+\)/g, "").trim();

    for (const group of parenGroups) {
      if (!room && /^(?:RM[-\s]|ROOM\b|LAB\b|LH[-\s]|CR[-\s]|LT[-\s]|.*LAB$)/i.test(group)) {
        room = group;
      } else if (
        !faculty &&
        /^[A-Z]{2,5}(?:\s*[+/&]\s*[A-Z]{2,5})*$/.test(group) &&
        group !== "SPFM" &&
        group !== "NEC"
      ) {
        faculty = group;
      } else if (!faculty && /PROJECT\s*MENTOR/i.test(group)) {
        faculty = group;
      } else {
        remainingTags.push(`(${group})`);
      }
    }

    subject = [baseSubject, ...remainingTags].filter(Boolean).join(" ").trim();
  }

  return { subject, room, faculty };
}

function normalizeExtractedClasses(rawList) {
  if (!Array.isArray(rawList)) return { classes: [], dropped: 0 };

  const seen = new Set();
  const classes = [];
  let dropped = 0;

  for (const item of rawList) {
    if (!item || typeof item !== "object") {
      dropped += 1;
      continue;
    }

    const dayOfWeek = normalizeDayOfWeek(item.dayOfWeek ?? item.day);
    const times = normalizeTimePair(
      String(item.startTime ?? ""),
      String(item.endTime ?? "")
    );
    const { subject, room, faculty } = enrichClassFields(
      item.subject ?? item.course ?? item.title,
      item.room ?? item.location,
      item.faculty ?? item.teacher ?? item.instructor
    );

    if (!subject || NON_CLASS_REGEX.test(subject) || dayOfWeek === null || !times) {
      dropped += 1;
      continue;
    }

    const dedupeKey = `${dayOfWeek}|${times.startTime}|${times.endTime}|${subject.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    classes.push({
      subject: subject.slice(0, 120),
      dayOfWeek,
      startTime: times.startTime,
      endTime: times.endTime,
      room: room.slice(0, 60),
      faculty: faculty.slice(0, 80),
    });
  }

  classes.sort((a, b) =>
    a.dayOfWeek !== b.dayOfWeek
      ? a.dayOfWeek - b.dayOfWeek
      : a.startTime.localeCompare(b.startTime)
  );

  return { classes, dropped };
}

module.exports = {
  normalizeDayOfWeek,
  normalizeTimePair,
  enrichClassFields,
  normalizeExtractedClasses,
};
