'use client'
import { useEffect } from "react";

type Flake = {
    x: number; // Vị trí ngang theo tỷ lệ chiều rộng
    y: number; // Vị trí dọc theo tỷ lệ chiều cao
    r: number; // Bán kính (px)
    d: number; // Tốc độ rơi (px/frame)
};

const AREA_PER_FLAKE = 12000; // Cứ ~12.000px² diện tích thì có 1 hạt tuyết
const MIN_FLAKES = 30;
const MAX_FLAKES = 150;
const DRIFT_X = 0.5; // Tốc độ trôi ngang (px/frame)
const RESIZE_DEBOUNCE_MS = 150;

const createFlake = (): Flake => ({
    x: Math.random(),
    y: Math.random(),
    r: Math.random() * 2 + 1,
    d: Math.random() * 2 + 0.5,
});

const getTargetCount = (width: number, height: number) =>
    Math.min(MAX_FLAKES, Math.max(MIN_FLAKES, Math.round((width * height) / AREA_PER_FLAKE)));

export default function Snow() {
    useEffect(() => {
        const canvas = document.getElementById("snow") as HTMLCanvasElement | null;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        let width = 0;
        let height = 0;
        let flakes: Flake[] = [];

        const syncCanvasSize = () => {
            width = window.innerWidth;
            height = window.innerHeight;
            const dpr = window.devicePixelRatio || 1;

            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);
            canvas.style.width = `${width}px`;
            canvas.style.height = `${height}px`;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            const target = getTargetCount(width, height);
            if (flakes.length < target) {
                flakes.push(...Array.from({ length: target - flakes.length }, createFlake));
            } else if (flakes.length > target) {
                flakes.length = target;
            }
        };

        syncCanvasSize();

        let resizeTimer: ReturnType<typeof setTimeout> | undefined;
        const handleResize = () => {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(syncCanvasSize, RESIZE_DEBOUNCE_MS);
        };
        window.addEventListener("resize", handleResize);

        let animationFrameId = 0;

        const draw = () => {
            ctx.clearRect(0, 0, width, height);
            ctx.fillStyle = "#dbe9fb";

            flakes.forEach((f) => {
                ctx.beginPath();
                ctx.arc(f.x * width, f.y * height, f.r, 0, Math.PI * 2);
                ctx.fill();

                // Quy đổi tốc độ px sang tỷ lệ để tốc độ rơi giữ nguyên trên mọi kích thước màn hình
                f.y += f.d / height;
                f.x += DRIFT_X / width;

                if (f.y > 1) {
                    f.y = 0;
                    f.x = Math.random();
                }
                if (f.x > 1) {
                    f.x -= 1;
                }
            });

            animationFrameId = requestAnimationFrame(draw);
        };

        animationFrameId = requestAnimationFrame(draw);

        return () => {
            window.removeEventListener("resize", handleResize);
            clearTimeout(resizeTimer);
            cancelAnimationFrame(animationFrameId);
        };
    }, []);

    return <canvas id="snow" className="fixed inset-0 pointer-events-none z-40" />;
}
