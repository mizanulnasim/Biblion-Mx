// Filling a title's empty author or ISBN from the web (rulebook M58): Open
// Library first, then Google Books. What was filled is marked "from the
// web" until someone edits it. Each title is looked up once by the hourly
// job (up to 10 an hour), or again by hand; a setting turns the job off.

import { AppError } from '../../shared/contract/errors.js';
import { saved } from '../../shared/contract/reply.js';
import { getJson } from '../platform.js';
import { setting } from '../kernel/settings.js';

const PER_HOUR = 10;

// {author, isbn} from the first service that knows the title, or null. A
// service that can't be reached is passed over (the other may answer).
function lookup(title, email) {
  const q = encodeURIComponent(title);
  const headers = email ? { From: email } : {};
  try {
    const found = getJson(`https://openlibrary.org/search.json?title=${q}&limit=1&fields=author_name,isbn`, headers);
    const doc = found && found.docs && found.docs[0];
    if (doc) return { author: (doc.author_name || [])[0] || '', isbn: (doc.isbn || []).find((x) => x.length === 13) || (doc.isbn || [])[0] || '' };
  } catch {
    // Open Library not reached: Google Books next.
  }
  try {
    const found = getJson(`https://www.googleapis.com/books/v1/volumes?q=intitle:${q}&maxResults=1`, headers);
    const info = found && found.items && found.items[0] && found.items[0].volumeInfo;
    if (info) {
      const ids = info.industryIdentifiers || [];
      return { author: (info.authors || [])[0] || '', isbn: (ids.find((x) => x.type === 'ISBN_13') || ids[0] || {}).identifier || '' };
    }
  } catch {
    // Neither reached: the title is tried again by hand.
  }
  return null;
}

// Fills what is empty; returns the fields filled.
function fill(db, book) {
  const found = lookup(book.title, setting(db, 'intake.contact_email'));
  const filled = [];
  const changes = { web_checked: db.nowIso.slice(0, 10) };
  // An ISBN another title has is left out.
  const isbnFree = (isbn) => !db.all('Books').some((b) => b.id !== book.id && b.isbn === isbn);
  if (found && !book.author && found.author) {
    changes.author = found.author;
    filled.push('author');
  }
  if (found && !book.isbn && found.isbn && isbnFree(found.isbn)) {
    changes.isbn = found.isbn;
    filled.push('isbn');
  }
  db.update('Books', book, { ...changes, web: [...new Set([...(book.web || []), ...filled])] });
  return filled;
}

// The hourly job: titles missing an author or ISBN, not looked up yet.
export function webLookups(db) {
  if (!setting(db, 'books.web_lookup')) return 0;
  const todo = db.all('Books').filter((b) => b.status === 'active' && (!b.author || !b.isbn) && !b.web_checked).slice(0, PER_HOUR);
  for (const b of todo) fill(db, b);
  return todo.length;
}

function lookUp(ctx, { id }) {
  const book = ctx.db.get('Books', id);
  if (!book) throw new AppError('NOT_FOUND');
  return saved(book.id, { filled: fill(ctx.db, book) });
}

export const WEB_LOOKUP_HANDLERS = {
  'books.web.lookup': lookUp,
};
