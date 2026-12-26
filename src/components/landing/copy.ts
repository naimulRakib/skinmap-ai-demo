/** Words of the front page. Numbers come from the investor deck (same source numbers), or were measured in this repository. */
export type Lang = "bn" | "en";
export type T = Record<Lang, string>;
export const t = (bn: string, en: string): T => ({ bn, en });

export const PRICE_BDT = 149;
/** what is left of one premium month after AI (৳12.3) and the 2% payment fee (৳3) */
export const LEFT_BDT = 133.7;
export const CLOUD_BDT = 4075;

/** 1 to 28 are the numbers of the investor deck; 29 and up were added for this page. */
export const SOURCES: { id: number; text: string; href?: string }[] = [
  { id: 1, text: "Expert Market Research, Bangladesh skincare 2026–35", href: "https://www.expertmarketresearch.com/reports/bangladesh-skin-care-products-market" },
  { id: 2, text: "DataReportal, Digital 2027: Bangladesh", href: "https://datareportal.com/reports/digital-2027-bangladesh" },
  { id: 3, text: "BBS ICT survey Q4 FY26, via The Daily Star", href: "https://thedailystar.net/news/technology/news/mobile-phone-use-reaches-896-bangladesh-bbs-4278021" },
  { id: 4, text: "BBS HMSS 2025, via The Business Standard", href: "https://www.tbsnews.net/node/1305011" },
  { id: 5, text: "Sultana and Bhuiyan, Medicine Today, 2015", href: "https://banglajol.info/index.php/MEDTODAY/article/view/25994" },
  { id: 6, text: "Kabir Chowdhury, Steroid Abuse: Bangladesh, 2017" },
  { id: 7, text: "Wongvibulsin et al., JAMA Dermatology, 2024" },
  { id: 8, text: "Barua, Skin health in Bangladesh, 2012" },
  { id: 9, text: "Sarker et al., seasonal skin disease, Bangladesh" },
  { id: 10, text: "The Financial Express, skincare economics" },
  { id: 11, text: "Euromonitor, Skin Care in Bangladesh" },
  { id: 12, text: "daktarachen.com, dhlistbd: Dhaka dermatology fees" },
  { id: 13, text: "TechShopBD listings, 9 Oct 2026" },
  { id: 14, text: "Supabase pricing (Pro, 100K monthly users)" },
  { id: 15, text: "Tibot: Gust profile; JMIR Dermatology 2023" },
  { id: 16, text: "Bio-Xin DermaScan, The Daily Star, Dec 2025" },
  { id: 17, text: "Bihishaan Glow AI, company page" },
  { id: 18, text: "Skinplus, App Store listing" },
  { id: 19, text: "Cureskin, BioSpectrum, 13 Mar 2024" },
  { id: 20, text: "SkinVision, App Store listings" },
  { id: 21, text: "Miiskin, company site; Perfect Corp review" },
  { id: 22, text: "L’Oréal Skin Genius, company page" },
  { id: 23, text: "Curology pricing, ScienceInsights" },
  { id: 24, text: "ICT Division Startup Grant Policy 2026, Dhaka Tribune", href: "https://www.dhakatribune.com/business/424607/up-to-tk50-lakh-grants-for-startups" },
  { id: 25, text: "iDEA pre-seed grant, Dhaka Tribune" },
  { id: 26, text: "Grand Challenges Canada, Stars RFP (R11)" },
  { id: 27, text: "Drug and Cosmetics Act 2023; NIAID ClinRegs" },
  { id: 28, text: "GM Insights South Asia; Ken Research India" },
  { id: 29, text: "Gröger et al., A Global Atlas of Digital Dermatology, arXiv 2026 (preprint)", href: "https://arxiv.org/html/2601.00840v2" },
  { id: 30, text: "MarkWide Research, Bangladesh skin care, 2026", href: "https://markwideresearch.com/bangladesh-skin-care-products-market" },
];

/** id in the address, name in the list of slides, colour */
export const SLIDES = [
  ["cover", t("শুরু", "Start"), "deep"],
  ["problem", t("সমস্যা", "The problem"), "peach"],
  ["market", t("কেন বাংলাদেশ, কেন এখন", "Why Bangladesh, why now"), "mint"],
  ["concept", t("ধারণা", "The concept"), "cream"],
  ["ai", t("এআই যেভাবে কাজ করে", "How the AI works"), "lilac"],
  ["product", t("অ্যাপ", "The app"), "deep"],
  ["sensor", t("সেন্সর", "The sensor"), "sky"],
  ["evidence", t("প্রমাণ", "The evidence"), "mint"],
  ["local", t("দেশের প্রতিযোগী", "Competitors in Bangladesh"), "cream"],
  ["global", t("বিশ্বের প্রতিযোগী", "Global competitors"), "sky"],
  ["phase1", t("প্রথম ধাপ", "Phase 1"), "mint"],
  ["funding", t("খরচ ও অনুদান", "Budget and grants"), "peach"],
  ["business", t("ব্যবসা", "Business model"), "sky"],
  ["scale", t("বড় হওয়ার পথ", "Scaling"), "cream"],
  ["safety", t("নিরাপত্তা", "Safety"), "lilac"],
  ["ask", t("শেষ কথা", "The ask"), "deep"],
  ["sources", t("তথ্যসূত্র", "Sources"), "cream"],
] as const;
export type SlideId = (typeof SLIDES)[number][0];

export const UI = {
  open: t("অ্যাপ খুলুন", "Open the app"),
  opening: t("অ্যাপ খুলছে…", "Opening the app…"),
  probe: t("সেন্সর 3D-তে দেখুন", "See the sensor in 3D"),
  brand: t("স্কিনম্যাপ এআই", "SkinMap AI"),
  prev: t("আগের স্লাইড", "Previous slide"),
  next: t("পরের স্লাইড", "Next slide"),
  list: t("সব স্লাইড", "All slides"),
};

export const COVER = {
  h: t("আপনার ত্বক বদলায়।\nযত্নও শিখুক।", "Your skin changes.\nYour care should learn."),
  p: t("সাশ্রয়ী দামে বাংলায় কথা বলা ত্বকের যত্নের সঙ্গী। আগে ফোনের অ্যাপ, কাজে লাগলে কম দামের সেন্সর, আর দরকার হলে চর্মরোগ বিশেষজ্ঞ।", "An affordable skin-care companion that speaks Bangla. A phone app first, a low-cost sensor if it helps, and a dermatologist when it matters."),
  ask: t("গাঢ় ত্বকের ভাগ কত?", "How much of it is darker skin?"),
  ai: t("এআইয়ের শেখার ছবিতে", "In the images AI learns from"),
  world: t("পৃথিবীর মানুষের মধ্যে", "Among the world's people"),
  alt: t("মুখের মানচিত্র। আলোকিত অংশ গাঢ় ত্বকের ভাগ দেখায়।", "A map of a face. The lit area shows the share of darker skin."),
};

export const PROBLEM = {
  h: t("পরামর্শ আসে সবখান থেকে, ত্বকের বদল কেউ দেখে না", "Advice comes from everywhere, nobody watches the trend"),
  p: t("ভিডিও, বিজ্ঞাপন, দোকানদার, বন্ধু। ডাক্তার শুধু সামর্থ্য থাকলে।", "Creators, ads, shop sellers, friends, and a clinic only when it is affordable."),
  dots: t("মুখের সমস্যা নিয়ে এক হাসপাতালে আসা ৮৯৫ জন গার্মেন্টস কর্মী। একটি বিন্দু একজন মানুষ।", "895 garment workers who came to one hospital with a facial skin problem. Each dot is one person."),
  used: t("১২৯ জন মুখে স্টেরয়েড মাখছিলেন", "129 were using steroid cream on the face"),
  harmed: t("তাঁদের ১১৮ জনের ক্ষতি হয়েছে", "118 of them had side effects"),
  facts: [
    [t("প্রেসক্রিপশন ছাড়াই", "No prescription"), t("কড়া স্টেরয়েড ক্রিম দোকানেই মেলে, অপব্যবহার বড় সমস্যা।", "Potent steroid creams are sold over the counter, and misuse is a major problem."), [6]],
    [t("৩৯%", "39%"), t("৪১টি এআই ত্বক-অ্যাপের মাত্র এতগুলোতে চর্মরোগ বিশেষজ্ঞের ভূমিকা দেখা গেছে। একটিরও FDA অনুমোদন নেই।", "of 41 AI skin apps showed any dermatologist input. None had FDA approval."), [7]],
    [t("আমাদের উত্তর", "Our answer"), t("নিজের আগের অবস্থার সঙ্গে তুলনা, আর কখনো স্টেরয়েডের পরামর্শ নয়।", "Compare people with their own past, and never suggest a steroid."), []],
  ] as [T, T, number[]][],
};

export const MARKET = {
  h: t("বড় বাজার, সবার হাতে ফোন, ভরসার পরামর্শ কম", "A big, phone-first market with thin guidance"),
  nums: [
    [t("১৭৭ কোটি $", "$1.77B"), t("স্কিনকেয়ার বাজার, ২০২৫", "Skincare market, 2025"), t("২০৩৫ সালে ২৯১ কোটি, বছরে ৫.১% বাড়বে। আরেক সংস্থার হিসাব ৬১ কোটি।", "Forecast $2.91B by 2035, 5.1% a year. Another firm counts $0.61B."), [1, 30]],
    [t("৭৫.১%", "75.1%"), t("পরিবারে স্মার্টফোন আছে", "Households with a smartphone"), t("বিবিএস জরিপ, এপ্রিল থেকে জুন ২০২৬", "BBS survey, April to June 2026"), [3]],
    [t("৬.৮৩ কোটি", "68.3M"), t("সোশ্যাল মিডিয়া অ্যাকাউন্ট", "Social-media identities"), t("ত্বকের পরামর্শ এখন সেখানেই ঘোরে", "Where skincare advice already lives"), [2]],
    [t("৩৭.২", "37.2"), t("চর্মরোগ, প্রতি হাজারে", "Skin disease per 1,000 people"), t("গ্রামে ৩৯.৯, শহরে ৩৪.৫", "39.9 rural, 34.5 urban"), [4]],
  ] as [T, T, T, number[]][],
  why: [
    [t("তরুণ আর মোবাইলে", "Young and mobile"), t("মূল ক্রেতা তরুণেরা, তাঁদের দিন কাটে ফোনে।", "Young people are the main consumers, and they live on their phones."), [10]],
    [t("আগে বাজেট", "Budget first"), t("খরচের চাপে মানুষ দেশি ব্র্যান্ডে যাচ্ছেন।", "Cost pressure pushes shoppers to local brands."), [11]],
    [t("ডাক্তার দামি", "Costly expert care"), t("ভরসা মূলত বড় হাসপাতাল। একবার দেখাতে ৫০০ থেকে ১,২০০ টাকা।", "Care leans on specialist hospitals. A visit lists at ৳500 to ৳1,200."), [8, 12]],
    [t("আবহাওয়ার প্রভাব", "Weather matters"), t("এক হাসপাতালে রোগী সবচেয়ে বেশি এসেছে জুন থেকে সেপ্টেম্বরে।", "Cases peaked June to September at one hospital."), [9]],
  ] as [T, T, number[]][],
};

export const CONCEPT = {
  h: t("একটা চক্র, যেটা প্রতিদিন শেখে", "One loop that learns"),
  p: t("একবারের স্ক্যান শুধু একটা মুহূর্ত। দিনের পর দিন দেখলে বোঝা যায় ত্বক আসলে কোন দিকে যাচ্ছে।", "One scan is only a snapshot. A journey shows how skin really changes, so care can change too."),
  loop: [
    [t("স্ক্যান", "Scan"), t("ঠিক আলোয় মুখের ছবি", "Guided selfie in steady light")],
    [t("চেক-ইন", "Check in"), t("কী মাখলেন, কেমন লাগল", "Products used, reactions, routine done")],
    [t("তুলনা", "Compare"), t("নিজের আগের অবস্থার সঙ্গে", "Against your own baseline")],
    [t("সিদ্ধান্ত", "Decide"), t("চলুক, আবার দেখি, বদলাই, নাকি ডাক্তার", "Maintain, recheck, adjust or refer")],
    [t("ব্যাখ্যা", "Explain"), t("কেন, আর কখন সাহায্য লাগবে", "Why, and when to seek help")],
  ] as [T, T][],
  layers: [
    [t("অ্যাপ", "The app"), t("স্ক্যান, হাতে থাকা পণ্য দিয়ে রুটিন, চেক-ইন, রোদের সতর্কতা আর ইতিহাস।", "Scans, a routine from products you own, check-ins, sun alerts and history."), t("ফ্রি, আগে তৈরি", "Free core, built first")],
    [t("সেন্সর", "The sensor"), t("ঘরের আবহাওয়া আর ত্বকের চকচকে ভাব মেপে ব্লুটুথে পাঠায়।", "Room climate and an optical shine index, sent by Bluetooth."), t("ঐচ্ছিক, যাচাইয়ের পরে", "Optional, after validation")],
    [t("চর্মরোগ বিশেষজ্ঞ", "The dermatologist"), t("আপনি অনুমতি দিলে পুরো ইতিহাস দেখেন, পরামর্শ সরাসরি রুটিনে আসে।", "Sees the full history you consent to share; advice goes straight into the routine."), t("দরকার হলে", "When needed")],
  ] as [T, T, T][],
};

export const AI = {
  h: t("নিয়ম সতর্ক করে, এআই বোঝায়, ডাক্তার ঠিক করেন", "Rules raise the alarm, AI explains, a doctor decides"),
  pipe: [
    [t("ফোন", "Phone"), t("সম্মতি, ৪৭৮ বিন্দুতে মুখের মানচিত্র, আলো ও কোণ যাচাই", "Consent, a 478-point face map, light and angle checks")],
    [t("নিজেদের মডেল", "Our own model"), t("ব্রণ গোনে আমাদের সার্ভারে। ছবি জমা থাকে না।", "Counts acne on our server. Photos are not kept.")],
    [t("লেখা নিয়ম", "Written rules"), t("সব তথ্য মিলিয়ে সিদ্ধান্ত নেয়, কারণসহ", "Fuse the signals and decide, with the reason")],
    [t("জেমিনাই (Gemini)", "Gemini"), t("সহজ বাংলায় বোঝায়। ওষুধ বা রোগের নাম বললে উত্তর আটকে যায়।", "Explains in plain Bangla. An answer that names a drug or a disease is blocked.")],
  ] as [T, T][],
  statesH: t("একটা খারাপ স্ক্যানে রুটিন বদলায় না। ছয়টি সিদ্ধান্তের একটি আসে:", "One bad scan never changes your routine. The engine picks one of six states:"),
  states: [t("ভালো আছে, চলুক", "Fine, keep going"), t("স্থির, নজরে রাখুন", "Stable, keep watching"), t("তথ্য কম, এখনো জানি না", "Too little data, we don't know yet"), t("রুটিন বাদ পড়ছে", "Routine is being missed"), t("ডাক্তার দেখানো দরকার", "Needs a dermatologist"), t("এখনই চিকিৎসা নিন", "Get care now")],
  newH: t("নতুন কী", "What is new"),
  news: [
    [t("অ্যাপই দেশের ত্বকের তথ্যভান্ডার গড়ে", "The app builds the dataset its country lacks"), t("আলাদা সম্মতি দেওয়া ছবিতে দুজন বিশেষজ্ঞ চিহ্ন দেন। কোনো একটি ত্বকের রঙে খারাপ করলে নতুন মডেল চালু হয় না।", "Two experts label each separately consented photo. A new model goes live only if no skin tone gets worse.")],
    [t("এজেন্ট নিজে কাজ করে", "An agent that acts"), t("বাংলায় বললেই রিমাইন্ডার বসে, রোদ দেখে সানস্ক্রিনের সময় ঠিক হয়।", "Ask in Bangla and it sets reminders; sunscreen times follow the UV index.")],
    [t("এআই না থাকলেও চলে", "Works without the AI"), t("ইন্টারনেট বা জেমিনাই না থাকলে লেখা নিয়মই বাংলায় উত্তর দেয়।", "Offline, or without Gemini, the written rules answer in Bangla.")],
  ] as [T, T][],
};

export const PRODUCT = {
  h: t("এটা শুধু ধারণা নয়, এখনই চলে", "Not only an idea: it runs today"),
  p: t("ছবিগুলো চলমান অ্যাপের। মুখটি আঁকা, তথ্যগুলো নমুনা।", "Screens from the running app. The face is drawn and the data are samples."),
  shots: [
    ["scan", t("মুখ স্ক্যান", "Face scan"), t("আলো ঠিক হলে নিজেই ছবি তোলে", "Captures by itself when the light is right")],
    ["decision", t("কারণসহ সিদ্ধান্ত", "A decision with reasons"), t("কোন তথ্য থেকে কী এল", "Which signal led to what")],
    ["agent", t("সারাদিনের এজেন্ট", "The day agent"), t("বাংলা বোঝে, সময় মেনে মনে করায়", "Understands Bangla, reminds on time")],
  ] as [string, T, T][],
  doctor: t("ডাক্তারের দিক: কাকে আগে দেখা দরকার, তালিকা নিজেই সাজায়", "The doctor's side: the list puts who needs care first"),
};

export const SENSOR = {
  h: t("১,৫১২ টাকার কিট দিয়ে শুরু", "We start with a ৳1,512 kit"),
  p: t("ইইই শিক্ষার্থীরা বানাবেন, প্রতি ধাপে নিরাপত্তা যাচাই হবে।", "Built by EEE students, with a safety review at every stage."),
  th: [t("যন্ত্রাংশ", "Part"), t("মূল কিট (৳)", "Core (৳)"), t("গবেষণা (৳)", "Research (৳)")],
  parts: [
    [t("ESP32 DevKit V1", "ESP32 DevKit V1"), 490, 490],
    [t("BME280, তাপমাত্রা ও আর্দ্রতা", "BME280 temperature and humidity"), 422, 422],
    [t("সাদা LED, ডিফিউজার, আলোর ঢাকনা", "White LED, diffuser, light shield"), 150, 150],
    [t("চকচকে ভাব মাপার LDR", "LDR for the shine channel"), 150, 150],
    [t("AC সার্কিট, শুধু গবেষণায়", "AC front end, research only"), 0, 600],
    [t("দুটি ইলেকট্রোড, শুধু গবেষণায়", "Two electrodes, research only"), 0, 250],
    [t("খোলস", "Enclosure and covers"), 300, 300],
  ] as [T, number, number][],
  total: t("প্রতি কিট", "Total per kit"),
  priceNote: t("ESP32 ও BME280-র দাম দোকানের তালিকা থেকে, বাকিগুলো অনুমান।", "ESP32 and BME280 prices are from retailer listings; other lines are estimates."),
  stages: [
    [t("টেবিলে", "Bench"), t("ব্রেডবোর্ডে বানিয়ে ঘরের আর্দ্রতা-মিটারের সঙ্গে মেলানো", "Breadboard, checked against a room hygrometer")],
    [t("আলোর বাক্সে", "Light box"), t("একই আলো, একই কোণ, একই দূরত্ব", "Fixed LED, angle and distance")],
    [t("সার্কিটে", "Circuit"), t("রোধ, লবণপানি আর জেলাটিনে। মানুষের ওপর নয়।", "Resistors, saline, gelatin. No person yet.")],
    [t("মানুষে", "Humans"), t("সম্মতি নিয়ে ১৫ থেকে ৩০ জন, আগে হাতে", "Forearm first, with consent, 15 to 30 adults")],
  ] as [T, T][],
  stop: t("যা কখনো নয়: ত্বকে ডিসি কারেন্ট, দেয়ালের লাইনে লাগানো যন্ত্র, চোখ বা কাটা জায়গার কাছে ব্যবহার। নিরাপদ সার্কিট না হলে বিদ্যুৎ-মাপ ছাড়াই ছাড়া হবে।", "Never: DC across skin, mains-powered gear, use near eyes or damaged skin. If a safe AC circuit cannot be built, release 1 ships without it."),
  next: t("লক্ষ্য: পাঁচ সেন্সরের প্রোব", "Where it leads: a five-sensor probe"),
  nextP: t("পানি হারানো, আর্দ্রতা, পিএইচ, লালচে ভাব আর তাপমাত্রা। এখন নকশা, ক্লিনিকের যন্ত্রের পাশে মেলানোর আগে কোনো দাবি নয়।", "Water loss, hydration, pH, redness and temperature. A design today; no claims before it is compared with clinic instruments."),
};

export const EVIDENCE = {
  h: t("কী মেপেছি, কী এখনো জানি না", "What we measured, and what we don't know yet"),
  a: t("ক্ষেত্রে ব্রণের তীব্রতা বিশেষজ্ঞের গ্রেডের এক ধাপের মধ্যে", "of severity grades within one step of the expert label"),
  b: t("ব্রণের সংখ্যায় বিশেষজ্ঞের গণনার সঙ্গে সম্পর্ক", "correlation with the expert lesion count"),
  note: t("২৩৮টি না-দেখা ছবি, সবই পূর্ব এশিয়ার মানুষের (ACNE04)। বাংলাদেশের ত্বকে এখনো মাপা হয়নি।", "238 unseen images, all of East Asian faces (ACNE04). Not yet measured on Bangladeshi skin."),
  cols: [
    [t("তৈরি ও পরীক্ষিত", "Built and tested"), [t("মুখ স্ক্যান, ব্রণ গণনা, কারণসহ সিদ্ধান্ত", "Face scan, acne count, reasoned decisions"), t("রুটিন, এজেন্ট, অ্যাপ বন্ধ থাকলেও রিমাইন্ডার", "Routine, agent, reminders with the app closed"), t("ডাক্তারের পোর্টাল, বিশেষজ্ঞের চিহ্ন দেওয়া, এপিআই", "Doctor portal, expert labelling, API")]],
    [t("ডেমোতে সাজানো", "Simulated in the demo"), [t("সেন্সরের মাপ, রোগীদের তথ্য, বিকাশ পেমেন্ট", "Sensor readings, patient records, bKash payment"), t("ডাক্তারদের অনুমোদন", "Doctors' approvals"), t("মডেল শেখানোর মহড়ার মুখ, সব আঁকা", "Faces used to rehearse training, all drawn")]],
    [t("এখনো বাকি", "Still to do"), [t("বাংলাদেশের ত্বকে নির্ভুলতা মাপা", "Accuracy on Bangladeshi skin"), t("হাতে বানানো কিট", "A physical kit"), t("চর্মরোগ বিশেষজ্ঞের চোখে সব লেখা যাচাই", "A dermatologist's review of all advice")]],
  ] as [T, T[]][],
};

export const LOCAL = {
  h: t("দেশে অন্য টুল আছে, তবে তারা দেখায় একটা মুহূর্ত", "Local tools exist, but most give a snapshot, not a journey"),
  th: [t("কে", "Who"), t("কী করে", "What they do"), t("কী বাদ থাকে", "What they leave open")],
  rows: [
    ["Tibot (Polyfins)", t("ছবি দেখে রোগ অনুমান, অনলাইনে ডাক্তার", "AI condition prediction from a photo, online consultation"), t("রোগ ধরাই লক্ষ্য, রোজকার রুটিন বা প্রতিক্রিয়ার হিসাব নেই", "Built around a condition, not a daily routine and reaction log"), 15],
    ["Bio-Xin DermaScan", t("ত্বকের ধরন, ব্রণ, তেল আর আর্দ্রতা দেখে পণ্য বলে", "Web analyzer for skin type, acne, oil and hydration, with product picks"), t("নিজের ব্র্যান্ডের পণ্যই দেয়, রিপোর্ট একবারের", "Recommends its own range; a one-off report"), 16],
    ["Bihishaan Glow AI", t("সেলফি থেকে পণ্য আর রুটিন। ছবি ৫ মিনিটে মুছে যায়।", "Selfie gives product picks and a routine. Selfies deleted after 5 minutes."), t("ইতিহাস নেই, তাই বদলও দেখা যায় না, ডাক্তারের পথও নেই", "No history by design, so no trend and no doctor path"), 17],
    ["Skinplus", t("প্রসাধনী বিক্রি আর ঘরোয়া টিপস", "Cosmetics shopping and generic home-remedy tips"), t("বিক্রি বা টিপস, নিজের হিসাব নয়", "Selling or tips, not personal tracking"), 18],
    [t("ডাক্তারের চেম্বার", "Dermatologist chambers"), t("বিশেষজ্ঞের সেবা, ৫০০ থেকে ১,২০০ টাকায়", "Expert care at about ৳500 to ৳1,200 a visit"), t("মাঝের দিনগুলোর কোনো ইতিহাস থাকে না", "Episodic and costly; no history between visits"), 12],
  ] as [string | T, T, T, number][],
  gapH: t("আমাদের জায়গা", "Our gap"),
  gap: t("নিজের সঙ্গে নিজের তুলনা, পণ্যের প্রতিক্রিয়ার হিসাব, “জানি না” বলতে পারা ইঞ্জিন, আর অনুমতি নিয়ে ডাক্তারের কাছে যাওয়া। বাংলায়, বাংলাদেশের দামে।", "Own-baseline history, a product-reaction log, an engine that can say “uncertain”, and a consented doctor handoff. In Bangla, at a Bangladeshi price."),
  note: t("ডিসেম্বর ২০২৬-এ প্রকাশ্য পাতা পড়ে আমাদের ধারণা, পুরো বাজার নয়।", "Our reading of public pages in December 2026; not an exhaustive market scan."),
};

export const GLOBAL = {
  h: t("বিশ্ব প্রমাণ করেছে চাহিদা আছে, সমাধান আলাদা", "Global players prove demand, but solve different problems"),
  th: [t("কে", "Who"), t("কী করে, কতদূর গেছে", "What they do, and proof"), t("আমরা কোথায় আলাদা", "Why we are different")],
  rows: [
    [t("Cureskin, ভারত", "Cureskin, India"), t("ছবি বিশ্লেষণ আর ডাক্তারের পরিকল্পনা। ১৫ লাখ গ্রাহক, ৮০%-এর বেশি ছোট শহরের।", "Photo analysis and dermatologist plans. 1.5 million customers, over 80% from smaller cities."), t("চিকিৎসার কিট বেচে। আমাদের মতো বাজারে মডেল বড় হয়, এটা তার প্রমাণ।", "Sells treatment kits. Proof that the model scales in a similar market."), 19],
    [t("SkinVision, নেদারল্যান্ডস", "SkinVision, Netherlands"), t("ত্বকের ক্যানসারের ঝুঁকি দেখে, প্রতিবার প্রায় ৭ ইউরো", "Skin-cancer risk checks, about €7 each"), t("তিল আর ক্যানসার, রোজকার যত্ন নয়", "Moles and cancer, not daily care"), 20],
    ["Miiskin", t("ছবিতে তিলের বদল দেখে, হাসপাতালকে সেবা বেচে", "Tracks moles by photo, sells teledermatology to health systems"), t("রোগীর নজরদারি, রুটিনের সঙ্গী নয়", "Clinical monitoring, not a routine companion"), 21],
    ["L’Oréal Skin Genius", t("ত্বকের ৮টি দিকের নম্বর আর নিজের পণ্যের রুটিন", "Scores 8 skin attributes, suggests its own products"), t("ব্র্যান্ডের টুল। ইতিহাস নেই, ডাক্তার নেই।", "Brand-led; no history, no doctor path"), 22],
    [t("Curology, আমেরিকা", "Curology, US"), t("ডাক্তারের বানানো ক্রিম, মাসে প্রায় ৩০ ডলার", "Provider-prescribed formula, about US$30 a month"), t("মাসে প্রায় ৩,৭০০ টাকা, আমাদের বাজেটের বাইরে", "About ৳3,700 a month, far above local budgets"), 23],
  ] as [string | T, T, T, number][],
  gapH: t("স্কিনম্যাপ", "SkinMap"),
  gap: t("আগে রুটিন, নিজের সঙ্গে তুলনা, বাংলায়। ডলারের বদলে মাসে ১৪৯ টাকা, সেন্সর ঐচ্ছিক, ডাক্তার দরকার হলে।", "Routine first, own-baseline tracking, in Bangla. ৳149 a month instead of dollars, an optional sensor, doctors only when needed."),
  note: t("দাম প্রকাশ্য দোকান ও কোম্পানির পাতা থেকে, ১ ডলার = ১২৩ টাকা ধরে।", "Prices from public store and company pages, at ৳123 per US$."),
};

export const PHASE1 = {
  h: t("১২ সপ্তাহ, ১০০ জন, সবচেয়ে কম খরচে প্রমাণ", "12 weeks, 100 users, the cheapest credible proof"),
  steps: [
    [t("লেখা যাচাই", "Rules review"), t("একজন চর্মরোগ বিশেষজ্ঞ সব পরামর্শ আর বিপদের লক্ষণ দেখে দেবেন।", "One dermatologist checks all content and red flags.")],
    [t("ব্যবহারের মহড়া", "Usability pilot"), t("১০০ জন অ্যাপ ব্যবহার করবেন, সেন্সর পাবেন ১৫ জন।", "100 app users; only 15 get sensor kits.")],
    [t("ছোট ক্লিনিক্যাল যাচাই", "Small clinical check"), t("২০ জন স্বেচ্ছাসেবী, প্রত্যেকে একবার ডাক্তারের কাছে। অ্যাপ আর ডাক্তার একই জিনিস দেখেন কি না, মেলানো হবে।", "20 volunteers, one dermatologist visit each, compared with the app's signals.")],
  ] as [T, T][],
  afterH: t("এরপর বড় পরীক্ষা", "Then the larger study"),
  after: t("২০০ জন, ত্বকের রঙ ৩ থেকে ৬, দুজন বিশেষজ্ঞের সঙ্গে মিল। ডা. শারমিন সুলতানার (চর্মরোগ বিশেষজ্ঞ) তত্ত্বাবধানে পরিকল্পিত, এথিক্স অনুমোদনের পরে।", "200 people, skin types III to VI, agreement with two dermatologists. Planned under Dr Sharmin Sultana, dermatologist, after ethics approval."),
  costH: t("১০০ জনের মাসিক খরচ", "Monthly cost for 100 active users"),
  costs: [[t("সেন্সর কিট, ১৫টি, ৩ মাসে ভাগ করে", "Sensor kits, 15, over 3 months"), 9874], [t("ডাক্তারের পরামর্শ, মাসে ৮টি", "Doctor teleconsults, 8 a month"), 6800], [t("সফটওয়্যার ও ক্লাউড", "Software and cloud"), 4075], [t("এআইয়ের ব্যাখ্যা", "AI explanations"), 1230]] as [T, number][],
  sum: t("মাসে ২১,৯৭৯ টাকা, জনপ্রতি ২২০", "৳21,979 a month, ৳220 per user"),
  note: t("ডাক্তারের ফি ও কিটের দাম তালিকা থেকে, বাকিটা আমাদের অনুমান।", "Doctor fees and kit prices are from listings; the rest are our estimates."),
};

export const FUNDING = {
  h: t("প্রথম ধাপের খরচ ১ লাখ ৪৩ হাজার টাকা", "About ৳1.43 lakh gets Phase 1 done"),
  th: t("প্রথম ধাপের বাজেট", "Phase 1 budget"),
  rows: [[t("ক্লিনিক্যাল ও নিরাপত্তা যাচাই", "Clinical and safety checks"), 56000], [t("৩ মাস চালানোর খরচ", "Running costs for 3 months"), 36315], [t("সেন্সর কিট, ১৫টি ও ১০% বাড়তি", "Sensor kits, 15 plus 10% spares"), 29623], [t("জরুরি তহবিল, ১০%", "Contingency, 10%"), 13001], [t("শুরুর কাজ: ডেটা, গুগল প্লে", "Setup: data help, Google Play"), 8075]] as [T, number][],
  total: t("মোট, প্রায় ১,১৬০ ডলার", "Total, about US$1,160"),
  grantsH: t("অনুদানেই হয়ে যেতে পারে", "Grants can cover it"),
  grants: [
    [t("আইসিটি বিভাগের আইডিয়া গ্রান্ট", "ICT Division Idea Grant"), t("১ থেকে ৩ লাখ টাকা", "৳1 to 3 lakh"), t("প্রথম ধাপের জন্য এটিই চাই", "Fits Phase 1"), 24],
    [t("iDEA প্রি-সিড", "iDEA pre-seed"), t("১০ লাখ পর্যন্ত", "Up to ৳10 lakh"), t("বিকল্প", "Alternative"), 25],
    [t("প্রোটোটাইপ ও এমভিপি গ্রান্ট", "Prototype and MVP Grant"), t("৩ থেকে ১০ লাখ", "৳3 to 10 lakh"), t("দ্বিতীয় ধাপ। একা আবেদন করলে সর্বোচ্চ ৫ লাখ।", "Phase 2. An individual can get at most ৳5 lakh."), 24],
    [t("গ্র্যান্ড চ্যালেঞ্জেস কানাডা", "Grand Challenges Canada Stars"), t("১ লাখ কানাডীয় ডলার পর্যন্ত", "Up to CAD 100,000"), t("বড় লক্ষ্য", "Stretch"), 26],
  ] as [T, T, T, number][],
  note: t("যোগ্যতা, সময় বা নির্বাচন এখনো নিশ্চিত নয়। এথিক্স আর যন্ত্রের খরচ আনুমানিক।", "Eligibility, timing and selection are not confirmed. Ethics and instrument costs are placeholders."),
};

export const BUSINESS = {
  h: t("চালানো সস্তা, টাকা আসে উপকার দেখার পরে", "Cheap to run, paid where value is proven"),
  streams: [
    [t("ফ্রি", "Free"), t("মূল যত্ন", "Core care"), t("রুটিন আর হিসাব রাখা। ভরসা তৈরি করে।", "Routine and tracking. Builds trust.")],
    [t("১৪৯ ৳", "৳149"), t("প্রিমিয়াম, মাসে", "Premium, a month"), t("সারাদিনের এজেন্ট, নিজের মতো সময়সূচি। বিকাশে।", "All-day agent and personal schedule. Paid with bKash.")],
    [t("১২৮ ৳", "৳128"), t("ডাক্তারের পরামর্শে", "Per consult"), t("৮৫০ টাকার পরামর্শ থেকে প্রায় ১৫%", "About 15% of an ৳850 visit")],
    [t("৪৮৭ ৳", "৳487"), t("প্রতি সেন্সর কিটে", "Per sensor kit"), t("বিক্রি ১,৯৯৯, খরচ ১,৫১২", "Sold at ৳1,999, costs ৳1,512")],
  ] as [T, T, T][],
  unitH: t("একজন প্রিমিয়াম গ্রাহকের হিসাব", "Unit economics of one premium user"),
  unit: [[t("দাম", "Price"), 149], [t("এআই", "AI"), -12], [t("পেমেন্ট ফি", "Payment fee"), -3], [t("হাতে থাকে", "Left"), 134]] as [T, number][],
  even: t("৩১ জন গ্রাহকেই মাসের ক্লাউড খরচ (৪,০৭৫ টাকা) উঠে আসে।", "31 paying users cover the monthly cloud cost (৳4,075)."),
  ask: t("প্রিমিয়াম গ্রাহক কতজন?", "How many premium users?"),
  out: t("মাসে হাতে থাকে", "Left each month"),
  outNote: t("এআই, পেমেন্ট ফি ও ক্লাউড বাদে। বেতন ধরা হয়নি।", "After AI, payment fee and cloud. Salaries are not included."),
  trust: t("পণ্য বিক্রির কমিশন নিই না, তাই পরামর্শে স্বার্থ নেই।", "We take no commission from product sales, so advice stays honest."),
  note: t("দাম ও ভাগ আমাদের অনুমান, মানুষ দেবেন কি না পাইলটে যাচাই হবে।", "Prices and shares are hypotheses until willingness to pay is tested."),
};

export const SCALE = {
  h: t("আগে অ্যাপ, তাই যন্ত্রের আগেই বড় হওয়া যায়", "App first means we can scale before hardware does"),
  steps: [
    [t("প্রমাণ", "Prove"), t("০ থেকে ৩ মাস", "0 to 3 months"), t("ঢাকায় ১০০ জন, ১৫টি কিট, একজন বিশেষজ্ঞ উপদেষ্টা", "100 users in Dhaka, 15 kits, 1 dermatologist advisor")],
    [t("দেশে বাড়া", "Grow Bangladesh"), t("৩ থেকে ১২ মাস", "3 to 12 months"), t("১,০০০-এর বেশি ব্যবহারকারী, ৫ থেকে ১০ জন ডাক্তার", "1,000+ users, 5 to 10 doctor partners")],
    [t("প্রতি জেলায়", "Every district"), t("দ্বিতীয় বছর", "Year 2"), t("৬৪ জেলার বিশ্ববিদ্যালয়, ফার্মেসি আর ক্লিনিক", "Universities, pharmacies and clinics in 64 districts")],
    [t("দক্ষিণ এশিয়া", "South Asia"), t("তৃতীয় বছর থেকে", "Year 3 and on"), t("ভারত, নেপাল, শ্রীলঙ্কা, স্থানীয় ডাক্তার আর ভাষায়", "India, Nepal, Sri Lanka, with local doctors and languages")],
  ] as [T, T, T][],
  proofs: [
    [t("ভারতে হয়েছে", "Proof from India"), t("Cureskin-এর ১৫ লাখ গ্রাহকের ৮০%-এর বেশি ছোট শহরের।", "Cureskin reports 1.5M customers, over 80% from smaller cities."), 19],
    [t("স্থায়ী খরচ কম", "Low fixed cost"), t("মাসে ২৫ ডলারের ক্লাউডে ১ লাখ সক্রিয় ব্যবহারকারী পর্যন্ত চলে।", "A US$25 cloud plan covers 100,000 monthly active users."), 14],
    [t("বাড়তে থাকা অঞ্চল", "Growing region"), t("এক বিশ্লেষকের মতে দক্ষিণ এশিয়ায় ফেসওয়াশের বাজার সবচেয়ে দ্রুত বাড়ছে বাংলাদেশে।", "One analyst calls Bangladesh the fastest-growing South Asian facial-cleanser market."), 28],
  ] as [T, T, number][],
  gate: t("পরের ধাপ খোলে তিন শর্তে: কোনো গুরুতর ক্ষতি নয়, প্রতি সপ্তাহে নিয়মিত ব্যবহার, আর চর্মরোগ বিশেষজ্ঞের সম্মতি।", "Each phase opens only after zero serious safety events, steady weekly use, and a dermatologist's sign-off."),
};

export const SAFETY = {
  h: t("সহজ রুটিন, ছয়টি পাহারা, চাবি আপনার হাতে", "A simple routine, six guardrails, user-controlled access"),
  routineH: t("রুটিন", "The routine"),
  routine: [[t("সকাল", "Morning"), t("মৃদু পরিষ্কার, ময়েশ্চারাইজার, সানস্ক্রিন", "Gentle cleanse, moisturizer, sunscreen")], [t("রাত", "Evening"), t("পরিষ্কার, ময়েশ্চারাইজার, একবারে একটিই নতুন পণ্য", "Cleanse, moisturizer, one new product at a time")], [t("সপ্তাহে", "Weekly"), t("একই আলোয় আবার স্ক্যান", "Rescan in the same light")]] as [T, T][],
  guardsH: t("ছয়টি পাহারা", "Six guardrails"),
  guards: [
    [t("রোগ নির্ণয় নয়", "Not a diagnosis"), t("ফলাফলের পাশেই লেখা থাকে।", "Stated beside the results.")],
    [t("ছবির মান যাচাই", "Quality gate"), t("ঝাপসা বা অন্ধকার ছবি ফেরত।", "Blurry or dark scans are rejected.")],
    [t("সাবধানী ইঞ্জিন", "Conservative engine"), t("একবারে একটিই বদল, ফেরানো যায়।", "One reversible change at a time.")],
    [t("সৎ লেবেল", "Honest labels"), t("মাপা, ছবি থেকে, নাকি নমুনা, লেখা থাকে।", "Measured, image-derived or simulated.")],
    [t("বিপদে ডাক্তার", "Red-flag referral"), t("লক্ষণ দেখলে রুটিন থামে, ৯৯৯ আর ডাক্তারের পথ আসে।", "The routine stops and shows 999 and a doctor.")],
    [t("গোপনীয়তা আগে", "Privacy by default"), t("আলাদা সম্মতি ছাড়া ছবি থেকে মডেল শেখে না।", "No model training on photos without a separate opt-in.")],
  ] as [T, T][],
  access: [
    [t("আপনি", "The user"), t("১৮ বা বেশি বয়স। সব তথ্য নামাতে, শেয়ার বন্ধ করতে, মুছতে পারেন।", "Adults only. Can export, stop sharing or delete everything.")],
    [t("ডাক্তার", "The dermatologist"), t("বিএমডিসি নম্বর যাচাইয়ের পরে ঢোকেন। দেখেন শুধু মাপ, ছবি নয়।", "Enters after a BMDC check. Sees measurements, never photos.")],
    [t("কে দেখলেন", "Who looked"), t("আপনার রেকর্ড কে কখন খুলেছেন, অ্যাপেই দেখা যায়।", "The app shows who opened your record, and when.")],
  ] as [T, T][],
  law: t("চিকিৎসার কাজে ব্যবহৃত সফটওয়্যার আইনে নিয়ন্ত্রিত, তাই আমরা শুধু যত্নের কথা বলি, চিকিৎসার দাবি করি না।", "Medical-purpose software is regulated by law, so we stay on wellness claims."),
};

export const ASK = {
  h: t("এআই আমাদের ত্বক দেখেনি। এবার দেখবে।", "AI has not seen our skin. Now it will."),
  sum: t("১.৪৩ লাখ টাকা", "৳1.43 lakh"),
  sumP: t("১২ সপ্তাহে ১০০ জনকে নিয়ে প্রথম ধাপ প্রমাণ করতে", "to prove Phase 1: 100 users in 12 weeks"),
  points: [
    [t("সত্যিকারের ফাঁক", "A real gap"), t("১৭৭ কোটি ডলারের বাজার, এলোমেলো পরামর্শ, স্টেরয়েডের অপব্যবহার।", "A US$1.77B category, scattered advice and steroid misuse.")],
    [t("ধাপে ধাপে উত্তর", "A layered answer"), t("আগে অ্যাপ, সেন্সর ঐচ্ছিক, ডাক্তার দরকারে।", "App first, sensor optional, a dermatologist when it matters.")],
    [t("কম খরচে প্রমাণ", "Cheap to prove"), t("আইডিয়া গ্রান্টের সীমার ভেতরেই।", "Within the Idea Grant ceiling.")],
    [t("নিরাপদে বড় হওয়া", "Safe to scale"), t("সাবধানী ইঞ্জিন, সৎ দাবি, চাবি ব্যবহারকারীর হাতে।", "Conservative engine, honest claims, user-controlled access.")],
  ] as [T, T][],
  want: t("আমরা চাই: চর্মরোগ বিশেষজ্ঞের মতামত, যাচাইয়ে সহায়তা, পাইলটের ব্যবহারকারী আর অনুদানের দিশা।", "We ask for dermatologist feedback, validation support, pilot users and grant guidance."),
};

export const SOURCES_H = t("প্রতিটি সংখ্যা কোথা থেকে", "Where every number comes from");
export const SOURCES_NOTE = t("অনুমান বা ধারণা লেখা লাইনগুলো আমাদের পরিকল্পনা, উৎসের তথ্য নয়। দাম বদলায়। স্কিনম্যাপ যত্নের পরামর্শ দেয়, রোগ নির্ণয় করে না।", "Lines marked as estimates are our planning assumptions, not sourced facts. Prices change. SkinMap gives care advice; it does not diagnose disease.");
