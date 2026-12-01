"use client";
import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import Image from "next/image";
import { FiTrendingUp, FiInfo, FiDownload, FiPlay, FiBarChart2 } from "react-icons/fi";
import { FaStar, FaCheckCircle, FaBalanceScale } from "react-icons/fa";
import { FaFilter } from "react-icons/fa6";
import { IoSettingsSharp } from "react-icons/io5";
import { api } from "@/lib/api";
import toast from "react-hot-toast";
import { EvalResult, FSResult } from "@/types/feature_selection";
import ImageModal from "../modals/imageModal";
import MetricCompare from "../ui/metricCompare";
import CustomSelect from "../ui/customSelect";
import { getFeatureSelectionModelOptions, isLocalEnvironment } from "@/lib/env";
import { useTranslations } from "next-intl";

interface FeatureSelectionTabProps {
    targetColumn: string;
    processedId: string | null;
    size: number;
    mutationRate: number;
    testSize: number;
    nParents?: number;
    balancing: string;
    modelName?: string;
}

const formatModelName = (modelKey: string) => {
    const modelMap: Record<string, string> = {
        svm: "SVM",
        logistic_regression: "Logistic Regression",
        random_forest: "Random Forest",
        decision_tree: "Decision Tree",
        knn: "K-Nearest Neighbors",
        xgboost: "XGBoost",
        lightgbm: "LightGBM",
    };
    return modelMap[modelKey] || modelKey;
};

export default function FeatureSelectionTab({
    targetColumn,
    processedId,
    size,
    mutationRate,
    testSize,
    nParents,
    balancing,
    modelName = "decision_tree",
}: FeatureSelectionTabProps) {
    const t = useTranslations("featureSelectionTab");
    const loadingMessages = useMemo(
        () => [
            t("loadingMessages.0"),
            t("loadingMessages.1"),
            t("loadingMessages.2"),
            t("loadingMessages.3"),
            t("loadingMessages.4"),
        ],
        [t]
    );
    const pollInterval = useRef<NodeJS.Timeout | null>(null);
    const evalPollInterval = useRef<NodeJS.Timeout | null>(null);

    // UI States
    const [isLoading, setIsLoading] = useState(true);
    const [loadingMessageIdx, setLoadingMessageIdx] = useState(0);
    const [result, setResult] = useState<FSResult | null>(null);
    const [isDownloading, setIsDownloading] = useState(false);
    const [selectedImage, setSelectedImage] = useState<string | null>(null);
    const hasFetched = useRef(false);

    // Local states for parameter configuration
    const [localSize, setLocalSize] = useState<number>(size);
    const [localMutationRate, setLocalMutationRate] = useState<number>(mutationRate);
    const [localTestSize, setLocalTestSize] = useState<number>(testSize);
    const [localNParents, setLocalNParents] = useState<number | string>(nParents ?? "");
    const [isLocal, setIsLocal] = useState<boolean>(false);
    useEffect(() => {
        setIsLocal(isLocalEnvironment());
    }, []);

    const [localModel, setLocalModel] = useState<string>(
        modelName && (modelName !== "random_forest" || isLocalEnvironment()) ? modelName : "decision_tree"
    );

    // State evaluation
    const [evalResult, setEvalResult] = useState<EvalResult | null>(null);
    const [isEvalLoading, setIsEvalLoading] = useState(false);

    // State for LIME UI
    const [limeRowIndex, setLimeRowIndex] = useState<number>(0);
    const [isLimeLoading, setIsLimeLoading] = useState(false);

    // State for Data Balancing configuration
    const [localBalancing, setLocalBalancing] = useState<string>(
        balancing.toLowerCase() === "yes" ? "adasyn" : balancing.toLowerCase() || "none"
    );

    useEffect(() => {
        return () => {
            if (pollInterval.current) clearInterval(pollInterval.current);
            if (evalPollInterval.current) clearInterval(evalPollInterval.current);
        };
    }, []);

    // Rotate loading message every 5 seconds
    useEffect(() => {
        let interval: NodeJS.Timeout;
        if (isLoading) {
            interval = setInterval(() => {
                setLoadingMessageIdx((prev) => (prev + 1) % loadingMessages.length);
            }, 5000);
        }
        return () => clearInterval(interval);
    }, [isLoading, loadingMessages]);

    const fetchEvaluation = async (fsDatasetId: string) => {
        setIsEvalLoading(true);
        try {
            const startRes = await api.post(`/datasets/${processedId}/feature-selection-evaluation`, null, {
                params: {
                    fs_dataset_id: fsDatasetId,
                    target_column: targetColumn,
                    test_size: localTestSize,
                    balancing_method: localBalancing,
                    model_name: localModel,
                },
            });

            const taskId = startRes.data.task_id;
            if (evalPollInterval.current) clearInterval(evalPollInterval.current);

            evalPollInterval.current = setInterval(async () => {
                try {
                    const statusRes = await api.get(`/datasets/feature-selection/status/${taskId}`);
                    const taskStatus = statusRes.data.status;

                    if (taskStatus === "COMPLETED") {
                        clearInterval(evalPollInterval.current!);
                        setEvalResult(statusRes.data.result);
                        setIsEvalLoading(false);

                        setLimeRowIndex(0);
                        await fetchLime(fsDatasetId, 0);
                    } else if (taskStatus === "FAILED") {
                        clearInterval(evalPollInterval.current!);
                        toast.error(statusRes.data.error || t("toast.evalFailed"));
                        setIsEvalLoading(false);
                    }
                } catch {
                    clearInterval(evalPollInterval.current!);
                    toast.error(t("toast.evalConnectionLost"));
                    setIsEvalLoading(false);
                }
            }, 3000);
        } catch {
            toast.error(t("toast.evalStartFailed"));
            setIsEvalLoading(false);
        }
    };

    const fetchLime = async (fsDatasetId: string, rowIndex: number) => {
        setIsLimeLoading(true);
        try {
            const res = await api.get(`/datasets/${processedId}/feature-selection-evaluation/lime`, {
                params: {
                    fs_dataset_id: fsDatasetId,
                    target_column: targetColumn,
                    instance_idx: rowIndex,
                    test_size: localTestSize,
                    model_name: localModel,
                },
            });
            setEvalResult((prev) => {
                if (!prev) return prev;
                return {
                    ...prev,
                    lime_chart_before_url: res.data.lime_chart_before_url,
                    lime_chart_after_url: res.data.lime_chart_after_url,
                    xai_score_before: res.data.xai_score_before,
                    xai_score_after: res.data.xai_score_after,
                };
            });
        } catch (error: any) {
            toast.error(error.response?.data?.detail || t("toast.limeFailed"));
        } finally {
            setIsLimeLoading(false);
        }
    };

    const runFS = useCallback(
        async (isManualRerun: boolean = false) => {
            if (!processedId || !targetColumn) return;

            setIsLoading(true);
            setLoadingMessageIdx(0);

            try {
                const requestParams: Record<string, any> = {
                    target_column: targetColumn,
                    size: localSize,
                    mutation_rate: localMutationRate,
                    test_size: localTestSize,
                    balancing_method: localBalancing,
                    model_name: localModel,
                };

                if (localNParents !== "" && localNParents !== undefined) {
                    requestParams.n_parents = Number(localNParents);
                }

                const startRes = await api.post(`/datasets/${processedId}/feature-selection`, null, {
                    params: requestParams,
                });

                const taskId = startRes.data.task_id;
                if (!taskId) {
                    throw new Error("No task_id returned from server");
                }

                if (pollInterval.current) clearInterval(pollInterval.current);

                pollInterval.current = setInterval(async () => {
                    try {
                        const statusRes = await api.get(`/datasets/feature-selection/status/${taskId}`);
                        const taskStatus = statusRes.data.status;

                        if (taskStatus === "COMPLETED") {
                            clearInterval(pollInterval.current!);
                            const finalResult = statusRes.data.result;
                            setResult(finalResult);
                            setIsLoading(false);

                            if (isManualRerun) {
                                toast.success(t("toast.rerunSuccess"));
                            } else {
                                toast.success(t("toast.runSuccess"));
                            }

                            if (finalResult.fs_dataset_id) {
                                fetchEvaluation(finalResult.fs_dataset_id);
                            }
                        } else if (taskStatus === "FAILED") {
                            clearInterval(pollInterval.current!);
                            toast.error(statusRes.data.error || t("toast.runFailed"));
                            setIsLoading(false);
                        }
                    } catch {
                        clearInterval(pollInterval.current!);
                        toast.error(t("toast.lostConnection"));
                        setIsLoading(false);
                    }
                }, 3000);
            } catch {
                toast.error(t("toast.startFailed"));
                setIsLoading(false);
                setEvalResult(null);
            }
        },
        [processedId, targetColumn, localSize, localMutationRate, localTestSize, localNParents, localBalancing, localModel]
    );

    useEffect(() => {
        if (!hasFetched.current && processedId && targetColumn) {
            hasFetched.current = true;
            runFS(false);
        }
    }, [processedId, targetColumn, runFS]);

    const handleRerun = () => {
        if (localSize < 10 || localSize > 200) {
            toast.error(t("toast.invalidSize"));
            return;
        }
        if (localMutationRate < 0.01 || localMutationRate > 0.5) {
            toast.error(t("toast.invalidMutationRate"));
            return;
        }
        if (localTestSize < 0.1 || localTestSize > 0.5) {
            toast.error(t("toast.invalidTestSize"));
            return;
        }
        if (localNParents !== "") {
            const parsedParents = Number(localNParents);
            if (parsedParents <= 0) {
                toast.error(t("toast.invalidNParentsMin"));
                return;
            }
            if (parsedParents >= localSize) {
                toast.error(t("toast.invalidNParentsMax"));
                return;
            }
        }
        runFS(true);
    };

    const handleDownload = async () => {
        if (!result?.fs_dataset_id) {
            toast.error(t("toast.datasetIdMissing"));
            return;
        }

        setIsDownloading(true);
        try {
            const response = await api.get(`/datasets/${result.fs_dataset_id}/download`, {
                responseType: "blob",
                params: { target_column: targetColumn },
            });

            const blob = new Blob([response.data], { type: "text/csv" });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `feature_selected_dataset.csv`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(url);
        } catch {
            toast.error(t("toast.downloadFailed"));
        } finally {
            setIsDownloading(false);
        }
    };

    const handleGenerateLime = async () => {
        if (!result?.fs_dataset_id || !processedId || !targetColumn) {
            toast.error(t("toast.evalNotReady"));
            return;
        }
        if (limeRowIndex < 0) {
            toast.error(t("toast.invalidRowIndex"));
            return;
        }
        await fetchLime(result.fs_dataset_id, limeRowIndex);
    };

    const accuracyDiff = ((result?.best_ga_accuracy || 0) - (result?.baseline_accuracy || 0)) * 100;

    const inputClass =
        "block w-full h-11 rounded-xl px-3.5 text-sm font-medium bg-white text-slate-900 border border-slate-200 hover:border-slate-300 placeholder:text-slate-400 placeholder:font-normal dark:bg-[#1C1D22] dark:text-white dark:border-white/15 dark:hover:border-white/25 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-[#4361EE]/25 focus:border-[#4361EE] dark:focus:border-indigo-400 shadow-xs transition-colors";
    const cardClass =
        "bg-white dark:bg-[#141518] rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs";
    const sectionIconClass =
        "w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 flex items-center justify-center text-[#4361EE] dark:text-indigo-400 shrink-0";
    const labelClass = "block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5";
    const helperClass = "mt-1.5 text-xs text-slate-500 dark:text-slate-400";

    const balancingStats =
        result?.balancing && result.balancing.method === localBalancing ? result.balancing : null;

    const timestamp = useMemo(() => Date.now(), [evalResult]);

    return (
        <div>
            {isLoading ? (
                <div className="flex flex-col items-center justify-center min-h-[55vh] bg-white dark:bg-[#141518] rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs p-8">
                    <div className="flex items-center gap-3 mb-4">
                        <div className="w-7 h-7 border-2 border-[#4361EE] border-t-transparent rounded-full animate-spin"></div>
                        <h3 className="text-xl font-bold text-slate-900 dark:text-white">{t("running")}</h3>
                    </div>
                    <p className="text-[#4361EE] dark:text-indigo-400 font-medium text-sm sm:text-base animate-pulse text-center px-4">
                        {loadingMessages[loadingMessageIdx]}
                    </p>
                </div>
            ) : (
                <div className="space-y-5">
                    {/* Header + Download */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t("title")}</h2>
                            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
                                {t("subtitle")}
                            </p>
                        </div>

                        <button
                            onClick={handleDownload}
                            disabled={isDownloading}
                            className="inline-flex items-center justify-center shrink-0 gap-2 px-5 py-2.5 bg-[#4361EE] hover:bg-[#3651D4] text-white text-sm font-semibold rounded-xl shadow-sm shadow-[#4361EE]/25 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <FiDownload className="text-base" />
                            <span>{isDownloading ? t("downloading") : t("downloadBtn")}</span>
                        </button>
                    </div>

                    {/* Stats Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        {/* Card 1: Best Accuracy */}
                        <div className={`${cardClass} p-5 md:p-6 flex flex-col`}>
                            <div className="flex justify-between items-center">
                                <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                    {t("stats.bestAccuracy")}
                                </p>
                                <div className={sectionIconClass}>
                                    <FaCheckCircle className="text-base" />
                                </div>
                            </div>

                            <div className="mt-3 flex items-baseline gap-1">
                                <p className="text-4xl font-black text-slate-900 dark:text-white">
                                    {((result?.best_ga_accuracy || 0) * 100).toFixed(2)}
                                </p>
                                <span className="text-2xl font-bold text-slate-500 dark:text-slate-400">%</span>
                            </div>

                            <div className="mt-3 flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                                <FiTrendingUp className="text-sm" />
                                <span>
                                    {accuracyDiff > 0 ? "+" : ""}
                                    {accuracyDiff.toFixed(2)}% {t("stats.vsBaseline")}
                                </span>
                            </div>
                        </div>

                        {/* Card 2: Feature Count */}
                        <div className={`${cardClass} p-5 md:p-6 flex flex-col`}>
                            <div className="flex justify-between items-center">
                                <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                    {t("stats.featureCount")}
                                </p>
                                <div className={sectionIconClass}>
                                    <FaFilter className="text-sm" />
                                </div>
                            </div>

                            <div className="mt-3 flex items-baseline gap-2">
                                <p className="text-4xl font-black text-slate-900 dark:text-white">
                                    {result?.feature_count}
                                </p>
                                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                                    {t("stats.selected")}
                                </span>
                            </div>

                            <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                                <FiInfo className="text-sm" />
                                <span>
                                    {t("stats.reducedFrom", { count: result?.original_feature_count ?? 0 })}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Data Balancing Info */}
                    <div className={`${cardClass} p-5 md:p-6 flex flex-col`}>
                        <div className="flex justify-between items-center mb-3">
                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                {t("stats.dataBalancing")}{" "}
                                <span className="text-slate-900 dark:text-white ml-1">
                                    {localBalancing === "none" ? t("stats.none") : localBalancing.toUpperCase()}
                                </span>
                            </p>
                            <div className={sectionIconClass}>
                                <FaBalanceScale className="text-base" />
                            </div>
                        </div>

                        <div className="flex-1 flex flex-col justify-center">
                            {localBalancing === "none" ? (
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    {t("stats.noBalancingDesc")}
                                </p>
                            ) : balancingStats?.skipped ? (
                                <div className="bg-amber-50 dark:bg-amber-900/15 p-3.5 rounded-xl border border-amber-200/70 dark:border-amber-800/30">
                                    <p className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase mb-1">
                                        {t("stats.skipped")}
                                    </p>
                                    <p className="text-sm text-amber-800 dark:text-amber-300">
                                        {balancingStats.skipped}
                                    </p>
                                </div>
                            ) : balancingStats?.before && balancingStats?.after ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                                    <div className="bg-slate-50/80 dark:bg-white/5 p-3.5 rounded-xl border border-slate-100 dark:border-white/5">
                                        <p className="text-xs font-bold text-slate-500 uppercase mb-2 border-b border-slate-200/70 dark:border-white/10 pb-1.5">
                                            {t("stats.original")}
                                        </p>
                                        <div className="space-y-1.5">
                                            {Object.entries(balancingStats.before).map(([cls, count]) => (
                                                <div
                                                    key={cls}
                                                    className="flex justify-between text-slate-700 dark:text-slate-300"
                                                >
                                                    <span>{t("stats.classLabel", { cls })}</span>
                                                    <span className="font-mono font-bold">{count as number}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="bg-indigo-50/60 dark:bg-indigo-500/10 p-3.5 rounded-xl border border-indigo-100 dark:border-indigo-500/20">
                                        <p className="text-xs font-bold text-[#4361EE] dark:text-indigo-300 uppercase mb-2 border-b border-indigo-100 dark:border-indigo-500/20 pb-1.5">
                                            {t("stats.balanced")}
                                        </p>
                                        <div className="space-y-1.5">
                                            {Object.entries(balancingStats.after).map(([cls, count]) => (
                                                <div
                                                    key={cls}
                                                    className="flex justify-between text-slate-800 dark:text-indigo-200"
                                                >
                                                    <span>{t("stats.classLabel", { cls })}</span>
                                                    <span className="font-mono font-bold">{count as number}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <p className="text-sm text-slate-500 italic">{t("stats.processingResults")}</p>
                            )}
                        </div>
                    </div>

                    {/* Optimal Feature Subset */}
                    <div className={`${cardClass} p-5 md:p-6`}>
                        <div className="flex items-center gap-3 mb-4">
                            <div className={sectionIconClass}>
                                <FaStar className="text-sm" />
                            </div>
                            <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                {t("optimalSubset")}
                            </h3>
                        </div>
                        <div className="flex flex-wrap gap-2.5">
                            {result?.selected_features.map((feat) => (
                                <span
                                    key={feat}
                                    className="px-3.5 py-1.5 bg-indigo-50 dark:bg-indigo-500/15 text-[#4361EE] dark:text-indigo-300 rounded-xl border border-indigo-100 dark:border-indigo-500/20 text-sm font-semibold"
                                >
                                    {feat}
                                </span>
                            ))}
                        </div>
                    </div>

                    {/* DEEP EVALUATION */}
                    <div className={`${cardClass} p-5 md:p-6`}>
                        <div className="flex items-center gap-3 mb-5 pb-3.5 border-b border-slate-100 dark:border-white/10">
                            <div className={sectionIconClass}>
                                <FiBarChart2 className="text-base" />
                            </div>
                            <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                {t("evaluation.title")}
                            </h3>
                        </div>

                        {isEvalLoading ? (
                            <div className="h-56 flex items-center justify-center gap-2.5 bg-slate-50/70 dark:bg-white/5 rounded-xl border border-dashed border-slate-200 dark:border-white/15">
                                <div className="w-5 h-5 border-2 border-[#4361EE] border-t-transparent rounded-full animate-spin"></div>
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    {t("evaluation.loading")}
                                </p>
                            </div>
                        ) : evalResult ? (
                            <div className="space-y-6">
                                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                                    {/* Left Column: Metrics */}
                                    <div className="flex flex-col gap-3 lg:col-span-1">
                                        <div className="flex flex-col items-center p-3.5 bg-indigo-50/60 dark:bg-indigo-500/10 rounded-xl border border-indigo-100 dark:border-indigo-500/20">
                                            <span className="text-[11px] font-bold text-[#4361EE] dark:text-indigo-300 uppercase tracking-wider">
                                                {t("evaluation.modelUsing")}
                                            </span>
                                            <span className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                                                {formatModelName(evalResult.model_evaluated)}
                                            </span>
                                        </div>

                                        <MetricCompare
                                            label={t("metrics.accuracy")}
                                            before={evalResult.metrics_before.accuracy}
                                            after={evalResult.metrics_after.accuracy}
                                        />
                                        <MetricCompare
                                            label={t("metrics.recall")}
                                            before={evalResult.metrics_before.recall}
                                            after={evalResult.metrics_after.recall}
                                        />
                                        <MetricCompare
                                            label={t("metrics.precision")}
                                            before={evalResult.metrics_before.precision}
                                            after={evalResult.metrics_after.precision}
                                        />
                                        <MetricCompare
                                            label={t("metrics.f1")}
                                            before={evalResult.metrics_before.f1_score}
                                            after={evalResult.metrics_after.f1_score}
                                        />
                                    </div>

                                    {/* Right Column: Confusion Matrix & ROC */}
                                    <div className="flex flex-col gap-5 lg:col-span-2">
                                        {evalResult.confusion_matrix_chart_url && (
                                            <div
                                                className="relative group cursor-pointer rounded-xl border border-slate-100 dark:border-white/5 overflow-hidden bg-slate-50 dark:bg-[#1C1D22] p-2"
                                                onClick={() =>
                                                    setSelectedImage(`${evalResult.confusion_matrix_chart_url}?t=${timestamp}`)
                                                }
                                            >
                                                <Image
                                                    src={`${evalResult.confusion_matrix_chart_url}?t=${timestamp}`}
                                                    alt="Confusion Matrix Comparison"
                                                    width={800}
                                                    height={350}
                                                    className="w-full h-auto max-h-[350px] object-contain"
                                                />
                                                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-slate-900/10 transition-opacity">
                                                    <span className="bg-slate-900/75 text-white text-xs px-3 py-1.5 rounded-lg font-medium shadow-sm">
                                                        {t("clickToExpand")}
                                                    </span>
                                                </div>
                                            </div>
                                        )}

                                        {evalResult.roc_chart_url && (
                                            <div
                                                className="relative group cursor-pointer rounded-xl border border-slate-100 dark:border-white/5 overflow-hidden bg-slate-50 dark:bg-[#1C1D22] p-2"
                                                onClick={() =>
                                                    setSelectedImage(`${evalResult.roc_chart_url}?t=${timestamp}`)
                                                }
                                            >
                                                <Image
                                                    src={`${evalResult.roc_chart_url}?t=${timestamp}`}
                                                    alt="ROC Curve Comparison"
                                                    width={800}
                                                    height={500}
                                                    className="w-full h-auto max-h-[450px] object-contain"
                                                />
                                                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-slate-900/10 transition-opacity">
                                                    <span className="bg-slate-900/75 text-white text-xs px-3 py-1.5 rounded-lg font-medium shadow-sm">
                                                        {t("clickToExpand")}
                                                    </span>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* SHAP Global Importance */}
                                <div className="space-y-5 pt-5 border-t border-slate-100 dark:border-white/10">
                                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                        {t("shap.title")}
                                    </h3>

                                    {/* SHAP Bar */}
                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                                        <div className="bg-slate-50/70 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 rounded-xl p-4 flex flex-col items-center">
                                            <span className="font-bold text-slate-600 dark:text-slate-300 mb-3 uppercase tracking-wide text-xs">
                                                {t("shap.before")}
                                            </span>
                                            {evalResult.shap_chart_before_url && (
                                                <div
                                                    className="relative group cursor-pointer w-full rounded-lg overflow-hidden bg-white dark:bg-[#1C1D22] border border-slate-100 dark:border-white/5 p-2"
                                                    onClick={() =>
                                                        setSelectedImage(`${evalResult.shap_chart_before_url}?t=${timestamp}`)
                                                    }
                                                >
                                                    <Image
                                                        src={`${evalResult.shap_chart_before_url}?t=${timestamp}`}
                                                        alt="SHAP Importance Before"
                                                        width={600}
                                                        height={400}
                                                        className="w-full h-auto max-h-[300px] object-contain"
                                                    />
                                                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-slate-900/10 transition-opacity rounded-lg">
                                                        <span className="bg-slate-900/75 text-white text-xs px-3 py-1.5 rounded-lg font-medium shadow-sm">
                                                            {t("clickToExpand")}
                                                        </span>
                                                    </div>
                                                </div>
                                            )}
                                        </div>

                                        <div className="bg-indigo-50/40 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20 rounded-xl p-4 flex flex-col items-center">
                                            <span className="font-bold text-[#4361EE] dark:text-indigo-300 mb-3 uppercase tracking-wide text-xs">
                                                {t("shap.after")}
                                            </span>
                                            {evalResult.shap_chart_after_url && (
                                                <div
                                                    className="relative group cursor-pointer w-full rounded-lg overflow-hidden bg-white dark:bg-[#1C1D22] border border-indigo-100/80 dark:border-indigo-500/20 p-2"
                                                    onClick={() =>
                                                        setSelectedImage(`${evalResult.shap_chart_after_url}?t=${timestamp}`)
                                                    }
                                                >
                                                    <Image
                                                        src={`${evalResult.shap_chart_after_url}?t=${timestamp}`}
                                                        alt="SHAP Importance After"
                                                        width={600}
                                                        height={400}
                                                        className="w-full h-auto max-h-[300px] object-contain"
                                                    />
                                                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-slate-900/10 transition-opacity rounded-lg">
                                                        <span className="bg-slate-900/75 text-white text-xs px-3 py-1.5 rounded-lg font-medium shadow-sm">
                                                            {t("clickToExpand")}
                                                        </span>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* SHAP Beeswarm */}
                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                                        <div className="bg-slate-50/70 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 rounded-xl p-4 flex flex-col items-center">
                                            <span className="font-bold text-slate-600 dark:text-slate-300 mb-3 uppercase tracking-wide text-xs">
                                                {t("shap.before")}
                                            </span>
                                            {evalResult.shap_beeswarm_before_url && (
                                                <div
                                                    className="relative group cursor-pointer w-full rounded-lg overflow-hidden bg-white dark:bg-[#1C1D22] border border-slate-100 dark:border-white/5 p-2"
                                                    onClick={() =>
                                                        setSelectedImage(`${evalResult.shap_beeswarm_before_url}?t=${timestamp}`)
                                                    }
                                                >
                                                    <Image
                                                        src={`${evalResult.shap_beeswarm_before_url}?t=${timestamp}`}
                                                        alt="SHAP Beeswarm Before"
                                                        width={600}
                                                        height={400}
                                                        className="w-full h-auto max-h-[300px] object-contain"
                                                    />
                                                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-slate-900/10 transition-opacity rounded-lg">
                                                        <span className="bg-slate-900/75 text-white text-xs px-3 py-1.5 rounded-lg font-medium shadow-sm">
                                                            {t("clickToExpand")}
                                                        </span>
                                                    </div>
                                                </div>
                                            )}
                                        </div>

                                        <div className="bg-indigo-50/40 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20 rounded-xl p-4 flex flex-col items-center">
                                            <span className="font-bold text-[#4361EE] dark:text-indigo-300 mb-3 uppercase tracking-wide text-xs">
                                                {t("shap.after")}
                                            </span>
                                            {evalResult.shap_beeswarm_after_url && (
                                                <div
                                                    className="relative group cursor-pointer w-full rounded-lg overflow-hidden bg-white dark:bg-[#1C1D22] border border-indigo-100/80 dark:border-indigo-500/20 p-2"
                                                    onClick={() =>
                                                        setSelectedImage(`${evalResult.shap_beeswarm_after_url}?t=${timestamp}`)
                                                    }
                                                >
                                                    <Image
                                                        src={`${evalResult.shap_beeswarm_after_url}?t=${timestamp}`}
                                                        alt="SHAP Beeswarm After"
                                                        width={600}
                                                        height={400}
                                                        className="w-full h-auto max-h-[300px] object-contain"
                                                    />
                                                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-slate-900/10 transition-opacity rounded-lg">
                                                        <span className="bg-slate-900/75 text-white text-xs px-3 py-1.5 rounded-lg font-medium shadow-sm">
                                                            {t("clickToExpand")}
                                                        </span>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* LIME Local Explanations */}
                                <div className="space-y-4 pt-5 border-t border-slate-100 dark:border-white/10">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                        <div>
                                            <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                                {t("lime.title")}
                                            </h3>
                                            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
                                                {t("lime.desc")}
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-2.5 bg-slate-50 dark:bg-white/5 p-2 rounded-xl border border-slate-200/80 dark:border-white/10 shrink-0">
                                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap pl-1">
                                                {t("lime.rowIndex")}
                                            </label>
                                            <input
                                                type="number"
                                                min={0}
                                                value={limeRowIndex}
                                                onChange={(e) => setLimeRowIndex(Number(e.target.value))}
                                                className="w-20 h-9 px-2 border border-slate-200 dark:border-white/15 rounded-lg bg-white dark:bg-[#1C1D22] text-sm font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-[#4361EE]/25 focus:border-[#4361EE] outline-none text-center"
                                            />
                                            <button
                                                className="px-4 h-9 cursor-pointer inline-flex items-center justify-center min-w-[96px] bg-[#4361EE] hover:bg-[#3651D4] text-white text-xs font-semibold rounded-lg transition-colors shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
                                                onClick={handleGenerateLime}
                                                disabled={isLimeLoading}
                                            >
                                                {isLimeLoading ? (
                                                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                                ) : (
                                                    t("lime.generate")
                                                )}
                                            </button>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 relative">
                                        {isLimeLoading && (
                                            <div className="absolute inset-0 z-10 bg-white/70 dark:bg-[#141518]/70 backdrop-blur-sm flex items-center justify-center gap-2.5 rounded-xl border border-slate-200 dark:border-white/10">
                                                <div className="w-5 h-5 border-2 border-[#4361EE] border-t-transparent rounded-full animate-spin"></div>
                                                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                                                    {t("lime.generating", { row: limeRowIndex })}
                                                </p>
                                            </div>
                                        )}

                                        <div
                                            className={`bg-slate-50/70 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 rounded-xl p-4 flex flex-col items-center transition-opacity duration-200 ${
                                                isLimeLoading ? "opacity-30" : "opacity-100"
                                            }`}
                                        >
                                            <span className="font-bold text-slate-600 dark:text-slate-300 mb-2 uppercase tracking-wide text-xs">
                                                {t("lime.before")}
                                            </span>
                                            {evalResult.xai_score_before !== undefined &&
                                                evalResult.xai_score_before !== null && (
                                                    <span className="mb-3 px-3 py-1 text-xs font-bold bg-white dark:bg-[#1C1D22] text-[#4361EE] dark:text-indigo-300 border border-slate-200/80 dark:border-white/10 rounded-lg shadow-2xs">
                                                        {t("lime.xaiScore", {
                                                            score: evalResult.xai_score_before.toFixed(4),
                                                        })}
                                                    </span>
                                                )}
                                            {evalResult.lime_chart_before_url && (
                                                <div
                                                    className="relative group cursor-pointer w-full rounded-lg overflow-hidden bg-white dark:bg-[#1C1D22] border border-slate-100 dark:border-white/5 p-2"
                                                    onClick={() =>
                                                        setSelectedImage(`${evalResult.lime_chart_before_url}?t=${timestamp}`)
                                                    }
                                                >
                                                    <Image
                                                        src={`${evalResult.lime_chart_before_url}?t=${timestamp}`}
                                                        alt="LIME Before"
                                                        width={600}
                                                        height={400}
                                                        className="w-full h-auto max-h-[300px] object-contain"
                                                    />
                                                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-slate-900/10 transition-opacity rounded-lg">
                                                        <span className="bg-slate-900/75 text-white text-xs px-3 py-1.5 rounded-lg font-medium shadow-sm">
                                                            {t("clickToExpand")}
                                                        </span>
                                                    </div>
                                                </div>
                                            )}
                                        </div>

                                        <div
                                            className={`bg-indigo-50/40 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20 rounded-xl p-4 flex flex-col items-center transition-opacity duration-200 ${
                                                isLimeLoading ? "opacity-30" : "opacity-100"
                                            }`}
                                        >
                                            <span className="font-bold text-[#4361EE] dark:text-indigo-300 mb-2 uppercase tracking-wide text-xs">
                                                {t("lime.after")}
                                            </span>
                                            {evalResult.xai_score_after !== undefined &&
                                                evalResult.xai_score_after !== null && (
                                                    <span className="mb-3 px-3 py-1 text-xs font-bold bg-white dark:bg-[#1C1D22] text-[#4361EE] dark:text-indigo-300 border border-indigo-100 dark:border-indigo-500/20 rounded-lg shadow-2xs">
                                                        {t("lime.xaiScore", {
                                                            score: evalResult.xai_score_after.toFixed(4),
                                                        })}
                                                    </span>
                                                )}
                                            {evalResult.lime_chart_after_url && (
                                                <div
                                                    className="relative group cursor-pointer w-full rounded-lg overflow-hidden bg-white dark:bg-[#1C1D22] border border-indigo-100/80 dark:border-indigo-500/20 p-2"
                                                    onClick={() =>
                                                        setSelectedImage(`${evalResult.lime_chart_after_url}?t=${timestamp}`)
                                                    }
                                                >
                                                    <Image
                                                        src={`${evalResult.lime_chart_after_url}?t=${timestamp}`}
                                                        alt="LIME After"
                                                        width={600}
                                                        height={400}
                                                        className="w-full h-auto max-h-[300px] object-contain"
                                                    />
                                                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-slate-900/10 transition-opacity rounded-lg">
                                                        <span className="bg-slate-900/75 text-white text-xs px-3 py-1.5 rounded-lg font-medium shadow-sm">
                                                            {t("clickToExpand")}
                                                        </span>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="text-center text-sm text-slate-500 dark:text-slate-400 py-8">
                                {t("evaluation.noData")}
                            </div>
                        )}
                    </div>

                    {/* CONFIGURATION PANEL */}
                    <div className={`${cardClass} p-5 md:p-6`}>
                        <div className="flex items-center gap-3 mb-5 pb-3.5 border-b border-slate-100 dark:border-white/10">
                            <div className={sectionIconClass}>
                                <IoSettingsSharp className="text-base" />
                            </div>
                            <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                {t("params.title")}
                            </h3>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                            <div>
                                <label className={labelClass}>{t("params.balancingLabel")}</label>
                                <CustomSelect
                                    id="data-balancing"
                                    value={localBalancing}
                                    onChange={setLocalBalancing}
                                    options={[
                                        { value: "none", label: t("params.balancingOptions.none") },
                                        { value: "adasyn", label: "ADASYN" },
                                        { value: "smote", label: "SMOTE" },
                                    ]}
                                />
                                <p className={helperClass}>{t("params.balancingDesc")}</p>
                            </div>

                            <div>
                                <label htmlFor="evaluation-model" className={labelClass}>
                                    {t("params.modelLabel")}
                                </label>
                                <CustomSelect
                                    id="evaluation-model"
                                    value={localModel}
                                    onChange={setLocalModel}
                                    options={getFeatureSelectionModelOptions(isLocal)}
                                />
                                <p className={helperClass}>{t("params.modelDesc")}</p>
                            </div>

                            <div>
                                <label className={labelClass}>{t("params.sizeLabel")}</label>
                                <input
                                    type="number"
                                    value={localSize}
                                    min={10}
                                    max={200}
                                    onChange={(e) => setLocalSize(Number(e.target.value))}
                                    className={inputClass}
                                />
                                <p className={helperClass}>{t("params.sizeDesc")}</p>
                            </div>

                            <div>
                                <label className={labelClass}>{t("params.mutationLabel")}</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min={0.01}
                                    max={0.5}
                                    value={localMutationRate}
                                    onChange={(e) => setLocalMutationRate(Number(e.target.value))}
                                    className={inputClass}
                                />
                                <p className={helperClass}>{t("params.mutationDesc")}</p>
                            </div>

                            <div>
                                <label className={labelClass}>{t("params.nParentsLabel")}</label>
                                <input
                                    type="number"
                                    value={localNParents}
                                    onChange={(e) => setLocalNParents(e.target.value ? Number(e.target.value) : "")}
                                    placeholder={t("params.nParentsPlaceholder")}
                                    className={inputClass}
                                />
                                <p className={helperClass}>{t("params.nParentsDesc")}</p>
                            </div>

                            <div>
                                <label className={labelClass}>{t("params.testSizeLabel")}</label>
                                <input
                                    type="number"
                                    step="0.05"
                                    min={0.1}
                                    max={0.5}
                                    value={localTestSize}
                                    onChange={(e) => setLocalTestSize(Number(e.target.value))}
                                    className={inputClass}
                                />
                                <p className={helperClass}>{t("params.testSizeDesc")}</p>
                            </div>
                        </div>

                        <div className="flex justify-end pt-5 mt-5 border-t border-slate-100 dark:border-white/10">
                            <button
                                onClick={handleRerun}
                                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#4361EE] hover:bg-[#3651D4] text-white text-sm font-semibold shadow-sm shadow-[#4361EE]/25 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <FiPlay className="text-sm" />
                                <span>{t("params.rerunBtn")}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <ImageModal imageUrl={selectedImage} onClose={() => setSelectedImage(null)} />
        </div>
    );
}
