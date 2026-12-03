import { FaArrowRightLong } from "react-icons/fa6";
import { LuUserSearch, LuBrainCircuit } from "react-icons/lu";
import { MdInsertChartOutlined } from "react-icons/md";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

export default async function Home() {
  const t = await getTranslations("home");
  const quickLinks = [
    {
      title: t("quickLinks.individual.title"),
      description: t("quickLinks.individual.description"),
      href: "/predict?type=individual",
      icon: LuUserSearch,
    },
    {
      title: t("quickLinks.analysis.title"),
      description: t("quickLinks.analysis.description"),
      href: "/analyze/upload",
      icon: MdInsertChartOutlined,
    },
    {
      title: t("quickLinks.train.title"),
      description: t("quickLinks.train.description"),
      href: "/train",
      icon: LuBrainCircuit,
    },
  ];

  return (
    <div className="flex min-h-full flex-col px-2 sm:px-6 lg:px-10 py-6 sm:py-10">
      <div className="my-auto w-full max-w-6xl mx-auto">
        <div className="max-w-3xl">
          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            {t("title")}
          </h1>
          <p className="text-base sm:text-lg mt-4 text-slate-500 dark:text-slate-400 leading-relaxed">
            {t("description")}
          </p>
        </div>

        <div className="mt-8 sm:mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {quickLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-[#4361EE]/40 hover:shadow-sm dark:border-white/10 dark:bg-[#141518] dark:hover:border-indigo-400/40"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 flex items-center justify-center text-[#4361EE] dark:text-indigo-400 shrink-0">
                      <Icon className="text-xl" />
                    </div>
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition-colors group-hover:bg-indigo-50 group-hover:text-[#4361EE] dark:bg-white/5 dark:text-slate-400 dark:group-hover:bg-indigo-500/15 dark:group-hover:text-indigo-300">
                      <FaArrowRightLong className="text-sm transition-transform duration-150 group-hover:translate-x-0.5" />
                    </span>
                  </div>
                  <p className="text-base font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </p>
                  <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
