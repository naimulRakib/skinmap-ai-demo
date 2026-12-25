/** Every number on the landing page is either measured in this repository or taken from a source listed in SOURCES. */
export type Lang = "bn" | "en";
type T = Record<Lang, string>;
export const t = (bn: string, en: string): T => ({ bn, en });

export const PRICE_BDT = 99;
export const BKASH_CUSTOMERS = 83_000_000; // April 2026, bKash

export const SOURCES = [
  { id: 1, href: "https://arxiv.org/html/2601.00840v2", text: t("গ্রোগার ও সহকর্মীরা, arXiv, ২০২৬: ২৯টি উন্মুক্ত ছবির ভান্ডারে গাঢ় ত্বকের (ফিটজপ্যাট্রিক ৫ ও ৬) ভাগ। এখনো পিয়ার রিভিউ হয়নি", "Gröger et al., A Global Atlas of Digital Dermatology, arXiv, 2026 (preprint; 29 public datasets, Fitzpatrick V–VI)") },
  { id: 2, href: "https://banglajol.info/index.php/MEDTODAY/article/view/25994", text: t("সুলতানা জি এ ও ভূঁইয়া এম জেড আর, মেডিসিন টুডে, ২০১৫: মুখে স্টেরয়েড ক্রিমের অপব্যবহার", "Sultana GA, Bhuiyan MZR. Topical corticosteroid abuse on the face. Medicine Today 2015; 27(1): 23–26") },
  { id: 3, href: "https://www.bkash.com/en/about", text: t("বিকাশ: গ্রাহকসংখ্যা, এপ্রিল ২০২৬", "bKash, customer base, April 2026") },
  { id: 4, href: "https://unb.com.bd/category/bangladesh/15-crore-bangladeshis-working-in-176-countries-minister/182961", text: t("ইউএনবি, ৫ এপ্রিল ২০২৬: বিদেশে কাজ করা বাংলাদেশির সরকারি হিসাব", "UNB, 5 April 2026: official estimate of Bangladeshis working abroad") },
  { id: 5, href: "https://www.expertmarketresearch.com/reports/bangladesh-skin-care-products-market", text: t("এক্সপার্ট মার্কেট রিসার্চ: বাজার ১৭৭ কোটি ডলার (২০২৫)", "Expert Market Research: USD 1.77 billion (2025)") },
  { id: 6, href: "https://markwideresearch.com/bangladesh-skin-care-products-market", text: t("মার্কওয়াইড রিসার্চ: বাজার ৬১ কোটি ডলার (২০২৬)", "MarkWide Research: USD 0.61 billion (2026)") },
  { id: 7, href: "https://www.equator-network.org/reporting-guidelines/the-stard-ai-reporting-guideline-for-diagnostic-accuracy-studies-using-artificial-intelligence/", text: t("STARD-AI, নেচার মেডিসিন, ২০২৫: এআই পরীক্ষার ফল জানানোর নিয়ম", "STARD-AI, Nature Medicine, 2025") },
  { id: 8, href: "https://pubmed.ncbi.nlm.nih.gov/35585198/", text: t("DECIDE-AI, নেচার মেডিসিন, ২০২২: ক্লিনিকে এআই যাচাইয়ের নিয়ম", "DECIDE-AI, Nature Medicine, 2022") },
];

export const C = {
  nav: [
    ["#problem", t("সমস্যা", "Problem")],
    ["#how", t("প্রযুক্তি", "Technology")],
    ["#business", t("ব্যবসা", "Business")],
    ["#trial", t("ক্লিনিক্যাল পরীক্ষা", "Clinical trial")],
    ["#safety", t("নিরাপত্তা", "Safety")],
  ] as const,
  brand: t("স্কিনম্যাপ", "SkinMap"),
  h1: t("এআই গাঢ় ত্বক প্রায় দেখেইনি। আমরা তাকে দেখতে শেখাচ্ছি।", "AI has barely seen darker skin. We are teaching it to."),
  lead: t(
    "স্কিনম্যাপ বাংলায় চলা ত্বকের যত্নের এজেন্ট। মুখের ছবি, ত্বকের সেন্সর আর রোদের খবর মিলিয়ে দিনের যত্ন সাজায়, আর বিপদের লক্ষণ দেখলে ডাক্তারের কাছে পাঠায়।",
    "SkinMap is a skin-care agent that speaks Bengali. It plans each day from a face photo, a skin sensor and the sun outside, and sends people to a doctor when it sees a warning sign.",
  ),
  open: t("অ্যাপ খুলুন", "Open the app"),
  opening: t("অ্যাপ খুলছে…", "Opening the app…"),
  toProbe: t("প্রোবটি 3D-তে দেখুন", "See the probe in 3D"),
  meshAsk: t("গাঢ় ত্বকের ভাগ কত?", "How much of it is darker skin?"),
  meshAi: t("এআইয়ের শেখার ছবিতে", "In the images AI learns from"),
  meshWorld: t("পৃথিবীর মানুষের মধ্যে", "Among the world's people"),
  meshAlt: t("৪৭৮ বিন্দুর মুখের মানচিত্র। আলোকিত অংশ গাঢ় ত্বকের ভাগ দেখায়।", "A face map of 478 points. The lit area shows the share of darker skin."),

  problemH: t("ভুল পরামর্শে মুখে উঠছে স্টেরয়েড", "Bad advice is putting steroids on faces"),
  problemP: t(
    "একটি বেসরকারি মেডিকেল কলেজ হাসপাতালে মুখের ত্বকের সমস্যা নিয়ে আসা ৮৯৫ জন গার্মেন্টস কর্মীকে দেখা হয়েছিল। একটি বিন্দু একজন মানুষ।",
    "Researchers screened 895 garment workers who came to a private medical college hospital with a facial skin problem. Each dot is one person.",
  ),
  problemFacts: [
    [t("১২৯ জন", "129 people"), t("মুখে স্টেরয়েড ক্রিম মাখছিলেন, বেশির ভাগ ব্রণ বা মেছতার জন্য।", "were using steroid cream on the face, mostly for acne or melasma.")],
    [t("১১৮ জন", "118 of them"), t("এর মধ্যে ক্ষতির শিকার। সবচেয়ে বেশি দেখা গেছে ব্রণ বেড়ে যাওয়া।", "had side effects. The most common was worse acne.")],
    [t("৯১.৬%", "91.6%"), t("ক্ষেত্রে ডাক্তার নন এমন কারও পরামর্শ ছিল কড়া স্টেরয়েড।", "of recommendations from non-doctors were for potent steroids.")],
  ] as const,
  problemAnswer: t(
    "স্কিনম্যাপ কখনো স্টেরয়েড বা প্রেসক্রিপশনের ওষুধ সাজেস্ট করে না, কোনো ব্র্যান্ডও না। প্রথম পরামর্শটা যেন নিরাপদ হয়, সেটাই আমাদের কাজ।",
    "SkinMap never suggests steroids, prescription medicines or a brand. Our job is to make the first piece of advice a safe one.",
  ),

  howH: t("নিয়ম সতর্ক করে, এআই বোঝায়, ডাক্তার ঠিক করেন", "Rules raise the alarm, AI explains, a doctor decides"),
  howP: t("এআইকে একা সিদ্ধান্ত নিতে দিই না। তাই প্রতিটি পরামর্শের কারণ অ্যাপেই দেখা যায়।", "We never let the AI decide alone, so the app can show the reason behind every suggestion."),
  flow: [
    { h: t("যা জানে", "What it takes in"), items: [
      t("মুখের ছবি: ৪৭৮ বিন্দু, আলো ও কোণ আগে যাচাই", "Face photo: 478 points, light and angle checked first"),
      t("ত্বকের প্রোব: পিএইচ, আর্দ্রতা, পানি হারানো", "Skin probe: pH, hydration, water loss"),
      t("প্রতিদিনের চেক-ইন আর শহরের ইউভি", "Daily check-in and the city's UV index"),
    ] },
    { h: t("যেভাবে ভাবে", "How it reasons"), items: [
      t("নিজেদের ট্রেন করা মডেল ব্রণ গোনে", "Our own trained model counts acne"),
      t("সব তথ্য এক হয়, প্রতিটির উৎস ও ভরসার মাত্রাসহ", "Signals are fused, each with its source and confidence"),
      t("লেখা নিয়ম সিদ্ধান্ত নেয়, Claude বাংলায় বোঝায়", "Written rules decide, Claude explains in Bengali"),
    ] },
    { h: t("যা করে", "What it does"), items: [
      t("সময় ধরে রুটিন, রোদ দেখে সানস্ক্রিনের রিমাইন্ডার", "A timed routine, with sunscreen reminders that follow the sun"),
      t("বিপদের লক্ষণে সঙ্গে সঙ্গে ডাক্তারের পথ", "A direct path to a doctor on warning signs"),
      t("ডাক্তারের পরামর্শ সরাসরি রুটিনে যোগ হয়", "The doctor's advice goes straight into the routine"),
    ] },
  ],
  newH: t("নতুন কী", "What is new"),
  news: [
    [t("অ্যাপ নিজেই দেশের ত্বকের তথ্যভান্ডার গড়ে", "The app builds the dataset its country lacks"), t("আলাদা সম্মতি দেওয়া ছবিতে দুজন বিশেষজ্ঞ একে অন্যের মত না দেখে চিহ্ন দেন। কোনো একটি ত্বকের রঙে খারাপ করলেও নতুন মডেল চালু হয় না।", "Two experts label each separately consented photo without seeing each other's answer. A new model goes live only if no skin tone gets worse.")],
    [t("ক্যামেরা যা দেখে না, প্রোব তা মাপে", "The probe measures what a camera cannot see"), t("প্রায় ৬০ থেকে ৯০ ডলারের যন্ত্রাংশে নকশা করা প্রোব ব্লুটুথে অ্যাপের সঙ্গে কথা বলে।", "A probe designed around USD 60–90 of parts talks to the app over Bluetooth.")],
    [t("ডাক্তারের এআই সরাসরি কাজ করতে পারে", "A doctor's own AI can work with it"), t("ক্লিনিক নিজের এআই সহকারীকে (MCP দিয়ে যুক্ত) জিজ্ঞেস করতে পারে: আজ কাকে আগে দেখব, কেন?", "Through an MCP server and a REST API, a clinic can ask: who should I see first today, and why?")],
  ] as const,
  proofH: t("ব্রণ গোনার মডেল, না-দেখা ২৩৮টি ছবিতে", "The acne model on 238 images it had never seen"),
  proof: [
    [t("৯৭.৫%", "97.5%"), t("ক্ষেত্রে তীব্রতা ডাক্তারের দেওয়া গ্রেডের এক ধাপের মধ্যে", "of severity grades within one step of the expert label")],
    [t("০.৭৩", "0.73"), t("ব্রণের সংখ্যায় বিশেষজ্ঞের গণনার সঙ্গে সম্পর্ক", "correlation with the expert lesion count")],
  ] as const,
  proofNote: t("ছবিগুলো পূর্ব এশিয়ার (ACNE04)। বাংলাদেশের ত্বকে এখনো মাপা হয়নি, নিচের পরীক্ষাটা সে জন্যই।", "The images are East Asian (ACNE04). It has not been measured on Bangladeshi skin yet, which is what the trial below is for."),

  bizH: t("দিনে তিন টাকার একটু বেশি, বিকাশে", "A little over three taka a day, paid with bKash"),
  bizP: t("মূল যত্ন সবার জন্য ফ্রি। যিনি সারাদিনের এজেন্ট চান, তিনি ৩০ দিনের জন্য ৯৯ টাকা দেন।", "Basic care is free for everyone. People who want the all-day agent pay ৳99 for 30 days."),
  streams: [
    { who: t("ব্যবহারকারী", "People"), pays: t("৩০ দিনে ৯৯ টাকা", "৳99 per 30 days"), gets: t("সময় ধরে রুটিন, রোদের সতর্কতা, বাংলায় কথা বলা এজেন্ট", "Timed routine, sun alerts, an agent that talks in Bengali"), state: t("অ্যাপে তৈরি", "Built") },
    { who: t("ক্লিনিক", "Clinics"), pays: t("মাসিক ফি", "Monthly fee"), gets: t("কাকে আগে দেখতে হবে তার তালিকা, দুই সাক্ষাতের মাঝের ইতিহাস, এপিআই", "Triage list, history between visits, API"), state: t("পোর্টাল তৈরি, দাম পাইলটে ঠিক হবে", "Portal built, price to be tested in the pilot") },
    { who: t("কারখানা ও বিশ্ববিদ্যালয়", "Factories and universities"), pays: t("জনপ্রতি বার্ষিক ফি", "Yearly fee per person"), gets: t("কর্মী ও শিক্ষার্থীদের জন্য নিরাপদ প্রথম পরামর্শ", "Safe first advice for workers and students"), state: t("পাইলটের পরে", "After the pilot") },
  ],
  thWho: t("কে", "Who"), thPays: t("কী দেন", "Pays"), thGets: t("কী পান", "Gets"), thState: t("অবস্থা", "Status"),
  calcLabel: t("প্রিমিয়াম গ্রাহক কতজন?", "How many premium users?"),
  calcOut: t("মাসে আয়", "Revenue per month"),
  calcShare: t("বিকাশ গ্রাহকের", "of bKash customers"),
  calcNote: t("এটি হিসাব, পূর্বাভাস নয়। খরচ বাদ দেওয়া হয়নি।", "This is arithmetic, not a forecast. Costs are not deducted."),
  marketH: t("কোথা থেকে কোথায়", "From here to where"),
  market: [
    [t("আগে এক ক্লিনিক", "First, one clinic"), t("পরীক্ষার রোগীরাই প্রথম ব্যবহারকারী। ডাক্তার নিজে অ্যাপটি হাতে তুলে দেন।", "Trial patients are the first users. The doctor hands them the app.")],
    [t("তারপর সারা দেশ", "Then the country"), t("দেশের স্কিনকেয়ার বাজার ৬০ কোটি থেকে ১৮০ কোটি ডলার, হিসাবভেদে। টাকা নেওয়ার পথ আগে থেকেই ৮.৩ কোটি মানুষের ফোনে।", "The skin-care market is USD 0.6–1.8 billion, depending on who counts. The way to pay already reaches 83 million customers.")],
    [t("তারপর প্রবাস", "Then abroad"), t("দেড় কোটির বেশি বাংলাদেশি বিদেশে কাজ করেন। প্রবাসী চর্মরোগ বিশেষজ্ঞরা ব্রাউজার থেকেই ছবিতে চিহ্ন দিয়ে মডেল গড়তে পারবেন।", "More than 15 million Bangladeshis work abroad. Dermatologists in the diaspora can label photos from a browser and help build the model.")],
  ] as const,
  scale: t("ছবি বিশ্লেষণ, অ্যাপ আর প্রোব তিনটি আলাদা অংশ, তাই আলাদা করে বড় করা যায়। এখন ডেটাবেস এক সার্ভারে; পাইলটের পরে তা বড় ডেটাবেসে (Postgres) যাবে।", "Photo analysis, app and probe are separate parts and can grow separately. The database runs on one server today and moves to Postgres after the pilot."),

  trialH: t("এবার আসল ত্বকে পরীক্ষা", "Now we test it on real skin"),
  trialP: t("ডা. শারমিন সুলতানার (চর্মরোগ বিশেষজ্ঞ) তত্ত্বাবধানে পরিকল্পিত। এথিক্স কমিটির অনুমোদনের আগে কোনো রোগী নেওয়া হবে না।", "Planned under the supervision of Dr Sharmin Sultana, dermatologist. No patient joins before the ethics committee approves."),
  trial: [
    { h: t("নিরাপত্তা", "Safety"), n: t("১০০টি লেখা ঘটনা, রোগী ছাড়া", "100 written cases, no patients"), q: t("বিপদের লক্ষণ কি একটাও বাদ যায়?", "Does it miss a single warning sign?"), goal: t("লক্ষ্য: একটিও না", "Goal: none missed") },
    { h: t("মহড়া", "Pilot"), n: t("৩০ জন রোগী", "30 patients"), q: t("ছবি তোলা, সম্মতি আর ক্লিনিকের কাজ ঠিকমতো চলে তো?", "Do photos, consent and clinic work run smoothly?"), goal: t("লক্ষ্য: ৯০% ছবি ব্যবহারযোগ্য", "Goal: 90% of photos usable") },
    { h: t("ডাক্তারের সঙ্গে মিল", "Agreement with doctors"), n: t("২০০ জন, ত্বকের রঙ ৩ থেকে ৬", "200 people, skin types III–VI"), q: t("অ্যাপ আর দুজন চর্মরোগ বিশেষজ্ঞ কি একই তীব্রতা দেখেন?", "Do the app and two dermatologists see the same severity?"), goal: t("লক্ষ্য: মিলের সূচক (কাপ্পা) ০.৬ বা বেশি", "Goal: weighted kappa of 0.6 or more") },
    { h: t("সত্যিই উপকার হয়?", "Does it help?"), n: t("১৬০ জন, ১২ সপ্তাহ, দুই দল", "160 people, 12 weeks, two groups"), q: t("অ্যাপ ব্যবহারে ব্রণ, স্টেরয়েডের ব্যবহার আর রুটিন বাদ পড়া কমে?", "Does the app reduce acne, steroid use and missed routines?"), goal: t("আগের ধাপ পাস করলে শুরু", "Starts only if the step above passes") },
  ],
  trialNote: t("প্রোবের পরীক্ষা আলাদা: যন্ত্র তৈরি ও বৈদ্যুতিক নিরাপত্তা যাচাইয়ের পর ৪০ জনের ত্বকে ক্লিনিকের যন্ত্রের পাশে মাপা হবে। ফল জানানো হবে STARD-AI ও DECIDE-AI মেনে।", "The probe is tested separately: once built and electrically safe, it is compared with clinic instruments on 40 people. Results are reported to STARD-AI and DECIDE-AI."),

  safeH: t("কী তৈরি, কী বাকি", "What is ready, and what is not"),
  safeP: t("জাজ, ডাক্তার আর ব্যবহারকারী সবাইকে একই কথা বলি।", "Judges, doctors and users all get the same answer."),
  status: [
    { h: t("তৈরি ও পরীক্ষিত", "Built and tested"), items: [
      t("মুখ স্ক্যান, ব্রণ গণনা, সিদ্ধান্তের কারণ", "Face scan, acne count, reasons for each decision"),
      t("রুটিন, এজেন্ট, অ্যাপ বন্ধ থাকলেও রিমাইন্ডার", "Routine, agent, reminders with the app closed"),
      t("ডাক্তারের পোর্টাল, বিশেষজ্ঞের লেবেলিং, এপিআই", "Doctor portal, expert labelling, API"),
    ] },
    { h: t("ডেমোতে সাজানো", "Simulated in the demo"), items: [
      t("বিকাশ পেমেন্ট, সেন্সরের মাপ, রোগীদের তথ্য", "bKash payment, sensor readings, patient records"),
      t("ডাক্তারদের অনুমোদন", "Doctors' approvals"),
      t("মডেল শেখানোর মুখগুলো কম্পিউটারে আঁকা", "The faces used to rehearse training are drawn"),
    ] },
    { h: t("এখনো বাকি", "Still to do"), items: [
      t("বাংলাদেশের ত্বকে নির্ভুলতা মাপা", "Accuracy on Bangladeshi skin"),
      t("আসল প্রোব ও আসল পেমেন্ট চালু করা", "A working physical probe and live payments"),
      t("দুজন চর্মরোগ বিশেষজ্ঞের লেখা অনুমোদন", "Approval of all advice by two dermatologists"),
    ] },
  ],
  guardH: t("মানুষের সুরক্ষা", "How people are protected"),
  guards: [
    t("স্ক্যানের ছবি রাখা হয় না। বাইরে পাঠাতে বা মডেল শেখাতে আলাদা আলাদা সম্মতি লাগে। মডেল শেখাতে শুধু প্রাপ্তবয়স্কদের ছবি নেওয়া হয়।", "Scan photos are not kept. Cloud analysis and model training each need separate consent; training is for adults only."),
    t("ডাক্তার ছবি পান না, শুধু মাপ দেখেন। শেয়ার যেকোনো সময় বন্ধ করা যায়।", "Doctors see measurements, never the photo. Sharing can be stopped at any time."),
    t("প্রতিটি ত্বকের রঙের ফল আলাদা করে মাপা হয়।", "Results are measured separately for every skin tone."),
    t("এআইয়ের প্রতিটি উত্তর বাংলা নিরাপত্তা ছাঁকনি পেরিয়ে আসে।", "Every AI answer passes a Bengali safety filter."),
  ],
  sources: t("তথ্যসূত্র", "Sources"),
  disclaimer: t("স্কিনম্যাপ সাধারণ যত্নের পরামর্শ দেয়, রোগ নির্ণয় করে না।", "SkinMap gives general care advice. It does not diagnose disease."),
};
