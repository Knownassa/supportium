// Everything the chat says by itself. Bots answer in the visitor's own language already.

const en = {
  open: 'Open support chat', close: 'Close', fresh: 'Start a new chat', type: 'Ask a question', send: 'Send',
  point: 'Point at something on the page', pointing: 'Press the thing you mean. Esc to stop.', about: 'About', online: 'Online',
  person: 'Talk to a person', waiting: 'A person will reply here', withPerson: 'You are talking to a person', solved: 'That solved it', stuck: 'Still stuck',
  glad: 'Glad that worked.', sorry: 'Sorry about that. A person can take a look.', show: 'Show me', again: 'Show me again', from: 'From',
  sendForm: 'Send', sent: 'Sent', yes: 'Yes, do it', no: 'No', done: 'Done', next: 'Next', back: 'Back', end: 'Stop',
  step: (n: number, of: number) => `${n} of ${of}`, lost: (t: string) => `I cannot see “${t}” here yet. Open the page it is on and I will carry on.`,
  offline: 'The chat cannot be reached right now. Check your connection and try again.', thinking: (n: string) => `${n} is looking`, required: 'Please fill this in', by: 'Powered by',
  whatIs: 'What is this?', stuckForm: 'This form did not go through. I can show you what it needs.', stuckPress: (t: string) => `Is “${t}” not doing what you expect? I can help.`,
  helpMe: 'Show me', helpForm: 'What is missing on this form?', helpPress: 'This does not work for me', later: 'No thanks',
  recording: (n: string) => `Recording “${n}”`, recordStart: 'Press the things a visitor should press, in order. Your website works as usual.', recordMore: 'Go on, or press Next to write the comments.',
  recordWords: 'This is what the cursor will say at each stop. Change it as you like.', recordSave: 'Save', recordStop: 'Stop without saving', recorded: 'Saved to the skill. You can close this page.',
  ticket: 'Your ticket', name: 'Your name', email: 'Email', need: 'What do you need?', makeTicket: 'Make a ticket', badEmail: 'That email does not look right.', waitingShort: 'Waiting', isSolved: 'Solved',
  until: (d: Date) => `Open until ${d.toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' })} without a message`,
  withWho: (n: string) => `With ${n}`, writing: (n: string) => `${n} is writing`, undo: 'Undo', pressIt: (t: string) => `Press “${t}”.`, fillIn: (t: string) => `Fill in “${t}”.`,
  attach: 'Add a file', shot: 'Take a screenshot', shotHint: 'Drag over the part you mean', shotAll: 'Use all of it', cancel: 'Cancel', voice: 'Record a voice message', voiceSend: 'Send the voice message', voiceStop: 'Throw it away',
  checking: 'Checking it', checked: 'Checked', remove: 'Remove', dropHere: 'Drop it here', tooLarge: 'This file is too large. The most is 10 MB.', tooMany: 'Five files is the most for one message.', picture: 'Picture',
  noMic: 'The microphone is not allowed. Your browser can allow it, beside the address of this page.', play: 'Play', pause: 'Pause', openIt: 'Open',
  guiding: (n: string) => `${n} is guiding`, askAbout: 'People often ask', site: 'Supportium, opens in a new tab',
};
const bn: typeof en = {
  open: 'সাপোর্ট চ্যাট খুলুন', close: 'বন্ধ করুন', fresh: 'নতুন চ্যাট শুরু করুন', type: 'আপনার প্রশ্ন লিখুন', send: 'পাঠান',
  point: 'পেজের কিছু দেখিয়ে দিন', pointing: 'যেটা বোঝাতে চান সেটায় চাপুন। বন্ধ করতে Esc।', about: 'বিষয়', online: 'অনলাইন',
  person: 'মানুষের সাথে কথা বলুন', waiting: 'একজন মানুষ এখানে উত্তর দেবেন', withPerson: 'আপনি একজন মানুষের সাথে কথা বলছেন', solved: 'সমাধান হয়েছে', stuck: 'এখনও হয়নি',
  glad: 'কাজ হয়েছে জেনে ভালো লাগল।', sorry: 'দুঃখিত। একজন মানুষ দেখে দিতে পারেন।', show: 'দেখিয়ে দিন', again: 'আবার দেখান', from: 'সূত্র',
  sendForm: 'পাঠান', sent: 'পাঠানো হয়েছে', yes: 'হ্যাঁ, করুন', no: 'না', done: 'শেষ', next: 'পরেরটা', back: 'আগেরটা', end: 'থামুন',
  step: (n, of) => `${of}টির ${n} নম্বর`, lost: (t) => `“${t}” এখানে দেখতে পাচ্ছি না। যে পেজে আছে সেটা খুলুন, আমি আবার শুরু করব।`,
  offline: 'চ্যাটে এখন পৌঁছানো যাচ্ছে না। ইন্টারনেট দেখে আবার চেষ্টা করুন।', thinking: (n) => `${n} দেখছে`, required: 'এটা পূরণ করুন', by: 'চালাচ্ছে',
  whatIs: 'এটা কী?', stuckForm: 'ফর্মটা যায়নি। কী বাকি আছে, আমি দেখিয়ে দিতে পারি।', stuckPress: (t) => `“${t}” কাজ করছে না মনে হচ্ছে? আমি সাহায্য করতে পারি।`,
  helpMe: 'দেখিয়ে দিন', helpForm: 'এই ফর্মে কী বাকি আছে?', helpPress: 'এটা কাজ করছে না', later: 'এখন না',
  recording: (n) => `“${n}” রেকর্ড হচ্ছে`, recordStart: 'ভিজিটর যা যা চাপবেন, সেগুলো একটার পর একটা চাপুন। আপনার ওয়েবসাইট আগের মতোই কাজ করবে।', recordMore: 'আরও চাপুন, অথবা মন্তব্য লিখতে “পরেরটা” চাপুন।',
  recordWords: 'প্রতিটি জায়গায় কার্সর এই কথাগুলো বলবে। ইচ্ছেমতো বদলে নিন।', recordSave: 'সেভ করুন', recordStop: 'সেভ না করে বন্ধ করুন', recorded: 'স্কিলে সেভ হয়েছে। এই পেজ বন্ধ করতে পারেন।',
  ticket: 'আপনার টিকেট', name: 'আপনার নাম', email: 'ইমেইল', need: 'আপনার কী দরকার?', makeTicket: 'টিকেট তৈরি করুন', badEmail: 'ইমেইলটা ঠিক মনে হচ্ছে না।', waitingShort: 'অপেক্ষায়', isSolved: 'সমাধান হয়েছে',
  until: (d) => `মেসেজ না এলে ${d.toLocaleDateString('bn-BD', { weekday: 'long', month: 'long', day: 'numeric' })} পর্যন্ত খোলা`,
  withWho: (n) => `${n} সাথে আছেন`, writing: (n) => `${n} লিখছেন`, undo: 'বাদ দিন', pressIt: (t) => `“${t}” চাপুন।`, fillIn: (t) => `“${t}” পূরণ করুন।`,
  attach: 'ফাইল যোগ করুন', shot: 'স্ক্রিনশট নিন', shotHint: 'যে অংশটা বোঝাতে চান, টেনে বেছে নিন', shotAll: 'পুরোটা নিন', cancel: 'বাতিল', voice: 'ভয়েস মেসেজ রেকর্ড করুন', voiceSend: 'ভয়েস মেসেজ পাঠান', voiceStop: 'ফেলে দিন',
  checking: 'যাচাই হচ্ছে', checked: 'যাচাই হয়েছে', remove: 'সরিয়ে দিন', dropHere: 'এখানে ছেড়ে দিন', tooLarge: 'ফাইলটা বেশি বড়। সর্বোচ্চ ১০ MB।', tooMany: 'একটা মেসেজে সর্বোচ্চ পাঁচটা ফাইল।', picture: 'ছবি',
  noMic: 'মাইক্রোফোনের অনুমতি নেই। এই পেজের ঠিকানার পাশে ব্রাউজার থেকে অনুমতি দিতে পারেন।', play: 'চালান', pause: 'থামান', openIt: 'খুলুন',
  guiding: (n) => `${n} পথ দেখাচ্ছে`, askAbout: 'সবাই যা জানতে চান', site: 'Supportium, নতুন ট্যাবে খুলবে',
};
export const speak = () => (document.documentElement.lang.startsWith('bn') ? bn : en);
export type Words = typeof en;
