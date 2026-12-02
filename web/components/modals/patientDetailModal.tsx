import { FiActivity, FiX } from "react-icons/fi";
import Image from "next/image";
import { useTranslations } from "next-intl";

export interface PatientRow {
    prediction_result?: number;
    prediction_probability?: number;
    [key: string]: any;
}

interface PatientDetailModalProps {
    patient: PatientRow | null;
    onClose: () => void;
    resultKey: string;
    probabilityKey: string;
    hiddenKeys: Set<string>;
    loadingXAI: boolean;
    patientXAI: any;
    onImageClick: (url: string) => void;
}

export default function PatientDetailModal({
    patient,
    onClose,
    resultKey,
    probabilityKey,
    hiddenKeys,
    loadingXAI,
    patientXAI,
    onImageClick,
}: PatientDetailModalProps) {
    const t = useTranslations("predictionBatchHistoryDetail");

    if (!patient) return null;

    const selectedResultValue = patient[resultKey] ?? patient.prediction_result;
    const selectedProbabilityValue = patient[probabilityKey] ?? patient.prediction_probability;
    const isSelectedHighRisk = Number(selectedResultValue) === 1;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-white dark:bg-[#141518] border border-slate-200/80 dark:border-white/10 rounded-2xl w-full max-w-5xl max-h-[90vh] flex flex-col shadow-2xl relative overflow-hidden">
                {/* Header Modal */}
                <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex justify-between items-center">
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 flex items-center justify-center text-[#4361EE] dark:text-indigo-400">
                            <FiActivity className="w-4 h-4" />
                        </div>
                        <span>{t("modal.title")}</span>
                    </h2>
                    <button
                        onClick={onClose}
                        className="p-2 text-slate-400 cursor-pointer hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10 rounded-xl transition-colors"
                    >
                        <FiX className="w-5 h-5" />
                    </button>
                </div>

                {/* Body Modal */}
                <div className="p-6 overflow-y-auto space-y-5 bg-slate-50/50 dark:bg-[#0B0C0E]/40">
                    {/* Kết quả tóm tắt */}
                    <div
                        className={`p-5 rounded-2xl flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 border bg-white dark:bg-[#141518] shadow-xs ${
                            isSelectedHighRisk
                                ? "border-rose-200/90 dark:border-rose-500/30"
                                : "border-emerald-200/90 dark:border-emerald-500/30"
                        }`}
                    >
                        <div>
                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                                {t("modal.aiPrediction")}
                            </p>
                            <p
                                className={`text-2xl font-extrabold ${
                                    isSelectedHighRisk
                                        ? "text-rose-600 dark:text-rose-400"
                                        : "text-emerald-600 dark:text-emerald-400"
                                }`}
                            >
                                {isSelectedHighRisk ? t("modal.highRisk") : t("modal.lowRisk")}
                            </p>
                        </div>
                        <div className="sm:text-right bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/10 px-4 py-2.5 rounded-xl">
                            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-0.5">
                                {t("modal.confidenceScore")}
                            </p>
                            <p className="text-2xl font-black text-slate-900 dark:text-white">
                                {((selectedProbabilityValue || 0) * 100).toFixed(1)}%
                            </p>
                        </div>
                    </div>

                    {/* Thông tin bệnh nhân */}
                    <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#141518] shadow-xs">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
                            {t("modal.patientInfo")}
                        </h3>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                            {Object.entries(patient)
                                .filter(([key]) => !hiddenKeys.has(key))
                                .map(([key, value]) => (
                                    <div
                                        key={key}
                                        className="bg-slate-50/80 dark:bg-white/5 border border-slate-100 dark:border-white/5 rounded-xl px-3 py-2"
                                    >
                                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase wrap-break-word">
                                            {key.replace(/_/g, " ")}
                                        </p>
                                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                                            {value !== null && value !== undefined && value !== ""
                                                ? String(value)
                                                : t("patientList.na")}
                                        </p>
                                    </div>
                                ))}
                        </div>
                    </div>

                    {/* XAI */}
                    {loadingXAI ? (
                        <div className="flex flex-col items-center justify-center py-14 bg-white dark:bg-[#141518] rounded-2xl border border-dashed border-slate-200 dark:border-white/15">
                            <div className="w-10 h-10 border-3 border-[#4361EE] border-t-transparent rounded-full animate-spin mb-3"></div>
                            <p className="text-sm text-slate-700 dark:text-slate-300 font-semibold">
                                {t("state.generatingXai")}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                {t("state.generatingXaiDesc")}
                            </p>
                        </div>
                    ) : patientXAI ? (
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                            {/* 1. SHAP Waterfall */}
                            {patientXAI.shap_waterfall && (
                                <div className="border border-slate-200/80 dark:border-white/10 rounded-2xl p-4 bg-white dark:bg-[#141518] shadow-xs">
                                    <p className="text-sm font-bold text-slate-900 dark:text-white mb-2.5 text-center">
                                        {t("modal.charts.shapWaterfallTitle")}
                                    </p>
                                    <div
                                        className="relative w-full aspect-square bg-slate-50 dark:bg-[#1C1D22] border border-slate-100 dark:border-white/5 rounded-xl overflow-hidden cursor-pointer group"
                                        onClick={() => onImageClick(patientXAI.shap_waterfall)}
                                    >
                                        <Image
                                            src={patientXAI.shap_waterfall}
                                            loading="lazy"
                                            alt="SHAP Waterfall"
                                            fill
                                            sizes="(max-width: 1024px) 100vw, 33vw"
                                            className="object-contain p-2"
                                        />
                                        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-slate-900/10 transition-opacity">
                                            <span className="bg-slate-900/75 text-white text-xs px-2.5 py-1 rounded-lg">
                                                {t("xai.clickToExpand")}
                                            </span>
                                        </div>
                                    </div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-2.5 leading-relaxed">
                                        {t("modal.charts.shapWaterfallDesc")}
                                    </p>
                                </div>
                            )}

                            {/* 2. SHAP Bar */}
                            {patientXAI.shap_bar && (
                                <div className="border border-slate-200/80 dark:border-white/10 rounded-2xl p-4 bg-white dark:bg-[#141518] shadow-xs">
                                    <p className="text-sm font-bold text-slate-900 dark:text-white mb-2.5 text-center">
                                        {t("modal.charts.shapBarTitle")}
                                    </p>
                                    <div
                                        className="relative w-full aspect-square bg-slate-50 dark:bg-[#1C1D22] border border-slate-100 dark:border-white/5 rounded-xl overflow-hidden cursor-pointer group"
                                        onClick={() => onImageClick(patientXAI.shap_bar)}
                                    >
                                        <Image
                                            src={patientXAI.shap_bar}
                                            loading="lazy"
                                            alt="SHAP Bar"
                                            fill
                                            sizes="(max-width: 1024px) 100vw, 33vw"
                                            className="object-contain p-2"
                                        />
                                        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-slate-900/10 transition-opacity">
                                            <span className="bg-slate-900/75 text-white text-xs px-2.5 py-1 rounded-lg">
                                                {t("xai.clickToExpand")}
                                            </span>
                                        </div>
                                    </div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-2.5 leading-relaxed">
                                        {t("modal.charts.shapBarDesc")}
                                    </p>
                                </div>
                            )}

                            {/* 3. LIME Analysis */}
                            {patientXAI.lime && (
                                <div className="border border-slate-200/80 dark:border-white/10 rounded-2xl p-4 bg-white dark:bg-[#141518] shadow-xs">
                                    <p className="text-sm font-bold text-slate-900 dark:text-white mb-2.5 text-center">
                                        {t("modal.charts.limeTitle")}
                                    </p>
                                    <div
                                        className="relative w-full aspect-square bg-slate-50 dark:bg-[#1C1D22] border border-slate-100 dark:border-white/5 rounded-xl overflow-hidden cursor-pointer group"
                                        onClick={() => onImageClick(patientXAI.lime)}
                                    >
                                        <Image
                                            src={patientXAI.lime}
                                            loading="lazy"
                                            alt="LIME"
                                            fill
                                            sizes="(max-width: 1024px) 100vw, 33vw"
                                            className="object-contain p-2"
                                        />
                                        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-slate-900/10 transition-opacity">
                                            <span className="bg-slate-900/75 text-white text-xs px-2.5 py-1 rounded-lg">
                                                {t("xai.clickToExpand")}
                                            </span>
                                        </div>
                                    </div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-2.5 leading-relaxed">
                                        {t("modal.charts.limeDesc")}
                                    </p>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="text-center py-12 text-sm text-slate-500 dark:text-slate-400">
                            {t("state.xaiError")}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
