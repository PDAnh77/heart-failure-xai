import { FaLongArrowAltRight } from "react-icons/fa";

interface MetricCompareProps {
    label: string;
    before: number;
    after: number;
}

const MetricCompare = ({ label, before, after }: MetricCompareProps) => {
    const isBetter = after >= before;

    return (
        <div className="flex flex-col items-center p-3.5 bg-slate-50/80 dark:bg-white/5 rounded-xl border border-slate-200/70 dark:border-white/10">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                {label}
            </span>

            <div className="mt-1.5 flex items-center gap-3">
                <span className="text-base font-medium text-slate-400 dark:text-slate-500">
                    {(before * 100).toFixed(2)}%
                </span>

                <FaLongArrowAltRight className="text-slate-400 dark:text-slate-500 text-sm" />

                <span
                    className={`text-lg font-extrabold ${
                        isBetter
                            ? "text-[#4361EE] dark:text-indigo-400"
                            : "text-rose-600 dark:text-rose-400"
                    }`}
                >
                    {(after * 100).toFixed(2)}%
                </span>
            </div>
        </div>
    );
};

export default MetricCompare;
