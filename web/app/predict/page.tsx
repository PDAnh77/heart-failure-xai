"use client";
import { useState, Suspense, useEffect } from "react";
import { useSearchParams, notFound } from "next/navigation";
import { LuUserSearch, LuUsers } from "react-icons/lu";
import PredictIndividualTab from "@/components/tabs/predictIndividualTab";
import PredictBatchTab from "@/components/tabs/predictBatchTab";
import { useTranslations } from "next-intl";

function PredictContent() {
    const searchParams = useSearchParams();
    const typeQuery = searchParams.get("type");

    // Chỉ chấp nhận 'individual' hoặc 'batch', ngược lại trả về 404
    if (typeQuery !== "individual" && typeQuery !== "batch") {
        notFound();
    }

    const [activeTab, setActiveTab] = useState<"individual" | "batch">(typeQuery);
    // Chỉ mount tab batch khi người dùng thực sự mở lần đầu để giảm tải lúc vào trang
    const [hasVisitedBatch, setHasVisitedBatch] = useState(typeQuery === "batch");
    const [hasVisitedIndividual, setHasVisitedIndividual] = useState(typeQuery === "individual");
    const t = useTranslations("sidebar");

    useEffect(() => {
        setActiveTab(typeQuery);
        if (typeQuery === "batch") setHasVisitedBatch(true);
        if (typeQuery === "individual") setHasVisitedIndividual(true);
    }, [typeQuery]);

    const handleTabChange = (tab: "individual" | "batch") => {
        if (tab === activeTab) return;
        setActiveTab(tab);
        if (tab === "batch") setHasVisitedBatch(true);
        if (tab === "individual") setHasVisitedIndividual(true);
        // Cập nhật URL trực tiếp phía client để chuyển tab tức thì, tránh gọi lại RSC server
        window.history.replaceState(null, "", `/predict?type=${tab}`);
    };

    const tabSwitcher = (
        <div
            role="tablist"
            className="inline-flex items-center p-1 rounded-full bg-slate-200/70 dark:bg-white/10 border border-slate-200/80 dark:border-white/10"
        >
            <button
                type="button"
                role="tab"
                aria-selected={activeTab === "individual"}
                onClick={() => handleTabChange("individual")}
                className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-semibold cursor-pointer transition-all duration-150 ${
                    activeTab === "individual"
                        ? "bg-white dark:bg-[#1E1F25] text-slate-900 dark:text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
            >
                <LuUserSearch
                    className={`text-base ${
                        activeTab === "individual"
                            ? "text-[#4361EE] dark:text-indigo-400"
                            : "text-slate-500 dark:text-slate-400"
                    }`}
                />
                <span>{t("predict")}</span>
            </button>
            <button
                type="button"
                role="tab"
                aria-selected={activeTab === "batch"}
                onClick={() => handleTabChange("batch")}
                className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-semibold cursor-pointer transition-all duration-150 ${
                    activeTab === "batch"
                        ? "bg-white dark:bg-[#1E1F25] text-slate-900 dark:text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
            >
                <LuUsers
                    className={`text-base ${
                        activeTab === "batch"
                            ? "text-[#4361EE] dark:text-indigo-400"
                            : "text-slate-500 dark:text-slate-400"
                    }`}
                />
                <span>{t("predictBatch")}</span>
            </button>
        </div>
    );

    return (
        <div className="flex flex-col h-full">
            <div className="relative flex-1">
                {hasVisitedIndividual && (
                    <div className={`${activeTab === "individual" ? "block" : "hidden"} h-full`}>
                        <PredictIndividualTab tabSwitcher={tabSwitcher} />
                    </div>
                )}
                {hasVisitedBatch && (
                    <div className={`${activeTab === "batch" ? "block" : "hidden"} h-full`}>
                        <PredictBatchTab tabSwitcher={tabSwitcher} />
                    </div>
                )}
            </div>
        </div>
    );
}

export default function PredictPage() {
    return (
        <Suspense
            fallback={
                <div className="flex items-center justify-center h-full min-h-[50vh]">
                    <div className="w-8 h-8 border-2 border-[#4361EE] border-t-transparent rounded-full animate-spin"></div>
                </div>
            }
        >
            <PredictContent />
        </Suspense>
    );
}
