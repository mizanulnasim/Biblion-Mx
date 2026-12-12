// Made-up books, people and a publisher for the tests. The barcodes are not real ISBNs: they begin 999.
import { groups } from '../stock/lookalike.js';
import { label } from '../stock/places.js';

const HOUSE = 'Heron Gate';
const book = (id, title, author, price, rest = {}) => ({ id, work: id, title, author, publisher: HOUSE, price, subject: 'fiction', tags: ['novel'], description: `About ${title}.`, ...rest });

export const KITE = book('kite', 'Kite Season', 'Pola Dishari', 320, { barcode: '9990000000017', printing: 1, year: 2024, grams: 300 });
export const TIN = book('tin', 'Tin Roof Songs', 'Mirza Anwar Testwala', 250, { grams: 210 });
export const SALT_1 = book('salt-1', 'The Salt Road', 'Nabil Chowdhury Example', 400, { volume: '1', grams: 420 });
export const SALT_2 = book('salt-2', 'The Salt Road', 'Nabil Chowdhury Example', 400, { volume: '2', grams: 450 });
export const LAMP = book('lamp', 'The Lamp Seller', 'Rumana Tareq Sample', 280, { barcode: '9990000000024', printing: 2, year: 2025, grams: 260 });
export const RIVER = book('river', 'River Grammar', 'Shafiq Olin Madeup', 350, { barcode: '9990000000031', editionNumber: 2, year: 2023, grams: 380 });
export const MANGO = book('mango', 'Mango Ledger', 'Pola Dishari', 180, { barcode: '9990000000048', grams: 150 });
export const MONSOON = book('monsoon', 'Monsoon Arithmetic', 'Tania Bose Placeholder', 220, { aliases: ['বর্ষার পাটিগণিত'], grams: 200 });

export const CATALOGUE = [KITE, TIN, SALT_1, SALT_2, LAMP, RIVER, MANGO, MONSOON];

const spine = (record) => ({ id: record.id, heightMm: 215, thickMm: 24, colours: ['teal', 'cream'], words: { title: record.title, writer: record.author, publisher: record.publisher, volume: record.volume } });
// The look-alike groups as first intake marked them: the two volumes of The Salt Road.
export const GROUPS = groups(CATALOGUE.map(spine));

export const STOCK = [
  { book: 'kite', place: 'A-3-2', copies: 6 },
  { book: 'kite', place: 'DISPLAY-1', copies: 1 },
  { book: 'tin', place: 'B-1-4', copies: 2 },
  { book: 'salt-1', place: 'A-3-3', copies: 1 },
  { book: 'river', place: 'A-2-1', copies: 3 },
  { book: 'river', place: 'C-1-1', copies: 1 },
  { book: 'mango', place: 'B-2-2', copies: 4 },
];

export const WAITING = [
  { order: 'ORD-0012', edition: 'lamp', copies: 3, at: '2026-12-05T10:00:00+06:00' },
  { order: 'ORD-0009', edition: 'lamp', copies: 2, at: '2026-12-01T16:30:00+06:00' },
  { order: 'ORD-0015', edition: 'mango', copies: 1, at: '2026-12-08T09:00:00+06:00' },
];

export const NOTE = {
  publisher: 'Heron Gate Publishers',
  date: '2026-12-11',
  number: 'HG-0457',
  lines: [
    { title: 'Kite Season', quantity: 10, unitPrice: 320, discount: 30, terms: 'bought' },
    { title: 'Tin Roof Songs', quantity: 5, unitPrice: 250, discount: 30, terms: 'bought' },
    { title: 'The Salt Road 2', quantity: 4, unitPrice: 400, discount: 25, terms: 'consignment' },
    { title: 'The Lamp Seller', quantity: 4, unitPrice: 300, discount: 30, terms: 'bought' },
    { title: 'River Grammar', quantity: 6, unitPrice: 350, discount: 25, terms: 'consignment' },
    { title: 'Mango Ledger', quantity: 8, unitPrice: 180, discount: 30, terms: 'bought' },
    { title: 'Paper Boats at Noon', quantity: 5, unitPrice: 260, discount: 30, terms: 'bought' },
    { title: 'The Monsoon Arithmetic', quantity: 3, unitPrice: 220, discount: 25, terms: 'consignment' },
  ],
};

export const scan = (place) => label(place).scan;
export const WHO = 'Farzana (test)';
export const AT = '2026-12-11T11:00:00+06:00';
