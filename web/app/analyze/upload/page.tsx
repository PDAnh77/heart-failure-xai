"use client";
import { useState, useEffect, useRef, ChangeEvent, DragEvent } from "react";
import { getFeatureSelectionModelOptions, isLocalEnvironment } from "@/lib/env";
import { useAuth } from "@/context/authcontext";
import { useRouter } from "next/navigation";
import { FaUpload } from "react-icons/fa6";
import { FiFileText, FiChevronDown, FiChevronUp } from "react-icons/fi";
import { IoMdClose } from "react-icons/io";
import toast from "react-hot-toast";
import { api } from "@/lib/api";
import CustomSelect from "@/components/ui/customSelect";
import { useTranslations } from "next-intl";

export default function Upload() {
    const t = useTranslations("analyzeUpload");

    // File states
    const [file, setFile] = useState<File | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Upload & Dataset states
    const [isUploading, setIsUploading] = useState(false);
    const [datasetId, setDatasetId] = useState<string | null>(null);
    const [columns, setColumns] = useState<string[]>([]);
    const { user } = useAuth();

    const [selectedTarget, setSelectedTarget] = useState<string>("");
    const [isPreprocessingOpen, setIsPreprocessingOpen] = useState<boolean>(false);
    const [isFeatureSelectionOpen, setIsFeatureSelectionOpen] = useState<boolean>(false);
    const [imputationMethod, setImputationMethod] = useState<string>("default");
    const [dataBalancing, setDataBalancing] = useState<string>("none");

    // Genetic Algorithm parameters
    const [size, setSize] = useState<number>(80);
    const [mutationRate, setMutationRate] = useState<number>(0.2);
    const [nParents, setNParents] = useState<number | "">("");
    const [testSize, setTestSize] = useState<number>(0.3);
    const [modelName, setModelName] = useState<string>("decision_tree");
    const [isLocal, setIsLocal] = useState<boolean>(false);

    useEffect(() => {
        setIsLocal(isLocalEnvironment());
    }, []);

    const router = useRouter();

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
            resetDatasetData();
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
        resetDatasetData();
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const resetDatasetData = () => {
        setDatasetId(null);
        setColumns([]);
        setSelectedTarget("");
        setIsPreprocessingOpen(false);
        setIsFeatureSelectionOpen(false);
    };

    // Handle File Upload API
    const handleUpload = async (fileToUpload?: File) => {
        const targetFile = fileToUpload || file;
        if (!targetFile) return;

        if (!user) {
            toast.error(t("toast.signInRequired"));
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

            const { dataset_id, columns } = response.data;
            setDatasetId(dataset_id);
            setColumns(columns);
        } catch (error) {
            console.error("Upload error:", error);
            toast.error(t("toast.uploadError"));
        } finally {
            setIsUploading(false);
        }
    };

    // Handle Next Step / Proceed
    const handleProceed = () => {
        if (!selectedTarget) {
            toast.error(t("toast.targetRequired"));
            return;
        }

        if (size < 10 || size > 200) {
            toast.error(t("toast.invalidSize"));
            return;
        }

        if (mutationRate < 0.01 || mutationRate > 0.5) {
            toast.error(t("toast.invalidMutationRate"));
            return;
        }

        if (testSize < 0.1 || testSize > 0.5) {
            toast.error(t("toast.invalidTestSize"));
            return;
        }

        if (nParents !== "") {
            const parsedParents = Number(nParents);
            if (parsedParents <= 0) {
                toast.error(t("toast.invalidNParentsMin"));
                return;
            }
            if (parsedParents >= size) {
                toast.error(t("toast.invalidNParentsMax"));
                return;
            }
        }

        const queryParams = new URLSearchParams({
            id: datasetId as string,
            target: selectedTarget,
            imputation: imputationMethod,
            balancing: dataBalancing,
            size: size.toString(),
            mutation_rate: mutationRate.toString(),
            test_size: testSize.toString(),
            model: modelName,
        });

        if (nParents !== "") queryParams.append("n_parents", nParents.toString());

        router.push(`/analyze/dashboard?${queryParams.toString()}`);
    };

    const inputClass =
        "block w-full h-11 rounded-xl px-3.5 text-sm font-medium bg-white text-slate-900 border border-slate-200 hover:border-slate-300 placeholder:text-slate-400 placeholder:font-normal dark:bg-[#1C1D22] dark:text-white dark:border-white/15 dark:hover:border-white/25 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-[#4361EE]/25 focus:border-[#4361EE] dark:focus:border-indigo-400 shadow-xs transition-colors";
    const labelClass = "block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5";
    const helperClass = "mt-1.5 text-xs text-slate-500 dark:text-slate-400";

    return (
        <div className="w-full max-w-6xl mx-auto px-2 sm:px-4 py-2 h-full flex flex-col">
            <div className="mb-6">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                    {t("title")}
                </h1>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {t("subtitle")}
                </p>
            </div>

            <div
                className={`flex flex-col ${
                    !datasetId ? "justify-center" : "justify-start"
                } items-center flex-1 pb-10 w-full`}
            >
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
                                        {t("dropzone.clickUpload")}
                                    </p>
                                    <input
                                        type="file"
                                        accept=".csv,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                                        onChange={handleFileChange}
                                        disabled={isUploading}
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
                                        {isUploading && (
                                            <div className="w-5 h-5 border-2 border-[#4361EE] border-t-transparent rounded-full animate-spin mr-2"></div>
                                        )}
                                        <button
                                            onClick={removeFile}
                                            disabled={isUploading}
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
                            className="w-full py-3 flex justify-center items-center gap-2 bg-[#4361EE] hover:bg-[#3651D4] cursor-pointer text-white text-sm font-semibold rounded-xl transition-colors shadow-sm shadow-[#4361EE]/25"
                        >
                            {t("uploadBtn.upload")}
                        </button>
                    )}

                    {/* Configurations Card */}
                    {datasetId && columns.length > 0 && (
                        <div className="p-6 bg-white dark:bg-[#141518] border border-slate-200/80 dark:border-white/10 rounded-2xl shadow-xs">
                            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-5 pb-3 border-b border-slate-100 dark:border-white/10">
                                {t("configuration.title")}
                            </h3>

                            {/* Target Selection */}
                            <div className="mb-5">
                                <label htmlFor="target-column" className={labelClass}>
                                    {t("configuration.targetColumn.label")}{" "}
                                    <span className="text-rose-500 font-bold">*</span>
                                </label>
                                <CustomSelect
                                    id="target-column"
                                    value={selectedTarget}
                                    placeholder={t("configuration.targetColumn.placeholder")}
                                    onChange={setSelectedTarget}
                                    options={columns.map((col) => ({ value: col, label: col }))}
                                />
                                <p className={helperClass}>{t("configuration.targetColumn.desc")}</p>
                            </div>

                            {/* Preprocessing Settings */}
                            <div className="border-t border-slate-100 dark:border-white/10 pt-4 mt-5">
                                <button
                                    type="button"
                                    onClick={() => setIsPreprocessingOpen(!isPreprocessingOpen)}
                                    className="flex justify-between items-center w-full group cursor-pointer"
                                >
                                    <h4 className="text-sm font-bold text-[#4361EE] dark:text-indigo-400 group-hover:text-[#3651D4] transition-colors">
                                        {t("configuration.preprocessing.title")}
                                    </h4>
                                    <div className="p-1 rounded-lg text-slate-400 group-hover:bg-slate-100 dark:group-hover:bg-white/10 transition-colors">
                                        {isPreprocessingOpen ? (
                                            <FiChevronUp className="w-4 h-4" />
                                        ) : (
                                            <FiChevronDown className="w-4 h-4" />
                                        )}
                                    </div>
                                </button>

                                {isPreprocessingOpen && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-4 mb-1 animate-in fade-in duration-200">
                                        <div>
                                            <label htmlFor="imputation" className={labelClass}>
                                                {t("configuration.preprocessing.imputation.label")}
                                            </label>
                                            <CustomSelect
                                                id="imputation"
                                                value={imputationMethod}
                                                onChange={setImputationMethod}
                                                options={[
                                                    { value: "default", label: t("configuration.preprocessing.imputation.default") },
                                                    { value: "knn", label: t("configuration.preprocessing.imputation.knn") },
                                                    { value: "mice", label: t("configuration.preprocessing.imputation.mice") },
                                                    { value: "mean", label: t("configuration.preprocessing.imputation.mean") },
                                                ]}
                                            />
                                            <p className={helperClass}>
                                                {t("configuration.preprocessing.imputation.desc")}
                                            </p>
                                        </div>

                                        <div>
                                            <label htmlFor="balancing" className={labelClass}>
                                                {t("configuration.preprocessing.balancing.label")}
                                            </label>
                                            <CustomSelect
                                                id="balancing"
                                                value={dataBalancing}
                                                onChange={setDataBalancing}
                                                options={[
                                                    { value: "none", label: t("configuration.preprocessing.balancing.none") },
                                                    { value: "adasyn", label: t("configuration.preprocessing.balancing.adasyn") },
                                                    { value: "smote", label: t("configuration.preprocessing.balancing.smote") },
                                                ]}
                                            />
                                            <p className={helperClass}>
                                                <strong>{t("configuration.preprocessing.balancing.note")}</strong>{" "}
                                                {t("configuration.preprocessing.balancing.desc")}
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Feature Selection Settings */}
                            <div className="border-t border-slate-100 dark:border-white/10 pt-4 mt-4">
                                <button
                                    type="button"
                                    onClick={() => setIsFeatureSelectionOpen(!isFeatureSelectionOpen)}
                                    className="flex justify-between items-center w-full group cursor-pointer"
                                >
                                    <h4 className="text-sm font-bold text-[#4361EE] dark:text-indigo-400 group-hover:text-[#3651D4] transition-colors">
                                        {t("configuration.featureSelection.title")}
                                    </h4>
                                    <div className="p-1 rounded-lg text-slate-400 group-hover:bg-slate-100 dark:group-hover:bg-white/10 transition-colors">
                                        {isFeatureSelectionOpen ? (
                                            <FiChevronUp className="w-4 h-4" />
                                        ) : (
                                            <FiChevronDown className="w-4 h-4" />
                                        )}
                                    </div>
                                </button>

                                {isFeatureSelectionOpen && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-4 mb-1 animate-in fade-in duration-200">
                                        <div className="sm:col-span-2 lg:col-span-3">
                                            <label htmlFor="fs-model" className={labelClass}>
                                                {t("configuration.featureSelection.model.label")}
                                            </label>
                                            <CustomSelect
                                                id="fs-model"
                                                value={modelName}
                                                onChange={setModelName}
                                                options={getFeatureSelectionModelOptions(isLocal)}
                                            />
                                            <p className={helperClass}>
                                                {t("configuration.featureSelection.model.desc")}
                                            </p>
                                        </div>
                                        <div>
                                            <label htmlFor="size" className={labelClass}>
                                                {t("configuration.featureSelection.size.label")}
                                            </label>
                                            <input
                                                type="number"
                                                id="size"
                                                min={10}
                                                max={200}
                                                value={size}
                                                onChange={(e) => setSize(Number(e.target.value))}
                                                className={inputClass}
                                            />
                                            <p className={helperClass}>
                                                {t("configuration.featureSelection.size.desc")}
                                            </p>
                                        </div>
                                        <div>
                                            <label htmlFor="mutation-rate" className={labelClass}>
                                                {t("configuration.featureSelection.mutationRate.label")}
                                            </label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                id="mutation-rate"
                                                min={0.01}
                                                max={0.5}
                                                value={mutationRate}
                                                onChange={(e) => setMutationRate(Number(e.target.value))}
                                                className={inputClass}
                                            />
                                            <p className={helperClass}>
                                                {t("configuration.featureSelection.mutationRate.desc")}
                                            </p>
                                        </div>
                                        <div>
                                            <label htmlFor="n-parents" className={labelClass}>
                                                {t("configuration.featureSelection.nParents.label")}
                                            </label>
                                            <input
                                                type="number"
                                                id="n-parents"
                                                value={nParents}
                                                onChange={(e) =>
                                                    setNParents(e.target.value ? Number(e.target.value) : "")
                                                }
                                                placeholder={t("configuration.featureSelection.nParents.placeholder")}
                                                className={inputClass}
                                            />
                                            <p className={helperClass}>
                                                {t("configuration.featureSelection.nParents.desc")}
                                            </p>
                                        </div>
                                        <div>
                                            <label htmlFor="test-size" className={labelClass}>
                                                {t("configuration.featureSelection.testSize.label")}
                                            </label>
                                            <input
                                                type="number"
                                                step="0.05"
                                                id="test-size"
                                                min={0.1}
                                                max={0.5}
                                                value={testSize}
                                                onChange={(e) => setTestSize(Number(e.target.value))}
                                                className={inputClass}
                                            />
                                            <p className={helperClass}>
                                                {t("configuration.featureSelection.testSize.desc")}
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <button
                                onClick={handleProceed}
                                disabled={!selectedTarget}
                                className="mt-6 w-full py-3 cursor-pointer bg-[#4361EE] hover:bg-[#3651D4] disabled:bg-slate-300 dark:disabled:bg-white/10 disabled:text-slate-500 disabled:pointer-events-none text-white text-sm font-semibold rounded-xl transition-colors shadow-sm shadow-[#4361EE]/25"
                            >
                                {t("configuration.confirmBtn")}
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
