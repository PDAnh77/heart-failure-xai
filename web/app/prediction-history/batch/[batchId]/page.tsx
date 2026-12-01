"use client";
import { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { FiDownload, FiUsers, FiAlertTriangle, FiCheckCircle } from "react-icons/fi";
import { api } from "@/lib/api";
import toast from "react-hot-toast";
import { BatchResult } from "@/types/batch";
import Image from "next/image";
import ImageModal from "@/components/modals/imageModal";
import PatientDetailModal, { PatientRow } from "@/components/modals/patientDetailModal";
import { useTranslations } from "next-intl";

export default function BatchHistoryDetailPage() {
    const params = useParams();
    const router = useRouter();
    const batchId = params.batchId as string;
    const t = useTranslations("predictionBatchHistoryDetail");

    const [resultData, setResultData] = useState<BatchResult | null>(null);
    const [originalFileType, setOriginalFileType] = useState<string>("csv");
    const [isDownloading, setIsDownloading] = useState(false);
    const [createdAt, setCreatedAt] = useState<string | null>(null);

    // States for Infinite Scroll
    const [patients, setPatients] = useState<PatientRow[]>([]);
    const [page, setPage] = useState(0);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(true);
    const limit = 12;

    // States for Modals & XAI
    const [modalImageUrl, setModalImageUrl] = useState<string | null>(null);
    const [selectedPatient, setSelectedPatient] = useState<PatientRow | null>(null);
    const [patientXAI, setPatientXAI] = useState<any>(null);
    const [loadingXAI, setLoadingXAI] = useState(false);
    const [isLoadingInitial, setIsLoadingInitial] = useState(true);

    const loadedPagesRef = useRef<Set<number>>(new Set());
    const observer = useRef<IntersectionObserver | null>(null);

    const lastElementRef = useCallback(
        (node: HTMLDivElement) => {
            if (loadingMore) return;
            if (observer.current) observer.current.disconnect();
            observer.current = new IntersectionObserver((entries) => {
                if (entries[0].isIntersecting && hasMore) {
                    setPage((prev) => prev + 1);
                }
            });
            if (node) observer.current.observe(node);
        },
        [loadingMore, hasMore]
    );

    // Fetch Batch History
    useEffect(() => {
        const fetchBatchHistory = async () => {
            if (!batchId) return;

            try {
                setIsLoadingInitial(true);
                const res = await api.get(`/predictions/batch/${batchId}`);
                const data = res.data;

                if (data.created_at) {
                    setCreatedAt(data.created_at);
                }

                const formattedData: BatchResult = {
                    file_id: data.result_dataset_id,
                    summary: data.summary,
                    batch_shap_bar: data.batch_xai.batch_shap_bar,
                    batch_shap_beeswarm: data.batch_xai.batch_shap_beeswarm,
                };

                setResultData(formattedData);
                setOriginalFileType("csv");

                setPatients([]);
                loadedPagesRef.current = new Set();

                fetchPatients(data.result_dataset_id, 0);
            } catch {
                toast.error(t("toast.notFound"));
            } finally {
                setIsLoadingInitial(false);
            }
        };

        fetchBatchHistory();
    }, [batchId, router]);

    useEffect(() => {
        if (page > 0 && resultData?.file_id) {
            fetchPatients(resultData.file_id, page);
        }
    }, [page, resultData?.file_id]);

    const fetchPatients = async (fileId: string, currentPage: number) => {
        if (loadedPagesRef.current.has(currentPage)) return;
        loadedPagesRef.current.add(currentPage);

        try {
            setLoadingMore(true);
            const offset = currentPage * limit;
            const res = await api.get(`/datasets/${fileId}/rows`, {
                params: { limit, offset },
            });

            const newData: PatientRow[] = res.data.data;

            setPatients((prev) => {
                const prevStrings = new Set(prev.map((item) => JSON.stringify(item)));
                const uniqueNewData = newData.filter(
                    (item) => !prevStrings.has(JSON.stringify(item))
                );

                const merged = [...prev, ...uniqueNewData];

                if (newData.length < limit || merged.length >= res.data.total_rows) {
                    setHasMore(false);
                }
                return merged;
            });
        } catch {
            loadedPagesRef.current.delete(currentPage);
            toast.error(t("toast.loadPatientsFailed"));
        } finally {
            setLoadingMore(false);
        }
    };

    const handleDownloadProcessed = async () => {
        const processedId = resultData?.file_id;
        if (!processedId) return;

        try {
            setIsDownloading(true);
            const response = await api.get(`/datasets/${processedId}/download`, {
                responseType: "blob",
                params: { file_type: originalFileType },
            });

            const fileExtension = originalFileType.includes("xls") ? "xlsx" : "csv";
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement("a");
            link.href = url;
            link.download = `result.${fileExtension}`;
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

    const handleViewPatientDetail = async (patient: PatientRow) => {
        setSelectedPatient(patient);
        setPatientXAI(null);

        try {
            setLoadingXAI(true);
            const res = await api.post(`/predictions/xai/on-demand`, patient);
            setPatientXAI(res.data);
        } catch {
            toast.error(t("toast.generateXAIFailed"));
        } finally {
            setLoadingXAI(false);
        }
    };

    if (isLoadingInitial) {
        return (
            <div className="relative min-h-[60vh] flex items-center justify-center">
                <div className="py-3 flex justify-center gap-2.5 items-center">
                    <div className="w-6 h-6 border-2 border-[#4361EE] border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-sm text-slate-500 dark:text-slate-400">{t("state.loading")}</p>
                </div>
            </div>
        );
    }

    if (!resultData) {
        return (
            <div className="relative min-h-[60vh] flex flex-col items-center justify-center text-slate-500 dark:text-slate-400">
                <p className="text-sm">{t("state.notFound")}</p>
            </div>
        );
    }

    const { summary, batch_shap_bar, batch_shap_beeswarm, file_id } = resultData;

    const resultKey = "prediction_result";
    const probabilityKey = "prediction_probability";
    const hiddenKeys = new Set([resultKey, probabilityKey]);

    const formatDateTime = (dateString: string | null) => {
        if (!dateString) return "";
        const date = new Date(dateString);
        const hours = date.getHours().toString().padStart(2, "0");
        const minutes = date.getMinutes().toString().padStart(2, "0");
        const day = date.getDate().toString().padStart(2, "0");
        const month = (date.getMonth() + 1).toString().padStart(2, "0");
        const year = date.getFullYear();
        return `${hours}:${minutes} - ${day}/${month}/${year}`;
    };

    return (
        <div className="w-full max-w-6xl mx-auto px-2 sm:px-4 py-2 pb-10 flex flex-col">
            {/* Header & Controls */}
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-5 gap-4">
                <div className="flex flex-wrap items-center gap-3">
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                        {t("header.title")}
                    </h1>
                    {createdAt && (
                        <span className="inline-flex items-center px-3.5 py-1 rounded-full text-sm font-semibold bg-white dark:bg-[#1C1D22] text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-white/10 shadow-2xs">
                            {formatDateTime(createdAt)}
                        </span>
                    )}
                </div>
                <button
                    onClick={handleDownloadProcessed}
                    disabled={isDownloading || !file_id}
                    className="inline-flex items-center justify-center shrink-0 gap-2 px-5 py-2.5 bg-[#4361EE] hover:bg-[#3651D4] text-white text-sm font-semibold rounded-xl shadow-sm shadow-[#4361EE]/25 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <FiDownload className="text-base" />
                    <span>{isDownloading ? t("header.downloading") : t("header.downloadData")}</span>
                </button>
            </div>

            {/* Summary KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                {/* Total Patients */}
                <div className="bg-white dark:bg-[#141518] p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs flex flex-col justify-between">
                    <div className="flex justify-between items-center">
                        <p className="text-xs font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
                            {t("summary.totalPatients")}
                        </p>
                        <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 flex items-center justify-center text-[#4361EE] dark:text-indigo-400">
                            <FiUsers className="w-4 h-4" />
                        </div>
                    </div>
                    <p className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white mt-3">
                        {summary.total}
                    </p>
                </div>

                {/* High Risk */}
                <div className="bg-white dark:bg-[#141518] p-5 rounded-2xl border border-rose-200/80 dark:border-rose-500/25 shadow-xs flex flex-col justify-between">
                    <div className="flex justify-between items-center">
                        <p className="text-xs font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
                            {t("summary.highRisk")}
                        </p>
                        <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-500/15 flex items-center justify-center text-rose-600 dark:text-rose-400">
                            <FiAlertTriangle className="w-4 h-4" />
                        </div>
                    </div>
                    <div className="mt-3 flex items-baseline gap-2.5">
                        <p className="text-3xl sm:text-4xl font-extrabold text-rose-600 dark:text-rose-400">
                            {summary.disease}
                        </p>
                        <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                            {(summary.disease_ratio * 100).toFixed(1)}%
                        </span>
                    </div>
                </div>

                {/* Low Risk */}
                <div className="bg-white dark:bg-[#141518] p-5 rounded-2xl border border-emerald-200/80 dark:border-emerald-500/25 shadow-xs flex flex-col justify-between">
                    <div className="flex justify-between items-center">
                        <p className="text-xs font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
                            {t("summary.lowRisk")}
                        </p>
                        <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                            <FiCheckCircle className="w-4 h-4" />
                        </div>
                    </div>
                    <div className="mt-3 flex items-baseline gap-2.5">
                        <p className="text-3xl sm:text-4xl font-extrabold text-emerald-600 dark:text-emerald-400">
                            {summary.normal}
                        </p>
                        <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                            {(summary.normal_ratio * 100).toFixed(1)}%
                        </span>
                    </div>
                </div>
            </div>

            {/* Global XAI Charts */}
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-3.5">
                {t("xai.title")}
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-8">
                {/* SHAP Bar Chart */}
                <div className="bg-white dark:bg-[#141518] p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs flex flex-col">
                    <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white mb-3.5">
                        {t("xai.shapBarTitle")}
                    </h3>
                    <div
                        className="relative w-full aspect-video bg-slate-50 dark:bg-[#1C1D22] border border-slate-100 dark:border-white/5 rounded-xl overflow-hidden cursor-pointer group"
                        onClick={() => setModalImageUrl(batch_shap_bar)}
                    >
                        <Image
                            src={batch_shap_bar}
                            alt="SHAP Bar Chart"
                            priority
                            fill
                            sizes="(max-width: 1024px) 100vw, 50vw"
                            className="object-contain p-2 transition-transform duration-200 group-hover:scale-[1.01]"
                        />
                        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-slate-900/10 transition-opacity">
                            <span className="bg-slate-900/75 text-white text-xs font-medium px-3 py-1.5 rounded-lg shadow-sm">
                                {t("xai.clickToExpand")}
                            </span>
                        </div>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-3.5 leading-relaxed">
                        {t("xai.shapBarDesc")}
                    </p>
                </div>

                {/* SHAP Beeswarm Chart */}
                <div className="bg-white dark:bg-[#141518] p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs flex flex-col">
                    <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white mb-3.5">
                        {t("xai.shapBeeswarmTitle")}
                    </h3>
                    <div
                        className="relative w-full aspect-video bg-slate-50 dark:bg-[#1C1D22] border border-slate-100 dark:border-white/5 rounded-xl overflow-hidden cursor-pointer group"
                        onClick={() => setModalImageUrl(batch_shap_beeswarm)}
                    >
                        <Image
                            src={batch_shap_beeswarm}
                            alt="SHAP Beeswarm Chart"
                            priority
                            fill
                            sizes="(max-width: 1024px) 100vw, 50vw"
                            className="object-contain p-2 transition-transform duration-200 group-hover:scale-[1.01]"
                        />
                        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-slate-900/10 transition-opacity">
                            <span className="bg-slate-900/75 text-white text-xs font-medium px-3 py-1.5 rounded-lg shadow-sm">
                                {t("xai.clickToExpand")}
                            </span>
                        </div>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-3.5 leading-relaxed">
                        {t("xai.shapBeeswarmDesc1")}
                        <span className="font-semibold text-rose-600 dark:text-rose-400">
                            {t("xai.shapBeeswarmRed")}
                        </span>
                        {t("xai.shapBeeswarmMiddle")}
                        <span className="font-semibold text-[#4361EE] dark:text-indigo-400">
                            {t("xai.shapBeeswarmBlue")}
                        </span>
                        {t("xai.shapBeeswarmEnd")}
                    </p>
                </div>
            </div>

            {/* Patient List */}
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-3.5">
                {t("patientList.title")}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {patients.map((patient, index) => {
                    const resultValue = patient[resultKey] ?? patient.prediction_result;
                    const isHighRisk = Number(resultValue) === 1;
                    const displayAge = patient.Age || patient.age || patient.age_years || t("patientList.na");
                    const displaySex = patient.Sex || patient.sex || patient.gender || t("patientList.na");
                    const prob = patient[probabilityKey] ?? patient.prediction_probability ?? 0;

                    return (
                        <div
                            key={index}
                            ref={index === patients.length - 1 ? lastElementRef : null}
                            onClick={() => handleViewPatientDetail(patient)}
                            className="bg-white dark:bg-[#141518] p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs cursor-pointer transition-all duration-150 hover:border-[#4361EE]/40 hover:shadow-sm"
                        >
                            <div className="flex justify-between items-center mb-3">
                                <span className="font-bold text-sm text-slate-900 dark:text-white">
                                    {t("patientList.patientNum")} #{index + 1}
                                </span>
                                <span
                                    className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full uppercase tracking-wider ${
                                        isHighRisk
                                            ? "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                                            : "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                                    }`}
                                >
                                    {isHighRisk ? t("patientList.highRisk") : t("patientList.normal")}
                                </span>
                            </div>
                            <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 space-y-1.5">
                                <p className="flex justify-between">
                                    <span>{t("patientList.age")}</span>
                                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                                        {displayAge}
                                    </span>
                                </p>
                                <p className="flex justify-between">
                                    <span>{t("patientList.sex")}</span>
                                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                                        {displaySex}
                                    </span>
                                </p>
                                <div className="mt-2 pt-2 border-t border-slate-100 dark:border-white/10 flex justify-between items-center">
                                    <span>{t("patientList.confidence")}</span>
                                    <span className="font-bold text-slate-900 dark:text-white">
                                        {(prob * 100).toFixed(1)}%
                                    </span>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {loadingMore && (
                <div className="flex justify-center items-center gap-2 py-6 text-sm text-slate-500 dark:text-slate-400">
                    <div className="w-5 h-5 border-2 border-[#4361EE] border-t-transparent rounded-full animate-spin"></div>
                    <span>{t("state.loadingMore")}</span>
                </div>
            )}

            <PatientDetailModal
                patient={selectedPatient}
                onClose={() => setSelectedPatient(null)}
                resultKey={resultKey}
                probabilityKey={probabilityKey}
                hiddenKeys={hiddenKeys}
                loadingXAI={loadingXAI}
                patientXAI={patientXAI}
                onImageClick={(url: string) => setModalImageUrl(url)}
            />

            <ImageModal
                imageUrl={modalImageUrl}
                onClose={() => setModalImageUrl(null)}
            />
        </div>
    );
}
