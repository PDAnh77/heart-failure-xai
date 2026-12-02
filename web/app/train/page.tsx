"use client";
import { useState, useRef, ChangeEvent, DragEvent } from "react";
import { useAuth } from "@/context/authcontext";
import { FaUpload, FaDownload, FaBullseye, FaChartBar, FaArrowsRotate, FaShieldHalved } from "react-icons/fa6";
import { FiFileText, FiRefreshCcw } from "react-icons/fi";
import { IoMdClose } from "react-icons/io";
import toast from "react-hot-toast";
import { api } from "@/lib/api";
import CustomSelect from "@/components/ui/customSelect";
import { useTranslations } from "next-intl";

export default function TrainModel() {
    const t = useTranslations("trainModel");

    const [file, setFile] = useState<File | null>(null);
    const [datasetId, setDatasetId] = useState<string | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Form states
    const [columns, setColumns] = useState<string[]>([]);
    const [isLoadingColumns, setIsLoadingColumns] = useState(false);
    const [targetColumn, setTargetColumn] = useState("");
    const [modelName, setModelName] = useState("random_forest");

    const modelDisplayNames: Record<string, string> = {
        svc: "SVC (Support Vector Classification)",
        logistic_regression: "Logistic Regression",
        random_forest: "Random Forest",
        decision_tree: "Decision Tree",
        knn: "K-Nearest Neighbors",
        xgboost: "XGBoost",
        lightgbm: "LightGBM",
    };

    // Action states
    const [isTraining, setIsTraining] = useState(false);
    const [result, setResult] = useState<any>(null);
    const [isDownloading, setIsDownloading] = useState(false);

    useAuth();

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
            const isSupported = selectedFile.name.toLowerCase().match(/\.(csv|xlsx|xls)$/);
            if (!isSupported) {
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
            setResult(null);
            fetchColumns(selectedFile);
        }
    };

    const fetchColumns = async (uploadedFile: File) => {
        setIsLoadingColumns(true);
        const formData = new FormData();
        formData.append("file", uploadedFile);

        try {
            const response = await api.post("/datasets/upload", formData, {
                headers: { "Content-Type": "multipart/form-data" },
            });
            setDatasetId(response.data.dataset_id);
            setColumns(response.data.columns || []);
            if (response.data.columns && response.data.columns.length > 0) {
                setTargetColumn("");
            }
        } catch (error) {
            console.error("Failed to upload dataset:", error);
            toast.error("Failed to upload dataset.");
        } finally {
            setIsLoadingColumns(false);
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
        setResult(null);
        setColumns([]);
        setTargetColumn("");
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const handleTrain = async () => {
        if (!datasetId) return;

        if (!targetColumn.trim()) {
            toast.error(t("toast.targetRequired"));
            return;
        }

        setIsTraining(true);

        try {
            const response = await api.post(
                `/train?dataset_id=${datasetId}&model_name=${modelName}&target_column=${targetColumn}`
            );

            setResult(response.data);
            toast.success(t("toast.trainSuccess"));
        } catch (error: any) {
            const detail = error.response?.data?.detail;
            toast.error(detail ? detail : t("toast.trainError"));
        } finally {
            setIsTraining(false);
        }
    };

    const handleDownloadModel = async () => {
        if (!result?.model_id) return;

        setIsDownloading(true);
        try {
            const response = await api.get(`/train/${result.model_id}/download`, {
                responseType: "blob",
            });

            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute("download", `${result.model_id}.pkl`);
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch {
            toast.error("Failed to download model.");
        } finally {
            setIsDownloading(false);
        }
    };

    const cardClass =
        "bg-white dark:bg-[#141518] rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs";
    const sectionIconClass =
        "w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 flex items-center justify-center text-[#4361EE] dark:text-indigo-400 shrink-0";
    const labelClass = "block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5";
    const helperClass = "mt-1.5 text-xs text-slate-500 dark:text-slate-400";

    return (
        <div className="w-full max-w-6xl mx-auto px-2 sm:px-4 py-2 h-full flex flex-col">
            <div className="mb-6">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                    {t("title")}
                </h1>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("subtitle")}</p>
            </div>

            <div
                className={`flex flex-col ${
                    !file && !result ? "justify-center" : "justify-start"
                } items-center flex-1 pb-10 w-full`}
            >
                {/* Upload & Configuration Area */}
                {!result && (
                    <div className="w-full max-w-3xl space-y-4">
                        <div className={`${cardClass} p-6`}>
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
                                            {t("dropzone.clickUpload")}
                                        </p>
                                        <input
                                            type="file"
                                            accept=".csv,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                                            onChange={handleFileChange}
                                            disabled={isTraining || isLoadingColumns}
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
                                                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[200px] sm:max-w-[360px]">
                                                    {file.name}
                                                </p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                                    {(file.size / 1024 / 1024).toFixed(2)} MB
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center space-x-2">
                                            {isLoadingColumns && (
                                                <div className="w-5 h-5 border-2 border-[#4361EE] border-t-transparent rounded-full animate-spin mr-2"></div>
                                            )}
                                            <button
                                                onClick={removeFile}
                                                disabled={isTraining || isLoadingColumns}
                                                className="p-2 hover:bg-slate-100 dark:hover:bg-white/10 rounded-full transition-colors cursor-pointer disabled:opacity-50"
                                            >
                                                <IoMdClose className="w-5 h-5 text-rose-500" />
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Configuration Card */}
                        {file && (
                            <div className={`${cardClass} p-6`}>
                                <h3 className="text-base font-bold text-slate-900 dark:text-white mb-5 pb-3 border-b border-slate-100 dark:border-white/10">
                                    {t("configuration.title")}
                                </h3>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div>
                                        <label htmlFor="target-column" className={labelClass}>
                                            {t("configuration.targetColumn.label")}{" "}
                                            <span className="text-rose-500 font-bold">*</span>
                                        </label>
                                        <CustomSelect
                                            id="target-column"
                                            value={targetColumn}
                                            placeholder={
                                                isLoadingColumns
                                                    ? t("configuration.targetColumn.loading")
                                                    : t("configuration.targetColumn.select")
                                            }
                                            disabled={isLoadingColumns}
                                            onChange={setTargetColumn}
                                            options={columns.map((col) => ({ value: col, label: col }))}
                                        />
                                        <p className={helperClass}>{t("configuration.targetColumn.desc")}</p>
                                    </div>

                                    <div>
                                        <label htmlFor="model-selection" className={labelClass}>
                                            {t("configuration.modelSelection.label")}
                                        </label>
                                        <CustomSelect
                                            id="model-selection"
                                            value={modelName}
                                            onChange={setModelName}
                                            options={Object.entries(modelDisplayNames).map(([val, lbl]) => ({
                                                value: val,
                                                label: lbl,
                                            }))}
                                        />
                                        <p className={helperClass}>{t("configuration.modelSelection.desc")}</p>
                                    </div>
                                </div>

                                <button
                                    onClick={handleTrain}
                                    disabled={!targetColumn || isTraining}
                                    className="mt-6 w-full py-3 cursor-pointer flex justify-center items-center gap-2 bg-[#4361EE] hover:bg-[#3651D4] disabled:bg-slate-300 dark:disabled:bg-white/10 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-xl transition-colors shadow-sm shadow-[#4361EE]/25"
                                >
                                    {isTraining ? (
                                        <>
                                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                            <span>{t("configuration.training")}</span>
                                        </>
                                    ) : (
                                        t("configuration.confirmBtn")
                                    )}
                                </button>
                            </div>
                        )}
                    </div>
                )}

                {/* Result Area */}
                {result && (
                    <div className="w-full space-y-5">
                        {/* Model & Target Summary Banner */}
                        <div className={`${cardClass} p-5 flex flex-wrap items-center justify-between gap-4`}>
                            <div className="flex flex-wrap items-center gap-6">
                                <div>
                                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        {t("result.model")}
                                    </p>
                                    <p className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                                        {modelDisplayNames[result.model] || result.model}
                                    </p>
                                </div>
                                <div className="h-8 w-px bg-slate-200 dark:bg-white/10 hidden sm:block" />
                                <div>
                                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        {t("result.target")}
                                    </p>
                                    <span className="inline-flex mt-1 px-2.5 py-0.5 rounded-lg text-xs font-bold uppercase bg-indigo-50 dark:bg-indigo-500/15 text-[#4361EE] dark:text-indigo-300 border border-indigo-100 dark:border-indigo-500/20">
                                        {result.target_column}
                                    </span>
                                </div>
                            </div>

                            <div className="flex items-center gap-3">
                                <button
                                    onClick={() => setResult(null)}
                                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 dark:bg-[#1C1D22] dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/15 text-sm font-semibold rounded-xl transition-colors shadow-xs cursor-pointer"
                                >
                                    <FiRefreshCcw className="w-4 h-4" />
                                    <span>{t("result.trainAnother")}</span>
                                </button>
                                <button
                                    onClick={handleDownloadModel}
                                    disabled={isDownloading}
                                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#4361EE] hover:bg-[#3651D4] text-white text-sm font-semibold rounded-xl transition-colors shadow-sm shadow-[#4361EE]/25 cursor-pointer disabled:opacity-50"
                                >
                                    {isDownloading ? (
                                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                    ) : (
                                        <FaDownload className="w-4 h-4" />
                                    )}
                                    <span>{t("result.downloadModel")}</span>
                                </button>
                            </div>
                        </div>

                        {/* 4 Metrics Cards */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            {/* Accuracy */}
                            <div className={`${cardClass} p-5 flex flex-col justify-between`}>
                                <div className="flex items-center justify-between mb-4">
                                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                        {t("result.metrics.accuracy")}
                                    </p>
                                    <div className={sectionIconClass}>
                                        <FaBullseye className="w-4 h-4" />
                                    </div>
                                </div>
                                <div>
                                    <p className="text-3xl font-extrabold text-slate-900 dark:text-white">
                                        {(result.accuracy * 100).toFixed(2)}%
                                    </p>
                                    <div className="w-full h-1.5 bg-slate-100 dark:bg-white/10 rounded-full mt-3 overflow-hidden">
                                        <div
                                            className="h-full bg-[#4361EE] rounded-full"
                                            style={{ width: `${result.accuracy * 100}%` }}
                                        ></div>
                                    </div>
                                </div>
                            </div>

                            {/* Precision */}
                            <div className={`${cardClass} p-5 flex flex-col justify-between`}>
                                <div className="flex items-center justify-between mb-4">
                                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                        {t("result.metrics.precision")}
                                    </p>
                                    <div className={sectionIconClass}>
                                        <FaChartBar className="w-4 h-4" />
                                    </div>
                                </div>
                                <div>
                                    <p className="text-3xl font-extrabold text-slate-900 dark:text-white">
                                        {(result.precision * 100).toFixed(2)}%
                                    </p>
                                    <div className="w-full h-1.5 bg-slate-100 dark:bg-white/10 rounded-full mt-3 overflow-hidden">
                                        <div
                                            className="h-full bg-[#4361EE] rounded-full"
                                            style={{ width: `${result.precision * 100}%` }}
                                        ></div>
                                    </div>
                                </div>
                            </div>

                            {/* Recall */}
                            <div className={`${cardClass} p-5 flex flex-col justify-between`}>
                                <div className="flex items-center justify-between mb-4">
                                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                        {t("result.metrics.recall")}
                                    </p>
                                    <div className={sectionIconClass}>
                                        <FaArrowsRotate className="w-4 h-4" />
                                    </div>
                                </div>
                                <div>
                                    <p className="text-3xl font-extrabold text-slate-900 dark:text-white">
                                        {(result.recall * 100).toFixed(2)}%
                                    </p>
                                    <div className="w-full h-1.5 bg-slate-100 dark:bg-white/10 rounded-full mt-3 overflow-hidden">
                                        <div
                                            className="h-full bg-[#4361EE] rounded-full"
                                            style={{ width: `${result.recall * 100}%` }}
                                        ></div>
                                    </div>
                                </div>
                            </div>

                            {/* F1 Score */}
                            <div className={`${cardClass} p-5 flex flex-col justify-between`}>
                                <div className="flex items-center justify-between mb-4">
                                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                        {t("result.metrics.f1")}
                                    </p>
                                    <div className={sectionIconClass}>
                                        <span className="font-extrabold text-xs">F1</span>
                                    </div>
                                </div>
                                <div>
                                    <p className="text-3xl font-extrabold text-slate-900 dark:text-white">
                                        {(result.f1_score * 100).toFixed(2)}%
                                    </p>
                                    <div className="w-full h-1.5 bg-slate-100 dark:bg-white/10 rounded-full mt-3 overflow-hidden">
                                        <div
                                            className="h-full bg-[#4361EE] rounded-full"
                                            style={{ width: `${result.f1_score * 100}%` }}
                                        ></div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Cross Validation Card */}
                        <div className={`${cardClass} p-5 md:p-6`}>
                            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-5">
                                <div className="flex items-center gap-3.5">
                                    <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 flex items-center justify-center text-[#4361EE] dark:text-indigo-400 shrink-0">
                                        <FaShieldHalved className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                            {t("result.metrics.cv")}
                                        </h3>
                                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                                            {t("result.metrics.cvDesc")}
                                        </p>
                                    </div>
                                </div>
                                <div className="sm:text-right">
                                    <p className="text-3xl font-extrabold text-[#4361EE] dark:text-indigo-400">
                                        {(result.cross_validation_score * 100).toFixed(2)}%
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {t("result.metrics.avgScore")}
                                    </p>
                                </div>
                            </div>
                            <div className="w-full h-2 bg-slate-100 dark:bg-white/10 rounded-full overflow-hidden">
                                <div
                                    className="h-full bg-[#4361EE] rounded-full transition-all duration-300"
                                    style={{ width: `${result.cross_validation_score * 100}%` }}
                                ></div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
