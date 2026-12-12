// An upload's state as a chip, for the uploads list and one upload.

import { chip } from '../ui/feedback.js';
import { t } from '../core/i18n.js';

const STATES = {
  reading: ['intake.state.reading', 'muted'], needs_kind: ['intake.state.needs_kind', 'warn'], to_sort: ['paper.to_sort', 'warn'], ready: ['intake.state.ready', 'warn'],
  confirmed: ['intake.state.confirmed', 'ok'], attached: ['intake.state.attached', 'ok'], discarded: ['intake.state.discarded', 'muted'],
  set_aside: ['intake.state.set_aside', 'muted'],
};

export function intakeChip(status) {
  return chip(t(STATES[status][0]), STATES[status][1]);
}
