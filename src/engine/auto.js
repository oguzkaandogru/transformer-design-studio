/* Gerilim sınıfından otomatik açıklıklar ve güçten ampirik kaçak kayıplar.
 * Trafo Tasarım Stüdyosu — hesap motoru. Arayüz kodu içermez. */

function umOf(kV) {
  if (kV <= 1.1) return 1.1;
  if (kV <= 3.6) return 3.6;
  if (kV <= 7.2) return 7.2;
  if (kV <= 12) return 12;
  if (kV <= 17.5) return 17.5;
  if (kV <= 24) return 24;
  return 36;
}
const pick = (tbl, um) => tbl[um] ?? tbl[36];
function autoClearances(U1, U2) {
  const umH = umOf(U1 / 1000), umL = umOf(U2 / 1000);
  return {
    aCoreLV: pick({ 1.1: 4.5, 3.6: 6, 7.2: 8, 12: 10, 17.5: 15, 24: 18, 36: 22 }, umL),
    gHVLV: pick({ 3.6: 8, 7.2: 9, 12: 10, 17.5: 11, 24: 12, 36: 13 }, umH),
    cpp: pick({ 7.2: 10, 12: 12, 17.5: 14, 24: 16, 36: 22 }, umH),
    cy: pick({ 7.2: 50, 12: 60, 17.5: 70, 24: 80, 36: 94 }, umH),
    edge: pick({ 12: 30, 17.5: 40, 24: 50, 36: 60 }, umH),
    cts: pick({ 12: 30, 17.5: 40, 24: 55, 36: 85 }, umH),
    ctl: pick({ 12: 40, 17.5: 45, 24: 45, 36: 50 }, umH),
    hE: pick({ 12: 160, 17.5: 170, 24: 175, 36: 180 }, umH),
    hG: 60,
    hgas: pick({ 12: 190, 36: 250 }, umH),
  };
}
function autoEmpirical(S) {
  const tot = 900 * (S / 1000) ** 0.45;
  return { Ptank: 0.55 * tot, Pbush: 0.05 * tot, Plead: 0.40 * tot };
}

export { umOf, pick, autoClearances, autoEmpirical };
