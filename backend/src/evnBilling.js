/**
 * Sample 6-tier tariff from the original project; not a verified current tariff.
 */

const EVN_TIERS = [
  { tier: 1, range: '0 - 50 kWh', max: 50, price: 1893 },
  { tier: 2, range: '51 - 100 kWh', max: 50, price: 1956 },
  { tier: 3, range: '101 - 200 kWh', max: 100, price: 2271 },
  { tier: 4, range: '201 - 300 kWh', max: 100, price: 2860 },
  { tier: 5, range: '301 - 400 kWh', max: 100, price: 3197 },
  { tier: 6, range: '> 400 kWh', max: Infinity, price: 3302 }
];

function calculateEvnBill(totalKwh) {
  totalKwh = Number.isFinite(totalKwh) ? Math.max(0, totalKwh) : 0;
  let remaining = totalKwh;
  let subtotal = 0;
  const breakdown = [];

  for (const tier of EVN_TIERS) {
    if (remaining <= 0) {
      breakdown.push({
        tier: tier.tier,
        range: tier.range,
        price: tier.price,
        kwh: 0,
        amount: 0
      });
      continue;
    }

    const tierKwh = Math.min(remaining, tier.max);
    const amount = Math.round(tierKwh * tier.price);
    subtotal += amount;
    remaining -= tierKwh;

    breakdown.push({
      tier: tier.tier,
      range: tier.range,
      price: tier.price,
      kwh: Number(tierKwh.toFixed(2)),
      amount
    });
  }

  const vat = Math.round(subtotal * 0.08); // 8% VAT
  const total = subtotal + vat;

  return {
    totalKwh: Number(totalKwh.toFixed(3)),
    subtotal,
    vat,
    total,
    breakdown
  };
}

module.exports = {
  EVN_TIERS,
  calculateEvnBill
};
