
const cron = require("node-cron");
const webPush = require("web-push");
const TimetableClass = require("../models/TimetableClass");
const PushSubscription = require("../models/PushSubscription");
const User = require("../models/User");

const TIME_ZONE = "Asia/Kolkata";

function getLocalParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  const dayNumbers = {
    Sun: 0, Mon: 1, Tue: 2, Wed: 3,
    Thu: 4, Fri: 5, Sat: 6,
  };

  return {
    dateKey: `${values.year}-${values.month}-${values.day}`,
    dayOfWeek: dayNumbers[values.weekday],
    hour: Number(values.hour),
    minute: Number(values.minute),
  };
}

function configurePush() {
  if (
    !process.env.VAPID_PUBLIC_KEY ||
    !process.env.VAPID_PRIVATE_KEY ||
    !process.env.VAPID_SUBJECT
  ) {
    throw new Error("VAPID configuration is missing.");
  }

  webPush.setVapidDetails(
    process.env.VAPID_SUBJECT,
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );
}

async function sendClassReminders() {
  const now = getLocalParts();
  const nowMinutes = now.hour * 60 + now.minute;

  const classes = await TimetableClass.find({
    active: true,
    dayOfWeek: now.dayOfWeek,
  }).sort({ startTime: 1 });

  // Group classes by user to identify each student's first class of the day
  const byUser = new Map();
  for (const item of classes) {
    const uid = String(item.userId);
    if (!byUser.has(uid)) byUser.set(uid, []);
    byUser.get(uid).push(item);
  }

  for (const [uid, userClasses] of byUser.entries()) {
    const userDoc = await User.findById(uid).select("notificationSettings").lean();
    const settings = userDoc?.notificationSettings || {};
    if (settings.enabled === false) continue;

    const firstLead = Number.isFinite(settings.firstClassLeadMinutes)
      ? settings.firstClassLeadMinutes
      : 60;
    const classLead = Number.isFinite(settings.classLeadMinutes)
      ? settings.classLeadMinutes
      : 10;
    const repeat10 = settings.repeatEvery10MinFirstClass !== false;

    const subscriptions = await PushSubscription.find({ userId: uid });
    if (!subscriptions.length) continue;

    for (let idx = 0; idx < userClasses.length; idx++) {
      const item = userClasses[idx];
      const isFirstClass = idx === 0;
      const [startHour, startMinute] = item.startTime.split(":").map(Number);
      const startMinutes = startHour * 60 + startMinute;
      const diff = startMinutes - nowMinutes;

      if (diff <= 0) continue;

      let shouldNotify = false;
      if (isFirstClass) {
        if (firstLead > 0 && diff === firstLead) {
          shouldNotify = true;
        } else if (
          repeat10 &&
          firstLead > 0 &&
          diff < firstLead &&
          diff >= classLead &&
          diff % 10 === 0
        ) {
          shouldNotify = true;
        } else if (classLead > 0 && diff === classLead) {
          shouldNotify = true;
        }
      } else if (classLead > 0 && diff === classLead) {
        shouldNotify = true;
      }

      if (!shouldNotify) continue;

      const reminderKey = `${now.dateKey}-${item._id}-${diff}m`;
      if (item.sentReminderKeys.includes(reminderKey)) continue;

      const label = diff >= 60 ? `${Math.round(diff / 60)} hour` : `${diff} minutes`;
      let allSent = true;

      for (const savedSubscription of subscriptions) {
        try {
          await webPush.sendNotification(
            savedSubscription.subscription,
            JSON.stringify({
              title: `${isFirstClass ? "First Class" : "Class"} in ${label}: ${item.subject}`,
              body: `${item.startTime}–${item.endTime}${item.room ? ` · Room ${item.room}` : ""}`,
              url: "/timetable",
              tag: reminderKey,
            }),
            { TTL: 3600, urgency: "high" }
          );
        } catch (error) {
          console.error("Push delivery error:", error.statusCode, error.message);
          if ([401, 403, 404, 410].includes(error.statusCode)) {
            await PushSubscription.deleteOne({ _id: savedSubscription._id });
          } else {
            allSent = false;
          }
        }
      }

      if (allSent) {
        await TimetableClass.updateOne(
          { _id: item._id },
          { $addToSet: { sentReminderKeys: reminderKey } }
        );
      }
    }
  }
}

function startClassReminderScheduler() {
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY || !process.env.VAPID_SUBJECT) {
    console.warn("Class push scheduler not started: VAPID configuration is incomplete. API server will continue running.");
    return false;
  }

  try {
    configurePush();
  } catch (error) {
    console.error("Class push scheduler not started:", error.message);
    return false;
  }

  cron.schedule("* * * * *", async () => {
    try {
      await sendClassReminders();
    } catch (error) {
      console.error("Class reminder scheduler error:", error);
    }
  }, { timezone: TIME_ZONE });

  console.log("Class reminder scheduler started (Asia/Kolkata).");
  return true;
}

module.exports = { startClassReminderScheduler };
