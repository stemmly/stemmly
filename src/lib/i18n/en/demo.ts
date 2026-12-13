/** Interface texts: online demo on the homepage (web app without a server, with the sample family). */
import type { demoTexts as German } from "../de/demo";

export const demoTexts: typeof German = {
  demo: {
    loading: "Loading the sample family …",
    loadFailed: "The sample family could not be loaded.",
    retry: "Try again",
    banner:
      "Online demo with an invented family. Try anything you like – changes stay in this browser window and are lost when you close it.",
    download: "Download Stemmly",
    hide: "Hide this notice",
    back: "Website",
    backTitle: "Back to the Stemmly website",
    noPhotos: "You cannot add your own photos in the online demo. The installed app can do that.",
  },
};
