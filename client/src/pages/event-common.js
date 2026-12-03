// What the events list, an event's page and the gate share: the words for
// an event's state, and the addresses customers and tickets use.

export const STATUS = { draft: ['sev.status.draft', 'muted'], published: ['sev.status.published', 'ok'], done: ['sev.status.done', 'ok'], cancelled: ['sev.status.cancelled', 'muted'] };
export const ROLE = { staff: 'sev.role.staff', manager: 'sev.role.manager' };

// The customers' page of one event, or of them all.
export const publicLink = (id) => new URL(`events.html${id ? `#/e/${id}` : ''}`, location.href).href;
// Where this app is opened: a ticket's link leads back here, to the gate.
export const appSite = () => new URL('./', location.href).href.replace(/[?#].*$/, '');
