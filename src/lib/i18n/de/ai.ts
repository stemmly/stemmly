/** KI-Unterstützung: Einstellungen und Dialog „Mit KI recherchieren“. */
export const aiTexts = {
  aiSettings: {
    title: "KI-Unterstützung",
    enable: "KI-Unterstützung anzeigen",
    hint:
      "Zeigt bei Personen „Mit KI recherchieren“. Stemmly stellt dann einen Auszug zur Person zusammen – Lebensdaten, Quellen, Familie, Lücken –, den du in einen KI-Chat deiner Wahl einfügst. Lebende Personen sind darin anonymisiert, für sie selbst gibt es keinen Auszug. Vorschläge der KI übernimmst du einzeln über die Vorschau, mit der Quelle „KI-Vorschlag (ungeprüft)“.",
    keyTitle: "KI direkt fragen (eigener API-Schlüssel)",
    keyHint:
      "Mit einem eigenen API-Schlüssel fragt Stemmly die KI direkt, ohne Umweg über einen Chat – zum Beispiel Claude von Anthropic. Abgerechnet wird über dein Konto beim Anbieter; bei Claude zeigt Stemmly vorher eine Kostenschätzung. Schlüssel liegen im Schlüsselbund deines Systems, nicht in einer Datei.",
    provider: "Anbieter",
    customProvider: "Anderer Dienst (OpenAI-kompatibel)",
    customHint:
      "Für Dienste mit OpenAI-kompatibler Schnittstelle, etwa OpenRouter, ein Firmenserver oder eine KI auf diesem Rechner (Ollama: http://localhost:11434/v1, LM Studio: http://localhost:1234/v1). Läuft die KI auf diesem Rechner, verlassen die Angaben ihn nicht.",
    customUrl: "Adresse der Schnittstelle",
    customKeyOptional: "API-Schlüssel (falls nötig)",
    customConfirm: "Stemmly soll Anfragen der KI-Unterstützung – Auszüge aus deinem Stammbaum, lebende Personen anonymisiert – an diese Adresse schicken. Einverstanden?",
    customStored: (url: string) => `Eingerichtet: ${url}`,
    keyGet: (provider: string) => `Schlüssel bei ${provider} anlegen`,
    keyStored: "Ein Schlüssel ist hinterlegt.",
    keyNone: "Kein Schlüssel hinterlegt.",
    keyField: "API-Schlüssel",
    keySave: "Schlüssel speichern",
    customSave: "Dienst einrichten",
    keyDelete: "Schlüssel entfernen",
    customDelete: "Dienst entfernen",
    keySaved: "Der Schlüssel ist im Schlüsselbund gespeichert.",
    keyDeleted: "Der Schlüssel ist entfernt.",
    model: "Modell",
    modelHint: "Die Kennung des Modells beim Anbieter. „Modelle laden“ fragt ab, welche dein Schlüssel nutzen darf.",
    modelLoad: "Modelle laden",
    modelsLoaded: (n: number) => `${n} ${n === 1 ? "Modell" : "Modelle"} gefunden.`,
    webSearchOnlyClaude: "Beim Rechercheplan sucht nur Claude selbst im Internet; mit anderen Anbietern entsteht der Plan aus dem Wissen des Modells.",
  },
  mcp: {
    title: "KI-Programme auf diesem Rechner (MCP)",
    hint:
      "Erlaubt KI-Programmen auf diesem Rechner, die das offene Model Context Protocol (MCP) beherrschen – etwa Claude Desktop –, den gerade geöffneten Stammbaum zu lesen und Änderungen vorzuschlagen, nur solange Stemmly läuft. Lebende Personen sind anonymisiert; Vorschläge erscheinen hier in der Vorschau und werden erst übernommen, wenn du zustimmst.",
    enable: "Zugriff für KI-Programme erlauben",
    running: (client: string | null) => (client ? `Bereit – verbunden mit ${client}.` : "Bereit – wartet auf ein KI-Programm."),
    stopped: "Aus.",
    bundle: "Erweiterung für Claude Desktop speichern…",
    bundleHint: "Ein Doppelklick auf die gespeicherte Datei installiert die Erweiterung in Claude Desktop (und anderen Programmen, die MCP-Bundles kennen).",
    bundleSaved: "Die Erweiterung ist gespeichert.",
    other: "Andere MCP-Programme einrichten",
    otherHint:
      "Für Programme ohne MCP-Bundles: Stemmly legt eine kleine Brücke ab (braucht Node.js). Trage diesen Eintrag in die MCP-Einstellungen des Programms ein – meist ein Abschnitt „mcpServers“ in dessen Konfigurationsdatei.",
    otherCopy: "Eintrag kopieren",
    otherCopied: "Kopiert",
    log: "Zuletzt abgerufen",
    logEmpty: "Noch keine Abrufe.",
    reviewOpen: "In Stemmly ist bereits eine Vorschau offen. Der Nutzer muss sie erst abschließen.",
  },
  aiDialog: {
    title: (name: string) => `Mit KI recherchieren: ${name}`,
    open: "Mit KI recherchieren…",
    living: "Diese Person lebt vermutlich noch. Zu ihrem Schutz stellt Stemmly für sie keinen Auszug für eine KI zusammen.",
    stepTask: "1. Was soll die KI tun?",
    tasks: {
      research: { label: "Rechercheplan", hint: "Welche Quellen könnten die Lücken schließen, und wo liegen sie?" },
      issues: { label: "Unstimmigkeiten erklären", hint: "Was steckt hinter den Prüfhinweisen, und wie lässt es sich klären?" },
      story: { label: "Lebensgeschichte entwerfen", hint: "Ein Textentwurf nur aus den belegten Angaben." },
      transcribe: { label: "Dokument transkribieren", hint: "Eine Urkunde oder einen Kirchenbucheintrag lesen – das Bild hängst du im Chat an." },
    },
    stepCopy: "2. Text kopieren und in den KI-Chat einfügen",
    copy: "In die Zwischenablage kopieren",
    copied: "Kopiert",
    copyHint:
      "Füge den Text in einen KI-Chat ein, zum Beispiel Claude oder ChatGPT. Dabei gehen die Angaben an den Anbieter dieses Chats; lebende Personen sind anonymisiert.",
    transcribeHint: "Hänge im Chat zusätzlich das Foto der Urkunde bzw. des Kirchenbucheintrags an.",
    stepAnswer: "3. Antwort der KI hier einfügen",
    answerPlaceholder: "Die ganze Antwort einfügen – Stemmly sucht den Block mit den Vorschlägen heraus.",
    review: "Vorschläge prüfen",
    skipped: (n: number) => `${n} ${n === 1 ? "Vorschlag war" : "Vorschläge waren"} unvollständig und ${n === 1 ? "wird" : "werden"} übergangen.`,
    errors: {
      noBlock: "In der Antwort steht kein Block mit Vorschlägen. Bitte die KI, ihre Vorschläge im verlangten JSON-Format zu wiederholen.",
      invalidJson: "Der Block mit den Vorschlägen ist nicht vollständig oder fehlerhaft. Bitte die KI, ihn noch einmal vollständig auszugeben.",
      wrongPerson: "Die Vorschläge gehören zu einer anderen Person. Öffne den Dialog bei der richtigen Person.",
      empty: "Die KI hat nichts zum Übernehmen vorgeschlagen.",
    },
    direct: "Oder: KI direkt fragen",
    directHint: (provider: string, model: string) => `Die Anfrage geht über deinen eigenen API-Schlüssel an ${provider}, Modell ${model}. Lebende Personen sind anonymisiert.`,
    directNoKey: "Mit einem eigenen API-Schlüssel fragt Stemmly eine KI wie Claude auch direkt – unter Einstellungen → KI-Unterstützung.",
    directNoModel: "Bitte zuerst unter Einstellungen → KI-Unterstützung ein Modell wählen.",
    image: "Bild der Urkunde bzw. des Eintrags",
    imageMissing: "Bitte zuerst das Bild wählen.",
    imageUnreadable: "Das Bild lässt sich nicht lesen.",
    /** Kurzname eines eigenen Dienstes auf Knöpfen („KI fragen“). */
    customShort: "KI",
    ask: (short: string) => `${short} fragen`,
    askConfirm: (o: { provider: string; model: string; tokens: number; counted: boolean; cost: string | null; web: boolean; webSearches: number; domains: number }) =>
      `Der Text geht an ${o.provider}, Modell ${o.model}: ${o.counted ? "" : "ca. "}${o.tokens.toLocaleString("de-DE")} Token Eingabe.` +
      (o.web ? ` Claude darf dabei bis zu ${o.webSearches === 1 ? "einmal" : o.webSearches === 5 ? "fünfmal" : `${o.webSearches}-mal`} im Internet suchen${o.domains ? ` – nur auf den ${o.domains} Seiten deiner Suchziele` : ""}.` : "") +
      "\n\n" +
      (o.cost ? `Geschätzte Kosten: ca. ${o.cost} (abgerechnet über dein Konto beim Anbieter).` : "Die Kosten richten sich nach dem Tarif deines Kontos beim Anbieter.") +
      "\n\nJetzt fragen?",
    costWarning: (limit: string) => `Achtung: Diese Anfrage kostet voraussichtlich mehr als ${limit}.`,
    customTaskHint: (base: string) => `Eigene Aufgabe (wie „${base}“)`,
    working: "Die KI arbeitet – das kann eine bis zwei Minuten dauern …",
    answered: (model: string, cost: string | null, tokens: number | null) =>
      `Antwort von ${model}${cost ? ` (ca. ${cost})` : tokens ? ` (${tokens.toLocaleString("de-DE")} Token)` : ""}. Lies sie durch und prüfe dann die Vorschläge.`,
    refused: (short: string) => `${short} hat diese Anfrage abgelehnt. Formuliere sie anders oder nutze den Weg über einen Chat.`,
    tooLong: "Die Anfrage dauerte zu lange. Bitte noch einmal versuchen.",
    keyRejected: (provider: string) => `${provider} hat den API-Schlüssel abgelehnt. Bitte in den Einstellungen prüfen.`,
    rateLimited: "Zu viele Anfragen in kurzer Zeit. Bitte gleich noch einmal versuchen.",
    network: (provider: string) => `Keine Verbindung zu ${provider}. Bitte die Internetverbindung prüfen.`,
    apiError: (provider: string, status: number, message: string) => `${provider} meldet einen Fehler (${status}): ${message}`,
  },
};
