// Overtime is for shareholders to see (owner's rule, 3 Dec 2026): managers
// and staff get attendance figures without it, their own included. Pay is
// not touched: a payslip still shows overtime pay where the shop pays it.

function without(value) {
  if (Array.isArray(value)) return value.map(without);
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const [key, inner] of Object.entries(value)) if (key !== 'overtime_min') out[key] = without(inner);
  return out;
}

export const forViewer = (ctx, reply) => (ctx.level === 3 ? reply : without(reply));
