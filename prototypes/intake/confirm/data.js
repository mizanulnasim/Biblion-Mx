// Sample session for the confirm-card prototype: 12 made-up books as they would arrive after a light-box session.
// Every book, person, publisher and price is invented, and every ISBN has a wrong check digit on purpose.
// The shape of a book and its fields is described at the top of confirm.js. A candidate's note says where exactly its
// value was seen; a cover is only what the drawing needs. Two books were not weighed, one weight was typed at the scale,
// one does not fit its book, and one book was skipped at the light box and so has no measured size.
globalThis.BiblionSample = (() => {
  const from = (source) => (value) => ({ value, source });
  const book = from('book'), record = from('record'), internet = from('internet'), model = from('model'), measure = from('measure');
  const doubt = (kind, ...candidates) => ({ doubt: kind, candidates });
  const seen = (candidate, note) => ({ ...candidate, note });
  const said = (grams) => ({ grams, source: 'voice' });

  return [
    {
      id: 'b01', placed: 'freehand', weight: said(182), cover: { paper: '#1f5c66', ink: '#f3ead2', motif: 'waves' },
      fields: {
        title: book('জলের নিচে ডাকঘর'), writer: book('রেহনুমা তলাপাত্র'), publisher: book('কুয়াশা টিলা প্রকাশনী'),
        isbn: book('9789849010374'), price: book('280'), pages: book('144'), language: book('bn'),
        binding: model('paperback'), size: measure('140×215×11'),
      },
    },
    {
      id: 'b02', placed: 'freehand', weight: said(548), cover: { paper: '#e9dfc8', ink: '#3a2a22', motif: 'grid' },
      fields: {
        title: book('A Field Guide to Quiet Rooms'), writer: book('Ilsa Brackenmoor'), publisher: record('Crooked Kettle Press'),
        isbn: book('9789849010749'), price: record('650'), pages: internet('312'), language: book('en'),
        binding: model('hardcover'), size: measure('152×229×27'),
      },
    },
    {
      id: 'b03', placed: 'freehand', weight: said(251), cover: { paper: '#f0b541', ink: '#2b2118', motif: 'sun' },
      fields: {
        title: book('নদীর ধারে আলো'), writer: book('শাফকাত দীঘিপাড়'), publisher: book('সাদা শালিক বই'),
        isbn: book('9789849011111'),
        price: doubt('disagree', seen(book('350'), 'backCover'), record('320')),
        pages: doubt('disagree', seen(book('212'), 'lastNumbered'), record('224')),
        language: book('bn'), binding: model('paperback'), size: measure('140×215×16'),
      },
    },
    {
      id: 'b04', placed: 'freehand', cover: { paper: '#7a2e3b', ink: '#f6e7d8', motif: 'bars' },
      fields: {
        title: book('চিলেকোঠার অঙ্ক'), writer: book('তিথি বনবীথি'), publisher: book('তেঁতুলতলা ছাপাঘর'),
        isbn: book('9789849011487'), price: book('180'), pages: book('88'), language: book('bn'),
        binding: model('paperback'), size: measure('120×180×7'),
      },
    },
    {
      id: 'b05', weight: said(560), skipped: true, cover: { paper: '#22313f', ink: '#e8c877', motif: 'lamp' },
      fields: {
        title: doubt('unread', seen(model('The Lamplighter’s Almanac'), 'fromCover')),
        writer: book('Corin Ashgrove-Bell'), publisher: book('Ninth Lantern Books'), isbn: book('9789849011852'),
        price: book('720'), pages: doubt('unread'), language: book('en'), binding: model('hardcover'),
        size: doubt('unmeasured'),
      },
    },
    {
      id: 'b06', placed: 'freehand', weight: { grams: 402, source: 'screen' }, cover: { paper: '#d8e4dc', ink: '#17352c', motif: 'hills' },
      fields: {
        title: book('দুপুরের ট্রেন, রাতের নদী'), writer: book('ইমন কলাতলী'), publisher: record('কুয়াশা টিলা প্রকাশনী'),
        isbn: book('9789849012224'), price: book('400'), pages: book('256'), language: book('bn'),
        binding: model('hardcover'), size: measure('140×215×22'),
      },
    },
    {
      id: 'b07', placed: 'freehand', weight: said(205), cover: { paper: '#c8553d', ink: '#fff4e0', motif: 'kite' },
      fields: {
        title: book('Small Engines of the Monsoon'), writer: book('Tavish Oduya-Reem'), publisher: book('Crooked Kettle Press'),
        isbn: book('9789849012590'), price: book('540'), pages: book('198'), language: book('en'),
        binding: model('paperback'),
        size: doubt('photos', seen(measure('129×198×18'), 'flat'), seen(measure('129×198×31'), 'standing')),
      },
    },
    {
      id: 'b08', placed: 'corner', weight: said(139), cover: { paper: '#4f7a68', ink: '#f4f1ea', motif: 'leaf' },
      fields: {
        title: book('ছাদবাগানের খাতা'), writer: book('আদ্রিতা নলখাগড়া'), publisher: book('তেঁতুলতলা ছাপাঘর'),
        isbn: book('9789849012965'), price: record('220'), pages: book('120'), language: book('bn'),
        binding: model('paperback'), size: measure('148×210×9'),
      },
    },
    {
      id: 'b09', placed: 'freehand', notCheckedOnline: true, cover: { paper: '#efe9dc', ink: '#283a5b', motif: 'moon' },
      fields: {
        title: book('লবণের হিসাব'), writer: doubt('single', seen(book('তাহমিদ রূপসা ওসমানী'), 'spine')),
        publisher: book('সাদা শালিক বই'), isbn: book('9789849013337'), price: book('300'), pages: book('176'),
        language: book('bn'), binding: model('paperback'), size: measure('140×215×13'),
      },
    },
    {
      id: 'b10', placed: 'corner', weight: said(171), cover: { paper: '#2f4858', ink: '#f6d9a8', motif: 'grid' },
      fields: {
        title: book('Seven Ways to Fold a Map'), writer: book('Nerys Calloway-Dutta'), publisher: book('Ninth Lantern Books'),
        isbn: book('9789849013702'), price: internet('480'), pages: book('164'), language: book('en'),
        binding: model('paperback'), size: measure('129×198×14'),
      },
    },
    {
      id: 'b11', placed: 'freehand', weight: said(420), cover: { paper: '#6b4a8a', ink: '#fbe9f0', motif: 'kite', logo: true },
      fields: {
        title: book('ঘুড়ির সুতোয় শহর'), writer: book('মেহরিন ঝাউতলা'),
        publisher: doubt('logo', seen(record('দুই নৌকা প্রকাশনী'), 'sameLogo'), seen(model('জোড়া নৌকা প্রকাশ'), 'fromLogo')),
        isbn: book('9789849014075'), price: book('260'), pages: book('132'), language: book('bn'),
        binding: model('paperback'), size: measure('140×215×10'),
      },
    },
    {
      id: 'b12', placed: 'corner', weight: said(812), cover: { paper: '#103d4a', ink: '#dfeee6', motif: 'waves' },
      fields: {
        title: book('বর্ষার অভিধান'), writer: book('সৌম্য পাথরঘাটা'), publisher: record('কুয়াশা টিলা প্রকাশনী'),
        isbn: book('9789849014440'), price: book('850'), pages: book('448'), language: book('bn'),
        binding: model('hardcover'), size: measure('160×240×36'),
      },
    },
  ];
})();
