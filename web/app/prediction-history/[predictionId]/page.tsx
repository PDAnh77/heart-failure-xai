"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import Image from "next/image";
import { FaUser, FaNotesMedical } from "react-icons/fa6";
import { FaHeartbeat } from "react-icons/fa";
import { PredictionHistoryDetail } from "@/types/prediction";
import { useAuth } from "@/context/authcontext";
import toast from "react-hot-toast";
import ImageModal from "@/components/modals/imageModal";
import { useLocale, useTranslations } from "next-intl";

export default function PredictionDetailPage() {
    const t = useTranslations("predictionHistoryDetail");
    const locale = useLocale();
    const params = useParams();
    const predictionId = params.predictionId;

    const [result, setResult] = useState<PredictionHistoryDetail | null>(null);
    const [loadingPrediction, setLoadingPrediction] = useState(true);
    const { loading, user } = useAuth();

    const [modalImageUrl, setModalImageUrl] = useState<string | null>(null);

    const GLOSSARY_DATA = [
        { term: t("patientFields.age"), definition: t("glossary.age") },
        { term: t("patientFields.sex"), definition: t("glossary.sex") },
        { term: t("patientFields.chestPain"), definition: t("glossary.chestPainType") },
        { term: t("patientFields.restingBp"), definition: t("glossary.restingBp") },
        { term: t("patientFields.cholesterol"), definition: t("glossary.cholesterol") },
        { term: t("patientFields.fastingBs"), definition: t("glossary.fastingBs") },
        { term: t("patientFields.restingEcg"), definition: t("glossary.restingEcg") },
        { term: t("patientFields.maxHr"), definition: t("glossary.maxHr") },
        { term: t("patientFields.exerciseAngina"), definition: t("glossary.exerciseAngina") },
        { term: t("patientFields.oldpeak"), definition: t("glossary.oldpeak") },
        { term: t("patientFields.stSlope"), definition: t("glossary.stSlope") },
    ];

    useEffect(() => {
        if (!loading && user) {
            const fetchDetail = async () => {
                try {
                    const res = await api.get(`/predictions/${predictionId}`);
                    setResult(res.data);
                } catch {
                    toast.error(t("toast.notFound"));
                } finally {
                    setLoadingPrediction(false);
                }
            };
            if (predictionId) {
                fetchDetail();
            }
        }
    }, [predictionId, loading, user, t]);

    const formatDateTime = (dateString: string) => {
        const date = new Date(dateString);

        const localeTag = locale === "vi" ? "vi-VN" : "en-US";
        const parts = new Intl.DateTimeFormat(localeTag, {
            hour: "2-digit",
            minute: "2-digit",
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
        }).formatToParts(date);

        const hour = parts.find((p) => p.type === "hour")?.value;
        const minute = parts.find((p) => p.type === "minute")?.value;
        const day = parts.find((p) => p.type === "day")?.value;
        const month = parts.find((p) => p.type === "month")?.value;
        const year = parts.find((p) => p.type === "year")?.value;

        return `${hour}:${minute} - ${day}/${month}/${year}`;
    };

    const renderChartCard = (
        imageUrl: string,
        title: string,
        description: React.ReactNode
    ) => {
        if (!imageUrl) return null;
        return (
            <div className="bg-white dark:bg-[#141518] p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs">
                <h4 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white mb-3.5">
                    {title}
                </h4>
                <div
                    className="relative w-full overflow-hidden rounded-xl bg-slate-50 dark:bg-[#1C1D22] border border-slate-100 dark:border-white/5 min-h-[200px] flex items-center justify-center cursor-pointer group"
                    onClick={() => setModalImageUrl(imageUrl)}
                >
                    <Image
                        src={imageUrl}
                        alt={title}
                        width={0}
                        height={0}
                        sizes="100vw"
                        className="w-full h-auto object-contain p-2 transition-transform duration-200 group-hover:scale-[1.01]"
                        priority
                    />
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-slate-900/10 transition-opacity z-10">
                        <span className="bg-slate-900/75 text-white text-xs font-medium px-3 py-1.5 rounded-lg shadow-sm">
                            {t("clickToExpand")}
                        </span>
                    </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-3.5 leading-relaxed">
                    {description}
                </p>
            </div>
        );
    };

    if (loadingPrediction)
        return (
            <div className="relative min-h-[60vh] flex items-center justify-center">
                <div className="py-3 flex justify-center gap-2.5 items-center">
                    <div className="w-6 h-6 border-2 border-[#4361EE] border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-sm text-slate-500 dark:text-slate-400">{t("loading")}</p>
                </div>
            </div>
        );

    if (!result) {
        return (
            <div className="relative min-h-[60vh] flex flex-col items-center justify-center text-slate-500 dark:text-slate-400">
                <p className="text-sm">{t("patientNotFound")}</p>
            </div>
        );
    }

    const isHighRisk = result.predicted_label === 1;
    const confidencePercent = Math.min(100, Math.max(0, result.predicted_probability * 100));

    return (
        <div className="w-full max-w-6xl mx-auto px-2 sm:px-4 py-2 pb-10">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div className="flex flex-wrap items-center gap-3">
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                        {t("title")}
                    </h1>
                    <span className="inline-flex items-center px-3.5 py-1 rounded-full text-sm font-semibold bg-white dark:bg-[#1C1D22] text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-white/10 shadow-2xs">
                        {formatDateTime(result.created_at.toString())}
                    </span>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* LEFT COLUMN: Patient Info + Medical Glossary */}
                <div className="lg:col-span-4 space-y-5">
                    {/* 1. Patient Data Card */}
                    <section className="bg-white dark:bg-[#141518] p-5 rounded-2xl shadow-xs border border-slate-200/80 dark:border-white/10">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 flex items-center justify-center text-[#4361EE] dark:text-indigo-400 shrink-0">
                                <FaUser className="text-sm" />
                            </div>
                            <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                {t("patientInfo")}
                            </h3>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5 text-sm">
                            <InfoItem label={t("patientFields.age")} value={result.input_data.age} />
                            <InfoItem label={t("patientFields.sex")} value={result.input_data.sex} />
                            <InfoItem label={t("patientFields.chestPain")} value={result.input_data.chest_pain_type} />
                            <InfoItem label={t("patientFields.restingBp")} value={`${result.input_data.resting_bp} mmHg`} />
                            <InfoItem label={t("patientFields.cholesterol")} value={`${result.input_data.cholesterol} mg/dl`} />
                            <InfoItem
                                label={t("patientFields.fastingBs")}
                                value={result.input_data.fasting_bs ? "> 120 mg/dl" : "<= 120 mg/dl"}
                            />
                            <InfoItem label={t("patientFields.restingEcg")} value={result.input_data.resting_ecg} />
                            <InfoItem label={t("patientFields.maxHr")} value={`${result.input_data.max_hr} bpm`} />
                            <InfoItem label={t("patientFields.exerciseAngina")} value={result.input_data.exercise_angina} />
                            <InfoItem label={t("patientFields.oldpeak")} value={result.input_data.oldpeak} />
                            <InfoItem label={t("patientFields.stSlope")} value={result.input_data.st_slope} />
                        </div>
                    </section>

                    {/* 2. Medical Glossary Card */}
                    <section className="bg-white dark:bg-[#141518] p-5 rounded-2xl shadow-xs border border-slate-200/80 dark:border-white/10">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 flex items-center justify-center text-[#4361EE] dark:text-indigo-400 shrink-0">
                                <FaNotesMedical className="text-sm" />
                            </div>
                            <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                {t("medicalTerms")}
                            </h3>
                        </div>
                        <div className="space-y-3 pr-1">
                            {GLOSSARY_DATA.map((item, index) => (
                                <div
                                    key={index}
                                    className="text-sm border-b border-slate-100 dark:border-white/5 pb-2.5 last:border-0 last:pb-0"
                                >
                                    <p className="font-semibold text-[#4361EE] dark:text-indigo-400 text-xs uppercase tracking-wide mb-0.5">
                                        {item.term}
                                    </p>
                                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                                        {item.definition}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </section>
                </div>

                {/* RIGHT COLUMN: Diagnosis Summary + XAI Charts */}
                <div className="lg:col-span-8 space-y-5">
                    {/* 1. Diagnosis Summary Card */}
                    <section
                        className={`p-5 md:p-6 rounded-2xl border shadow-xs bg-white dark:bg-[#141518] ${
                            isHighRisk
                                ? "border-rose-200/90 dark:border-rose-500/30"
                                : "border-emerald-200/90 dark:border-emerald-500/30"
                        }`}
                    >
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
                            <div>
                                <div className="flex items-center gap-2.5 mb-2">
                                    <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 flex items-center justify-center text-[#4361EE] dark:text-indigo-400 shrink-0">
                                        <FaHeartbeat className="text-base" />
                                    </div>
                                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        {t("diagnosisPrediction")}
                                    </span>
                                </div>
                                <p
                                    className={`text-3xl sm:text-4xl font-extrabold tracking-tight ${
                                        isHighRisk
                                            ? "text-rose-600 dark:text-rose-400"
                                            : "text-emerald-600 dark:text-emerald-400"
                                    }`}
                                >
                                    {isHighRisk ? t("heartFailureRisk") : t("normal")}
                                </p>
                                <p className="text-sm mt-1.5 text-slate-500 dark:text-slate-400">
                                    {t("clinicalIndicators")}
                                </p>
                            </div>

                            <div className="sm:min-w-[170px] bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 p-4 rounded-xl">
                                <span className="block text-[11px] uppercase font-bold tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                                    {t("confidence")}
                                </span>
                                <span className="text-3xl font-black text-slate-900 dark:text-white">
                                    {confidencePercent.toFixed(1)}%
                                </span>
                                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/10 mt-2.5 overflow-hidden">
                                    <div
                                        className={`h-full rounded-full transition-all duration-300 ${
                                            isHighRisk ? "bg-rose-500" : "bg-emerald-500"
                                        }`}
                                        style={{ width: `${confidencePercent}%` }}
                                    />
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* 2. XAI Analysis Section */}
                    <section className="space-y-4">
                        <div className="flex items-center gap-2.5 pt-1">
                            <span className="bg-indigo-50 text-[#4361EE] text-xs font-bold px-2.5 py-1 rounded-lg border border-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/20">
                                {t("xaiModel")}
                            </span>
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                                {t("aiLogicExplanation")}
                            </h3>
                        </div>

                        <div className="grid grid-cols-1 gap-4">
                            {renderChartCard(
                                result.prediction_xai.shap_waterfall,
                                t("charts.shapWaterfallTitle"),
                                <>
                                    {t("charts.shapWaterfallDescription")}
                                    <span className="font-semibold text-rose-600 dark:text-rose-400">
                                        {" "}
                                        {t("charts.shapWaterfallRed")}
                                    </span>{" "}
                                    {t("charts.shapWaterfallMiddle")}
                                    <span className="font-semibold text-[#4361EE] dark:text-indigo-400">
                                        {" "}
                                        {t("charts.shapWaterfallBlue")}
                                    </span>{" "}
                                    {t("charts.shapWaterfallEnd")}
                                </>
                            )}

                            {renderChartCard(
                                result.prediction_xai.shap_bar,
                                t("charts.shapBarTitle"),
                                t("charts.shapBarDescription")
                            )}

                            {renderChartCard(
                                result.prediction_xai.lime,
                                t("charts.limeTitle"),
                                t("charts.limeDescription")
                            )}
                        </div>
                    </section>
                </div>
            </div>

            <ImageModal
                imageUrl={modalImageUrl}
                onClose={() => setModalImageUrl(null)}
            />
        </div>
    );
}

const InfoItem = ({ label, value }: { label: string; value: string | number }) => (
    <div className="flex flex-col bg-slate-50/80 dark:bg-white/5 border border-slate-100 dark:border-white/5 rounded-xl px-3 py-2">
        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
            {label}
        </span>
        <span
            className="text-sm text-slate-900 dark:text-white font-semibold truncate mt-0.5"
            title={String(value)}
        >
            {value}
        </span>
    </div>
);
