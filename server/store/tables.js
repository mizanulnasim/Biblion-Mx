// Tables are added here only when a feature uses them.
// Every row also has the base columns below. Column suffixes:
//   :n number   :b true/false   :j JSON   (no suffix) text
// `secret` columns are never copied into the activity log.
// `log` tables are not themselves written to the activity log.

import { listTables } from '../../shared/lists/lists.js';

export const BASE_COLUMNS = Object.freeze(['id', 'created_at', 'created_by', 'updated_at', 'updated_by', 'version:n']);

export const TABLES = Object.freeze({
  Users: {
    group: 'core',
    prefix: 'USR',
    columns: [
      'username', 'display_name', 'role_id', 'status', 'perm_grants:j', 'perm_denies:j', 'settings:j',
      'pass_hash', 'kdf_salt', 'kdf_iter:n', 'failed_attempts:n', 'locked_until', 'last_login_at',
      // A password set by someone else is temporary: the person chooses
      // their own at the next sign-in before anything else.
      'must_change:b',
      // The money accounts the person may use (empty: by the setting), and
      // for an owner, their shareholder record.
      'accounts:j', 'shareholder_id',
    ],
    secret: ['pass_hash', 'kdf_salt', 'kdf_iter'],
  },
  // Custom roles: level 1 (like staff) or 2 (like a manager), with their
  // own permissions.
  Roles: {
    group: 'core',
    prefix: 'ROL',
    columns: ['name', 'level:n', 'permissions:j', 'status'],
  },
  // device: what the person signed in on ("Phone · Chrome"); device_hash:
  // the SHA-256 of the app's random id for that device; last_used_at: kept
  // to the hour.
  Sessions: {
    group: 'core',
    prefix: 'SES',
    columns: ['user_id', 'token_hash', 'expires_at', 'revoked:b', 'device', 'device_hash', 'last_used_at'],
    secret: ['token_hash'],
    log: true,
  },
  // An owner's new device waits for the code emailed to them (rulebook
  // 2.4): only its SHA-256 is kept; it lasts 15 minutes and 5 tries.
  Device_Codes: {
    group: 'core',
    prefix: 'DVC',
    columns: ['user_id', 'device_hash', 'code_hash', 'expires_at', 'tries:n', 'used:b'],
    secret: ['code_hash'],
    log: true,
  },
  // A device an owner confirmed with a code: remembered for the sign-in's
  // days, forgotten at sign-out.
  Trusted_Devices: {
    group: 'core',
    prefix: 'TRD',
    columns: ['user_id', 'device_hash', 'expires_at', 'revoked:b'],
    log: true,
  },
  // Every saved write keeps its client op_id here for good, so a write sent
  // twice, even years apart, is applied once (v1 bug S2).
  Ops: {
    group: 'core',
    prefix: 'OPS',
    columns: ['op_id', 'user_id', 'action', 'record_id', 'reply:j'],
    log: true,
    // Changed by every write and only ever searched for one id: found in
    // the sheet, never read whole or cached.
    lookup: true,
  },
  // Business settings that differ from their defaults (shared/schema/settings.js).
  Settings: {
    group: 'core',
    prefix: 'SET',
    columns: ['key', 'value:j'],
  },
  // kind 'owner': the shop's money a shareholder holds (shareholder_id);
  // its balance is owed by them to the business.
  Money_Accounts: {
    group: 'accounts',
    prefix: 'MAC',
    columns: ['name', 'kind', 'opening:n', 'status', 'shareholder_id'],
  },
  Expense_Categories: {
    group: 'accounts',
    prefix: 'EXC',
    columns: ['name', 'area', 'needs_shareholder:b', 'status'],
  },
  // A staff member's own money spent for the shop, asked back (rulebook M29).
  // status: waiting, approved, rejected, withdrawn, paid (entry_id).
  Expense_Claims: {
    group: 'accounts',
    prefix: 'ECL',
    columns: ['date', 'staff_id', 'category_id', 'amount:n', 'note', 'file_id', 'status', 'decided_by', 'decided_at', 'decide_note', 'entry_id'],
  },
  // What each nightly check (or "Check now") found: items:j [{code, params, link}].
  Night_Checks: {
    group: 'core',
    prefix: 'NCK',
    columns: ['date', 'items:j', 'ran_at', 'by'],
  },
  Due_Contacts: {
    group: 'accounts',
    prefix: 'DUC',
    // A staff member's or shareholder's own dues name them (taken back from pay).
    columns: ['name', 'phone', 'opening_due:n', 'status', 'staff_id', 'shareholder_id'],
  },
  // salary: the owner salary a month. Opening figures as of the start date:
  // what the business owed them, and what they owed the business. (The
  // shop's cash they hold is an account held by them: Money_Accounts.)
  Shareholders: {
    group: 'accounts',
    prefix: 'SHR',
    // salary_from: the owner salary counts from then; left_on: the last day, once they leave.
    columns: ['name', 'phone', 'salary:n', 'status', 'opening_owed:n', 'opening_owes:n', 'salary_from', 'left_on'],
  },
  // Shareholders' shares from a date: shares:j [{shareholder_id, percent}],
  // adding up to 100.
  // What the business owes a leaving shareholder for their share (a change
  // of shares), paid through owner withdrawals; status active or cancelled.
  // A change of shares, proposed and confirmed by different shareholders.
  // kind join | leave | transfer; status proposed, confirmed, cancelled,
  // completed (a leaver's exit). settlement:j the leaver's account as it
  // stood when confirmed.
  Share_Changes: {
    group: 'accounts',
    prefix: 'SHC',
    columns: [
      'kind', 'shareholder_id', 'new_name', 'date', 'shares:j', 'buyout_how', 'buyout_amount:n', 'buyer_note', 'note', 'status',
      'proposed_by', 'confirmed_by', 'confirmed_at', 'cancel_reason', 'settlement:j', 'completed_at',
    ],
  },
  Buyouts: {
    group: 'accounts',
    prefix: 'BUY',
    columns: ['shareholder_id', 'amount:n', 'date', 'due_by', 'change_id', 'note', 'status'],
  },
  Share_History: {
    group: 'accounts',
    prefix: 'SHH',
    columns: ['from', 'shares:j', 'note', 'entered_by'],
  },
  // A loan between a shareholder and the business, with a yearly interest
  // rate. direction: taken (the shareholder took it from the business) or
  // given (the shareholder lent it to the business). Its money moves are
  // loan entries with details.loan_id. Status: open, closed.
  Loans: {
    group: 'accounts',
    prefix: 'LON',
    columns: ['number', 'shareholder_id', 'direction', 'rate:n', 'opened', 'note', 'status', 'opening:n'],
  },
  // A closed accounting month: figures:j the month's figures as closed
  // (profit, loss carried, each share). Status: closed, reopened.
  Month_Closings: {
    group: 'accounts',
    prefix: 'MCL',
    columns: ['month', 'status', 'figures:j', 'note', 'checklist:j', 'skip_reason', 'closed_by', 'closed_at', 'reopened_by', 'reopened_at', 'reopen_reason', 'files:j'],
  },
  // Money entries are append-only: a correction is a new row that
  // `replaces` the old one, and the old one is marked replaced; a
  // cancellation keeps the row with its reason. Nothing is deleted.
  Transactions: {
    group: 'accounts',
    prefix: 'TRX',
    columns: [
      'date', 'kind', 'amount:n', 'account_id', 'to_account_id', 'category_id', 'party_id', 'direction', 'note', 'ref',
      'status', 'approval', 'wait_reasons:j', 'approved_by', 'approved_at', 'dup_reason',
      'replaces', 'replaced_by', 'cancel_reason', 'cancelled_by', 'cancelled_at', 'entered_by',
      // A daily shift's split, dues, cash handed over and cash count.
      'details:j',
      // A publisher payment: the latest date of sales it settles.
      'covers_up_to',
      // The document filed on the entry (Files).
      'file_id',
      // The month a salary payment is for (YYYY-MM).
      'period',
      // A final entry flagged for a shareholder (with why), and the
      // shareholder who looked at it.
      'flag_reason', 'flagged_by', 'flagged_at', 'looked_by', 'looked_at',
      // "For event": the shop's event (Shop_Events) a cost or an income is for.
      'event_id',
    ],
  },
  // Vendors and publishers. commission: the publisher's discount to the
  // shop (%), so a copy costs printed price less commission. sell_discount:
  // the shop's discount to customers (%). pays_on: a publisher is owed for
  // copies as they sell, or for everything delivered.
  Suppliers: {
    group: 'accounts',
    prefix: 'SUP',
    // Terms (shared/money/terms.js): schedule, pay_every (months), pay_days,
    // pay_months:j with pay_day_from–pay_day_to; credit_limit; opening_since.
    columns: [
      'kind', 'name', 'phone', 'commission:n', 'sell_discount:n', 'pays_on', 'opening_due:n', 'status', 'pay_every:n', 'area',
      'contact', 'email', 'address', 'supplies', 'category_id', 'discount:n', 'terms', 'credit_limit:n', 'opening_since',
      'schedule', 'pay_days:n', 'pay_months:j', 'pay_day_from:n', 'pay_day_to:n', 'delivery_service:b',
    ],
  },
  Books: {
    group: 'books',
    prefix: 'BOK',
    // low_stock: its own low-stock level; loyverse_*: as in Loyverse; web: fields filled from the web.
    columns: ['title', 'author', 'isbn', 'publisher_id', 'printed_price:n', 'sell_price:n', 'aliases', 'status', 'low_stock:n', 'loyverse_name', 'loyverse_sku', 'loyverse_price:n', 'notes', 'web:j', 'web_checked'],
  },
  // A delivery from a publisher, line by line; its stock is in Stock_Movements.
  Deliveries: {
    group: 'books',
    prefix: 'DLV',
    columns: [
      'date', 'publisher_id', 'challan', 'lines:j', 'total_cost:n', 'paid:n', 'payment_id', 'note', 'entered_by', 'requisition_id', 'charge:n', 'charge_id', 'file_id',
      // waiting (input: what was typed, done on approval), approved or rejected.
      'status', 'input:j', 'approved_by', 'approved_at', 'reject_reason',
      // Paid on delivery by someone who doesn't record money: to be recorded.
      'pay_todo:n',
      // Lines checked when entered: a title or ISBN read that isn't the
      // chosen title's, or a price off the usual rule ({line, title, …}).
      'checks:j',
    ],
  },
  // The stock ledger. qty is signed (+ in, − out). Stock on hand is the sum
  // of active movements; a cancelled one keeps its row and reason.
  Stock_Movements: {
    group: 'books',
    prefix: 'STM',
    columns: [
      'date', 'book_id', 'kind', 'qty:n', 'unit_cost:n', 'sale_amount:n', 'ref_type', 'ref_id', 'reason',
      'status', 'cancel_reason', 'cancelled_by', 'cancelled_at', 'entered_by',
      // A sale entered for a day already settled (paid) or ordered (requisition sent).
      'late',
      // A sale's discount to the customer (sale_amount is after it).
      'discount:n',
      // status waiting (a stock change or sale by the approval switches) until approved.
      'approved_by', 'approved_at',
      // The copies' printed price (stock is kept by title and printed price).
      'printed_price:n',
    ],
  },
  // A requisition to a publisher. lines: [{key, book_id, title, qty,
  // received, cancelled, special_order_ids}]. Status: draft, sent, part
  // (part received), received, closed (the rest isn't coming).
  Requisitions: {
    group: 'books',
    prefix: 'RQN',
    columns: [
      'number', 'publisher_id', 'date', 'status', 'lines:j', 'sales_from', 'sales_to', 'note',
      'sent_at', 'sent_by', 'closed_reason', 'closed_by', 'entered_by',
      // Its PDF and Excel, kept when emailed to the publisher.
      'file_ids:j', 'emailed_at',
    ],
  },
  // A customer, kept once by mobile (01XXXXXXXXX). unsub_token: the random
  // part of their unsubscribe link; unsubscribed: no promotional emails.
  Customers: {
    group: 'customers',
    prefix: 'CUS',
    columns: ['name', 'mobile', 'email', 'note', 'status', 'unsubscribed:b', 'unsub_token'],
  },
  // A promotional email (an event, an offer, an announcement). status:
  // draft, waiting (for a shareholder), sending, sent, cancelled.
  // audience: {kind, event_id, type_id, picked}; queue: the customers it
  // goes to (fixed when approved), sent: how far along; event_id: an event
  // it promotes; site: the public page's address, for its links.
  Promotions: {
    group: 'customers',
    prefix: 'PRM',
    columns: [
      'number', 'subject', 'body', 'lang', 'audience:j', 'event_id', 'status', 'queue:j', 'sent:n', 'site', 'created_by', 'approved_by', 'approved_at',
      'sent_back_reason', 'cancel_reason', 'finished_at',
    ],
  },
  // A membership card: its paper number, issued and expiry dates, renewals
  // ([{on, from, to}]), the card's photo; cancelled with a reason.
  Member_Cards: {
    group: 'customers',
    prefix: 'MCD',
    columns: ['customer_id', 'number:n', 'issued_on', 'expires_on', 'renewals:j', 'file_id', 'status', 'cancel_reason', 'purchase:n'],
  },
  // A free drink on a loyalty card (a full card, uploaded or recorded).
  Free_Drinks: {
    group: 'customers',
    prefix: 'FDR',
    columns: ['customer_id', 'date', 'file_id', 'status', 'cancel_reason', 'cancelled_by'],
  },
  // Customers & cards downloaded (its PDF and Excel, kept as sensitive).
  Customer_Exports: {
    group: 'customers',
    prefix: 'CEX',
    columns: ['date', 'file_ids:j', 'by'],
  },
  // A kind of the shop's own event (Movie screening) and the preparation
  // tasks its events need: [{title, days_before, role, details}].
  Event_Types: {
    group: 'customers',
    prefix: 'ETY',
    columns: ['name', 'name_bn', 'description', 'price:n', 'capacity:n', 'tasks:j', 'status'],
  },
  // One of the shop's own events. status: draft, published, done,
  // cancelled; listed: on the public events list; series_id: the events
  // made together as a repeat; task_ids: its preparation tasks.
  Shop_Events: {
    group: 'customers',
    prefix: 'SEV',
    columns: [
      'number', 'type_id', 'title', 'description', 'date', 'start', 'end', 'venue', 'capacity:n', 'price:n', 'status', 'listed:b', 'photo_id',
      'task_ids:j', 'series_id', 'cancel_reason', 'entered_by',
      // Its title, place and description in Bangla, for customers reading
      // Bangla (each optional: the English is shown where empty).
      'title_bn', 'venue_bn', 'description_bn',
      // The ways customers may pay for this event (bkash, bank; shop: cash
      // at the entrance); empty: every online way set up in Setup.
      'pay_methods:j',
      // The event's own colour on its page, tickets and email; empty: the shop's.
      'colour',
      // One short line for the events list (optional), and in Bangla.
      'blurb', 'blurb_bn',
      // Its own payment details, as chosen when it was made (owner's choice,
      // 7 Dec 2026): the bKash number, the bank account, and one short line
      // above the payment steps. No number or no account of its own: Setup's.
      'bkash_number', 'bank_name', 'bank_account_name', 'bank_account_no', 'bank_branch', 'bank_routing', 'bank_name_bn', 'bank_account_name_bn', 'bank_branch_bn',
      'pay_note', 'pay_note_bn',
      // Its co-hosts (owner's choice, 7 Dec 2026): partners (Event_Partners)
      // in the order chosen; how they are introduced (with, association,
      // hosted or own, with the event's own words in English and Bangla).
      'cohost_ids:j', 'cohost_intro', 'cohost_words', 'cohost_words_bn',
      // The emails' title band as drawn by a browser: {key, en, bn}, the
      // pictures' file ids and what they were drawn from (event-cohosts.js).
      'band:j',
    ],
  },
  // A customer's place at one of the shop's events. method: bkash, bank,
  // shop or free; status: pending (an online payment to verify),
  // pay_at_shop, paid, free, cancelled. source: public or shop.
  Event_Registrations: {
    group: 'customers',
    prefix: 'ERG',
    columns: [
      'number', 'event_id', 'customer_id', 'name', 'phone', 'email', 'seats:n', 'method', 'txn_id', 'payer', 'amount:n', 'status', 'entry_id',
      'verified_by', 'verified_at', 'source', 'note', 'cancel_reason',
      // The customer's reference (random), their language, when confirmed by email.
      'code', 'lang', 'emailed_at',
      // The task asking a manager to check the payment (closed when done).
      'task_id',
      // Ticked on or after the event's day: they came; when, and who ticked.
      'came:b', 'came_at', 'came_by',
      // The app's address it was made from (for the ticket's link where the
      // build has none).
      'site',
      // Why it was cancelled, from the short list the customer is told
      // (customer, event_changed, other); cancel_reason is staff's own note.
      'cancel_kind',
      // An exceptional refund: refund_state requested (waits for a
      // shareholder), approved (in To pay), refused, paid; how much, from
      // which account, who asked and who decided, and the expense that paid it.
      'refund_state', 'refund_amount:n', 'refund_account', 'refund_by', 'refund_decided_by', 'refund_decided_at', 'refund_entry',
      // The ticket email: waiting (in the outbox), failed (why), else sent
      // when emailed_at is set.
      'mail_state', 'mail_error',
      // The hold: managers reminded at half time; the customer told when it ended.
      'hold_reminded:b', 'released_at',
    ],
  },
  // Emails that could not go at once (the day's allowance, a failure), sent
  // by the hourly job, oldest first within their priority (1 sign-in codes
  // are never kept here; 2 event emails; 3 operational; 4 digests). An event
  // email keeps only its registration (ref) and what it says (data): it is
  // written again when sent, so no page of HTML sits in a cell. Others keep
  // their plain text; files go by their Drive id. status: waiting, sent,
  // failed (last_error says why).
  Mail_Outbox: {
    group: 'core',
    prefix: 'MOB',
    columns: ['kind', 'priority:n', 'to', 'subject', 'body', 'ref', 'data:j', 'files:j', 'status', 'tries:n', 'last_error', 'send_after', 'give_up_at', 'sent_at'],
    log: true,
  },
  // An event booking. status: booked, confirmed (deposit in), done (the rest
  // in), cancelled (any refund out). The money entries are named.
  Bookings: {
    group: 'customers',
    prefix: 'BKG',
    columns: [
      'number', 'date', 'start', 'end', 'title', 'kind', 'customer_id', 'organiser', 'phone', 'email', 'people:n', 'fee:n', 'deposit:n', 'note',
      'status', 'deposit_entry', 'fee_entry', 'refund:n', 'refund_entry', 'cancel_reason', 'entered_by',
    ],
  },
  // A customer's special order. Status: open, requested (in a requisition),
  // arrived, told, collected, cancelled.
  Special_Orders: {
    group: 'books',
    prefix: 'SPO',
    columns: [
      'number', 'date', 'customer_name', 'phone', 'book_id', 'title', 'publisher_id', 'qty:n', 'advance:n', 'note',
      'status', 'requisition_id', 'arrived_at', 'told_at', 'told_by', 'collected_at', 'cancel_reason', 'taken_by',
    ],
  },
  // A full stock-take; its counts are in Stock_Take_Counts. The opening
  // stock is one too (opening): sent for approval ('waiting'), then approved
  // by someone else, or sent back with a reason.
  Stock_Takes: {
    group: 'books',
    prefix: 'STK',
    columns: [
      'number', 'date', 'publisher_id', 'status', 'started_by', 'applied_by', 'applied_at', 'result:j', 'cancel_reason',
      'opening:b', 'sent_by', 'sent_back_reason',
    ],
  },
  // One row per title and printed price counted in a stock-take, so a big
  // one never passes a cell's 50,000 characters (rulebook D61). counted:
  // empty once the count is cleared. Working figures, not logged: the stock
  // changes they lead to are.
  Stock_Take_Counts: {
    group: 'books',
    prefix: 'STC',
    columns: ['take_id', 'book_id', 'printed_price:n', 'counted:n', 'counted_by'],
    log: true,
  },
  // Every file kept on Drive. checksum (SHA-256) refuses the same file twice;
  // record_ids are the records it is filed on.
  Files: {
    group: 'core',
    prefix: 'FIL',
    columns: [
      'drive_id', 'name', 'mime', 'size:n', 'checksum', 'sensitive:b', 'uploaded_by', 'status', 'record_ids:j',
      // For the document library: what the paper is (an upload kind), its
      // staff document category, its own date, number and amount, when it
      // expires, a title and a note.
      'kind', 'category_id', 'doc_date', 'doc_no', 'amount:n', 'expires_on', 'title', 'note',
      // A small picture for the library's grid (a photo's, made on the
      // phone), and the text read by the hourly job (not for uploads,
      // whose text is read when they come).
      'thumb', 'text', 'text_read:b',
      // A business paper (owner's choice, 8 Dec 2026): who it is from, the
      // start of its period, the day a letter must be answered by, where
      // the original is kept, pinned to the top of Documents, the newer
      // copy that took its place (status replaced), the renewal reminders
      // already made ("30:2027-06-30"), and the sender when it came by email.
      'party', 'period_from', 'reply_by', 'original_at', 'pinned:b', 'replaced_by', 'reminders:j', 'mail_from',
    ],
  },
  // An uploaded document on its way: an entry is ready → confirmed (or
  // attached to an existing record); a paper to keep is confirmed at once;
  // one the rules can't tell is to_sort (kept in the library until someone
  // says what it is); discarded, or set_aside when never confirmed.
  // needs_kind: one from before the app decided by itself.
  Intake_Docs: {
    group: 'core',
    prefix: 'INT',
    columns: [
      'file_id', 'status', 'kind', 'guess', 'text', 'proposal:j', 'ai_used:b', 'result:j',
      'discard_reason', 'confirmed_by', 'confirmed_at', 'uploaded_by',
    ],
  },
  // Café items. kind: stock (counted at every daily closing) or supply
  // (checked when ordering). cover_days: how long an order usually buys for.
  Cafe_Items: {
    group: 'cafe',
    prefix: 'CIT',
    columns: [
      'name', 'name_bn', 'aliases', 'kind', 'unit', 'vendor_id', 'shelf_life_days:n', 'cover_days:n', 'lead_days:n',
      'min_order:n', 'order_multiple:n', 'unit_cost:n', 'status',
      // Details: its category, the usual stock level, selling price and
      // Loyverse name, not counted at the daily closing, notes, and its
      // place in lists (lower first).
      'category', 'par_level:n', 'sell_price:n', 'loyverse_name', 'not_daily:b', 'notes', 'sort:n',
      // Bought whole, used in pieces (a cake): bought as buy_unit, each giving
      // pieces_per of `unit`; counted, sold, wasted and forecast in pieces.
      'buy_unit', 'pieces_per:n',
      // The nightly forecast: {date, daily, sd, periods, factors, source} or {date, none}.
      'forecast:j',
    ],
  },
  // A count of one item on one date: the daily closing count for stock, or
  // a check of what is on hand for a supply. used: since the count before it,
  // over `days` days.
  Cafe_Counts: {
    group: 'cafe',
    prefix: 'CCT',
    columns: ['date', 'item_id', 'counted:n', 'wasted:n', 'waste_reason', 'expired:n', 'received:n', 'used:n', 'days:n', 'counted_by'],
  },
  // What came in, by batch, with its expiry date. How much of a batch is
  // left is worked out from the counts (used up oldest first), never stored.
  Cafe_Batches: {
    group: 'cafe',
    prefix: 'CBT',
    columns: ['item_id', 'received_date', 'expiry_date', 'qty:n', 'unit_cost:n', 'order_id', 'entry_id'],
  },
  // A café order. lines: [{item_id, name, unit, on_hand, suggested, qty,
  // reason, bought}]. Status: draft, waiting (for a shareholder), approved,
  // part (part bought), bought, closed (the rest isn't being bought).
  Cafe_Orders: {
    group: 'cafe',
    prefix: 'COR',
    columns: [
      'number', 'date', 'vendor_id', 'cover', 'status', 'lines:j', 'note', 'entry_ids:j',
      'approved_by', 'approved_at', 'closed_reason', 'entered_by',
    ],
  },
  // Staff records. user_id links the person's sign-in, if they have one.
  // Hours: work_start/work_end ("HH:MM") and days_off (0 Sunday … 6
  // Saturday). The private parts are shown only with their permission:
  // nid, birth_date, address (staff.identity); emergency:j [{name, relation,
  // phone}] (staff.emergency); family (staff.family); salary (salary.view).
  // The punch PIN is kept only as a PBKDF2 hash. number: the staff number
  // (BIB0001), given when the record is made. overtime_rate: taka an hour of
  // overtime; 0 means overtime isn't paid to this person. shift_ids:j the
  // shifts the person may choose ([]: any; others need a manager).
  Staff: {
    group: 'hr',
    prefix: 'STF',
    columns: [
      'number', 'name', 'name_bn', 'phone', 'email', 'position', 'user_id', 'joined_on', 'left_on', 'status',
      'work_start', 'work_end', 'days_off:j',
      'nid', 'birth_date', 'address', 'emergency:j', 'family', 'salary:n', 'overtime_rate:n', 'shift_ids:j',
      'pin_hash', 'pin_salt', 'pin_iter:n', 'pin_failed:n', 'pin_locked_until',
      // The full profile (rulebook 16.1): personal details; permanent_address
      // with the identity parts; photo_id a file; skills, languages and
      // computer skills (the person may change these themselves); the
      // department, designation (whose name is `position`), employment
      // type and supervisor; background:j {education, employment, training,
      // references}: lists of {what, where, from, to, note}.
      'father_name', 'mother_name', 'gender', 'blood_group', 'marital_status', 'permanent_address', 'phone2', 'photo_id',
      'skills', 'languages', 'computer_skills', 'department_id', 'designation_id', 'employment_type_id', 'supervisor_id', 'background:j',
      // Probation: decisions [{on, decision (confirm, extend, not_confirmed),
      // months, reason, by}]; confirmed_on (earned leave counts from it);
      // activated with items missing: the owner's reason.
      'probation:j', 'confirmed_on', 'activation_note',
      // How their pay is given (cash, bkash, nagad, bank) and to which account; private, like the salary.
      'pay_method', 'pay_account',
    ],
    secret: ['pin_hash', 'pin_salt', 'pin_iter'],
  },
  // A person's change to their own phone, email or address, waiting for a
  // manager (a shareholder, for a manager's own). before:j the values it
  // replaces. Status: waiting, approved, rejected, withdrawn.
  Detail_Changes: {
    group: 'hr',
    prefix: 'DCH',
    columns: ['staff_id', 'phone', 'email', 'address', 'before:j', 'status', 'decided_by', 'decided_at', 'decide_note'],
  },
  // Attendance punches. at: when it happened (server clock); device_ts: what
  // the phone recorded. source: phone, device (a shop punch device) or fix
  // (an approved correction). flags: outside, no_location, offline, skew.
  // Status: ok, check (waits for a manager), rejected, replaced.
  Punches: {
    group: 'hr',
    prefix: 'PUN',
    columns: [
      'staff_id', 'date', 'type', 'at', 'device_ts', 'source', 'device_id', 'lat:n', 'lng:n', 'accuracy:n', 'distance_m:n',
      'flags:j', 'reason', 'status', 'decided_by', 'decided_at', 'decide_note', 'fix_id', 'entered_by',
    ],
  },
  // Corrections: a missing or wrong punch, asked for with a reason.
  // replaces: the punch it corrects, if any. Status: waiting, approved,
  // declined, withdrawn.
  Attendance_Fixes: {
    group: 'hr',
    prefix: 'AFX',
    columns: ['staff_id', 'date', 'type', 'time', 'replaces', 'reason', 'status', 'decided_by', 'decided_at', 'decide_note', 'asked_by'],
  },
  // Shop punch devices. The secret is shown once, to the device that
  // registers, and signs every punch made on it.
  Punch_Devices: {
    group: 'hr',
    prefix: 'PDV',
    columns: ['name', 'secret', 'status'],
    secret: ['secret'],
  },
  // Named shifts for the rota. places: how many people it takes (0: no
  // limit); positions:j the staff positions it is for ([] : anyone).
  Shifts: {
    group: 'hr',
    prefix: 'SHF',
    columns: ['name', 'name_bn', 'start', 'end', 'places:n', 'positions:j', 'status'],
  },
  // Dates (date) or weekdays (weekday, 0 Sunday … 6 Saturday) a person
  // can't work; with start or end, only part of it: they are free only
  // from start to end ("only 15:00–23:00", "not before 15:00"). Status:
  // active, removed.
  Unavailable: {
    group: 'hr',
    prefix: 'UNA',
    columns: ['staff_id', 'date', 'weekday:n', 'note', 'status', 'start', 'end'],
  },
  // The rota: one row per person and date where the day differs from (or
  // is set back to) their usual hours. mode: usual, off, or hours (start,
  // end, and the shift they came from, if any). source: manager, pattern
  // (filled from a weekly pattern), choice, swap, dayoff or owed (a day off
  // owed, taken).
  Rota: {
    group: 'hr',
    prefix: 'ROT',
    // waiting: a shift outside opening hours waiting for a shareholder
    // (hours.outside_hours_approval); it doesn't count until approved.
    columns: ['date', 'staff_id', 'mode', 'start', 'end', 'shift_id', 'source', 'request_id', 'waiting:b', 'approved_by'],
  },
  // Requests about the rota. kind: shift (choose a shift for a coming day),
  // swap (swap the day with a colleague, who agrees first) or dayoff (move
  // the weekly day off from `date` to `other_date`). Status: partner (waits
  // for the colleague), waiting (for a manager), approved, declined,
  // withdrawn.
  Rota_Requests: {
    group: 'hr',
    prefix: 'RRQ',
    columns: [
      'kind', 'staff_id', 'date', 'other_date', 'partner_id', 'shift_id', 'reason', 'status',
      'partner_at', 'decided_by', 'decided_at', 'decide_note', 'asked_by',
    ],
  },
  // A day off owed: someone rostered on their weekly day off (date), with
  // the manager's reason. Status: owed; given (the day off taken on
  // off_date); settled (with a note); cancelled (the day was set back).
  Days_Owed: {
    group: 'hr',
    prefix: 'DOW',
    columns: ['staff_id', 'date', 'reason', 'status', 'off_date', 'note', 'decided_by'],
  },
  Holidays: {
    group: 'hr',
    prefix: 'HOL',
    columns: ['date', 'name', 'name_bn', 'status'],
  },
  // Leave. kind: paid (from the balance), unpaid, or a Leave_Types id. half:
  // '' (whole days), first or second (half of one day). days: how many days
  // it takes, counted when asked. Status: waiting, approved, declined, cancelled.
  Leaves: {
    group: 'hr',
    prefix: 'LEV',
    columns: [
      'staff_id', 'kind', 'half', 'from', 'to', 'days:n', 'reason', 'status', 'decided_by', 'decided_at', 'decide_note', 'cancel_reason', 'asked_by',
      // The paper sent with it; a shareholder's change of the decision ({from, to, reason, by, at}).
      'file_id', 'overrides:j',
    ],
  },
  // Kinds of leave shareholders add (Paid and Unpaid are built in; a leave's
  // kind is 'paid', 'unpaid' or one of these ids). Status: active, inactive.
  Leave_Types: {
    group: 'hr',
    prefix: 'LTY',
    // needs_paper: an application must come with a paper (a medical certificate).
    columns: ['name', 'name_bn', 'paid:b', 'from_balance:b', 'half_days:b', 'status', 'needs_paper:b'],
  },
  // A shareholder's change to someone's leave balance, with a reason.
  Leave_Adjustments: {
    group: 'hr',
    prefix: 'LAD',
    columns: ['staff_id', 'date', 'days:n', 'reason'],
  },
  // A month's payslip for one person, kept as issued: the figures don't
  // change if the salary or attendance changes later. month: the
  // accounting month (period_from to period_to); parts:j the salary's
  // parts. leave_days / absent_days: unpaid leave and absent days in the
  // month; unpaid_leave_days / unpaid_absent_days: those a shareholder
  // chose to cut. overtime_min: overtime worked in the month; overtime_hours:
  // those a shareholder chose to pay, at overtime_rate. Status: issued, or cancelled (with a reason) so it can be
  // issued again.
  Payslips: {
    group: 'hr',
    prefix: 'PSL',
    columns: [
      'month', 'period_from', 'period_to', 'staff_id', 'salary:n', 'parts:j', 'month_days:n', 'divisor:n', 'employed_days:n', 'base:n',
      'leave_days:n', 'unpaid_leave_days:n', 'absent_days:n', 'unpaid_absent_days:n', 'unpaid_cut:n',
      'overtime_min:n', 'overtime_hours:n', 'overtime_rate:n', 'overtime_pay:n', 'net:n', 'note',
      'status', 'cancel_reason', 'issued_by', 'issued_at',
    ],
  },
  // A salary, in parts:j [{name, amount}] adding up to total, from a date,
  // with the person's own food allowance a day (food_rate; null: the
  // shop's). The staff record's salary is the one in force today.
  Salary_Changes: {
    group: 'hr',
    prefix: 'SAL',
    // status: '' in force; waiting (a manager's, for a shareholder); declined.
    columns: ['staff_id', 'from', 'parts:j', 'total:n', 'note', 'entered_by', 'food_rate:j', 'status', 'decided_by'],
  },
  // A staff member asks for an advance from My pay: the amount, the
  // instalment to take back each month (0: as the payer decides) and why.
  // Status: waiting, approved, declined, paid (entry_id: the Advance given).
  Advance_Requests: {
    group: 'hr',
    prefix: 'ADV',
    columns: ['staff_id', 'amount:n', 'instalment:n', 'reason', 'status', 'decided_by', 'decided_at', 'decide_note', 'entry_id'],
  },
  // What the shop owed each person, and what they owed back, when the app
  // started being used.
  Pay_Openings: {
    group: 'hr',
    prefix: 'POP',
    columns: ['staff_id', 'owed:n', 'advance:n'],
  },
  // Repeating tasks. repeat: daily, weekly (days:j, 0 Sunday … 6 Saturday)
  // or monthly (day_of_month). link: a screen the task opens
  // (shared/tasks/tasks.js: repeat, every, days, day_of_month, dates). Given
  // to a person (staff_id), a role (manager or staff), a position or a team;
  // each: one task for every person of it, else one anyone of it may do.
  // priority: low, normal, high, urgent. checklist:j [{id, label, type: check,
  // number, text or photo, required, min, max, unit}]; evidence:j {before,
  // after, note}: photos or a note the person must give. Status: active,
  // paused, ended, held (kept for the next person in its position).
  Task_Templates: {
    group: 'hr',
    prefix: 'TTP',
    columns: [
      'title', 'details', 'staff_id', 'user_id', 'role', 'position', 'team_id', 'each:b', 'priority', 'repeat', 'every:n', 'days:j', 'day_of_month:n',
      'dates:j', 'due_time', 'link', 'checklist:j', 'evidence:j', 'start_date', 'end_date', 'status', 'needs_check:b', 'guide:j',
    ],
  },
  // Tasks, one-off or made from a template for one date. Given to a person
  // or a role (whoever of it does the task becomes its staff_id). Status:
  // open, to_check (done, waiting for the check by someone more senior),
  // done, not_done (with the person's reason), skipped (cancelled, or the
  // person was on leave), held (someone left; kept for the next person who
  // joins in its position). comments:j [{by, name, at, text}]. moved_from:
  // the date it was due before approved leave moved it; move_flag no_day:
  // there was no earlier working day to move it to. record_id: the record a
  // linked task was done with; override_reason: a manager let it be done
  // without one. answers:j {item id: value}; files:j [{slot: before, after,
  // receipt or a checklist item id, file_id}].
  Tasks: {
    group: 'hr',
    prefix: 'TSK',
    columns: [
      'template_id', 'each_of', 'title', 'details', 'staff_id', 'user_id', 'role', 'position', 'team_id', 'priority', 'due_date', 'due_time', 'link', 'status', 'record_id', 'override_reason',
      'checklist:j', 'evidence:j', 'answers:j', 'files:j',
      'note', 'done_at', 'done_by', 'checked_by', 'checked_at', 'check_note', 'skip_reason', 'moved_from', 'move_flag', 'comments:j', 'created_by', 'needs_check:b', 'started_at', 'started_by', 'guide:j',
    ],
  },
  // Biblion Stars: a month's board (ranked rows), kept live until the month
  // ends (final), its winner, and what a shareholder decided they get.
  Stars_Months: {
    group: 'hr',
    prefix: 'STR',
    columns: ['month', 'board:j', 'final:b', 'winner_id', 'decision', 'amount:n', 'note', 'decided_by', 'decided_at', 'entry_id', 'updated_at_hour'],
  },
  // A named group of people tasks can be given to. member_ids:j staff ids.
  // Status: active, inactive.
  Teams: {
    group: 'hr',
    prefix: 'TEM',
    columns: ['name', 'member_ids:j', 'status'],
  },
  // Someone leaving. kind: resignation or termination. notice_date: when
  // notice was given; last_day: the last day worked. Status: requested (a
  // resignation waiting to be accepted), accepted, settled (final pay
  // worked out and confirmed), completed (the person has left), withdrawn.
  // settlement:j: the confirmed figures.
  Separations: {
    group: 'hr',
    prefix: 'SEP',
    columns: [
      'staff_id', 'kind', 'notice_date', 'last_day', 'reason', 'status', 'settlement:j',
      'accepted_by', 'accepted_at', 'settled_by', 'settled_at', 'completed_by', 'completed_at', 'asked_by',
      // A shareholder's waiver of the notice cut {reason, by, at}; adjustments [{label, kind: add|deduct, amount, reason, by}];
      // the exit interview {date, reasons, liked, improve, would_return, by}.
      'notice_waiver:j', 'adjustments:j', 'exit_interview:j',
    ],
  },
  // Letters as issued: the text is kept as it was printed.
  Letters: {
    group: 'hr',
    prefix: 'LTR',
    columns: ['staff_id', 'kind', 'title', 'paragraphs:j', 'issued_by', 'issued_at'],
  },
  // Announcements, job descriptions and procedures (SOPs). audience:
  // everyone, staff, managers, or people (staff_ids:j). version_no goes up
  // when the words change, so everyone acknowledges again. show_until: an
  // announcement stays on Home until then. Status: active, archived.
  Docs: {
    group: 'hr',
    prefix: 'DOC',
    columns: ['kind', 'title', 'body', 'audience', 'staff_ids:j', 'needs_ack:b', 'version_no:n', 'show_until', 'status', 'published_at'],
  },
  // Who read and who acknowledged which version of a document.
  Doc_Reads: {
    group: 'hr',
    prefix: 'DRD',
    columns: ['doc_id', 'user_id', 'version_no:n', 'read_at', 'acked_at'],
  },
  // Performance reviews for a period. criteria:j and self:j: [{name, score
  // (1–5), note}]. facts:j: attendance and tasks in the period, kept when
  // shared. Status: self (waits for the person's own view), draft, shared,
  // acknowledged.
  Reviews: {
    group: 'hr',
    prefix: 'REV',
    columns: [
      'staff_id', 'from', 'to', 'status', 'criteria:j', 'self:j', 'summary', 'facts:j', 'staff_comment',
      'started_by', 'shared_by', 'shared_at', 'acked_at',
    ],
  },
  // Improvement plans, recognitions, disciplinary records and management
  // notes about a staff member. kind: plan, recognition, disciplinary, note. goals:j (plans) [{goal,
  // by, done}]; action (disciplinary): verbal_warning, written_warning,
  // final_warning, suspension, other; status (plans): open, closed.
  Staff_Records: {
    group: 'hr',
    prefix: 'SRC',
    columns: ['staff_id', 'kind', 'date', 'title', 'details', 'goals:j', 'action', 'status', 'entered_by'],
  },
  // Incidents and customer complaints. kind: incident, complaint;
  // staff_ids:j the people involved; severity: low, medium, high; status:
  // open, closed.
  Incidents: {
    group: 'hr',
    prefix: 'INC',
    columns: ['date', 'kind', 'title', 'details', 'customer', 'staff_ids:j', 'severity', 'actions', 'status', 'entered_by'],
  },
  // Training sessions; attendee_ids:j the staff who attended.
  Trainings: {
    group: 'hr',
    prefix: 'TRN',
    columns: ['date', 'title', 'trainer', 'attendee_ids:j', 'note', 'entered_by'],
  },
  // People applying for a job. stage: new, screening, interview,
  // reference_check, selected, approved, onboarding, hired, rejected,
  // withdrawn; history:j [{stage, at, by, note}]. From onboarding, staff_id
  // is their (draft, then active) staff record. The standard form:
  // education … available_from. interviews:j [{at, mode, interviewers,
  // skills, communication, attitude (1–5), recommendation, note, by}];
  // references:j [{referee, relation, phone, outcome, note, at, by}];
  // cv_suggest:j what reading the CV found, offered for the form.
  Applicants: {
    group: 'hr',
    prefix: 'APL',
    columns: [
      'name', 'phone', 'position', 'source', 'notes', 'stage', 'history:j',
      'offer_salary:n', 'start_date', 'staff_id',
      // Carried onto the staff record (and its ID card) when hired.
      'email', 'blood_group',
      'vacancy_id', 'education', 'experience', 'current_job', 'skills', 'languages', 'expected_salary:n', 'available_from',
      'interviews:j', 'references:j', 'cv_file_id', 'cv_ai:b', 'cv_suggest:j',
    ],
  },
  // A new person's first steps. steps:j: the labels, as set when they
  // started onboarding; ticks are in Checklist_Ticks.
  // Status: open, done (the record activated), cancelled (withdrawn).
  Onboarding: {
    group: 'hr',
    prefix: 'ONB',
    columns: ['staff_id', 'steps:j', 'status', 'done_at'],
  },
  // A report printed (or saved as PDF): which report, and of what (ref,
  // such as the month). A report-printing task is done with one.
  Report_Prints: {
    group: 'accounts',
    prefix: 'RPP',
    columns: ['report', 'ref', 'printed_by'],
  },
  // The one notification system (server/modules/notifications.js). text:
  // {t: message id, p: params}; area: the part of the app; key: stops the
  // same notification twice; done: what closed it (an approval decided).
  Notifications: {
    group: 'core',
    prefix: 'NTF',
    columns: ['user_id', 'area', 'priority', 'key', 'text:j', 'link', 'read_at', 'done:j', 'hidden:b', 'emailed_at'],
    log: true,
  },
  // A closed year moved out of the busiest tables (server/store/archived.js):
  // its archive spreadsheet, the checked file the app reads it from, and
  // how many rows each table gave (its activity log and ended sign-ins too).
  Year_Archives: {
    group: 'core',
    prefix: 'YAR',
    // cut: the year's last day; every row in its archive is dated up to it.
    // activity: the year's activity log, archived (Audit_Archives).
    columns: ['year:n', 'spreadsheet_id', 'file_id', 'checksum', 'counts:j', 'status', 'cut', 'activity'],
  },
  // Activity older than audit.archive_years, moved out of Audit_Log once a
  // month into a compressed, checked file on Drive: from and to (the
  // oldest and newest entry's time), how many, and its checksum.
  Audit_Archives: {
    group: 'core',
    prefix: 'AUA',
    columns: ['from', 'to', 'rows:n', 'file_id', 'name', 'checksum'],
  },
  // Each backup, restore test, restore and reset (server/modules/backup.js).
  // kind: incremental, daily, weekly, monthly, before, manual, restore_test,
  // restore or reset; base: the whole backup an incremental one started
  // from (a restore test's and a restore's: the backup used); versions:
  // every table's version then, to see what changed since; removed: the
  // file binned as older than what is kept; documents and missing: how many
  // documents it lists, and how many the restore test couldn't find.
  Backup_Runs: {
    group: 'core',
    prefix: 'BKP',
    columns: ['kind', 'file_id', 'name', 'checksum', 'bytes:n', 'tables:n', 'rows:n', 'result', 'note', 'base', 'versions:j', 'removed:b', 'documents:n', 'missing:n'],
  },
  // A ticked step of a checklist (server/kernel/steps.js): list, what it
  // is for (ref: a date, a month, an onboarding), the step, and done.
  // Who and when are the row's updated_by and updated_at.
  Checklist_Ticks: {
    group: 'core',
    prefix: 'CHK',
    columns: ['list', 'ref', 'step', 'done:b'],
  },
  // One row per closed date; reopening keeps the row with its reason.
  Day_Closings: {
    group: 'accounts',
    prefix: 'DCL',
    // balances: each bKash and bank account's balance as its own app showed
    // it at closing, beside the app's ({account_id, name, app, shown, diff}).
    columns: ['date', 'status', 'checklist:j', 'note', 'skip_reason', 'closed_by', 'closed_at', 'reopened_by', 'reopened_at', 'reopen_reason', 'balances:j'],
  },
  Audit_Log: {
    group: 'core',
    prefix: 'AUD',
    columns: ['user_id', 'user_name', 'action', 'table_name', 'record_id', 'before:j', 'after:j', 'reason', 'op_id'],
    log: true,
  },
  // Setup lists described in shared/lists/lists.js.
  ...listTables(),
});
