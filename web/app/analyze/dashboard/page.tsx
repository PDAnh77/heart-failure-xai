"use client";
import { isLocalEnvironment } from "@/lib/env";
import { useState, Suspense, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { FiBarChart2, FiCpu } from "react-icons/fi";
import EDATab from "@/components/tabs/edaTab";
import FeatureSelectionTab from "@/components/tabs/featureSelectionTab";
import { useAuth } from "@/context/authcontext";
import { useTranslations } from "next-intl";

function DashboardContent() {
    const t = useTranslations("analyzeDashboard");
    const searchParams = useSearchParams();
    const router = useRouter();

    const datasetId = searchParams.get("id");
    const targetColumn = searchParams.get("target");

    const imputation = searchParams.get("imputation") || "auto";
    const balancing = searchParams.get("balancing") || "no";

    const size = searchParams.get("size") ? Number(searchParams.get("size")) : 80;
    const mutationRate = searchParams.get("mutation_rate") ? Number(searchParams.get("mutation_rate")) : 0.2;
    const testSize = searchParams.get("test_size") ? Number(searchParams.get("test_size")) : 0.3;
    const nParentsStr = searchParams.get("n_parents");
    const nParents = nParentsStr ? Number(nParentsStr) : undefined;
    const modelParam = searchParams.get("model");
    const isLocal = isLocalEnvironment();
    const model = modelParam && (modelParam !== "random_forest" || isLocal) ? modelParam : "decision_tree";

    const [activeTab, setActiveTab] = useState<"eda" | "fs">("eda");
    const [processedId, setProcessedId] = useState<string | null>(null);
    const { user, loading } = useAuth();

    useEffect(() => {
        if (!loading && !user) {
            router.push("/login");
        }
    }, [user, loading, router]);

    if (loading) {
        return (
            <div className="flex items-center justify-center h-full min-h-[50vh] gap-2.5">
                <div className="w-6 h-6 border-2 border-[#4361EE] border-t-transparent rounded-full animate-spin"></div>
                <span className="text-sm text-slate-500 dark:text-slate-400 font-medium">{t("verifying")}</span>
            </div>
        );
    }

    if (!user) {
        return null;
    }

    if (!datasetId || !targetColumn) {
        return (
            <div className="flex flex-col items-center justify-center h-full min-h-[50vh]">
                <p className="text-sm text-slate-500 dark:text-slate-400">{t("missingInfo")}</p>
            </div>
        );
    }

    return (
        <div className="w-full max-w-6xl mx-auto px-2 sm:px-4 py-2 pb-10 flex flex-col">
            {/* Header + Segmented Pill Tab Switcher */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                        {t("title")}
                    </h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-1.5">
                        <span>{t("targetFeature")}</span>
                        <span className="font-bold text-[#4361EE] dark:text-indigo-300 uppercase bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-100 dark:border-indigo-500/20 px-2.5 py-0.5 rounded-lg text-xs">
                            {targetColumn}
                        </span>
                    </p>
                </div>

                <div
                    role="tablist"
                    className="inline-flex items-center p-1 rounded-full bg-slate-200/70 dark:bg-white/10 border border-slate-200/80 dark:border-white/10 shrink-0 self-start lg:self-auto"
                >
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === "eda"}
                        onClick={() => setActiveTab("eda")}
                        className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-semibold cursor-pointer transition-all duration-150 ${
                            activeTab === "eda"
                                ? "bg-white dark:bg-[#1E1F25] text-slate-900 dark:text-white shadow-xs"
                                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                        }`}
                    >
                        <FiBarChart2
                            className={`text-base ${
                                activeTab === "eda"
                                    ? "text-[#4361EE] dark:text-indigo-400"
                                    : "text-slate-500 dark:text-slate-400"
                            }`}
                        />
                        <span>{t("tabs.eda")}</span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === "fs"}
                        onClick={() => setActiveTab("fs")}
                        disabled={!processedId}
                        className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-semibold transition-all duration-150 ${
                            !processedId
                                ? "opacity-50 cursor-not-allowed text-slate-400 dark:text-slate-500"
                                : activeTab === "fs"
                                ? "bg-white dark:bg-[#1E1F25] text-slate-900 dark:text-white shadow-xs cursor-pointer"
                                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        }`}
                    >
                        <FiCpu
                            className={`text-base ${
                                activeTab === "fs" && processedId
                                    ? "text-[#4361EE] dark:text-indigo-400"
                                    : "text-slate-500 dark:text-slate-400"
                            }`}
                        />
                        <span>{t("tabs.featureSelection")}</span>
                    </button>
                </div>
            </div>

            {/* Tab Content */}
            <div className="relative">
                <div className={`${activeTab === "eda" ? "block" : "hidden"}`}>
                    <EDATab
                        datasetId={datasetId}
                        targetColumn={targetColumn}
                        imputation={imputation}
                        onProcessed={(id) => setProcessedId(id)}
                    />
                </div>

                <div className={`${activeTab === "fs" ? "block" : "hidden"}`}>
                    <FeatureSelectionTab
                        targetColumn={targetColumn}
                        processedId={processedId}
                        size={size}
                        mutationRate={mutationRate}
                        testSize={testSize}
                        nParents={nParents}
                        balancing={balancing}
                        modelName={model}
                    />
                </div>
            </div>
        </div>
    );
}

export default function AnalysisDashboard() {
    return (
        <Suspense
            fallback={
                <div className="flex items-center justify-center h-full min-h-[50vh]">
                    <div className="w-8 h-8 border-2 border-[#4361EE] border-t-transparent rounded-full animate-spin"></div>
                </div>
            }
        >
            <DashboardContent />
        </Suspense>
    );
}
