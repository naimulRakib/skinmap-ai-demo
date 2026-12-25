import Link from "next/link";

export default function MorePage() {
  const links = [
    { href: "/bn/account", label: "অ্যাকাউন্ট" },
    { href: "/bn/agent", label: "স্কিন এজেন্ট ও রিমাইন্ডার" },
    { href: "/bn/premium", label: "প্রিমিয়াম" },
    { href: "/bn/sensor", label: "সেন্সর" },
    { href: "/bn/expert", label: "বিশেষজ্ঞ" },
    { href: "/bn/assistant", label: "স্কিন সহকারী" },
    { href: "/bn/decision", label: "কেন এই সিদ্ধান্ত?" },
    { href: "/bn/privacy", label: "গোপনীয়তা" },
    { href: "/bn/profile", label: "প্রোফাইল ও শহর" },
    { href: "/bn/label", label: "বিশেষজ্ঞ লেবেলিং (চিকিৎসকদের জন্য)" },
  ];
  return (
    <div className="p-6">
      <h1 className="font-display text-2xl font-bold text-navy mb-6">আরও</h1>
      <div className="space-y-2">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="flex items-center justify-between p-4 bg-white rounded-2xl shadow-card hover:shadow-card-hover transition-shadow"
          >
            <span className="text-navy font-medium">{l.label}</span>
            <span className="text-navy-300">›</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
