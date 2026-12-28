// Prepared explanations are selected locally. Match the published fact exactly
// so edits take effect immediately, then fall back to the live page summary.
const notes=new Map([
  ["share-and-drop",{
    source:{"storage": "The host holds the selected files during the session. A completed download stays with the receiver."},
    topics:/\b(?:store|stored|storage|saved|reside)\b|সংরক্ষ|কোথায় থাকে|সেভ থাকে/iu, expand:false,
    en:"During a transfer the sender holds the selected files. Once a download finishes, the receiver keeps a separate copy, even after the session ends.",
    bn:"ট্রান্সফারের সময় বাছাই করা ফাইলগুলো প্রেরকের ডিভাইসে থাকে। ডাউনলোড শেষ হলে প্রাপকের ডিভাইসে আলাদা কপি থাকে। সেশন শেষ করলেও সেই কপি মুছে যায় না।"
  }],
  ["bluetooth-mesh",{
    source:{"storage": "A cache of the 100 most recent message identifiers helps a device recognise repeated packets.", "approach": "I gave each message an identifier and a hop limit. Each relay checks a short history of recent identifiers, passes on unseen messages and reduces the remaining budget. A QR code helps pair identities."},
    topics:/\b(?:duplicates?|repeated|cache|remembered|how many ids)\b|একই বার্তা|ডুপ্লিকেট|ক্যাশ/iu, expand:false,
    en:"Each Bluetooth relay checks the incoming message ID against the last 100 IDs it has seen. It skips duplicates. For a new message, each relay reduces the remaining hop count by one. When the count reaches zero, forwarding stops.",
    bn:"প্রতিটি ফোন বার্তার আইডি তার দেখা সর্বশেষ ১০০টি আইডির সঙ্গে মিলিয়ে দেখে। একই বার্তা আবার পেলে সেটি আর পাঠায় না। নতুন বার্তা এক ফোন থেকে পরের ফোনে যাওয়ার সময় বাকি ধাপের সংখ্যা এক করে কমে। শূন্যে পৌঁছালে বার্তাটি আর এগোয় না।"
  }],
  ["sr-browser",{
    source:{"storage": "Groups describe the local workspace. A shared link only carries a page address."},
    topics:/\b(?:groups?|tabs?|handoff|share[ds]?|sync|links?)\b|ট্যাব|শেয়ার|লিংক|লিঙ্ক|সিঙ্ক/iu, expand:true,
    en:"A tab group stays on the device where you set it up. If you want to continue reading on another device, you can share a single page address without moving the rest of the group.",
    bn:"ট্যাবের গ্রুপ যে ডিভাইসে সাজানো হয়, সেখানেই থাকে। অন্য ডিভাইসে কোনো লেখা পড়তে চাইলে শুধু সেই পেজের লিংক পাঠানো যায়। বাকি ট্যাবগুলো আগের মতোই থাকে।"
  }],
  ["linkverse",{
    source:{"storage": "Turso holds account and chat records. Supabase stores image and voice attachments."},
    topics:/\b(?:stor(?:e[ds]?|ing|age)|sav(?:e[ds]?|ing)|attachments?|databases?|pictures?|media)\b|কোথায় রাখে|কোথায় থাকে|ডেটাবেস|স্টোরেজ|সেভ|সংরক্ষ|মিডিয়া|ছবি.{0,35}রাখ/iu, expand:true,
    en:"LinkVerse keeps account and chat records in Turso. Photos and voice attachments go to Supabase, so the message record and its media can be handled separately.",
    bn:"LinkVerse অ্যাকাউন্ট ও চ্যাটের তথ্য Turso-তে রাখে। ছবি আর ভয়েস মেসেজের ফাইল থাকে Supabase-এ। ফলে মেসেজের তথ্য ও তার সঙ্গে পাঠানো ফাইল আলাদাভাবে সামলানো যায়।"
  }],
  ["sr-cloud",{
    source:{"storage": "Files live in Telegram channels. Downloads create separate copies on the device."},
    topics:/\b(?:stor(?:e[ds]?|ing|age)|download(?:s|ing|ed)?|cop(?:y|ies)|telegram|folders?)\b|ডাউনলোড|টেলিগ্রাম|স্টোরেজ|কোথায় থাকে/iu, expand:true,
    en:"SR Cloud groups files in Telegram channels. Downloading a file creates a separate copy on the device. The channel file and that local copy can then be managed independently.",
    bn:"SR Cloud-এ ফাইলগুলো টেলিগ্রাম চ্যানেলে থাকে। ফাইল ডাউনলোড করলে ডিভাইসে আলাদা কপি তৈরি হয়। চ্যানেলের ফাইল আর ডাউনলোড করা কপি আলাদাভাবে রাখা যায়।"
  }],
  ["orbitpay",{
    source:{"security": "The sandbox accepts fictional credits only. It has no connection to a bank, card or payment network."},
    topics:/\b(?:banks?|real|money|wallet|currency|payments?|transactions?|cards?|simulate|credits?)\b|ব্যাংক|টাকা|লেনদেন|পেমেন্ট|কার্ড|বাস্তব|আসল/iu, expand:true,
    en:"OrbitPay is a simulation. It uses fictional credits and has no connection to a bank, card or payment network. You can try a transfer without moving real money.",
    bn:"OrbitPay একটি সিমুলেশন। এখানে পরীক্ষার জন্য কাল্পনিক ক্রেডিট ব্যবহার করা হয়। কোনো ব্যাংক, কার্ড বা পেমেন্ট নেটওয়ার্ক যুক্ত নেই, তাই বাস্তবে টাকা লেনদেন হয় না।"
  }],
  ["pricepulse",{
    source:{"approach": "I linked price observations to a product, a shop and a time. A location filter narrows the comparison to nearby options while older observations provide context."},
    topics:/\b(?:shops?|freshness|location|distance|nearby|observations?|prices?)\b|দোকান|দাম|দূরত্ব|পণ্য|দর|অবস্থান/iu, expand:true,
    en:"PricePulse matches each observed price to a product, a shop and a time. It narrows the results to nearby shops so you can compare the same item and see how recent each price is.",
    bn:"PricePulse প্রতিটি দামের সঙ্গে পণ্যের নাম, দোকান ও দাম সংগ্রহের সময় মিলিয়ে রাখে। লোকেশন দিয়ে কাছের দোকানগুলো বেছে নিলে একই পণ্যের দাম তুলনা করা যায়। কোন দামটি কত দিনের পুরোনো, সেটাও বোঝা যায়।"
  }],
  ["remember",{
    source:{"approach": "I moved the calendar check to a scheduled Apps Script task. The reminder windows cover seven, three and one day in advance, plus the day itself.", "description": "Birthday and anniversary reminders for people using more than one device. A scheduled check looks ahead to the next important date."},
    topics:/\b(?:days?|when|far|early|advance|reminders?|schedule|often|notified|notifications?)\b|কত দিন|কতদিন|কখন|রিমাইন্ডার|নোটিফিকেশন|আগে/iu, expand:true,
    en:"Remember checks the calendar on a schedule using Apps Script. For each saved occasion, reminders are planned 7 days, 3 days and 1 day ahead, and on the day itself.",
    bn:"Remember নির্দিষ্ট সময়ে Apps Script দিয়ে ক্যালেন্ডার পরীক্ষা করে। সংরক্ষিত জন্মদিন বা বার্ষিকীর ৭ দিন, ৩ দিন ও ১ দিন আগে এবং সেই দিনও মনে করিয়ে দেওয়ার ব্যবস্থা আছে।"
  }],
  ["sr-update-center",{
    source:{"approach": "I grouped releases by application and platform, then separated the version check from the step that retrieves a package."},
    topics:/\b(?:platform|installed|versions?|release|package|device)\b|ভার্সন|সংস্করণ|ডিভাইস|রিলিজ/iu, expand:true,
    en:"SR Update Center groups releases by app and platform. It checks which version belongs on a device before fetching the package. Checking for an update and downloading it are separate steps.",
    bn:"SR Update Center অ্যাপ ও প্ল্যাটফর্ম অনুযায়ী রিলিজগুলো সাজায়। আগে দেখে ডিভাইসের জন্য কোন সংস্করণটি প্রযোজ্য। আপডেট আছে কি না দেখা আর ফাইল ডাউনলোড করা দুটি আলাদা ধাপ।"
  }],
  ["voice-assistant",{
    source:{"approach": "I separated speech input, conversation context and the spoken response. This lets me think about what the next turn needs to remember and when a new topic should start."},
    topics:/\b(?:context|follow up|remember|speech|voice|conversation)\b|কথোপকথন|প্রসঙ্গ|কণ্ঠ|ভয়েস|ফলো/iu, expand:true,
    en:"The voice assistant separates speech input, conversation context and spoken output. That lets it use the previous topic to interpret a short follow-up question and then speak the answer.",
    bn:"ভয়েস অ্যাসিস্ট্যান্টে কথা শোনা, আগের কথার প্রসঙ্গ ধরে রাখা এবং উত্তর শোনানোর কাজগুলো আলাদা। তাই পরের প্রশ্নটি ছোট হলেও আগের আলোচনার সঙ্গে মিলিয়ে তার অর্থ বোঝা যায়।"
  }],
  ["portfolio",{
    source:{"approach": "I separated the public reading experience from authenticated editing. The public view consumes published content, while the studio handles drafts, media and changes to the site."},
    topics:/\b(?:published|drafts?|editorial|editing)\b|প্রকাশিত|খসড়া/iu, expand:false,
    en:"The portfolio has a separate editing workspace. Readers see the published pages, while unfinished changes stay in the editor until the owner publishes them.",
    bn:"পোর্টফোলিওর লেখা সম্পাদনার জায়গা আলাদা। ভিজিটররা প্রকাশিত পেজগুলো দেখেন। নতুন খসড়া প্রকাশ না করা পর্যন্ত সেটি সম্পাদকের কাছেই থাকে।"
  }],
]);

export function preparedAnswer(project,question,lang,detail){
  const note=notes.get(project.id);
  if(!note||!['en','bn'].includes(lang))return '';
  if(!note.topics.test(question)&&!(detail&&note.expand))return '';
  if(!Object.entries(note.source).every(([key,value])=>project[key]===value))return '';
  return note[lang];
}

// Previous tabs may still import this name. They should display the answer
// they already computed without making a network request.
export async function cloudReply(){return {groundedOnly:true};}
