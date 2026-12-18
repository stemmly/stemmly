/**
 * Schrift für PDFs mit beliebigen Zeichen (Umlaute, †, Akzente):
 * Noto Serif (SIL Open Font License), eingebettet in jsPDF.
 */
import type { jsPDF as JsPdf } from "jspdf";
import regularUrl from "@expo-google-fonts/noto-serif/400Regular/NotoSerif_400Regular.ttf?url";
import boldUrl from "@expo-google-fonts/noto-serif/700Bold/NotoSerif_700Bold.ttf?url";
import italicUrl from "@expo-google-fonts/noto-serif/400Regular_Italic/NotoSerif_400Regular_Italic.ttf?url";

export const PDF_FONT = "NotoSerif";

async function fontBase64(url: string): Promise<string> {
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Bettet Noto Serif (normal, fett, kursiv) als `PDF_FONT` ein. */
export async function embedNotoSerif(pdf: JsPdf): Promise<void> {
  const [reg, bold, ital] = await Promise.all([fontBase64(regularUrl), fontBase64(boldUrl), fontBase64(italicUrl)]);
  pdf.addFileToVFS("NotoSerif-Regular.ttf", reg);
  pdf.addFont("NotoSerif-Regular.ttf", PDF_FONT, "normal");
  pdf.addFileToVFS("NotoSerif-Bold.ttf", bold);
  pdf.addFont("NotoSerif-Bold.ttf", PDF_FONT, "bold");
  pdf.addFileToVFS("NotoSerif-Italic.ttf", ital);
  pdf.addFont("NotoSerif-Italic.ttf", PDF_FONT, "italic");
}
