/** Interface texts: updates of the desktop app. */
import type { updateTexts as German } from "../de/update";

export const updateTexts: typeof German = {
  update: {
    // Notice card
    label: "Update",
    available: (version: string) => `Stemmly ${version} is here`,
    availableText: "The new version is downloaded and used after a restart. Your family tree stays as it is.",
    manualText: "Download the new version and install it the way you did the first time. Your family tree stays as it is.",
    install: "Update now",
    openDownload: "Go to the download page",
    whatsNew: "What's new?",
    later: "Later",
    downloading: "Downloading update …",
    downloadingPercent: (percent: number) => `Downloading update … ${percent}%`,
    ready: (version: string) => `Stemmly ${version} is ready`,
    readyText: "To finish, Stemmly restarts once.",
    restart: "Restart",
    installing: "Installing update …",
    failed: "The update did not work",
    failedText: "Check your internet connection and try again. You can also download the new version yourself.",
    retry: "Try again",
    saveFirst: "There are unsaved changes. Save now and restart Stemmly?",

    // “About Stemmly”
    check: "Check for updates",
    checking: "Checking for updates …",
    current: "Stemmly is up to date.",
    checkFailed: "The check did not work. Are you connected to the internet?",
    availableShort: (version: string) => `Version ${version} is available.`,
    show: "Show",
    privacy:
      "To check for updates, Stemmly asks GitHub for the latest version. You can turn this off in the settings.",

    // Settings
    settingsTitle: "Updates",
    autoCheck: "Check for a new version on startup",
    autoCheckHint:
      "To do this, Stemmly asks GitHub for the latest version. Nothing about you or your family tree is sent. Nothing is installed until you agree.",
  },
};
