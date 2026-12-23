import i18next from "i18next";
import { initReactI18next } from "react-i18next";

import actikoEn from "./locales/en/actiko.json";
import activityEn from "./locales/en/activity.json";
import commonEn from "./locales/en/common.json";
import contactEn from "./locales/en/contact.json";
import csvEn from "./locales/en/csv.json";
import feedbackEn from "./locales/en/feedback.json";
import goalEn from "./locales/en/goal.json";
import noteEn from "./locales/en/note.json";
import recordingEn from "./locales/en/recording.json";
import settingsEn from "./locales/en/settings.json";
import statsEn from "./locales/en/stats.json";
import subscriptionEn from "./locales/en/subscription.json";
import taskEn from "./locales/en/task.json";
import tutorialEn from "./locales/en/tutorial.json";
import validationEn from "./locales/en/validation.json";
import actikoJa from "./locales/ja/actiko.json";
import activityJa from "./locales/ja/activity.json";
import commonJa from "./locales/ja/common.json";
import contactJa from "./locales/ja/contact.json";
import csvJa from "./locales/ja/csv.json";
import feedbackJa from "./locales/ja/feedback.json";
import goalJa from "./locales/ja/goal.json";
import noteJa from "./locales/ja/note.json";
import recordingJa from "./locales/ja/recording.json";
import settingsJa from "./locales/ja/settings.json";
import statsJa from "./locales/ja/stats.json";
import subscriptionJa from "./locales/ja/subscription.json";
import taskJa from "./locales/ja/task.json";
import tutorialJa from "./locales/ja/tutorial.json";
import validationJa from "./locales/ja/validation.json";
import "./types";

export const defaultNS = "common" as const;

const allNS = [
  "common",
  "validation",
  "activity",
  "goal",
  "feedback",
  "task",
  "stats",
  "settings",
  "subscription",
  "csv",
  "actiko",
  "recording",
  "contact",
  "note",
  "tutorial",
] as const;

export const resources = {
  ja: {
    common: commonJa,
    validation: validationJa,
    activity: activityJa,
    goal: goalJa,
    feedback: feedbackJa,
    task: taskJa,
    stats: statsJa,
    settings: settingsJa,
    subscription: subscriptionJa,
    csv: csvJa,
    actiko: actikoJa,
    recording: recordingJa,
    contact: contactJa,
    note: noteJa,
    tutorial: tutorialJa,
  },
  en: {
    common: commonEn,
    validation: validationEn,
    activity: activityEn,
    goal: goalEn,
    feedback: feedbackEn,
    task: taskEn,
    stats: statsEn,
    settings: settingsEn,
    subscription: subscriptionEn,
    csv: csvEn,
    actiko: actikoEn,
    recording: recordingEn,
    contact: contactEn,
    note: noteEn,
    tutorial: tutorialEn,
  },
} as const;

type I18nPlugin = Parameters<typeof i18next.use>[0];

type InitOptions = {
  lng?: string;
  plugins?: I18nPlugin[];
  detection?: Record<string, unknown>;
  onLanguageChanged?: (lng: string) => void;
};

export function initI18n(options?: InitOptions) {
  let instance = i18next.use(initReactI18next);
  for (const plugin of options?.plugins ?? []) {
    instance = instance.use(plugin);
  }
  if (options?.onLanguageChanged) {
    const cb = options.onLanguageChanged;
    i18next.on("languageChanged", cb);
  }
  return instance.init({
    resources,
    lng: options?.lng,
    fallbackLng: "ja",
    defaultNS,
    ns: [...allNS],
    interpolation: { escapeValue: false },
    detection: options?.detection,
  });
}

export { i18next };
