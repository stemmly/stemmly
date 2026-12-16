/** KI-Unterstützung: Einstellungen und Dialog „Mit KI recherchieren“. */
export const aiTexts = {
  aiSettings: {
    title: "KI-Unterstützung",
    enable: "KI-Unterstützung anzeigen",
    hint:
      "Zeigt bei Personen „Mit KI recherchieren“. Stemmly stellt dann einen Auszug zur Person zusammen – Lebensdaten, Quellen, Familie, Lücken –, den du in einen KI-Chat deiner Wahl einfügst. Lebende Personen sind darin anonymisiert, für sie selbst gibt es keinen Auszug. Vorschläge der KI übernimmst du einzeln über die Vorschau, mit der Quelle „KI-Vorschlag (ungeprüft)“.",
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
  },
};
