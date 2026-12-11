// What the customer is told at each step of an order, in English and Bangla. Each message is short enough for one
// text message (160 letters in English, 70 in Bangla) with an order number of up to 10 letters. This only makes
// the words; sending them (SMS, email, a chat app) is not here.

// Which steps tell the customer unless the shop's settings say otherwise.
export const TELLS_BY_DEFAULT = Object.freeze({
  taken: true,
  confirmed: true,
  picked: false,
  packed: false,
  handed_over: true,
  on_the_way: true,
  delivered: true,
  paid: false,
  cancelled: true,
  refused: true,
  returned: false,
  part_delivered: true,
});

const TEMPLATES = {
  en: {
    taken: 'Biblion: we have your order {number}. We will confirm it soon.',
    confirmed: 'Biblion: order {number} is confirmed. We are getting your books ready.',
    picked: 'Biblion: the books for order {number} are off the shelf.',
    packed: 'Biblion: order {number} is packed.',
    handed_over: 'Biblion: order {number} is with the courier.',
    on_the_way: 'Biblion: order {number} is on its way to you. Please keep your phone on.',
    delivered: 'Biblion: order {number} has been delivered. Thank you.',
    paid: 'Biblion: we have received the payment for order {number}. Thank you.',
    cancelled: 'Biblion: order {number} has been cancelled.',
    refused: 'Biblion: order {number} could not be delivered. If this is a mistake, please tell us.',
    returned: 'Biblion: order {number} has come back to us.',
    part_delivered: 'Biblion: part of order {number} has been delivered. We will contact you about the rest.',
  },
  bn: {
    taken: 'বিবলিওন: আপনার অর্ডার {number} পেয়েছি। শিগগিরই নিশ্চিত করব।',
    confirmed: 'বিবলিওন: অর্ডার {number} নিশ্চিত হয়েছে। বই গোছানো হচ্ছে।',
    picked: 'বিবলিওন: অর্ডার {number}-এর বই তাক থেকে নেওয়া হয়েছে।',
    packed: 'বিবলিওন: অর্ডার {number} প্যাক করা হয়েছে।',
    handed_over: 'বিবলিওন: অর্ডার {number} কুরিয়ারকে দেওয়া হয়েছে।',
    on_the_way: 'বিবলিওন: অর্ডার {number} আপনার কাছে আসছে। ফোন খোলা রাখুন।',
    delivered: 'বিবলিওন: অর্ডার {number} পৌঁছে গেছে। ধন্যবাদ।',
    paid: 'বিবলিওন: অর্ডার {number}-এর টাকা পেয়েছি। ধন্যবাদ।',
    cancelled: 'বিবলিওন: অর্ডার {number} বাতিল করা হয়েছে।',
    refused: 'বিবলিওন: অর্ডার {number} দেওয়া যায়নি। ভুল হলে আমাদের জানান।',
    returned: 'বিবলিওন: অর্ডার {number} আমাদের কাছে ফিরে এসেছে।',
    part_delivered: 'বিবলিওন: অর্ডার {number}-এর কিছু বই পৌঁছেছে। বাকিটা নিয়ে জানাব।',
  },
};

// The message for one step, in the customer's language, with the order number put in.
export function message(state, language, number) {
  const words = Object.hasOwn(TEMPLATES, language) ? TEMPLATES[language] : null;
  if (!words) throw new RangeError(`no messages in language: ${language}`);
  if (!Object.hasOwn(words, state)) throw new RangeError(`no message for step: ${state}`);
  if (typeof number !== 'string' || number === '') throw new RangeError('the order number is needed');
  return words[state].replace('{number}', number);
}
