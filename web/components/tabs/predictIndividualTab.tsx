"use client";
import { useRouter } from "next/navigation";
import { FormEvent, useState, useRef, ReactNode } from "react";
import { PredictionResult } from "@/types/prediction";
import { Patient } from "@/types/patient";
import { useSettings } from "@/context/settingscontext";
import { useAuth } from "@/context/authcontext";
import { api } from "@/lib/api";
import toast from "react-hot-toast";
import { FaHeartbeat, FaUserAlt, FaNotesMedical } from "react-icons/fa";
import { LuSparkles } from "react-icons/lu";
import { useTranslations } from "next-intl";
import CustomSelect, { CustomSelectHandle } from "@/components/ui/customSelect";

interface PredictIndividualTabProps {
    tabSwitcher?: ReactNode;
}

export default function PredictIndividualTab({ tabSwitcher }: PredictIndividualTabProps) {
    const t = useTranslations("predictIndividual");
    const router = useRouter();
    const [submitting, setSubmitting] = useState(false);
    const [autoFilling, setAutoFilling] = useState(false);
    const [invalidFields, setInvalidFields] = useState<string[]>([]);
    const [exerciseAngina, setExerciseAngina] = useState<"Y" | "N">("N");
    const formRef = useRef<HTMLFormElement>(null);
    const topRef = useRef<HTMLDivElement>(null);

    // Refs để autoFill có thể set value cho các CustomSelect
    const genderRef = useRef<CustomSelectHandle | null>(null);
    const chestPainRef = useRef<CustomSelectHandle | null>(null);
    const fastingBsRef = useRef<CustomSelectHandle | null>(null);
    const restingEcgRef = useRef<CustomSelectHandle | null>(null);
    const stSlopeRef = useRef<CustomSelectHandle | null>(null);
    const { user, loading: authLoading, logout, pushNewHistoryItem } = useAuth();
    const { savePrediction } = useSettings();

    const RequiredMark = () => <span className="text-rose-500 font-bold ml-0.5">*</span>;

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const fieldName = e.target.name;
        if (invalidFields.includes(fieldName)) {
            setInvalidFields((prev) => prev.filter((item) => item !== fieldName));
        }
    };

    // Dùng cho CustomSelect onChange
    const handleSelectChange = (fieldName: string) => (value: string) => {
        if (value && invalidFields.includes(fieldName)) {
            setInvalidFields((prev) => prev.filter((item) => item !== fieldName));
        }
    };

    const handleExerciseAnginaChange = (value: "Y" | "N") => {
        setExerciseAngina(value);
        if (invalidFields.includes("exercise-angina")) {
            setInvalidFields((prev) => prev.filter((item) => item !== "exercise-angina"));
        }
    };

    const validateForm = (formData: FormData) => {
        const errors: string[] = [];
        const checkRange = (name: string, min: number, max: number) => {
            const value = formData.get(name);
            if (!value) {
                errors.push(name);
            } else {
                const num = Number(value);
                if (isNaN(num) || num < min || num > max) {
                    errors.push(name);
                }
            }
        };

        const checkRequired = (name: string) => {
            const value = formData.get(name);
            if (!value || value === "") errors.push(name);
        };

        checkRequired("gender");
        checkRange("age", 1, 120);
        checkRequired("chest-pain-type");
        checkRange("resting-bp", 50, 250);
        checkRange("cholesterol", 0, 600);
        checkRequired("fasting-bs");
        checkRequired("resting-ecg");
        checkRange("max-hr", 60, 220);
        checkRequired("exercise-angina");
        checkRange("oldpeak", -5, 10);
        checkRequired("st-slope");

        setInvalidFields(errors);
        return errors.length === 0;
    };

    // Style ô input nền trắng, viền mảnh hiện đại
    const getInputClass = (fieldName: string, hasSuffix: boolean = false) => {
        const baseStructure = `block w-full rounded-xl transition-colors h-11 px-3.5 text-sm font-medium outline-none focus:ring-2 focus:ring-[#4361EE]/25 focus:border-[#4361EE] dark:focus:border-indigo-400 shadow-xs ${
            hasSuffix ? "pr-18" : ""
        }`;
        if (invalidFields.includes(fieldName)) {
            return `${baseStructure} bg-red-50 text-red-800 placeholder:text-red-300 border border-red-500 dark:bg-red-900/20 dark:text-red-200`;
        }
        return `${baseStructure} bg-white text-slate-900 border border-slate-200 hover:border-slate-300 placeholder:text-slate-400 placeholder:font-normal dark:bg-[#1C1D22] dark:text-white dark:border-white/15 dark:hover:border-white/25 dark:placeholder:text-slate-500`;
    };

    const handleAutoFillForm = async () => {
        toast.dismiss();
        setInvalidFields([]);
        if (!user) {
            toast.error(t("toast.signInRequired"));
            router.push("/login");
            return;
        }
        if (!formRef.current) return;
        const form = formRef.current;

        try {
            setAutoFilling(true);

            const res = await api.get("/patients/rand");
            const patient: Patient = res.data;

            if (!patient) return;

            // Hàm set value hỗ trợ segmented toggle và CustomSelect refs
            const setValue = (name: string, value: unknown) => {
                if (name === "exercise-angina") {
                    setExerciseAngina(String(value) === "Y" ? "Y" : "N");
                    return;
                }
                if (name === "gender") { genderRef.current?.setValue(String(value)); return; }
                if (name === "chest-pain-type") { chestPainRef.current?.setValue(String(value)); return; }
                if (name === "fasting-bs") { fastingBsRef.current?.setValue(String(value)); return; }
                if (name === "resting-ecg") { restingEcgRef.current?.setValue(String(value)); return; }
                if (name === "st-slope") { stSlopeRef.current?.setValue(String(value)); return; }

                const element = form.querySelector(`[name="${name}"]`) as HTMLInputElement;
                if (element) element.value = String(value);
            };

            setValue("age", patient.age);
            setValue("gender", patient.sex);
            setValue("chest-pain-type", patient.chest_pain_type);
            setValue("resting-bp", patient.resting_bp);
            setValue("cholesterol", patient.cholesterol);
            setValue("fasting-bs", patient.fasting_bs);
            setValue("resting-ecg", patient.resting_ecg);
            setValue("max-hr", patient.max_hr);
            setValue("exercise-angina", patient.exercise_angina);
            setValue("oldpeak", patient.oldpeak);
            setValue("st-slope", patient.st_slope);
        } catch (error: any) {
            if (error.response?.status === 401) {
                logout();
                toast.error(t("toast.sessionExpired"));
                router.push("/login");
                return;
            }
            console.error(error.message);
            toast.error(t("toast.autoFillFailed"));
        } finally {
            setAutoFilling(false);
        }
    };

    const handleReset = () => {
        formRef.current?.reset();
        setInvalidFields([]);
        setSubmitting(false);
        setExerciseAngina("N");
        toast.dismiss();

        // Reset custom selects về giá trị mặc định
        genderRef.current?.setValue("M");
        chestPainRef.current?.setValue("");
        fastingBsRef.current?.setValue("");
        restingEcgRef.current?.setValue("");
        stSlopeRef.current?.setValue("");

        topRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
        });
    };

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        toast.dismiss();

        if (authLoading) {
            toast.error(t("toast.checkingAuth"));
            return;
        }

        if (!user) {
            toast.error(t("toast.signInRequired"));
            router.push("/login");
            return;
        }

        const formData = new FormData(e.currentTarget);

        if (!validateForm(formData)) {
            topRef.current?.scrollIntoView({ behavior: "smooth" });
            return;
        }

        setSubmitting(true);

        const payload = {
            age: parseInt(formData.get("age") as string),
            sex: formData.get("gender"),
            chest_pain_type: formData.get("chest-pain-type"),
            resting_bp: parseInt(formData.get("resting-bp") as string),
            cholesterol: parseInt(formData.get("cholesterol") as string),
            fasting_bs: parseInt(formData.get("fasting-bs") as string),
            resting_ecg: formData.get("resting-ecg"),
            max_hr: parseInt(formData.get("max-hr") as string),
            exercise_angina: formData.get("exercise-angina"),
            oldpeak: parseFloat(formData.get("oldpeak") as string),
            st_slope: formData.get("st-slope"),
            save_prediction: savePrediction,
        };

        try {
            const res = await api.post("/predictions", payload);
            const data: PredictionResult = res.data;
            pushNewHistoryItem({
                id: data.prediction_history.id,
                type: "single",
                created_at: data.prediction_history.created_at || new Date().toISOString(),
            });
            router.push(`/prediction-history/${data.prediction_history.id}`);
        } catch (error: any) {
            if (error.response?.status === 401) {
                toast.error(t("toast.sessionExpired"));
                logout();
                router.push("/login");
                return;
            }
            console.error(error);
            toast.error(t("toast.predictionFailed"));
        } finally {
            setSubmitting(false);
        }
    };

    const cardClass =
        "bg-white dark:bg-[#141518] rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs p-5 md:p-6";
    const labelClass = "block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5";
    const helperClass = "mt-1.5 text-xs text-slate-500 dark:text-slate-400";
    const unitBadgeClass =
        "px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider";

    return (
        <div ref={topRef} className="w-full max-w-6xl mx-auto px-2 sm:px-4 py-2">
            {/* Top Header: Title + Sample Button + Segmented Tab Switcher */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-5">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                        {t("title")}
                    </h1>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {t("description")}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <button
                        type="button"
                        onClick={handleAutoFillForm}
                        disabled={autoFilling || submitting}
                        className="inline-flex items-center gap-2 rounded-xl px-4 py-2 bg-white dark:bg-[#1C1D22] border border-slate-200 dark:border-white/15 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10 hover:border-slate-300 cursor-pointer transition-colors shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                        <LuSparkles className="text-base text-[#4361EE] dark:text-indigo-400" />
                        <span>{autoFilling ? t("buttons.loading") : t("buttons.autoFillSample")}</span>
                    </button>
                    {tabSwitcher}
                </div>
            </div>

            <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
                {/* Card 1: Demographic data */}
                <section className={cardClass}>
                    <div className="flex items-center gap-3 mb-4">
                        <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 flex items-center justify-center text-[#4361EE] dark:text-indigo-400 shrink-0">
                            <FaUserAlt className="text-sm" />
                        </div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                            {t("sections.demographic")}
                        </h3>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
                        {/* Gender */}
                        <div>
                            <label htmlFor="gender" className={labelClass}>
                                {t("fields.gender.label")} <RequiredMark />
                            </label>
                            <CustomSelect
                                id="gender"
                                name="gender"
                                defaultValue="M"
                                options={[
                                    { value: "M", label: t("fields.gender.male") },
                                    { value: "F", label: t("fields.gender.female") },
                                ]}
                                isInvalid={invalidFields.includes("gender")}
                                onChange={handleSelectChange("gender")}
                                selectRef={genderRef}
                            />
                            <p className={helperClass}>{t("fields.gender.description")}</p>
                        </div>

                        {/* Age */}
                        <div>
                            <label htmlFor="age" className={labelClass}>
                                {t("fields.age.label")} <RequiredMark />
                            </label>
                            <div className="relative">
                                <input
                                    id="age"
                                    type="number"
                                    name="age"
                                    placeholder={t("fields.age.placeholder")}
                                    onChange={handleInputChange}
                                    className={getInputClass("age", true)}
                                />
                                <div className="absolute inset-y-0 right-0 flex items-center pr-2.5 pointer-events-none">
                                    <span className={unitBadgeClass}>YRS</span>
                                </div>
                            </div>
                            <p className={helperClass}>{t("fields.age.description")}</p>
                        </div>
                    </div>
                </section>

                {/* Card 2: Cardiovascular metrics */}
                <section className={cardClass}>
                    <div className="flex items-center gap-3 mb-4">
                        <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 flex items-center justify-center text-[#4361EE] dark:text-indigo-400 shrink-0">
                            <FaHeartbeat className="text-base" />
                        </div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                            {t("sections.cardiovascular")}
                        </h3>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-5">
                        {/* Resting BP */}
                        <div>
                            <label htmlFor="resting-bp" className={labelClass}>
                                {t("fields.restingBp.label")} <RequiredMark />
                            </label>
                            <div className="relative">
                                <input
                                    id="resting-bp"
                                    type="number"
                                    name="resting-bp"
                                    placeholder={t("fields.restingBp.placeholder")}
                                    onChange={handleInputChange}
                                    className={getInputClass("resting-bp", true)}
                                />
                                <div className="absolute inset-y-0 right-0 flex items-center pr-2.5 pointer-events-none">
                                    <span className={unitBadgeClass}>MMHG</span>
                                </div>
                            </div>
                            <p className={helperClass}>{t("fields.restingBp.description")}</p>
                        </div>

                        {/* Cholesterol */}
                        <div>
                            <label htmlFor="cholesterol" className={labelClass}>
                                {t("fields.cholesterol.label")} <RequiredMark />
                            </label>
                            <div className="relative">
                                <input
                                    id="cholesterol"
                                    type="number"
                                    name="cholesterol"
                                    placeholder={t("fields.cholesterol.placeholder")}
                                    onChange={handleInputChange}
                                    className={getInputClass("cholesterol", true)}
                                />
                                <div className="absolute inset-y-0 right-0 flex items-center pr-2.5 pointer-events-none">
                                    <span className={unitBadgeClass}>MG/DL</span>
                                </div>
                            </div>
                            <p className={helperClass}>{t("fields.cholesterol.description")}</p>
                        </div>

                        {/* Max HR */}
                        <div>
                            <label htmlFor="max-hr" className={labelClass}>
                                {t("fields.maxHr.label")} <RequiredMark />
                            </label>
                            <div className="relative">
                                <input
                                    id="max-hr"
                                    type="number"
                                    name="max-hr"
                                    placeholder={t("fields.maxHr.placeholder")}
                                    onChange={handleInputChange}
                                    className={getInputClass("max-hr", true)}
                                />
                                <div className="absolute inset-y-0 right-0 flex items-center pr-2.5 pointer-events-none">
                                    <span className={unitBadgeClass}>BPM</span>
                                </div>
                            </div>
                            <p className={helperClass}>{t("fields.maxHr.description")}</p>
                        </div>
                    </div>
                </section>

                {/* Card 3: Symptoms & Clinical history */}
                <section className={cardClass}>
                    <div className="flex items-center gap-3 mb-4">
                        <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 flex items-center justify-center text-[#4361EE] dark:text-indigo-400 shrink-0">
                            <FaNotesMedical className="text-sm" />
                        </div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                            {t("sections.symptoms")}
                        </h3>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 md:gap-5">
                        {/* Chest Pain Type */}
                        <div>
                            <label htmlFor="chest-pain-type" className={labelClass}>
                                {t("fields.chestPainType.label")} <RequiredMark />
                            </label>
                            <CustomSelect
                                id="chest-pain-type"
                                name="chest-pain-type"
                                placeholder={t("fields.chestPainType.placeholder")}
                                options={[
                                    { value: "TA", label: t("fields.chestPainType.ta") },
                                    { value: "ATA", label: t("fields.chestPainType.ata") },
                                    { value: "NAP", label: t("fields.chestPainType.nap") },
                                    { value: "ASY", label: t("fields.chestPainType.asy") },
                                ]}
                                isInvalid={invalidFields.includes("chest-pain-type")}
                                onChange={handleSelectChange("chest-pain-type")}
                                selectRef={chestPainRef}
                            />
                            <p className={helperClass}>{t("fields.chestPainType.description")}</p>
                        </div>

                        {/* Fasting BS */}
                        <div>
                            <label htmlFor="fasting-bs" className={labelClass}>
                                {t("fields.fastingBs.label")} <RequiredMark />
                            </label>
                            <CustomSelect
                                id="fasting-bs"
                                name="fasting-bs"
                                placeholder={t("fields.fastingBs.placeholder")}
                                options={[
                                    { value: "1", label: t("fields.fastingBs.yes") },
                                    { value: "0", label: t("fields.fastingBs.no") },
                                ]}
                                isInvalid={invalidFields.includes("fasting-bs")}
                                onChange={handleSelectChange("fasting-bs")}
                                selectRef={fastingBsRef}
                            />
                            <p className={helperClass}>{t("fields.fastingBs.description")}</p>
                        </div>

                        {/* Exercise Angina (Segmented Toggle) */}
                        <div>
                            <label className={labelClass}>
                                {t("fields.exerciseAngina.label")} <RequiredMark />
                            </label>
                            <input type="hidden" name="exercise-angina" value={exerciseAngina} />
                            <div
                                role="radiogroup"
                                aria-label={t("fields.exerciseAngina.label")}
                                className={`grid grid-cols-2 p-1 h-11 rounded-xl border bg-white dark:bg-[#1C1D22] shadow-xs ${
                                    invalidFields.includes("exercise-angina")
                                        ? "border-red-500"
                                        : "border-slate-200 dark:border-white/15"
                                }`}
                            >
                                <button
                                    type="button"
                                    role="radio"
                                    aria-checked={exerciseAngina === "Y"}
                                    onClick={() => handleExerciseAnginaChange("Y")}
                                    className={`rounded-lg text-sm font-semibold cursor-pointer transition-all duration-150 ${
                                        exerciseAngina === "Y"
                                            ? "bg-[#4361EE]/12 text-[#4361EE] dark:bg-indigo-500/20 dark:text-indigo-300 shadow-2xs"
                                            : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                                    }`}
                                >
                                    {t("fields.exerciseAngina.yes")}
                                </button>
                                <button
                                    type="button"
                                    role="radio"
                                    aria-checked={exerciseAngina === "N"}
                                    onClick={() => handleExerciseAnginaChange("N")}
                                    className={`rounded-lg text-sm font-semibold cursor-pointer transition-all duration-150 ${
                                        exerciseAngina === "N"
                                            ? "bg-[#4361EE]/12 text-[#4361EE] dark:bg-indigo-500/20 dark:text-indigo-300 shadow-2xs"
                                            : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                                    }`}
                                >
                                    {t("fields.exerciseAngina.no")}
                                </button>
                            </div>
                            <p className={helperClass}>{t("fields.exerciseAngina.description")}</p>
                            {invalidFields.includes("exercise-angina") && (
                                <p className="mt-1 text-xs text-red-500">{t("fields.exerciseAngina.required")}</p>
                            )}
                        </div>

                        {/* Resting ECG */}
                        <div>
                            <label htmlFor="resting-ecg" className={labelClass}>
                                {t("fields.restingEcg.label")} <RequiredMark />
                            </label>
                            <CustomSelect
                                id="resting-ecg"
                                name="resting-ecg"
                                placeholder={t("fields.restingEcg.placeholder")}
                                options={[
                                    { value: "Normal", label: t("fields.restingEcg.normal") },
                                    { value: "ST", label: t("fields.restingEcg.st") },
                                    { value: "LVH", label: t("fields.restingEcg.lvh") },
                                ]}
                                isInvalid={invalidFields.includes("resting-ecg")}
                                onChange={handleSelectChange("resting-ecg")}
                                selectRef={restingEcgRef}
                            />
                            <p className={helperClass}>{t("fields.restingEcg.description")}</p>
                        </div>

                        {/* Oldpeak */}
                        <div>
                            <label htmlFor="oldpeak" className={labelClass}>
                                {t("fields.oldpeak.label")} <RequiredMark />
                            </label>
                            <input
                                id="oldpeak"
                                type="number"
                                name="oldpeak"
                                step="0.1"
                                min="-5"
                                max="10"
                                placeholder={t("fields.oldpeak.placeholder")}
                                onChange={handleInputChange}
                                className={getInputClass("oldpeak")}
                            />
                            <p className={helperClass}>{t("fields.oldpeak.description")}</p>
                        </div>

                        {/* ST Slope */}
                        <div>
                            <label htmlFor="st-slope" className={labelClass}>
                                {t("fields.stSlope.label")} <RequiredMark />
                            </label>
                            <CustomSelect
                                id="st-slope"
                                name="st-slope"
                                placeholder={t("fields.stSlope.placeholder")}
                                options={[
                                    { value: "Up", label: t("fields.stSlope.up") },
                                    { value: "Flat", label: t("fields.stSlope.flat") },
                                    { value: "Down", label: t("fields.stSlope.down") },
                                ]}
                                isInvalid={invalidFields.includes("st-slope")}
                                onChange={handleSelectChange("st-slope")}
                                selectRef={stSlopeRef}
                            />
                            <p className={helperClass}>{t("fields.stSlope.description")}</p>
                        </div>
                    </div>
                </section>

                {/* Bottom Action Bar */}
                <div className="pt-2 pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        {t("requiredNote")
                            .split("*")
                            .map((part, idx, arr) => (
                                <span key={idx}>
                                    {part}
                                    {idx < arr.length - 1 && (
                                        <span className="text-rose-500 font-bold">*</span>
                                    )}
                                </span>
                            ))}
                    </p>
                    <div className="flex items-center justify-end gap-3">
                        <button
                            type="button"
                            onClick={handleReset}
                            disabled={submitting}
                            className="rounded-xl px-6 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-200 cursor-pointer hover:bg-slate-50 hover:text-slate-900 transition-colors shadow-xs dark:bg-[#1C1D22] dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {t("buttons.resetForm")}
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="rounded-xl bg-[#4361EE] px-7 py-2.5 text-sm font-semibold text-white shadow-sm shadow-[#4361EE]/25 cursor-pointer hover:bg-[#3651D4] focus:ring-4 focus:ring-[#4361EE]/30 transition-all disabled:opacity-70 disabled:cursor-not-allowed"
                        >
                            {submitting ? t("buttons.analyzing") : t("buttons.predict")}
                        </button>
                    </div>
                </div>
            </form>
        </div>
    );
}
