// An event ticket's links. The gate's link is what its QR code holds: it
// opens the app's gate with the registration's reference code and a short
// check value the server works out from a secret, so a code can't be made
// up or guessed in a row. The customer's own ticket page is opened by the
// same code and check, on the customers' page. The one place the links'
// shapes are written.

// The link for a ticket: `site` is the app's address (ending in "/").
export function ticketLink(site, token) {
  return `${site}#/gate?t=${token}`;
}

// The customer's own page of the ticket.
export function ticketPage(site, token) {
  return `${site}events.html#/t/${token}`;
}

// The code and its check from a scanned or typed ticket (the whole link, or
// just "CODE.check"); null when it isn't one.
export function ticketParts(text) {
  const m = /(?:[?&]t=|#\/t\/|^)([A-Z2-9]{8})\.([a-z2-9]{6})(?:&|$)/.exec(String(text || '').trim());
  return m ? { code: m[1], check: m[2], token: `${m[1]}.${m[2]}` } : null;
}

// A reference code as it is shown, in two groups: "7WXQ N9HT".
export const codeShown = (code) => String(code).replace(/^(.{4})(.{4})$/, '$1 $2');
