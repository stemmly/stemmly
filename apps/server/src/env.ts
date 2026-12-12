/**
 * Lädt .env in process.env (Node ≥ 20.12 bietet loadEnvFile nativ, daher keine
 * dotenv-Abhängigkeit). Muss als allererster Import geladen werden, damit die
 * DB-Verbindung die Variablen bereits sieht.
 */
try {
  process.loadEnvFile(new URL("../.env", import.meta.url));
} catch {
  // Keine .env vorhanden — dann gelten die bereits gesetzten Umgebungsvariablen.
}
