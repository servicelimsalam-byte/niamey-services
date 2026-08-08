// Estimation tarifaire : forfait de base du service + 100 F CFA/km au-delà de 5 km.
// L'estimation est indicative ; le montant final est validé par la mission/le paiement.
export function estimatePrice(basePrice: number, distanceKm = 0): number {
  const excess = Math.max(0, distanceKm - 5);
  return Math.round((basePrice + excess * 100) * 100) / 100;
}
