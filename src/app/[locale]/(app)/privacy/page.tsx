"use client";

import { useRouter } from "next/navigation";
import { useSession } from "@/store/session-store";
import { useTranslations } from "next-intl";
import { Download, Trash2, Shield } from "lucide-react";
import { PhotoConsents } from "@/components/scan/PhotoConsents";
import { clearAllLocal, exportLocal, stopSharing } from "@/lib/clear-local";

export default function PrivacyPage() {
  const t = useTranslations("privacy");
  const router = useRouter();
  const signedIn = useSession((s) => s.me?.user?.role === "user");

  const handleExport = async () => {
    const data = await exportLocal();
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "skinmap-data.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDelete = async () => {
    if (signedIn) return router.push("/bn/account#delete"); // the server copy goes with the account
    if (confirm("আপনি কি নিশ্চিত? এই ডিভাইসের সব তথ্য মুছে যাবে।")) {
      if (!(await stopSharing())) {
        alert("ডাক্তারের সাথে শেয়ার করা কপি মোছা যায়নি, তাই কিছুই মোছা হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।");
        return;
      }
      await clearAllLocal();
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/bn/onboarding";
    }
  };

  return (
    <div className="p-6">
      <header className="mb-8">
        <h1 className="font-display text-2xl font-bold text-navy-900 mb-2">
          {t("title")}
        </h1>
        <p className="text-navy-500 text-sm leading-relaxed">
          {t("subtitle")}
        </p>
      </header>

      {/* Security note */}
      <div className="bg-teal-50 border border-teal-100 rounded-2xl p-4 mb-8 flex gap-4">
        <Shield className="text-teal-600 shrink-0" size={24} />
        <div>
          <h3 className="font-semibold text-teal-900 mb-1">
            কোন তথ্য কোথায় যায়
          </h3>
          <p className="text-teal-800/80 text-sm leading-relaxed">
            আপনার রুটিন, চেক-ইন ও মাপ এই ডিভাইসে থাকে। অ্যাকাউন্টে প্রবেশ করলে তার একটি কপি এই অ্যাপের সার্ভারেও থাকে। ডাক্তারের সাথে শেয়ার করলে শুধু সংখ্যা ও মন্তব্য ক্লিনিকে যায়। এআই সহকারীকে প্রশ্ন করলে প্রশ্ন ও মাপের সংখ্যা Google-এর Gemini-তে যায়। ডেমোতে Google সেগুলো নিজের সেবা উন্নত করতে ব্যবহার করতে পারে, তাই ডেমোতে ব্যক্তিগত কিছু লিখবেন না। মুখের ছবি বাইরে যায় শুধু আপনি আলাদা করে সম্মতি দিলে।
          </p>
        </div>
      </div>

      <div className="space-y-4">
        <PhotoConsents />
        {/* Export Data */}
        <div className="bg-white rounded-2xl shadow-card p-5 border border-surface-200">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h3 className="font-semibold text-navy-900">{t("export.title")}</h3>
              <p className="text-navy-400 text-sm mt-1">{t("export.description")}</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-soft-blue-50 flex items-center justify-center text-soft-blue-600">
              <Download size={20} />
            </div>
          </div>
          <button
            onClick={handleExport}
            className="w-full py-3 bg-surface-100 hover:bg-surface-200 text-navy-700 font-medium rounded-xl transition-colors text-sm"
          >
            {t("export.button")}
          </button>
        </div>

        {/* Delete Data */}
        <div className="bg-white rounded-2xl shadow-card p-5 border border-coral/20">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h3 className="font-semibold text-coral-700">{t("delete.title")}</h3>
              <p className="text-navy-400 text-sm mt-1">{t("delete.description")}</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-coral-50 flex items-center justify-center text-coral">
              <Trash2 size={20} />
            </div>
          </div>
          <button
            onClick={handleDelete}
            className="w-full py-3 bg-coral-50 hover:bg-coral-100 text-coral-700 font-medium rounded-xl transition-colors text-sm"
          >
            {t("delete.button")}
          </button>
        </div>
      </div>

    </div>
  );
}
