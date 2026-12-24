// The letters at /letters, in English, Sinhala and Tamil.
//
// en, si and ta each hold: name (in the list), subject, and body. {word} is replaced by what the visitor types.
// Sinhala and Tamil sentences are built so that nothing has to be added to the end of what someone types.
// Ask a fluent reader to check them, then set lettersChecked in src/settings.mjs to true.

export const LANGUAGES = [['en', 'English'], ['si', 'සිංහල'], ['ta', 'தமிழ்']];

/** Labels for the boxes. lines: how many lines the box has. */
export const fields = {
  name: { en: 'Your name', si: 'ඔබේ නම', ta: 'உங்கள் பெயர்' },
  address: { en: 'Your address', si: 'ඔබේ ලිපිනය', ta: 'உங்கள் முகவரி', lines: 3 },
  to: { en: 'Who it is for, with their address', si: 'ලිපිය ලබන්නා සහ ලිපිනය', ta: 'பெறுநரும் முகவரியும்', lines: 3 },
  date: { en: 'Date', si: 'දිනය', ta: 'திகதி' },
  from: { en: 'First day', si: 'ආරම්භක දිනය', ta: 'தொடங்கும் திகதி' },
  until: { en: 'Last day', si: 'අවසන් දිනය', ta: 'முடியும் திகதி' },
  reason: { en: 'Reason', si: 'හේතුව', ta: 'காரணம்', lines: 2 },
  cover: { en: 'Who does your work while you are away', si: 'ඔබේ රාජකාරි ආවරණය කරන්නා', ta: 'உங்கள் பணிகளைக் கவனிப்பவர்' },
  child: { en: 'Name of the child', si: 'දරුවාගේ නම', ta: 'பிள்ளையின் பெயர்' },
  grade: { en: 'Class', si: 'පන්තිය', ta: 'வகுப்பு' },
  post: { en: 'Your job title', si: 'ඔබේ තනතුර', ta: 'உங்கள் பதவி' },
  last: { en: 'Your last working day', si: 'අවසන් සේවා දිනය', ta: 'கடைசி வேலை நாள்' },
  item: { en: 'What you bought', si: 'මිල දී ගත් භාණ්ඩය හෝ සේවාව', ta: 'வாங்கிய பொருள் அல்லது சேவை' },
  bought: { en: 'When you bought it', si: 'මිල දී ගත් දිනය', ta: 'வாங்கிய திகதி' },
  bill: { en: 'Number on the bill', si: 'බිල්පත් අංකය', ta: 'பற்றுச்சீட்டு இலக்கம்' },
  problem: { en: 'What is wrong', si: 'ගැටලුව', ta: 'பிரச்சினை', lines: 3 },
  wish: { en: 'What you want them to do', si: 'ඔබේ ඉල්ලීම', ta: 'உங்கள் கோரிக்கை', lines: 2 },
  since: { en: 'When you started there', si: 'සේවයට බැඳුණු දිනය', ta: 'சேவையில் இணைந்த திகதி' },
  purpose: { en: 'What you need it for', si: 'සහතිකය අවශ්‍ය කාර්යය', ta: 'சான்றிதழ் தேவைப்படும் நோக்கம்' },
};

export const greeting = { en: 'Dear Sir or Madam,', si: 'මහත්මයාණෙනි / මහත්මියනි,', ta: 'மதிப்பிற்குரிய ஐயா / அம்மா,' };
export const closing = { en: 'Yours faithfully,', si: 'මෙයට, විශ්වාසී,', ta: 'இப்படிக்கு, உண்மையுள்ள,' };

export const letters = [
  {
    id: 'leave', fields: ['from', 'until', 'reason', 'cover'],
    en: { name: 'Asking for leave from work', subject: 'Request for leave', body: ['I would like to ask for leave from {from} to {until}.', 'Reason: {reason}', 'While I am away, my work will be covered by: {cover}', 'I would be grateful if you could approve this request.'] },
    si: { name: 'රැකියාවෙන් නිවාඩු ඉල්ලීම', subject: 'නිවාඩු ලබා ගැනීම සඳහා ඉල්ලීම', body: ['{from} සිට {until} දක්වා මට නිවාඩු ලබා දෙන මෙන් කාරුණිකව ඉල්ලා සිටිමි.', 'හේතුව: {reason}', 'මා නොමැති කාලය තුළ මගේ රාජකාරි ආවරණය කරන්නේ: {cover}', 'මෙම ඉල්ලීම අනුමත කරන්නේ නම් කෘතඥ වෙමි.'] },
    ta: { name: 'வேலையில் விடுமுறை கோருதல்', subject: 'விடுமுறை கோரிக்கை', body: ['{from} முதல் {until} வரை எனக்கு விடுமுறை வழங்குமாறு கேட்டுக்கொள்கிறேன்.', 'காரணம்: {reason}', 'நான் இல்லாத காலத்தில் எனது பணிகளைக் கவனிப்பவர்: {cover}', 'இந்தக் கோரிக்கையை அனுமதிக்குமாறு தயவுடன் கேட்டுக்கொள்கிறேன்.'] },
  },
  {
    id: 'school', fields: ['child', 'grade', 'from', 'until', 'reason'],
    en: { name: 'Child absent from school', subject: 'Absence from school', body: ['Name of my child: {child}', 'Class: {grade}', 'I am writing to let you know that my child cannot come to school from {from} to {until}.', 'Reason: {reason}', 'I would be grateful if you could tell us which lessons were missed.'] },
    si: { name: 'දරුවා පාසලට නොපැමිණීම', subject: 'පාසලට නොපැමිණීම දැනුම් දීම', body: ['මගේ දරුවාගේ නම: {child}', 'පන්තිය: {grade}', '{from} සිට {until} දක්වා දරුවාට පාසලට පැමිණීමට නොහැකි බව කාරුණිකව දන්වා සිටිමි.', 'හේතුව: {reason}', 'මඟ හැරුණු පාඩම් පිළිබඳව දැනුම් දෙන්නේ නම් කෘතඥ වෙමි.'] },
    ta: { name: 'பிள்ளை பாடசாலைக்கு வராமை', subject: 'பாடசாலைக்கு வருகை தராமை பற்றி அறிவித்தல்', body: ['எனது பிள்ளையின் பெயர்: {child}', 'வகுப்பு: {grade}', '{from} முதல் {until} வரை எனது பிள்ளையால் பாடசாலைக்கு வர முடியாது என்பதை அறியத் தருகிறேன்.', 'காரணம்: {reason}', 'தவறவிட்ட பாடங்களைப் பற்றி அறியத் தருமாறு கேட்டுக்கொள்கிறேன்.'] },
  },
  {
    id: 'resign', fields: ['post', 'last'],
    en: { name: 'Leaving a job', subject: 'Resignation', body: ['My job title: {post}', 'I am writing to resign from this position. My last working day will be: {last}', 'I will help to hand over my work before I leave.', 'Thank you for the support you have given me.'] },
    si: { name: 'රැකියාවෙන් ඉල්ලා අස්වීම', subject: 'සේවයෙන් ඉල්ලා අස්වීම', body: ['මා දරන තනතුර: {post}', 'ඉහත තනතුරෙන් ඉල්ලා අස්වන බව මෙයින් දන්වා සිටිමි. මගේ අවසන් සේවා දිනය: {last}', 'මගේ රාජකාරි භාර දීමට අවශ්‍ය සහාය ලබා දෙන්නෙමි.', 'මෙතෙක් ලබා දුන් සහයෝගයට ස්තූතිවන්ත වෙමි.'] },
    ta: { name: 'வேலையிலிருந்து விலகுதல்', subject: 'பதவி விலகல்', body: ['எனது பதவி: {post}', 'மேற்கூறிய பதவியிலிருந்து விலகுகிறேன் என்பதை இதன் மூலம் அறியத் தருகிறேன். எனது கடைசி வேலை நாள்: {last}', 'எனது பணிகளை ஒப்படைக்கத் தேவையான உதவியை வழங்குவேன்.', 'இதுவரை வழங்கிய ஆதரவுக்கு நன்றி.'] },
  },
  {
    id: 'complaint', fields: ['item', 'bought', 'bill', 'problem', 'wish'],
    en: { name: 'Complaint about something you bought', subject: 'Complaint', body: ['What I bought: {item}', 'Date: {bought}', 'Number on the bill: {bill}', 'What is wrong: {problem}', 'What I ask you to do: {wish}', 'A copy of the bill is attached. Please reply within 14 days.'] },
    si: { name: 'මිල දී ගත් දෙයක් ගැන පැමිණිල්ල', subject: 'පැමිණිල්ල', body: ['මිල දී ගත් භාණ්ඩය හෝ සේවාව: {item}', 'දිනය: {bought}', 'බිල්පත් අංකය: {bill}', 'ගැටලුව: {problem}', 'මගේ ඉල්ලීම: {wish}', 'බිල්පතේ පිටපතක් මේ සමඟ අමුණා ඇත. දින 14ක් ඇතුළත පිළිතුරක් ලබා දෙන මෙන් ඉල්ලා සිටිමි.'] },
    ta: { name: 'வாங்கிய பொருள் பற்றிய முறைப்பாடு', subject: 'முறைப்பாடு', body: ['வாங்கிய பொருள் அல்லது சேவை: {item}', 'திகதி: {bought}', 'பற்றுச்சீட்டு இலக்கம்: {bill}', 'பிரச்சினை: {problem}', 'எனது கோரிக்கை: {wish}', 'பற்றுச்சீட்டின் பிரதி இத்துடன் இணைக்கப்பட்டுள்ளது. 14 நாட்களுக்குள் பதில் தருமாறு கேட்டுக்கொள்கிறேன்.'] },
  },
  {
    id: 'service', fields: ['post', 'since', 'purpose'],
    en: { name: 'Asking for a service letter', subject: 'Request for a service letter', body: ['My job title: {post}', 'I started on: {since}', 'I need the letter for: {purpose}', 'Please give me a service letter that states my job title and how long I have worked here.'] },
    si: { name: 'සේවා සහතිකයක් ඉල්ලීම', subject: 'සේවා සහතිකයක් ලබා ගැනීම සඳහා ඉල්ලීම', body: ['මගේ තනතුර: {post}', 'සේවයට බැඳුණු දිනය: {since}', 'සහතිකය අවශ්‍ය කාර්යය: {purpose}', 'මගේ තනතුර සහ සේවා කාලය සඳහන් සේවා සහතිකයක් ලබා දෙන මෙන් කාරුණිකව ඉල්ලා සිටිමි.'] },
    ta: { name: 'சேவைச் சான்றிதழ் கோருதல்', subject: 'சேவைச் சான்றிதழ் கோரிக்கை', body: ['எனது பதவி: {post}', 'சேவையில் இணைந்த திகதி: {since}', 'சான்றிதழ் தேவைப்படும் நோக்கம்: {purpose}', 'எனது பதவியையும் சேவைக் காலத்தையும் குறிப்பிட்டு சேவைச் சான்றிதழ் ஒன்றை வழங்குமாறு கேட்டுக்கொள்கிறேன்.'] },
  },
];
