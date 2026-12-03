// A stock movement's part in the running totals of book stock (rulebook
// 25). Only movements that count (active) have any.
//   q|book           copies on hand
//   p|book|price     copies at a printed price ('' : the title's own, for
//                    movements from before prices were kept)
//   cq|book, cc|book copies received (and opening stock) and their cost in
//                    paisa: the average cost per copy is cc ÷ cq ÷ 100
//   dr|book          what its deliveries cost, each rounded to whole Taka
//   dt|book          returns to the publisher at a cost kept on them
//   dq|book|qty      returns without one, counted by their copies (valued
//                    at the average cost when used)
//   ds|book|qty      sales and copies customers brought back, counted by
//                    their copies (valued the same way)

export function stockPairs(m) {
  if (m.status !== 'active') return [];
  const out = [[`q|${m.book_id}`, m.qty], [`p|${m.book_id}|${m.printed_price || ''}`, m.qty]];
  if (m.kind === 'receive' || m.kind === 'opening') out.push([`cq|${m.book_id}`, m.qty], [`cc|${m.book_id}`, Math.round(m.qty * m.unit_cost * 100)]);
  if (m.kind === 'receive') out.push([`dr|${m.book_id}`, Math.round(m.qty * m.unit_cost)]);
  if (m.kind === 'returned') out.push(m.unit_cost ? [`dt|${m.book_id}`, Math.round(m.qty * m.unit_cost)] : [`dq|${m.book_id}|${m.qty}`, 1]);
  if (m.kind === 'sale' || m.kind === 'customer_return') out.push([`ds|${m.book_id}|${m.qty}`, 1]);
  return out;
}

// The totals' entries of one kind, as [rest of the key, amount].
export const keyed = (totals, kind) => Object.entries(totals).filter(([k]) => k.startsWith(`${kind}|`)).map(([k, v]) => [k.slice(kind.length + 1), v]);
