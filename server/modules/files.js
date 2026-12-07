// Keeping a file on Drive with a Files row (also used by uploads): its
// size is checked, it goes in a folder by month, and the records it is
// filed on are listed with it.

import { AppError } from '../../shared/contract/errors.js';
import { MAX_UPLOAD_BYTES } from '../../shared/intake/kinds.js';
import { base64ToBytes, bytesToBase64, cacheGetAll, cachePutAll, fileBytes, folderFor, placeFile, saveFile, sha256Hex } from '../platform.js';
import { INTAKE_KINDS } from '../../shared/intake/kinds.js';
import { dhakaDate } from '../../shared/hr/attendance.js';

// data: the file as base64. Returns the Files row.
export function storeFile(ctx, { name, mime, data }, folder, recordIds = []) {
  const { db } = ctx;
  const bytes = base64ToBytes(data);
  if (bytes.length > MAX_UPLOAD_BYTES) throw new AppError('VALIDATION', {}, { data: { code: 'val.file_too_big', params: { mb: MAX_UPLOAD_BYTES / 1048576 } } });
  const driveId = saveFile(folderFor(`${folder}/${dhakaDate(db.now.getTime()).slice(0, 7)}`), name, mime, bytes);
  return db.insert('Files', {
    drive_id: driveId, name, mime, size: bytes.length, checksum: sha256Hex(bytes), sensitive: false, uploaded_by: ctx.user.id, status: 'active', record_ids: recordIds,
  });
}

// What a picture's first bytes say it is (PNG, JPEG or WebP); nothing for
// anything else, whatever it is called.
function pictureMime(bytes) {
  const at = (i) => bytes[i] & 255;
  const starts = (...head) => head.every((b, i) => at(i) === b);
  if (starts(0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
  return starts(0x52, 0x49, 0x46, 0x46) && [0x57, 0x45, 0x42, 0x50].every((b, i) => at(8 + i) === b) ? 'image/webp' : '';
}

// Keeps a small picture sent as base64 (a partner's logo, an email's title
// band): only a real picture (its action's rules cap its size). `field` is
// the payload's field a refusal is marked on. Returns the Files row.
export function storePicture(ctx, data, { folder, name, field }, recordIds) {
  const mime = pictureMime(base64ToBytes(data));
  if (!mime) throw new AppError('VALIDATION', {}, { [field]: { code: 'val.photo_only', params: {} } });
  return storeFile(ctx, { name: `${name}.${mime.slice(6)}`, mime, data }, folder, recordIds);
}

// A small stored picture as {mime, data} (base64), from the script cache
// where it is there, so a logo in every email isn't read from Drive each
// time; null when it can't be read.
const PICTURE_SECONDS = 21600;
const CACHE_CHARS = 95000;
export function smallPicture(db, fileId) {
  const file = fileId ? db.get('Files', fileId) : null;
  if (!file) return null;
  const key = `PIC:${file.id}`;
  let data = cacheGetAll([key])[key];
  if (!data) {
    try {
      data = bytesToBase64(fileBytes(file.drive_id));
    } catch {
      return null;
    }
    if (data.length < CACHE_CHARS) cachePutAll({ [key]: data }, PICTURE_SECONDS);
  }
  return { mime: file.mime, data };
}

// A file's place in Drive (rulebook 15): folders by module, type, year and
// month; named date_MODULE_TYPE_number_party_TkAmount.ext.
function driveName(file, kind, facts) {
  const [module, type] = (INTAKE_KINDS[kind] || INTAKE_KINDS.other).code;
  const date = facts.date || file.created_at.slice(0, 10);
  const word = (x) => String(x || '').normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]+/gu, '').slice(0, 30);
  const ext = (/\.[A-Za-z0-9]{1,5}$/.exec(file.name) || [''])[0].toLowerCase();
  const name = [date, module, type, word(facts.no), word(facts.party), facts.amount ? `Tk${Math.round(facts.amount)}` : ''].filter(Boolean).join('_') + ext;
  return { name, folder: `${module}/${type}/${date.slice(0, 4)}/${date.slice(0, 7)}` };
}

// Names and moves a stored file as the library has it; returns its new name.
export function placeStored(file, kind, facts) {
  const place = driveName(file, kind, facts);
  try {
    placeFile(file.drive_id, place.name, folderFor(place.folder));
  } catch (err) {
    // Left where it was (Drive busy): the record is still made.
  }
  return place.name;
}
