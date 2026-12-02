"use client";
import { useRouter } from "next/navigation";
import { useState, useRef, DragEvent, ChangeEvent, ReactNode } from "react";
import { useAuth } from "@/context/authcontext";
import { api } from "@/lib/api";
import toast from "react-hot-toast";
import { FaUpload } from "react-icons/fa6";
import { FiFileText, FiInfo } from "react-icons/fi";
import { IoMdClose } from "react-icons/io";
import { useTranslations } from "next-intl";

interface PredictBatchTabProps {
    tabSwitcher?: ReactNode;
}

export default function PredictBatchTab({ tabSwitcher }: PredictBatchTabProps) {
    const router = useRouter();
    const t = useTranslations("predictBatch");
    const tCommon = useTranslations("common");

    // File states
    const [file, setFile] = useState<File | null>(null);
    const [isDragging, setIsDragging] = useState(false);

    // Upload & Predict states
    const [isUploading, setIsUploading] = useState(false);
    const [isPredicting, setIsPredicting] = useState(false);
    const [datasetId, setDatasetId] = useState<string | null>(null);

    const { user, loading: authLoading, logout, pushNewHistoryItem } = useAuth();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0];
        validateAndSetFile(selectedFile);
    };

    const handleDrop = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragging(false);
        const droppedFile = e.dataTransfer.files[0];
        validateAndSetFile(droppedFile);
    };

    const validateAndSetFile = (selectedFile: File | undefined) => {
        if (selectedFile) {
            if (!selectedFile.name.toLowerCase().match(/\.(csv|xlsx|xls)$/)) {
                toast.error(t("toast.invalidFile"));
                return;
            }

            const MAX_SIZE_MB = 10;
            const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024;

            if (selectedFile.size > MAX_SIZE_BYTES) {
                toast.error(t("toast.fileTooLarge"));
                return;
            }

            setFile(selectedFile);
            setDatasetId(null);
            handleUpload(selectedFile);
        }
    };

    const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = () => {
        setIsDragging(false);
    };

    const removeFile = () => {
        setFile(null);
        setDatasetId(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    // Upload file để lấy dataset_id
    const handleUpload = async (fileToUpload?: File) => {
        const targetFile = fileToUpload || file;
        if (authLoading || !targetFile) return;

        if (!user) {
            toast.error(tCommon("signInRequired"));
            router.push("/login");
            return;
        }

        setIsUploading(true);
        const formData = new FormData();
        formData.append("file", targetFile);

        try {
            const response = await api.post("/datasets/upload", formData, {
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            });

            const { dataset_id, original_file_type } = response.data;
            sessionStorage.setItem("uploadFileType", original_file_type);
            setDatasetId(dataset_id);
        } catch (error: any) {
            if (error.response?.status === 401) {
                toast.error("Session expired. Please sign in again.");
                logout();
                router.push("/login");
                return;
            }
            toast.error(t("toast.uploadError"));
        } finally {
            setIsUploading(false);
        }
    };

    // Chạy dự đoán hàng loạt
    const handlePredict = async () => {
        toast.dismiss();

        if (!file || !datasetId) return;

        setIsPredicting(true);

        try {
            const res = await api.post(`/predictions/upload/${datasetId}`);

            const historyId = res.data.batch_prediction_id;

            pushNewHistoryItem({
                id: historyId,
                type: "batch",
                created_at: res.data.created_at || new Date().toISOString(),
            });

            router.push(`/prediction-history/batch/${historyId}`);
        } catch (error: any) {
            if (error.response) {
                const status = error.response.status;
                const detail = error.response.data?.detail;

                if (status === 401) {
                    toast.error("Session expired. Please sign in again.");
                    logout();
                    router.push("/login");
                    return;
                }

                if (status === 400 && detail?.missing_columns) {
                    const missing = detail.missing_columns.join(", ");
                    toast.error(`${t("toast.missingColumns")} ${missing}.`);
                    return;
                }

                if (status === 422) {
                    toast.error(t("toast.invalidData"));
                    return;
                }
            }

            toast.error(t("toast.predictError"));
        } finally {
            setIsPredicting(false);
        }
    };

    return (
        <div className="w-full max-w-6xl mx-auto px-2 sm:px-4 py-2 h-full flex flex-col">
            {/* Top Header: Title + Segmented Tab Switcher */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-5">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                        {t("title")}
                    </h1>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {t("subtitle")}
                    </p>
                </div>

                {tabSwitcher && (
                    <div className="flex items-center shrink-0">{tabSwitcher}</div>
                )}
            </div>

            <div className="flex flex-col justify-start items-center flex-1 mb-10 w-full">
                <div className="w-full max-w-3xl space-y-4">
                    {/* Dropzone Card */}
                    <div className="bg-white dark:bg-[#141518] rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs p-6">
                        <div
                            onDragOver={handleDragOver}
                            onDragLeave={handleDragLeave}
                            onDrop={handleDrop}
                            className={`relative border-2 border-dashed rounded-xl p-10 transition-all duration-200 flex flex-col items-center justify-center ${
                                isDragging
                                    ? "border-[#4361EE] bg-[#4361EE]/5 dark:bg-indigo-900/20"
                                    : "border-slate-300 bg-slate-50/70 dark:border-white/15 dark:bg-white/5 hover:border-slate-400 dark:hover:border-white/25"
                            }`}
                        >
                            {!file ? (
                                <>
                                    <div className="bg-indigo-50 dark:bg-indigo-500/15 p-4 rounded-2xl mb-4">
                                        <FaUpload className="w-7 h-7 text-[#4361EE] dark:text-indigo-400" />
                                    </div>
                                    <p className="text-base font-semibold text-slate-800 dark:text-slate-200 text-center">
                                        {t("dropzone.dragDrop")}
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4 text-center">
                                        {t("dropzone.formatLimit")}
                                    </p>
                                    <input
                                        type="file"
                                        accept=".csv,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                                        onChange={handleFileChange}
                                        disabled={isUploading || isPredicting}
                                        ref={fileInputRef}
                                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                                    />
                                    <span className="px-4 py-2 bg-white dark:bg-[#1C1D22] border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 rounded-xl text-sm font-semibold shadow-xs pointer-events-none">
                                        {t("dropzone.chooseFile")}
                                    </span>
                                </>
                            ) : (
                                <div className="w-full flex items-center justify-between bg-white dark:bg-[#1C1D22] p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/50 shadow-xs">
                                    <div className="flex items-center space-x-4">
                                        <div className="p-2.5 bg-emerald-50 dark:bg-emerald-900/30 rounded-xl">
                                            <FiFileText className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                                        </div>
                                        <div className="overflow-hidden">
                                            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[200px] sm:max-w-[400px]">
                                                {file.name}
                                            </p>
                                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                                {(file.size / 1024 / 1024).toFixed(2)} MB
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center space-x-2">
                                        {isUploading && (
                                            <div className="w-5 h-5 border-2 border-[#4361EE] border-t-transparent rounded-full animate-spin mr-2"></div>
                                        )}
                                        <button
                                            type="button"
                                            onClick={removeFile}
                                            disabled={isUploading || isPredicting}
                                            className="p-2 hover:bg-slate-100 dark:hover:bg-white/10 rounded-full transition-colors cursor-pointer disabled:opacity-50"
                                        >
                                            <IoMdClose className="w-5 h-5 text-rose-500" />
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Retry Upload Button if failed */}
                    {file && !datasetId && !isUploading && (
                        <button
                            onClick={() => handleUpload(file)}
                            className="w-full py-3 flex justify-center items-center gap-2 bg-[#4361EE] hover:bg-[#3651D4] cursor-pointer text-white font-semibold rounded-xl transition-colors shadow-sm"
                        >
                            {t("uploadBtn.upload")}
                        </button>
                    )}

                    {/* Dataset Requirements Info */}
                    {!file && (
                        <div className="bg-white dark:bg-[#141518] border border-slate-200/80 dark:border-white/10 rounded-2xl p-6 shadow-xs">
                            <div className="flex items-center gap-2.5 mb-2.5">
                                <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 flex items-center justify-center text-[#4361EE] dark:text-indigo-400">
                                    <FiInfo className="w-4 h-4" />
                                </div>
                                <h3 className="font-bold text-slate-900 dark:text-white text-base">
                                    {t("requirements.title")}
                                </h3>
                            </div>
                            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
                                {t("requirements.description")}
                            </p>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-sm text-slate-700 dark:text-slate-300">
                                <ul className="space-y-1.5 list-disc list-inside">
                                    <li>{t("requirements.fields.age")}</li>
                                    <li>{t("requirements.fields.sex")}</li>
                                    <li>{t("requirements.fields.chestPainType")}</li>
                                    <li>{t("requirements.fields.restingBp")}</li>
                                    <li>{t("requirements.fields.cholesterol")}</li>
                                    <li>{t("requirements.fields.fastingBs")}</li>
                                </ul>
                                <ul className="space-y-1.5 list-disc list-inside">
                                    <li>{t("requirements.fields.restingEcg")}</li>
                                    <li>{t("requirements.fields.maxHr")}</li>
                                    <li>{t("requirements.fields.exerciseAngina")}</li>
                                    <li>{t("requirements.fields.oldpeak")}</li>
                                    <li>{t("requirements.fields.stSlope")}</li>
                                </ul>
                            </div>
                        </div>
                    )}

                    {/* Prediction Action & Notice */}
                    {datasetId && (
                        <div className="w-full space-y-4 animate-in fade-in duration-300">
                            <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-2xl p-5 shadow-xs">
                                <div className="flex items-center gap-2 mb-1.5">
                                    <FiInfo className="text-amber-600 dark:text-amber-400 w-5 h-5 shrink-0" />
                                    <p className="font-semibold text-amber-900 dark:text-amber-300 text-sm">
                                        {t("configuration.systemNotice")}
                                    </p>
                                </div>
                                <p className="text-sm text-amber-800 dark:text-amber-200">
                                    {t("configuration.noticeDescription")}
                                </p>
                            </div>

                            <button
                                onClick={handlePredict}
                                disabled={isPredicting || isUploading}
                                className="w-full py-3 flex justify-center items-center gap-2 bg-[#4361EE] hover:bg-[#3651D4] disabled:bg-indigo-400 dark:disabled:bg-indigo-800 cursor-pointer text-white font-semibold rounded-xl transition-colors shadow-sm shadow-[#4361EE]/25 disabled:cursor-not-allowed text-sm"
                            >
                                {isPredicting ? (
                                    <>
                                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                        {t("predictBtn.processing")}
                                    </>
                                ) : (
                                    t("predictBtn.run")
                                )}
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
