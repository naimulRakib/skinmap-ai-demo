/** All words and sample numbers of /bn/probe. Parts and prices follow firmware/esp32-probe/README.md. */
export type SceneId = "face" | "inside" | "skin" | "app";
export type SignalId = "light" | "tewl" | "hydration" | "ph" | "temp";
export type ZoneId = "forehead" | "leftCheek" | "nose" | "rightCheek" | "chin";

export const SCENES: { id: SceneId; tab: string; title: string; text: string }[] = [
  { id: "face", tab: "মুখে ধরা", title: "মুখে ধরলেই ত্বকের ভেতরের খবর", text: "ক্যামেরা দেখে ত্বকের ওপরটা। এই প্রোব মাপে যা চোখে দেখা যায় না: পানি হারানো, আর্দ্রতা, পিএইচ, লালচে ভাব আর তাপমাত্রা।" },
  { id: "inside", tab: "ভেতরে কী", title: "এক হাতলে পাঁচটি সেন্সর", text: "আগে ১,৫১২ টাকার ছোট কিট, তারপর এই প্রোব। এর যন্ত্রাংশের দাম প্রায় ৬০ থেকে ৯০ ডলার।" },
  { id: "skin", tab: "ত্বকে কী মাপে", title: "ত্বক না কেটেই পাঁচটি মাপ", text: "" },
  { id: "app", tab: "অ্যাপে যায়", title: "মাপ যায় ব্লুটুথে, পরামর্শ আসে বাংলায়", text: "মুখের পাঁচ জায়গায় মাপা হয়, সেকেন্ডে পাঁচবার। কোথায় সমস্যা, অ্যাপ সেটাই ধরে।" },
];

/** name, part number, where the label goes when it is not above its part */
export const PARTS: Record<string, [string, string, ("below" | "right")?]> = {
  plate: ["আর্দ্রতার ইলেকট্রোড", "FDC1004"],
  tewl: ["পানি হারানোর চেম্বার", "SHT45, ১ সেমি উঁচু"],
  light: ["রঙ ও লালচে ভাব", "AS7341 আর সাদা আলো", "below"],
  ph: ["পিএইচ ইলেকট্রোড", "ADS1115"],
  ir: ["তাপমাত্রা", "MLX90614", "below"],
  brain: ["হিসাব ও ব্লুটুথ", "ESP32-S3"],
  battery: ["ব্যাটারি", "LiPo", "right"],
  shell: ["খোলস, বোতাম, বাতাসের সেন্সর", "SHT45"],
};

export const SIGNAL_TEXT: Record<SignalId, { name: string; what: string; why: string }> = {
  light: { name: "রঙ ও লালচে ভাব", what: "সাদা আলো ত্বকে ঢোকে। মেলানিন আর রক্ত তার কিছু রঙ শুষে নেয়, বাকিটা ফিরে আসে সেন্সরে।", why: "গাঢ় ত্বকে লালচে ভাব চোখে ধরা কঠিন। আলোর মাপ গায়ের রঙ থেকে সেটাকে আলাদা করে।" },
  tewl: { name: "পানি হারানো", what: "ত্বক থেকে অদৃশ্য পানি উঠে ছোট চেম্বারে জমে। কত দ্রুত জমছে, সেটাই মাপ।", why: "বেশি হারালে বোঝা যায় ত্বকের সুরক্ষা দেয়াল দুর্বল। তখন নতুন পণ্য বা কড়া উপাদান দেওয়া ঠিক নয়।" },
  hydration: { name: "আর্দ্রতা", what: "সোনালি দাঁতগুলোর মাঝে দুর্বল বৈদ্যুতিক ক্ষেত্র তৈরি হয়। ত্বকে পানি বেশি থাকলে তা বদলে যায়।", why: "ত্বক তেলতেলে দেখালেও ভেতরে শুকনো থাকতে পারে। এই মাপ সেটা ধরে।" },
  ph: { name: "পিএইচ", what: "চ্যাপ্টা কাচের ইলেকট্রোড ত্বকের ওপরের অম্লতা মাপে।", why: "সুস্থ ত্বক একটু অম্লীয়, প্রায় ৪.৭ থেকে ৫.৫। কড়া সাবান তা নষ্ট করে।" },
  temp: { name: "তাপমাত্রা", what: "ত্বক থেকে বের হওয়া অবলোহিত তাপ দূর থেকেই ধরা পড়ে।", why: "অন্য মাপগুলো ঠিকভাবে পড়তে তাপমাত্রা জানা দরকার।" },
};
export const LAYERS = { sc: "বাইরের মরা কোষ", epi: "এপিডার্মিস", dermis: "ডার্মিস, রক্তনালি", fat: "চর্বি" };

export const ZONE_NAMES: Record<ZoneId, string> = { forehead: "কপাল", nose: "নাক", leftCheek: "বাম গাল", rightCheek: "ডান গাল", chin: "থুতনি" };
/** name, value, digits after the point, unit, above the app's limit */
type Row = [string, number, number, string, boolean?];
const rows = (tewl: number, hydration: number, ph: number, red: number, temp: number, dry = false): Row[] => [["পানি হারানো", tewl, 0, "", dry], ["আর্দ্রতা", hydration, 0, "", dry], ["পিএইচ", ph, 1, "", dry], ["লালচে ভাব", red, 0, ""], ["তাপমাত্রা", temp, 1, "°"]];
const fine = ["স্বাভাবিক", "রুটিন একই রাখুন"];
/** Sample values inside the ranges of the probe simulator (services/device-sim). Order = order of measuring. */
export const READINGS: Record<ZoneId, { rows: Row[]; alert: boolean; advice: string[] }> = {
  leftCheek: { rows: rows(24, 31, 5.9, 12, 33.6, true), alert: true, advice: ["ত্বকের দেয়াল দুর্বল।", "রুটিন সহজ রাখুন,", "নতুন পণ্য নয়।"] },
  forehead: { rows: rows(11, 47, 5.2, 9, 33.9), alert: false, advice: fine },
  nose: { rows: rows(12, 45, 5.3, 11, 33.1), alert: false, advice: fine },
  rightCheek: { rows: rows(12, 46, 5.2, 10, 33.7), alert: false, advice: fine },
  chin: { rows: rows(12, 48, 5.3, 10, 34), alert: false, advice: fine },
};
export const NOTE = "প্রস্তাবিত নকশার 3D মডেল। প্রোবটি এখনো হাতে তৈরি হয়নি, মাপগুলো নমুনা।";
export const SKIN_NOTE = "বোঝার জন্য সেন্সরগুলো পাশাপাশি আর ত্বকের স্তরগুলো মোটা করে দেখানো।";
