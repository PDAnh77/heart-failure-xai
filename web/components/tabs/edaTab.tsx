"use client";
import { useEffect, useState, useRef, UIEvent } from "react";
import { FiPieChart, FiAlertCircle, FiCheck, FiDatabase, FiDownload, FiGrid, FiLayers } from "react-icons/fi";
import Image from "next/image";
import toast from "react-hot-toast";
import { api } from "@/lib/api";
import ImageModal from "@/components/modals/imageModal";
import { DatasetSummary } from "@/types/dataset_summary";
import { useTranslations } from "next-intl";

interface EdaTabProps {
    datasetId: string;
    targetColumn: string;
    imputation: string;
    onProcessed: (processedId: string) => void;
}

export default function EDATab({ datasetId, targetColumn, imputation, onProcessed }: EdaTabProps) {
    const t = useTranslations("edaTab");
    const [summary, setSummary] = useState<DatasetSummary | null>(null);
    const [charts, setCharts] = useState<Record<string, string>>({});
    const [selectedImage, setSelectedImage] = useState<string | null>(null);
    const [duplicatesRemoved, setDuplicatesRemoved] = useState<number>(0);
    const [processedRowCount, setProcessedRowCount] = useState<number | null>(null);

    const fetchedDatasetId = useRef<string | null>(null);

    // States cho Data Preview
    const [processedId, setProcessedId] = useState<string | null>(null);
    const [originalRows, setOriginalRows] = useState<any[]>([]);
    const [processedRows, setProcessedRows] = useState<any[]>([]);
    const [originalOffset, setOriginalOffset] = useState(0);
    const [processedOffset, setProcessedOffset] = useState(0);
    const [hasMoreOriginal, setHasMoreOriginal] = useState(true);
    const [hasMoreProcessed, setHasMoreProcessed] = useState(true);
    const [loadingMoreOrg, setLoadingMoreOrg] = useState(false);
    const [loadingMoreProc, setLoadingMoreProc] = useState(false);

    const [isDownloading, setIsDownloading] = useState(false);
    const [isLoadingSummary, setIsLoadingSummary] = useState(true);
    const [isLoadingPreprocess, setIsLoadingPreprocess] = useState(false);
    const [isLoadingEda, setIsLoadingEda] = useState(false);
    const [imageTimestamp, setImageTimestamp] = useState<number>(Date.now());

    const extractRows = (data: any) => {
        if (Array.isArray(data)) return data;
        return data?.data || data?.rows || data?.items || [];
    };

    useEffect(() => {
        if (!datasetId || !targetColumn) return;
        if (fetchedDatasetId.current === datasetId) return;

        const fetchData = async () => {
            fetchedDatasetId.current = datasetId;

            try {
                // 1. Tải và hiển thị Summary
                setIsLoadingSummary(true);
                const summaryRes = await api.get(`/datasets/${datasetId}/summary`, {
                    params: { target_column: targetColumn },
                });
                setSummary(summaryRes.data);
                setIsLoadingSummary(false);

                // 2. Preprocess và lấy Data Preview
                setIsLoadingPreprocess(true);
                const preprocessRes = await api.post(`/datasets/${datasetId}/preprocess`, null, {
                    params: {
                        target_column: targetColumn,
                        imputation_method: imputation,
                    },
                });

                const procId = preprocessRes.data.processed_dataset_id;
                setProcessedId(procId);
                onProcessed(procId);

                setDuplicatesRemoved(preprocessRes.data.duplicates_removed || 0);
                setProcessedRowCount(preprocessRes.data.rows || null);

                const [orgRowsRes, procRowsRes] = await Promise.all([
                    api.get(`/datasets/${datasetId}/rows`, { params: { limit: 10, offset: 0 } }),
                    api.get(`/datasets/${procId}/rows`, { params: { limit: 10, offset: 0 } }),
                ]);

                setOriginalRows(extractRows(orgRowsRes.data));
                setProcessedRows(extractRows(procRowsRes.data));
                setIsLoadingPreprocess(false);

                // 3. Tải biểu đồ EDA
                setIsLoadingEda(true);
                const edaRes = await api.get(`/datasets/${procId}/eda`, {
                    params: { target_column: targetColumn },
                });

                setCharts(edaRes.data.charts || {});
                setImageTimestamp(Date.now());
                setIsLoadingEda(false);

                toast.success(t("toast.analysisSuccess"));
            } catch (error: any) {
                const message =
                    error?.response?.data?.detail?.message ||
                    error?.message ||
                    "Something went wrong";
                toast.error(message);
                fetchedDatasetId.current = null;
            } finally {
                setIsLoadingSummary(false);
                setIsLoadingPreprocess(false);
                setIsLoadingEda(false);
            }
        };

        fetchData();
    }, [datasetId, targetColumn, onProcessed]);

    const loadMoreRows = async (type: "original" | "processed") => {
        if (type === "original") {
            if (loadingMoreOrg || !hasMoreOriginal || !datasetId) return;
            setLoadingMoreOrg(true);
            try {
                const nextOffset = originalOffset + 10;
                const res = await api.get(`/datasets/${datasetId}/rows`, {
                    params: { limit: 10, offset: nextOffset },
                });
                const newRows = extractRows(res.data);

                if (newRows.length === 0) setHasMoreOriginal(false);
                else {
                    setOriginalRows((prev) => [...prev, ...newRows]);
                    setOriginalOffset(nextOffset);
                }
            } catch (error) {
                console.error("Failed to load more original rows", error);
            } finally {
                setLoadingMoreOrg(false);
            }
        } else {
            if (loadingMoreProc || !hasMoreProcessed || !processedId) return;
            setLoadingMoreProc(true);
            try {
                const nextOffset = processedOffset + 10;
                const res = await api.get(`/datasets/${processedId}/rows`, {
                    params: { limit: 10, offset: nextOffset },
                });
                const newRows = extractRows(res.data);

                if (newRows.length === 0) setHasMoreProcessed(false);
                else {
                    setProcessedRows((prev) => [...prev, ...newRows]);
                    setProcessedOffset(nextOffset);
                }
            } catch (error) {
                console.error("Failed to load more processed rows", error);
            } finally {
                setLoadingMoreProc(false);
            }
        }
    };

    const handleTableScroll = (e: UIEvent<HTMLDivElement>, type: "original" | "processed") => {
        const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
        if (scrollHeight - scrollTop - clientHeight < 50) {
            loadMoreRows(type);
        }
    };

    const handleDownloadProcessed = async () => {
        if (!processedId) return;
        try {
            setIsDownloading(true);
            const response = await api.get(`/datasets/${processedId}/download`, {
                responseType: "blob",
            });

            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement("a");
            link.href = url;
            link.download = `preprocessed_dataset.csv`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(url);
        } catch {
            toast.error(t("toast.downloadError"));
        } finally {
            setIsDownloading(false);
        }
    };

    const chartConfigurations = [
        {
            key: "target_distribution",
            title: t("charts.target_distribution.title"),
            description: t("charts.target_distribution.desc"),
        },
        {
            key: "target_correlation",
            title: t("charts.target_correlation.title"),
            description: t("charts.target_correlation.desc"),
        },
        {
            key: "full_correlation",
            title: t("charts.full_correlation.title"),
            description: t("charts.full_correlation.desc"),
        },
        {
            key: "anova_score",
            title: t("charts.anova_score.title"),
            description: t("charts.anova_score.desc"),
        },
        {
            key: "chi_square_score",
            title: t("charts.chi_square_score.title"),
            description: t("charts.chi_square_score.desc"),
        },
    ];

    const renderChartImage = (imageUrl: string, title: string, description: string, index: number) => {
        if (!imageUrl) return null;
        const finalUrl = `${imageUrl}?t=${imageTimestamp}`;
        return (
            <div className="bg-white dark:bg-[#141518] p-5 rounded-2xl shadow-xs border border-slate-200/80 dark:border-white/10 w-full flex flex-col md:flex-row items-center gap-6 overflow-hidden">
                <div
                    className="relative w-full md:w-[50%] h-[280px] rounded-xl bg-slate-50 dark:bg-[#1C1D22] border border-slate-100 dark:border-white/5 p-2 shrink-0 cursor-pointer group overflow-hidden"
                    onClick={() => setSelectedImage(imageUrl)}
                >
                    <Image
                        src={finalUrl}
                        alt={title}
                        fill
                        sizes="(max-width: 768px) 100vw, 50vw"
                        className="object-contain p-2 transition-transform duration-200 group-hover:scale-[1.01]"
                        loading="lazy"
                    />
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-slate-900/10 transition-opacity">
                        <span className="bg-slate-900/75 text-white text-xs font-medium px-3 py-1.5 rounded-lg shadow-sm">
                            {t("clickToExpand")}
                        </span>
                    </div>
                </div>

                <div className="w-full md:w-[50%] flex flex-col justify-center py-1">
                    <div className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-100 dark:border-indigo-500/20 text-[#4361EE] dark:text-indigo-300 text-xs font-bold uppercase tracking-wider mb-3 w-fit">
                        {t("plotNumber", { number: index + 1 })}
                    </div>
                    <h4 className="font-bold text-lg mb-2 text-slate-900 dark:text-white">{title}</h4>
                    <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                        {description}
                    </p>
                </div>
            </div>
        );
    };

    const renderDataTable = (
        data: any[],
        type: "original" | "processed",
        isLoadingMore: boolean,
        _hasMore: boolean
    ) => {
        if (data.length === 0)
            return (
                <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400 bg-white dark:bg-[#141518] rounded-2xl border border-slate-200/80 dark:border-white/10">
                    {t("table.noData")}
                </div>
            );
        const columns = Object.keys(data[0]);

        return (
            <div
                className="overflow-auto h-90 rounded-2xl overscroll-none border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#141518] shadow-xs custom-scrollbar relative"
                onScroll={(e) => handleTableScroll(e, type)}
            >
                <table className="min-w-full w-max text-sm text-left text-slate-600 dark:text-slate-300">
                    <thead className="text-xs font-bold uppercase tracking-wider text-slate-600 bg-slate-50 dark:bg-[#1C1D22] dark:text-slate-200 sticky top-0 z-10 border-b border-slate-200/80 dark:border-white/10">
                        <tr>
                            {columns.map((col) => (
                                <th
                                    key={col}
                                    className="px-4 py-3 border-r border-slate-200/60 dark:border-white/5 last:border-r-0 w-28 min-w-28 max-w-28 wrap-break-word"
                                >
                                    {col}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                        {data.map((row, index) => (
                            <tr
                                key={index}
                                className="bg-white dark:bg-[#141518] hover:bg-slate-50/70 dark:hover:bg-white/5 transition-colors"
                            >
                                {columns.map((col) => {
                                    const rawValue = row[col];
                                    const fullValue = String(rawValue ?? "");

                                    const displayValue =
                                        typeof rawValue === "number" &&
                                        !Number.isInteger(rawValue) &&
                                        type === "processed"
                                            ? Number(rawValue)
                                            : fullValue;

                                    return (
                                        <td
                                            key={col}
                                            className="px-4 py-2.5 border-r border-slate-100 dark:border-white/5 last:border-r-0"
                                        >
                                            <div className="relative group max-w-[100px]">
                                                <div className="truncate">{displayValue}</div>

                                                {fullValue.length > 6 && (
                                                    <div className="absolute left-0 bottom-full mb-1 hidden group-hover:block bg-slate-900 text-white text-xs px-2.5 py-1 rounded-lg whitespace-pre-wrap z-20 max-w-xs wrap-break-word shadow-lg">
                                                        {fullValue}
                                                    </div>
                                                )}
                                            </div>
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
                {isLoadingMore && (
                    <div className="py-3 flex justify-center items-center gap-2 bg-white dark:bg-[#141518] border-t border-slate-100 dark:border-white/10">
                        <div className="w-4 h-4 border-2 border-[#4361EE] border-t-transparent rounded-full animate-spin"></div>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                            {t("table.loadingMore")}
                        </span>
                    </div>
                )}
            </div>
        );
    };

    const getImputationInfo = (method: string) => {
        switch (method) {
            case "knn":
                return {
                    label: t("imputation.knn.label"),
                    detail: t("imputation.knn.detail"),
                };
            case "mice":
                return {
                    label: t("imputation.mice.label"),
                    detail: t("imputation.mice.detail"),
                };
            case "mean":
                return {
                    label: t("imputation.mean.label"),
                    detail: t("imputation.mean.detail"),
                };
            case "default":
            default:
                return {
                    label: t("imputation.default.label"),
                    detail: t("imputation.default.detail"),
                };
        }
    };

    const cardClass =
        "bg-white dark:bg-[#141518] p-5 md:p-6 rounded-2xl shadow-xs border border-slate-200/80 dark:border-white/10";
    const sectionIconClass =
        "w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 flex items-center justify-center text-[#4361EE] dark:text-indigo-400 shrink-0";

    return (
        <>
            <div className="space-y-8">
                {/* Dataset Scale & Missing Values */}
                {isLoadingSummary ? (
                    <div className="flex gap-2.5 items-center justify-center py-12 rounded-2xl bg-white dark:bg-[#141518] border border-slate-200/80 dark:border-white/10">
                        <div className="w-5 h-5 border-2 border-[#4361EE] border-t-transparent rounded-full animate-spin"></div>
                        <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">
                            {t("loading.analyzing")}
                        </p>
                    </div>
                ) : (
                    summary && (
                        <div className="space-y-5">
                            <div className="flex items-center gap-3">
                                <div className={sectionIconClass}>
                                    <FiDatabase className="w-4 h-4" />
                                </div>
                                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                                    {t("summary.title")}
                                </h2>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                                {/* CARD 1: Dataset Scale */}
                                <div className={`${cardClass} flex flex-col justify-center h-fit`}>
                                    <div className="flex items-center gap-2.5 mb-4">
                                        <div className={sectionIconClass}>
                                            <FiLayers className="w-4 h-4" />
                                        </div>
                                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                            {t("summary.scaleTitle")}
                                        </h3>
                                    </div>

                                    <div className="flex flex-col gap-3">
                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="bg-slate-50/80 dark:bg-white/5 rounded-xl p-3.5 border border-slate-100 dark:border-white/5">
                                                <span className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                    {t("summary.totalRows")}
                                                </span>
                                                <span className="text-2xl font-extrabold text-[#4361EE] dark:text-indigo-400">
                                                    {summary.rows.toLocaleString()}
                                                </span>
                                            </div>
                                            <div className="bg-slate-50/80 dark:bg-white/5 rounded-xl p-3.5 border border-slate-100 dark:border-white/5">
                                                <span className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                    {t("summary.totalColumns")}
                                                </span>
                                                <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
                                                    {summary.columns}
                                                </span>
                                            </div>
                                        </div>

                                        {processedRowCount !== null && processedRowCount !== summary.rows && (
                                            <div className="w-full bg-emerald-50/60 dark:bg-emerald-500/10 rounded-xl p-3.5 border border-emerald-200/70 dark:border-emerald-500/20">
                                                <span className="block text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider mb-0.5">
                                                    {t("summary.cleanedRows")}
                                                </span>
                                                <span className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                                                    {processedRowCount.toLocaleString()}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* CARD 2: Missing Values / Data Quality */}
                                <div className={`${cardClass} md:col-span-2 flex flex-col h-fit`}>
                                    {Object.values(summary.missing_values).some((v) => v > 0) ||
                                    duplicatesRemoved > 0 ? (
                                        <div className="flex flex-col gap-4">
                                            <div className="flex items-center gap-2.5">
                                                <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-500/15 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
                                                    <FiAlertCircle className="w-4 h-4" />
                                                </div>
                                                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                                    {t("summary.qualityTitle")}
                                                </h3>
                                            </div>

                                            {duplicatesRemoved > 0 && (
                                                <div className="flex items-center justify-between py-2.5 px-4 bg-amber-50/80 dark:bg-amber-900/15 rounded-xl border border-amber-200/70 dark:border-amber-800/30 text-sm">
                                                    <span className="text-amber-900 dark:text-amber-300 font-semibold">
                                                        {t("summary.duplicateRows")}
                                                    </span>
                                                    <span className="text-amber-700 dark:text-amber-400 font-bold">
                                                        {t("summary.duplicatesRemoved", { count: duplicatesRemoved })}
                                                    </span>
                                                </div>
                                            )}

                                            {Object.values(summary.missing_values).some((v) => v > 0) && (
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[140px] overflow-y-auto pr-1 custom-scrollbar">
                                                    {Object.entries(summary.missing_values)
                                                        .filter(([, v]) => v > 0)
                                                        .map(([key, val]) => (
                                                            <div
                                                                key={key}
                                                                className="flex items-center justify-between py-2.5 px-3.5 bg-rose-50/60 dark:bg-rose-900/10 rounded-xl border border-rose-200/70 dark:border-rose-800/30 text-sm"
                                                            >
                                                                <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-medium">
                                                                    <div className="w-1.5 h-1.5 rounded-full bg-rose-500"></div>
                                                                    <span>{key}</span>
                                                                </div>
                                                                <span className="text-rose-600 dark:text-rose-400 font-semibold text-xs">
                                                                    {t("summary.rowsMissing", { count: val })}
                                                                </span>
                                                            </div>
                                                        ))}
                                                </div>
                                            )}

                                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                                {t("summary.integrityScan")}
                                            </p>
                                        </div>
                                    ) : (
                                        <>
                                            <div className="flex items-center gap-2.5 mb-4">
                                                <div className={sectionIconClass}>
                                                    <FiAlertCircle className="w-4 h-4" />
                                                </div>
                                                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                                    {t("summary.qualityTitle")}
                                                </h3>
                                            </div>
                                            <div className="flex items-center gap-4 bg-emerald-50/60 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 rounded-xl p-4">
                                                <div className="w-10 h-10 rounded-full bg-emerald-500/15 flex items-center justify-center shrink-0">
                                                    <FiCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" strokeWidth={3} />
                                                </div>
                                                <div>
                                                    <h4 className="text-base font-bold text-emerald-700 dark:text-emerald-400">
                                                        {t("summary.perfectIntegrity")}
                                                    </h4>
                                                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                                                        {t("summary.perfectIntegrityDesc")}
                                                    </p>
                                                </div>
                                            </div>
                                        </>
                                    )}
                                </div>
                            </div>

                            {/* Features Details */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                {/* CARD 3: Numerical Features */}
                                <div className={cardClass}>
                                    <div className="flex items-center justify-between mb-4">
                                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                            {t("summary.numericalFeatures")}
                                        </h3>
                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-[#4361EE] dark:bg-indigo-500/15 dark:text-indigo-300">
                                            {summary.numerical_features.length}
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {summary.numerical_features.map((feat) => (
                                            <div
                                                key={feat}
                                                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50/90 dark:bg-white/5 rounded-xl border border-slate-200/70 dark:border-white/10"
                                            >
                                                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                                                    {feat}
                                                </span>
                                                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                                    ({summary.column_types?.[feat] || "N/A"})
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* CARD 4: Categorical Features */}
                                <div className={cardClass}>
                                    <div className="flex items-center justify-between mb-4">
                                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                            {t("summary.categoricalFeatures")}
                                        </h3>
                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-[#4361EE] dark:bg-indigo-500/15 dark:text-indigo-300">
                                            {summary.categorical_features.length}
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {summary.categorical_features.map((feat) => (
                                            <div
                                                key={feat}
                                                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50/90 dark:bg-white/5 rounded-xl border border-slate-200/70 dark:border-white/10"
                                            >
                                                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                                                    {feat}
                                                </span>
                                                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                                    ({summary.column_types?.[feat] || "N/A"})
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )
                )}

                {/* DATA PREVIEW (BEFORE & AFTER) */}
                {isLoadingPreprocess ? (
                    <div className="flex gap-2.5 items-center justify-center py-12 rounded-2xl bg-white dark:bg-[#141518] border border-slate-200/80 dark:border-white/10">
                        <div className="w-5 h-5 border-2 border-[#4361EE] border-t-transparent rounded-full animate-spin"></div>
                        <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">
                            {t("loading.optimizing")}
                        </p>
                    </div>
                ) : (
                    processedId && (
                        <div className="space-y-6">
                            <div className="flex items-center gap-3">
                                <div className={sectionIconClass}>
                                    <FiGrid className="w-4 h-4" />
                                </div>
                                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                                    {t("comparison.title")}
                                </h2>
                            </div>

                            <div className="space-y-8">
                                {/* Original Data Table */}
                                <div className="space-y-3">
                                    <h3 className="text-base font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                                        <span className="w-2.5 h-2.5 rounded-full bg-slate-400"></span>
                                        {t("comparison.originalTitle")}
                                    </h3>

                                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                                        <div className="lg:col-span-2">
                                            {renderDataTable(originalRows, "original", loadingMoreOrg, hasMoreOriginal)}
                                        </div>

                                        <div className={`${cardClass} h-fit`}>
                                            <h4 className="font-bold text-slate-900 dark:text-white mb-2.5 text-sm border-b border-slate-100 dark:border-white/10 pb-2.5">
                                                {t("comparison.aboutOriginalTitle")}
                                            </h4>
                                            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-3.5 leading-relaxed">
                                                {t("comparison.aboutOriginalDesc")}
                                            </p>
                                            <ul className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 space-y-2">
                                                <li className="flex items-start gap-2">
                                                    <span className="text-slate-400">•</span>
                                                    <span>
                                                        <strong>{t("comparison.rawFormatLabel")}</strong>{" "}
                                                        {t("comparison.rawFormatDesc")}
                                                    </span>
                                                </li>
                                                <li className="flex items-start gap-2">
                                                    <span className="text-slate-400">•</span>
                                                    <span>
                                                        <strong>{t("comparison.potentialIssuesLabel")}</strong>{" "}
                                                        {t("comparison.potentialIssuesDesc")}
                                                    </span>
                                                </li>
                                                <li className="flex items-start gap-2">
                                                    <span className="text-slate-400">•</span>
                                                    <span>
                                                        <strong>{t("comparison.readinessLabel")}</strong>{" "}
                                                        {t("comparison.readinessDesc")}
                                                    </span>
                                                </li>
                                            </ul>
                                        </div>
                                    </div>
                                </div>

                                {/* Processed Data Table */}
                                <div className="space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <h3 className="text-base font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                                            {t("comparison.processedTitle")}
                                        </h3>

                                        <button
                                            onClick={handleDownloadProcessed}
                                            disabled={isDownloading || !processedId}
                                            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#4361EE] hover:bg-[#3651D4] text-white text-sm font-semibold rounded-xl shadow-sm shadow-[#4361EE]/25 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            <FiDownload className="w-4 h-4" />
                                            <span>
                                                {isDownloading
                                                    ? t("comparison.downloading")
                                                    : t("comparison.downloadBtn")}
                                            </span>
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                                        <div className="lg:col-span-2">
                                            {renderDataTable(processedRows, "processed", loadingMoreProc, hasMoreProcessed)}
                                        </div>

                                        <div className="bg-white dark:bg-[#141518] p-5 rounded-2xl border border-emerald-200/80 dark:border-emerald-500/25 shadow-xs h-fit">
                                            <h4 className="font-bold text-emerald-700 dark:text-emerald-400 mb-2.5 text-sm border-b border-emerald-100 dark:border-emerald-500/15 pb-2.5">
                                                {t("comparison.aboutProcessedTitle")}
                                            </h4>
                                            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-3.5 leading-relaxed">
                                                {t("comparison.aboutProcessedDesc")}
                                            </p>
                                            <ul className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 space-y-2">
                                                <li className="flex items-start gap-2">
                                                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">✓</span>
                                                    <span>
                                                        <strong>{t("comparison.cleaningLabel")}</strong>{" "}
                                                        {t("comparison.cleaningDesc")}
                                                    </span>
                                                </li>
                                                <li className="flex items-start gap-2">
                                                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">✓</span>
                                                    <span>
                                                        <strong>{t("comparison.imputationLabel")}</strong>{" "}
                                                        <em>{getImputationInfo(imputation).label}</em> -{" "}
                                                        {getImputationInfo(imputation).detail}
                                                    </span>
                                                </li>
                                                <li className="flex items-start gap-2">
                                                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">✓</span>
                                                    <span>
                                                        <strong>{t("comparison.encodingLabel")}</strong>{" "}
                                                        {t("comparison.encodingDesc")}
                                                    </span>
                                                </li>
                                                <li className="flex items-start gap-2">
                                                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">✓</span>
                                                    <span>
                                                        <strong>{t("comparison.scalingLabel")}</strong>{" "}
                                                        {t("comparison.scalingDesc")}
                                                    </span>
                                                </li>
                                            </ul>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )
                )}

                {/* SECTION EDA PLOTS */}
                {isLoadingEda ? (
                    <div className="flex gap-2.5 items-center justify-center py-14 rounded-2xl bg-white dark:bg-[#141518] border border-slate-200/80 dark:border-white/10">
                        <div className="w-5 h-5 border-2 border-[#4361EE] border-t-transparent rounded-full animate-spin"></div>
                        <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">
                            {t("loading.generatingCharts")}
                        </p>
                    </div>
                ) : (
                    Object.keys(charts).length > 0 && (
                        <div className="space-y-4">
                            <div className="flex items-center gap-3">
                                <div className={sectionIconClass}>
                                    <FiPieChart className="w-4 h-4" />
                                </div>
                                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                                    {t("charts.header")}
                                </h2>
                            </div>

                            <div className="grid grid-cols-1 gap-5">
                                {chartConfigurations.map((config, idx) => {
                                    const imgUrl = charts[config.key];
                                    if (!imgUrl) return null;

                                    return (
                                        <div key={config.key} className="w-full">
                                            {renderChartImage(imgUrl, config.title, config.description, idx)}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )
                )}
            </div>

            <ImageModal imageUrl={selectedImage} onClose={() => setSelectedImage(null)} />
        </>
    );
}
