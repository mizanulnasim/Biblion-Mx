// An event ticket's link: what its QR code holds. It opens the app's gate
// with the registration's reference code and a short check value the server
// works out from a secret, so a code can't be made up or guessed in a row.
// The one place the link's shape is written.

// The link for a ticket: `site` is the app's address (ending in "/").
export function ticketLink(site, token) {
  return `${site}#/gate?t=${token}`;
}

// The code and its check from a scanned or typed ticket (the whole link, or
// just "CODE.check"); null when it isn't one.
export function ticketParts(text) {
  const m = /(?:[?&]t=|^)([A-Z2-9]{8})\.([a-z2-9]{6})(?:&|$)/.exec(String(text || '').trim());
  return m ? { code: m[1], check: m[2], token: `${m[1]}.${m[2]}` } : null;
}
