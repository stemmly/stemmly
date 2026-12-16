/**
 * Geschichtliche Ereignisse für die Zeitleiste („mit Weltgeschehen“).
 *
 * Eigene Zusammenstellung für Stemmly (Apache 2.0), Schwerpunkt Mitteleuropa
 * und Auswanderung nach Nordamerika. Neben Kriegen, Seuchen und politischen
 * Umbrüchen stehen Ereignisse, die für die Ahnenforschung wichtig sind:
 * Kirchenbuchpflicht, Kalenderumstellung, Standesämter.
 *
 * Regionen sind Ländercodes wie in `parsePlace` (ISO 3166, „DE“, „US“ …),
 * dazu „EU“ (jedes europäische Land) und „*“ (überall).
 */

import type { Locale } from "./i18n";

export type HistoryCategory = "war" | "politics" | "society" | "disaster" | "records";

export interface HistoryEvent {
  /** Erstes Jahr. */
  from: number;
  /** Letztes Jahr bei Zeiträumen. */
  to?: number;
  regions: string[];
  category: HistoryCategory;
  text: Record<Locale, string>;
}

/** Länder, für die Einträge mit der Region „EU“ gelten. */
export const EUROPEAN_COUNTRIES = new Set([
  "DE", "AT", "CH", "NL", "BE", "LU", "FR", "PL", "CZ", "SK", "HU", "DK", "LT", "LV", "EE", "RU", "IT", "ES",
  "PT", "GB", "IE", "SE", "NO", "FI", "SI", "HR", "RO", "UA", "BY", "LI",
]);

const e = (
  from: number,
  to: number | undefined,
  regions: string[],
  category: HistoryCategory,
  de: string,
  en: string,
): HistoryEvent => ({ from, ...(to !== undefined ? { to } : {}), regions, category, text: { de, en } });

export const HISTORY_EVENTS: HistoryEvent[] = [
  // --- 16. Jahrhundert ---
  e(1517, undefined, ["DE", "AT", "CH"], "society", "Beginn der Reformation (Luthers 95 Thesen)", "Start of the Reformation (Luther's 95 Theses)"),
  e(1524, 1526, ["DE", "AT", "CH"], "war", "Deutscher Bauernkrieg", "German Peasants' War"),
  e(1555, undefined, ["DE", "AT"], "politics", "Augsburger Religionsfrieden", "Peace of Augsburg"),
  e(1563, undefined, ["EU"], "records", "Konzil von Trient schreibt katholische Tauf- und Heiratsbücher vor", "Council of Trent requires Catholic baptism and marriage registers"),
  e(1582, 1584, ["EU"], "records", "Gregorianischer Kalender, zuerst in katholischen Ländern", "Gregorian calendar, first adopted in Catholic countries"),
  // --- 17. Jahrhundert ---
  e(1607, undefined, ["US"], "politics", "Gründung von Jamestown, erste dauerhafte englische Siedlung", "Jamestown founded, first permanent English settlement"),
  e(1618, 1648, ["DE", "AT", "CZ"], "war", "Dreißigjähriger Krieg", "Thirty Years' War"),
  e(1620, undefined, ["US"], "society", "Ankunft der Mayflower in Plymouth", "Mayflower arrives at Plymouth"),
  e(1634, 1635, ["DE"], "disaster", "Pestwelle während des Dreißigjährigen Kriegs", "Plague wave during the Thirty Years' War"),
  e(1648, undefined, ["DE", "AT", "NL", "CH"], "politics", "Westfälischer Frieden", "Peace of Westphalia"),
  e(1679, undefined, ["AT"], "disaster", "Pest in Wien", "Plague in Vienna"),
  e(1683, undefined, ["AT"], "war", "Zweite Belagerung Wiens durch das Osmanische Reich", "Second Ottoman siege of Vienna"),
  e(1683, undefined, ["US", "DE"], "society", "Krefelder Auswanderer gründen Germantown in Pennsylvania", "Emigrants from Krefeld found Germantown, Pennsylvania"),
  e(1688, 1697, ["DE", "FR"], "war", "Pfälzischer Erbfolgekrieg, Verwüstung der Pfalz", "Nine Years' War, devastation of the Palatinate"),
  // --- 18. Jahrhundert ---
  e(1700, undefined, ["DE"], "records", "Evangelische Gebiete übernehmen den gregorianischen Kalender", "Protestant territories adopt the Gregorian calendar"),
  e(1701, 1714, ["DE", "AT", "FR", "NL", "BE"], "war", "Spanischer Erbfolgekrieg", "War of the Spanish Succession"),
  e(1709, undefined, ["EU"], "disaster", "Extrem kalter Winter 1708/09 mit Missernten", "Great Frost of 1708/09 and failed harvests"),
  e(1709, undefined, ["DE", "US"], "society", "Massenauswanderung aus der Pfalz nach England und Amerika", "Mass emigration from the Palatinate to England and America"),
  e(1740, 1748, ["DE", "AT", "CZ"], "war", "Österreichischer Erbfolgekrieg", "War of the Austrian Succession"),
  e(1752, undefined, ["US"], "records", "Britische Kolonien übernehmen den gregorianischen Kalender", "British colonies adopt the Gregorian calendar"),
  e(1754, 1763, ["US"], "war", "Franzosen- und Indianerkrieg", "French and Indian War"),
  e(1756, 1763, ["DE", "AT", "CZ"], "war", "Siebenjähriger Krieg", "Seven Years' War"),
  e(1770, 1772, ["DE", "AT", "CZ", "CH"], "disaster", "Hungersnot nach Missernten in Mitteleuropa", "Famine after failed harvests in Central Europe"),
  e(1772, 1795, ["PL", "DE", "AT"], "politics", "Teilungen Polens", "Partitions of Poland"),
  e(1775, 1783, ["US"], "war", "Amerikanischer Unabhängigkeitskrieg", "American Revolutionary War"),
  e(1776, 1783, ["DE"], "war", "Hessische und andere deutsche Soldaten kämpfen in Amerika für die Briten", "Hessian and other German soldiers fight for Britain in America"),
  e(1776, undefined, ["US"], "politics", "Unabhängigkeitserklärung der Vereinigten Staaten", "United States Declaration of Independence"),
  e(1781, undefined, ["AT", "CZ"], "society", "Toleranzpatent Josephs II.", "Patent of Toleration of Joseph II"),
  e(1789, undefined, ["FR", "EU"], "politics", "Beginn der Französischen Revolution", "Start of the French Revolution"),
  e(1792, undefined, ["FR"], "records", "Frankreich führt Standesamtsregister ein", "France introduces civil registration"),
  e(1792, 1815, ["EU"], "war", "Revolutions- und Napoleonische Kriege", "French Revolutionary and Napoleonic Wars"),
  e(1798, undefined, ["DE"], "records", "Standesamtsregister links des Rheins unter französischer Verwaltung", "Civil registration on the left bank of the Rhine under French rule"),
  e(1798, undefined, ["CH"], "politics", "Helvetische Republik", "Helvetic Republic"),
  // --- 19. Jahrhundert ---
  e(1803, undefined, ["DE"], "politics", "Reichsdeputationshauptschluss: geistliche Gebiete werden aufgelöst", "German Mediatisation: ecclesiastical states are dissolved"),
  e(1803, undefined, ["US"], "politics", "Louisiana-Kauf verdoppelt das Gebiet der USA", "Louisiana Purchase doubles the territory of the USA"),
  e(1806, undefined, ["DE", "AT"], "politics", "Ende des Heiligen Römischen Reichs, Rheinbund", "End of the Holy Roman Empire, Confederation of the Rhine"),
  e(1807, 1811, ["DE"], "society", "Preußische Reformen, Bauernbefreiung", "Prussian reforms, emancipation of the peasants"),
  e(1812, undefined, ["EU"], "war", "Napoleons Russlandfeldzug", "Napoleon's invasion of Russia"),
  e(1813, undefined, ["DE"], "war", "Völkerschlacht bei Leipzig", "Battle of Leipzig"),
  e(1815, undefined, ["DE", "AT"], "politics", "Wiener Kongress, Deutscher Bund", "Congress of Vienna, German Confederation"),
  e(1815, undefined, ["NL", "BE", "LU"], "politics", "Vereinigtes Königreich der Niederlande", "United Kingdom of the Netherlands"),
  e(1816, 1817, ["EU", "US"], "disaster", "„Jahr ohne Sommer“ und Hungersnot nach dem Tambora-Ausbruch", "“Year Without a Summer” and famine after the Tambora eruption"),
  e(1817, undefined, ["DE", "CH", "US"], "society", "Auswanderungswelle nach Amerika nach dem Hungerjahr", "Wave of emigration to America after the famine year"),
  e(1830, undefined, ["BE"], "politics", "Belgien wird unabhängig", "Belgium becomes independent"),
  e(1831, 1832, ["EU"], "disaster", "Erste Cholera-Epidemie in Mitteleuropa", "First cholera epidemic in Central Europe"),
  e(1834, undefined, ["DE"], "society", "Deutscher Zollverein", "German Customs Union (Zollverein)"),
  e(1835, undefined, ["DE"], "society", "Erste deutsche Eisenbahn (Nürnberg–Fürth)", "First German railway (Nuremberg–Fürth)"),
  e(1845, 1849, ["EU"], "disaster", "Kartoffelfäule und Hungerjahre", "Potato blight and famine years"),
  e(1848, 1849, ["DE", "AT", "CZ"], "politics", "Revolution von 1848/49, Frankfurter Nationalversammlung", "Revolutions of 1848/49, Frankfurt Parliament"),
  e(1848, undefined, ["AT", "CZ"], "society", "Aufhebung der Grunduntertänigkeit", "Abolition of serfdom"),
  e(1848, undefined, ["CH"], "politics", "Gründung des Schweizer Bundesstaats", "Founding of the Swiss federal state"),
  e(1848, 1855, ["US"], "society", "Kalifornischer Goldrausch", "California Gold Rush"),
  e(1850, 1859, ["DE", "US"], "society", "Größte Auswanderungswelle nach Nordamerika (Höhepunkt 1854)", "Largest wave of German emigration to North America (peak 1854)"),
  e(1861, 1865, ["US"], "war", "Amerikanischer Bürgerkrieg", "American Civil War"),
  e(1862, undefined, ["US"], "society", "Homestead Act: Siedlerland im Westen", "Homestead Act: land for settlers in the West"),
  e(1865, undefined, ["US"], "politics", "Abschaffung der Sklaverei (13. Zusatzartikel)", "Abolition of slavery (13th Amendment)"),
  e(1866, undefined, ["DE", "AT"], "war", "Deutscher Krieg zwischen Preußen und Österreich", "Austro-Prussian War"),
  e(1867, undefined, ["AT", "CZ", "HU"], "politics", "Österreich-Ungarn entsteht", "Austria-Hungary is formed"),
  e(1870, 1871, ["DE", "FR"], "war", "Deutsch-Französischer Krieg", "Franco-Prussian War"),
  e(1871, undefined, ["DE"], "politics", "Gründung des Deutschen Kaiserreichs", "Founding of the German Empire"),
  e(1876, undefined, ["DE"], "records", "Standesämter im ganzen Deutschen Reich (Preußen seit Oktober 1874)", "Civil registry offices in the whole German Empire (Prussia since 1874)"),
  e(1880, 1893, ["DE", "US"], "society", "Neue Auswanderungswelle nach Amerika (Höhepunkt 1881/82)", "New wave of emigration to America (peak 1881/82)"),
  e(1883, 1889, ["DE"], "society", "Kranken-, Unfall- und Rentenversicherung", "Health, accident and old-age insurance introduced"),
  e(1892, undefined, ["US"], "society", "Einwandererstation Ellis Island öffnet", "Ellis Island immigration station opens"),
  e(1892, undefined, ["DE"], "disaster", "Cholera-Epidemie in Hamburg", "Cholera epidemic in Hamburg"),
  // --- 20. Jahrhundert ---
  e(1914, 1918, ["*"], "war", "Erster Weltkrieg", "First World War"),
  e(1917, undefined, ["US"], "war", "Kriegseintritt der USA", "The USA enters the war"),
  e(1918, 1920, ["*"], "disaster", "Spanische Grippe", "Spanish flu"),
  e(1918, undefined, ["DE"], "politics", "Novemberrevolution, Ende der Monarchie", "November Revolution, end of the monarchy"),
  e(1918, undefined, ["AT"], "politics", "Ausrufung der Republik Österreich", "Republic of Austria proclaimed"),
  e(1918, undefined, ["PL"], "politics", "Polen wird wieder unabhängig", "Poland regains independence"),
  e(1918, undefined, ["CZ", "SK"], "politics", "Gründung der Tschechoslowakei", "Founding of Czechoslovakia"),
  e(1919, undefined, ["DE"], "politics", "Weimarer Republik", "Weimar Republic"),
  e(1923, undefined, ["DE"], "society", "Hyperinflation", "Hyperinflation"),
  e(1924, undefined, ["US"], "society", "Einwanderungsgesetz begrenzt die Einwanderung stark", "Immigration Act sharply restricts immigration"),
  e(1929, 1933, ["*"], "society", "Weltwirtschaftskrise", "Great Depression"),
  e(1933, undefined, ["DE"], "politics", "Nationalsozialisten übernehmen die Macht", "The Nazis seize power"),
  e(1938, undefined, ["AT", "DE"], "politics", "„Anschluss“ Österreichs an das Deutsche Reich", "Annexation of Austria by Germany"),
  e(1938, undefined, ["DE", "AT"], "politics", "Novemberpogrome", "November pogroms (Kristallnacht)"),
  e(1939, 1945, ["*"], "war", "Zweiter Weltkrieg", "Second World War"),
  e(1944, 1950, ["DE", "PL", "CZ"], "society", "Flucht und Vertreibung der Deutschen aus dem Osten", "Flight and expulsion of Germans from the East"),
  e(1948, undefined, ["DE"], "society", "Währungsreform in den Westzonen", "Currency reform in the western zones"),
  e(1949, undefined, ["DE"], "politics", "Gründung der Bundesrepublik und der DDR", "Founding of West Germany and East Germany"),
  e(1953, undefined, ["DE"], "politics", "Volksaufstand in der DDR (17. Juni)", "Uprising in East Germany (17 June)"),
  e(1955, undefined, ["AT"], "politics", "Österreichischer Staatsvertrag", "Austrian State Treaty"),
  e(1961, undefined, ["DE"], "politics", "Bau der Berliner Mauer", "Berlin Wall is built"),
  e(1969, undefined, ["*"], "society", "Erste Mondlandung", "First Moon landing"),
  e(1989, undefined, ["DE", "EU"], "politics", "Fall der Berliner Mauer", "Fall of the Berlin Wall"),
  e(1990, undefined, ["DE"], "politics", "Deutsche Einheit", "German reunification"),
  // --- 21. Jahrhundert ---
  e(2002, undefined, ["DE", "AT", "NL", "BE", "LU", "FR"], "society", "Euro-Bargeld wird eingeführt", "Euro banknotes and coins introduced"),
  e(2020, 2022, ["*"], "disaster", "Covid-19-Pandemie", "COVID-19 pandemic"),
];
