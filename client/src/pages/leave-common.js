// A kind of leave's name: a built-in one's in the person's language, else
// the name a shareholder gave it (its Bangla name in Bangla).

import { getLang, t } from '../core/i18n.js';

const KIND = { paid: 'leave.kind.paid', unpaid: 'leave.kind.unpaid' };

export const leaveTypeName = (type) => (type.built_in ? t(KIND[type.id]) : (getLang() === 'bn' && type.name_bn) || type.name);
