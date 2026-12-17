import type { aiTexts as De } from "../de/ai";

export const aiTexts: typeof De = {
  aiSettings: {
    title: "AI assistance",
    enable: "Show AI assistance",
    hint:
      "Shows “Research with AI” for people. Stemmly then puts together an excerpt about the person – life events, sources, family, gaps – that you paste into an AI chat of your choice. Living people are anonymized in it, and there is no excerpt for a living person themselves. You accept the AI's suggestions one by one in the preview, with the source “AI suggestion (unverified)”.",
    keyTitle: "Ask an AI directly (your own API key)",
    keyHint:
      "With your own API key, Stemmly asks the AI directly, without going through a chat – for example Claude by Anthropic. Usage is billed to your account with the provider; for Claude, Stemmly shows a cost estimate first. Keys are kept in your system's keychain, not in a file.",
    provider: "Provider",
    customProvider: "Other service (OpenAI-compatible)",
    customHint:
      "For services with an OpenAI-compatible API, such as OpenRouter, a company server or an AI running on this computer (Ollama: http://localhost:11434/v1, LM Studio: http://localhost:1234/v1). If the AI runs on this computer, the data does not leave it.",
    customUrl: "API address",
    customKeyOptional: "API key (if required)",
    customConfirm: "Stemmly is about to send AI assistance requests – excerpts from your family tree, with living people anonymized – to this address. Do you agree?",
    customStored: (url) => `Set up: ${url}`,
    keyGet: (provider) => `Create a key at ${provider}`,
    keyStored: "A key is stored.",
    keyNone: "No key stored.",
    keyField: "API key",
    keySave: "Save key",
    customSave: "Set up service",
    keyDelete: "Remove key",
    customDelete: "Remove service",
    keySaved: "The key is saved in the keychain.",
    keyDeleted: "The key has been removed.",
    model: "Model",
    modelHint: "The model's ID at the provider. “Load models” asks which ones your key may use.",
    modelLoad: "Load models",
    modelsLoaded: (n) => `${n} ${n === 1 ? "model" : "models"} found.`,
    webSearchOnlyClaude: "For a research plan, only Claude searches the web itself; with other providers the plan is based on the model's own knowledge.",
  },
  mcp: {
    title: "AI programs on this computer (MCP)",
    hint:
      "Lets AI programs on this computer that support the open Model Context Protocol (MCP) – such as Claude Desktop – read the family tree that is currently open and suggest changes, only while Stemmly is running. Living people are anonymized; suggestions appear here in the review and are only imported when you agree.",
    enable: "Allow access for AI programs",
    running: (client) => (client ? `Ready – connected to ${client}.` : "Ready – waiting for an AI program."),
    stopped: "Off.",
    bundle: "Save extension for Claude Desktop…",
    bundleHint: "Double-clicking the saved file installs the extension in Claude Desktop (and other programs that support MCP bundles).",
    bundleSaved: "The extension has been saved.",
    other: "Set up other MCP programs",
    otherHint:
      "For programs without MCP bundles: Stemmly puts a small bridge in place (requires Node.js). Add this entry to the program's MCP settings – usually an “mcpServers” section in its configuration file.",
    otherCopy: "Copy entry",
    otherCopied: "Copied",
    log: "Recent requests",
    logEmpty: "No requests yet.",
    reviewOpen: "A review is already open in Stemmly. The user needs to finish it first.",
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
    direct: "Or: ask an AI directly",
    directHint: (provider, model) => `The request goes to ${provider}, model ${model}, using your own API key. Living people are anonymized.`,
    directNoKey: "With your own API key, Stemmly can also ask an AI such as Claude directly – under Settings → AI assistance.",
    directNoModel: "Please choose a model first under Settings → AI assistance.",
    image: "Image of the certificate or entry",
    imageMissing: "Please choose the image first.",
    imageUnreadable: "The image cannot be read.",
    customShort: "AI",
    ask: (short) => `Ask ${short}`,
    askConfirm: (o) =>
      `The text goes to ${o.provider}, model ${o.model}: ${o.counted ? "" : "about "}${o.tokens.toLocaleString("en-GB")} input tokens.` +
      (o.web ? ` Claude may search the web up to ${o.webSearches === 1 ? "once" : `${o.webSearches} times`}${o.domains ? ` – only on the ${o.domains} sites of your search sites` : ""}.` : "") +
      "\n\n" +
      (o.cost ? `Estimated cost: about ${o.cost} (billed to your account with the provider).` : "The cost depends on your plan with the provider.") +
      "\n\nAsk now?",
    costWarning: (limit) => `Note: this request will probably cost more than ${limit}.`,
    customTaskHint: (base) => `Your own task (like “${base}”)`,
    working: "The AI is working – this can take a minute or two …",
    answered: (model, cost, tokens) =>
      `Answer from ${model}${cost ? ` (about ${cost})` : tokens ? ` (${tokens.toLocaleString("en-GB")} tokens)` : ""}. Read it, then review the suggestions.`,
    refused: (short) => `${short} declined this request. Rephrase it or use the chat route.`,
    tooLong: "The request took too long. Please try again.",
    keyRejected: (provider) => `${provider} rejected the API key. Please check it in the settings.`,
    rateLimited: "Too many requests in a short time. Please try again in a moment.",
    network: (provider) => `No connection to ${provider}. Please check your internet connection.`,
    apiError: (provider, status, message) => `${provider} reports an error (${status}): ${message}`,
  },
};
