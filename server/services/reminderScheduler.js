const mongoose = require("mongoose");
const crypto = require("crypto");

const Reminder = require("../models/Reminder");
const SessionReminder = require("../models/SessionReminder");
const User = require("../models/User");
const Expo = require("../models/Expo");
const Session = require("../models/Session");

const sendEmail = require("../config/email");

const CHECK_INTERVAL = 30 * 1000;
const PROCESSING_TIMEOUT = 15 * 60 * 1000;
const MAX_BATCH_SIZE = 10;

let schedulerRunning = false;
let schedulerTimer = null;

const escapeHTML = (value) => {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
};

const formatDate = (value) => {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleDateString("en-PK", {
    timeZone: "Asia/Karachi",
    day: "numeric",
    month: "long",
    year: "numeric"
  });
};

const formatDateTime = (value) => {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString("en-PK", {
    timeZone: "Asia/Karachi",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  });
};

const getSessionStart = (session) => {
  if (!session?.date || !session?.startTime) {
    return null;
  }

  const date = new Date(session.date);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const match = String(session.startTime)
    .trim()
    .match(/^(\d{1,2}):([0-5]\d)\s*(AM|PM)?$/i);

  if (!match) {
    return null;
  }

  let hours = Number(match[1]);

  const minutes = match[2];

  const period = match[3]?.toUpperCase();

  if (period) {
    if (hours < 1 || hours > 12) {
      return null;
    }

    hours = hours % 12 + (period === "PM" ? 12 : 0);
  } else if (hours > 23) {
    return null;
  }

  const formattedHours = String(hours).padStart(2, "0");

  const dateString = date.toISOString().slice(0, 10);

  const sessionStart = new Date(
    `${dateString}T${formattedHours}:${minutes}:00+05:00`
  );

  if (Number.isNaN(sessionStart.getTime())) {
    return null;
  }

  return sessionStart;
};

const getExpoDetails = async (reminder) => {
  const expo = await Expo.findById(reminder.expo)
    .select("title venue location startDate endDate status")
    .lean();

  if (!expo || expo.status !== "published") {
    return {
      error: "Published Expo is no longer available."
    };
  }

  const startDate = new Date(expo.startDate);

  if (Number.isNaN(startDate.getTime())) {
    return {
      error: "Invalid Expo start date."
    };
  }

  if (startDate.getTime() <= Date.now()) {
    return {
      error: "Expo has already started."
    };
  }

  return {
    eventType: "Expo",
    title: expo.title,
    expoTitle: expo.title,
    venue: expo.venue || "Not specified",
    location: expo.location || "Not specified",
    date: formatDate(expo.startDate),
    time: "",
    startAt: startDate
  };
};

const getSessionDetails = async (reminder) => {
  const session = await Session.findById(reminder.session)
    .select(
      "expo title date startTime endTime status location"
    )
    .lean();

  if (!session || session.status !== "scheduled") {
    return {
      error: "Scheduled session is no longer available."
    };
  }

  const expo = await Expo.findById(session.expo)
    .select("title venue location status")
    .lean();

  if (!expo || expo.status !== "published") {
    return {
      error: "The session Expo is no longer available."
    };
  }

  const sessionStart = getSessionStart(session);

  if (!sessionStart) {
    return {
      error: "Invalid session start date or time."
    };
  }

  if (sessionStart.getTime() <= Date.now()) {
    return {
      error: "Session has already started."
    };
  }

  return {
    eventType: "Session / Workshop",
    title: session.title,
    expoTitle: expo.title,
    venue: expo.venue || "Not specified",
    location:
      session.location ||
      expo.location ||
      "Not specified",
    date: formatDate(session.date),
    time: [
      session.startTime,
      session.endTime
    ].filter(Boolean).join(" - "),
    startAt: sessionStart
  };
};

const buildReminderEmail = (
  attendee,
  reminder,
  event
) => {
  const attendeeName = escapeHTML(attendee.name);
  const eventType = escapeHTML(event.eventType);
  const eventTitle = escapeHTML(event.title);
  const expoTitle = escapeHTML(event.expoTitle);
  const venue = escapeHTML(event.venue);
  const location = escapeHTML(event.location);
  const eventDate = escapeHTML(event.date);
  const eventTime = escapeHTML(event.time);

  const reminderDate = escapeHTML(
    formatDateTime(reminder.reminderDate)
  );

  const message = escapeHTML(
    reminder.message || "Your event is coming soon."
  );

  return `
    <div style="
      font-family: Arial, sans-serif;
      background: #f4f7fc;
      padding: 25px;
      color: #172033;
    ">
      <div style="
        max-width: 600px;
        margin: auto;
        background: #ffffff;
        border-radius: 12px;
        overflow: hidden;
        border: 1px solid #e2e8f0;
      ">
        <div style="
          background: #102b4e;
          padding: 28px;
          color: #ffffff;
        ">
          <h2 style="margin: 0;">
            EventSphere Management
          </h2>

          <p style="
            margin: 8px 0 0;
            color: #d4e6fa;
          ">
            Attendee Event Reminder
          </p>
        </div>

        <div style="padding: 28px;">
          <h3>Hello ${attendeeName},</h3>

          <p style="line-height: 1.7;">
            This is your scheduled reminder for an upcoming event.
          </p>

          <div style="
            background: #f2f7fd;
            padding: 20px;
            border-radius: 8px;
            margin: 20px 0;
          ">
            <h3 style="
              margin: 0 0 16px;
              color: #126bc6;
            ">
              ${eventTitle}
            </h3>

            <p>
              <strong>Event Type:</strong> ${eventType}
            </p>

            <p>
              <strong>Expo:</strong> ${expoTitle}
            </p>

            <p>
              <strong>Venue:</strong> ${venue}
            </p>

            <p>
              <strong>Location:</strong> ${location}
            </p>

            <p>
              <strong>Event Date:</strong> ${eventDate}
            </p>

            ${
              eventTime
                ? `
                  <p>
                    <strong>Event Time:</strong>
                    ${eventTime} (PKT)
                  </p>
                `
                : ""
            }

            <p>
              <strong>Scheduled Reminder:</strong>
              ${reminderDate} (PKT)
            </p>
          </div>

          <div style="
            padding: 16px;
            border-left: 4px solid #126bc6;
            background: #eff6ff;
            border-radius: 6px;
          ">
            <strong>Your Reminder Message</strong>

            <p style="
              margin: 10px 0 0;
              line-height: 1.7;
              white-space: pre-wrap;
            ">${message}</p>
          </div>

          <p style="
            margin-top: 24px;
            line-height: 1.7;
          ">
            You can manage your reminders through the
            EventSphere Attendee Portal.
          </p>

          <p>
            Regards,<br>
            EventSphere Management Team
          </p>
        </div>

        <div style="
          background: #f4f7fc;
          padding: 16px;
          text-align: center;
          font-size: 12px;
          color: #64748b;
        ">
          This is an automated event reminder.
        </div>
      </div>
    </div>
  `;
};

const claimDueReminder = async (
  Model,
  attendeeFilter
) => {
  const attemptId = crypto.randomUUID();

  const reminder = await Model.findOneAndUpdate(
    {
      ...attendeeFilter,
      status: "active",

      reminderDate: {
        $lte: new Date()
      },

      $or: [
        {
          notificationStatus: "pending"
        },
        {
          notificationStatus: {
            $exists: false
          }
        }
      ]
    },
    {
      $set: {
        notificationStatus: "processing",
        notificationAttemptId: attemptId,
        notificationStartedAt: new Date(),
        notificationSentAt: null,
        notificationError: ""
      }
    },
    {
      returnDocument: "after",
      sort: {
        reminderDate: 1
      },
      runValidators: true
    }
  ).lean();

  return reminder;
};

const finishNotification = async (
  Model,
  reminder,
  status,
  errorMessage = ""
) => {
  await Model.updateOne(
    {
      _id: reminder._id,
      notificationAttemptId: reminder.notificationAttemptId,

      notificationStatus: {
        $in: ["processing", "uncertain"]
      }
    },
    {
      $set: {
        notificationStatus: status,

        notificationSentAt:
          status === "sent"
            ? new Date()
            : null,

        notificationError: errorMessage
      }
    },
    {
      runValidators: true
    }
  );
};

const recoverInterruptedNotifications = async (
  Model,
  attendeeFilter
) => {
  const timeoutDate = new Date(
    Date.now() - PROCESSING_TIMEOUT
  );

  await Model.updateMany(
    {
      ...attendeeFilter,
      notificationStatus: "processing",

      notificationStartedAt: {
        $lte: timeoutDate
      }
    },
    {
      $set: {
        notificationStatus: "uncertain",
        notificationError:
          "Email delivery could not be confirmed after an interrupted notification attempt."
      }
    }
  );
};

const processReminder = async (
  Model,
  reminder,
  kind
) => {
  let attendee;
  let event;

  try {
    attendee = await User.findOne({
      _id: reminder.attendee,
      role: "attendee"
    })
      .select("name email")
      .lean();

    if (!attendee) {
      await finishNotification(
        Model,
        reminder,
        "skipped",
        "Attendee account is no longer available."
      );

      return;
    }

    const email = String(attendee.email || "").trim();

    const validEmail =
      /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email);

    if (!validEmail) {
      await finishNotification(
        Model,
        reminder,
        "failed",
        "Attendee email address is invalid."
      );

      return;
    }

    event =
      kind === "expo"
        ? await getExpoDetails(reminder)
        : await getSessionDetails(reminder);

    if (event.error) {
      await finishNotification(
        Model,
        reminder,
        "skipped",
        event.error
      );

      return;
    }
  } catch (error) {
    await finishNotification(
      Model,
      reminder,
      "failed",
      "Unable to prepare reminder notification."
    );

    console.error(
      "Reminder notification preparation failed."
    );

    return;
  }

  const currentReminder = await Model.findOne({
    _id: reminder._id,

    status: "active",

    reminderDate: reminder.reminderDate,

    notificationStatus: "processing",

    notificationAttemptId:
      reminder.notificationAttemptId
  }).lean();

  if (!currentReminder) {
    await finishNotification(
      Model,
      reminder,
      "skipped",
      "Reminder was changed, completed, cancelled or removed before sending."
    );

    return;
  }

  if (event.startAt.getTime() <= Date.now()) {
    await finishNotification(
      Model,
      reminder,
      "skipped",
      "Event has already started."
    );

    return;
  }

  const subject =
    kind === "expo"
      ? "EventSphere Management - Expo Reminder"
      : "EventSphere Management - Session Reminder";

  const emailHTML = buildReminderEmail(
    attendee,
    currentReminder,
    event
  );

  try {
    await sendEmail({
      to: attendee.email.trim(),
      subject,
      html: emailHTML
    });
  } catch (error) {
    await finishNotification(
      Model,
      reminder,
      "uncertain",
      "Email delivery could not be confirmed."
    );

    console.error(
      "Reminder email delivery could not be confirmed."
    );

    return;
  }

  await finishNotification(
    Model,
    reminder,
    "sent"
  );

  console.log(
    `${kind === "expo" ? "Expo" : "Session"} reminder email sent successfully.`
  );
};

const processReminderCollection = async (
  Model,
  kind,
  attendeeFilter
) => {
  await recoverInterruptedNotifications(
    Model,
    attendeeFilter
  );

  for (let index = 0; index < MAX_BATCH_SIZE; index++) {
    const reminder = await claimDueReminder(
      Model,
      attendeeFilter
    );

    if (!reminder) {
      break;
    }

    await processReminder(
      Model,
      reminder,
      kind
    );
  }
};

const runReminderScheduler = async () => {
  if (
    schedulerRunning ||
    mongoose.connection.readyState !== 1
  ) {
    return;
  }

  schedulerRunning = true;

  try {
    let attendeeFilter = {};

    const testEmail = String(
      process.env.REMINDER_TEST_EMAIL || ""
    )
      .trim()
      .toLowerCase();

    if (testEmail) {
      const testAttendee = await User.findOne({
        email: testEmail,
        role: "attendee"
      })
        .select("_id")
        .lean();

      if (!testAttendee) {
        console.log(
          "Reminder scheduler: Test attendee account not found."
        );

        return;
      }

      attendeeFilter = {
        attendee: testAttendee._id
      };
    }

    await processReminderCollection(
      Reminder,
      "expo",
      attendeeFilter
    );

    await processReminderCollection(
      SessionReminder,
      "session",
      attendeeFilter
    );
  } catch (error) {
    console.error(
      "An error occurred while processing reminder notifications."
    );
  } finally {
    schedulerRunning = false;
  }
};

const startReminderScheduler = () => {
  if (schedulerTimer) {
    return;
  }

  const enabled =
    String(
      process.env.REMINDER_EMAILS_ENABLED || ""
    ).toLowerCase() === "true";

  if (!enabled) {
    console.log(
      "Reminder email scheduler is disabled."
    );

    return;
  }

  console.log(
    "Reminder email scheduler started successfully."
  );

  runReminderScheduler();

  schedulerTimer = setInterval(() => {
    runReminderScheduler();
  }, CHECK_INTERVAL);
};

module.exports = startReminderScheduler;