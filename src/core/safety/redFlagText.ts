/**
 * Free-text red-flag detection for the assistant. Used by BOTH the server route and the client's offline
 * fallback, so emergency advice never depends on the model or on the network being up.
 */
const PATTERN = new RegExp("শ্বাস(কষ্ট| নিতে)|দম বন্ধ|ফুলে (যাচ্ছে|গেছে)|মুখ ফুলে|ঠোঁট ফুলে|রক্ত(পাত| পড়ছে|ক্ষরণ)|তীব্র ব্যথা|দ্রুত ছড়ি|swelling|can'?t breathe|bleeding".normalize("NFC"), "i"); // ড়/য় have two encodings

export const RED_FLAG_REPLY = "আপনার বর্ণনা গুরুতর হতে পারে। দেরি না করে নিকটস্থ চিকিৎসক বা হাসপাতালের জরুরি বিভাগে যান।";

export function mentionsRedFlag(text: string): boolean {
  return PATTERN.test(text.normalize("NFC"));
}
