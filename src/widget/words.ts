// Everything the chat says by itself. Bots answer in the visitor's own language already.

const en = {
  open: 'Open support chat', close: 'Close', fresh: 'Start a new chat', type: 'Ask a question', send: 'Send',
  point: 'Point at something on the page', pointing: 'Press the thing you mean. Esc to stop.', about: 'About', online: 'Online',
  person: 'Talk to a person', waiting: 'A person will reply here', withPerson: 'You are talking to a person', solved: 'That solved it', stuck: 'Still stuck',
  glad: 'Glad that worked.', sorry: 'Sorry about that. A person can take a look.', show: 'Show me', again: 'Show me again', from: 'From',
  sendForm: 'Send', sent: 'Sent', yes: 'Yes, do it', no: 'No', done: 'Done', next: 'Next', back: 'Back', end: 'Stop',
  step: (n: number, of: number) => `${n} of ${of}`, lost: (t: string) => `I cannot see “${t}” here yet. Open the page it is on and I will carry on.`,
  offline: 'The chat cannot be reached right now. Check your connection and try again.', thinking: (n: string) => `${n} is looking`, required: 'Please fill this in', by: 'Powered by',
};
const bn: typeof en = {
  open: 'সাপোর্ট চ্যাট খুলুন', close: 'বন্ধ করুন', fresh: 'নতুন চ্যাট শুরু করুন', type: 'আপনার প্রশ্ন লিখুন', send: 'পাঠান',
  point: 'পেজের কিছু দেখিয়ে দিন', pointing: 'যেটা বোঝাতে চান সেটায় চাপুন। বন্ধ করতে Esc।', about: 'বিষয়', online: 'অনলাইন',
  person: 'মানুষের সাথে কথা বলুন', waiting: 'একজন মানুষ এখানে উত্তর দেবেন', withPerson: 'আপনি একজন মানুষের সাথে কথা বলছেন', solved: 'সমাধান হয়েছে', stuck: 'এখনও হয়নি',
  glad: 'কাজ হয়েছে জেনে ভালো লাগল।', sorry: 'দুঃখিত। একজন মানুষ দেখে দিতে পারেন।', show: 'দেখিয়ে দিন', again: 'আবার দেখান', from: 'সূত্র',
  sendForm: 'পাঠান', sent: 'পাঠানো হয়েছে', yes: 'হ্যাঁ, করুন', no: 'না', done: 'শেষ', next: 'পরেরটা', back: 'আগেরটা', end: 'থামুন',
  step: (n, of) => `${of}টির ${n} নম্বর`, lost: (t) => `“${t}” এখানে দেখতে পাচ্ছি না। যে পেজে আছে সেটা খুলুন, আমি আবার শুরু করব।`,
  offline: 'চ্যাটে এখন পৌঁছানো যাচ্ছে না। ইন্টারনেট দেখে আবার চেষ্টা করুন।', thinking: (n) => `${n} দেখছে`, required: 'এটা পূরণ করুন', by: 'চালাচ্ছে',
};
export const speak = () => (document.documentElement.lang.startsWith('bn') ? bn : en);
export type Words = typeof en;
