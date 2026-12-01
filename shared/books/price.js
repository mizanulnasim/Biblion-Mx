// What a delivery's copies cost (rulebook M69), found in this order for
// each line: its price per copy; its own % off the printed price; the
// challan's % on all titles; the challan's "Less" amount, shared across
// the lines by their printed value; else the publisher's usual commission.
// A line more than 2 points off the usual commission must be accepted.

const r2 = (n) => Math.round(n * 100) / 100;
const given = (v) => v !== null && v !== undefined && v !== '';
const LIMIT = 2;

// lines: [{printed_price, qty, unit_cost?, discount_pct?}];
// challan: {discount_pct?, less?}; usual: the publisher's commission (%).
// Returns, line by line: {unit_cost, off (% off printed), source, differs}.
export function challanPrices(lines, challan, usual) {
  const printedTotal = lines.reduce((s, l) => s + (Number(l.printed_price) || 0) * (Number(l.qty) || 0), 0);
  return lines.map((l) => {
    const printed = Number(l.printed_price) || 0;
    let unit;
    let source;
    if (given(l.unit_cost)) {
      unit = Number(l.unit_cost);
      source = 'price';
    } else if (given(l.discount_pct)) {
      unit = printed * (1 - Number(l.discount_pct) / 100);
      source = 'line';
    } else if (given(challan.discount_pct)) {
      unit = printed * (1 - Number(challan.discount_pct) / 100);
      source = 'challan';
    } else if (given(challan.less) && printedTotal) {
      unit = printed - (Number(challan.less) * printed) / printedTotal;
      source = 'less';
    } else {
      unit = printed * (1 - usual / 100);
      source = 'usual';
    }
    const off = printed ? r2((1 - unit / printed) * 100) : 0;
    return { unit_cost: r2(unit), off, source, differs: Math.abs(off - usual) > LIMIT };
  });
}
