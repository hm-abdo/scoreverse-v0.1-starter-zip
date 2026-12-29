/**
 * Starting points for a watchlist: company names, tickers and broad sectors only, no figures.
 * Written from general knowledge, so the interface asks the user to confirm them on the exchange's website.
 */
export const MOROCCAN_COMPANIES: { symbol: string; name: string; sector: string }[] = [
  { symbol: "ATW", name: "Attijariwafa bank", sector: "Banking" },
  { symbol: "BCP", name: "Banque Centrale Populaire", sector: "Banking" },
  { symbol: "BOA", name: "Bank of Africa", sector: "Banking" },
  { symbol: "CIH", name: "CIH Bank", sector: "Banking" },
  { symbol: "IAM", name: "Maroc Telecom", sector: "Telecommunications" },
  { symbol: "WAA", name: "Wafa Assurance", sector: "Insurance" },
  { symbol: "LHM", name: "LafargeHolcim Maroc", sector: "Building materials" },
  { symbol: "CMA", name: "Ciments du Maroc", sector: "Building materials" },
  { symbol: "MNG", name: "Managem", sector: "Mining" },
  { symbol: "SMI", name: "Société Métallurgique d'Imiter", sector: "Mining" },
  { symbol: "TQM", name: "Taqa Morocco", sector: "Energy" },
  { symbol: "GAZ", name: "Afriquia Gaz", sector: "Energy" },
  { symbol: "TMA", name: "TotalEnergies Marketing Maroc", sector: "Energy" },
  { symbol: "MSA", name: "Marsa Maroc", sector: "Ports" },
  { symbol: "CSR", name: "Cosumar", sector: "Food" },
  { symbol: "LES", name: "Lesieur Cristal", sector: "Food" },
  { symbol: "LBV", name: "Label Vie", sector: "Retail" },
  { symbol: "HPS", name: "Hightech Payment Systems", sector: "Technology" },
  { symbol: "AKT", name: "Akdital", sector: "Healthcare" },
  { symbol: "ADH", name: "Douja Promotion Groupe Addoha", sector: "Real estate" },
  { symbol: "TGC", name: "TGCC", sector: "Construction" },
];

/** CoinGecko identifiers, used by the optional price download. */
export const CRYPTO_ASSETS = [
  { symbol: "BTC", name: "Bitcoin", coingecko: "bitcoin" },
  { symbol: "ETH", name: "Ethereum", coingecko: "ethereum" },
];
