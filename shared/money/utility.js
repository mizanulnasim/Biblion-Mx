// Utility bills, kept on an expense (rulebook M27): which utility, the
// month the bill is for, units used and the meter reading, a late fee and
// the due date. The units each utility is measured in.
export const UTILITIES = Object.freeze({
  electricity: { label: 'util.electricity', unit: 'kWh' },
  water: { label: 'util.water', unit: 'm³' },
  gas: { label: 'util.gas', unit: 'm³' },
  internet: { label: 'util.internet', unit: '' },
  phone: { label: 'util.phone', unit: '' },
  other: { label: 'util.other', unit: '' },
});
