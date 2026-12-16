import type { aiTexts as De } from "../de/ai";

export const aiTexts: typeof De = {
  aiSettings: {
    title: "AI assistance",
    enable: "Show AI assistance",
    hint:
      "Shows “Research with AI” for people. Stemmly then puts together an excerpt about the person – life events, sources, family, gaps – that you paste into an AI chat of your choice. Living people are anonymized in it, and there is no excerpt for a living person themselves. You accept the AI's suggestions one by one in the preview, with the source “AI suggestion (unverified)”.",
  },
  aiDialog: {
    title: (name) => `Research with AI: ${name}`,
    open: "Research with AI…",
    living: "This person is probably still alive. To protect them, Stemmly does not put together an excerpt for an AI.",
    stepTask: "1. What should the AI do?",
    tasks: {
      research: { label: "Research plan", hint: "Which sources could fill the gaps, and where are they?" },
      issues: { label: "Explain inconsistencies", hint: "What is behind the warnings, and how can it be resolved?" },
      story: { label: "Draft a life story", hint: "A draft text based only on the recorded details." },
      transcribe: { label: "Transcribe a document", hint: "Read a certificate or church record entry – you attach the image in the chat." },
    },
    stepCopy: "2. Copy the text and paste it into the AI chat",
    copy: "Copy to clipboard",
    copied: "Copied",
    copyHint:
      "Paste the text into an AI chat, for example Claude or ChatGPT. The details go to the provider of that chat; living people are anonymized.",
    transcribeHint: "In the chat, also attach the photo of the certificate or church record entry.",
    stepAnswer: "3. Paste the AI's answer here",
    answerPlaceholder: "Paste the whole answer – Stemmly picks out the block with the suggestions.",
    review: "Review suggestions",
    skipped: (n) => `${n} ${n === 1 ? "suggestion was" : "suggestions were"} incomplete and will be skipped.`,
    errors: {
      noBlock: "The answer contains no block with suggestions. Ask the AI to repeat its suggestions in the requested JSON format.",
      invalidJson: "The block with the suggestions is incomplete or broken. Ask the AI to output it again in full.",
      wrongPerson: "The suggestions belong to a different person. Open the dialog for the right person.",
      empty: "The AI did not suggest anything to import.",
    },
  },
};
