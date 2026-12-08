const W = 1000;
const H = 160;
const PAD = { l: 8, r: 8, t: 12, b: 4 };

const shortDay = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const fmtDay = (day) => shortDay.format(new Date(`${day}T00:00:00Z`));

/** Pages vues (trait plein) et visiteurs uniques (pointillés) jour par jour. */
export function DailyChart({ data, color }) {
    const max = Math.max(1, ...data.map((d) => d.views));
    const step = data.length > 1 ? (W - PAD.l - PAD.r) / (data.length - 1) : 0;
    const x = (i) => PAD.l + i * step;
    const y = (v) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / max);
    const path = (key) => data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d[key]).toFixed(1)}`).join("");
    const every = Math.ceil(data.length / 7);

    return (
        <div>
            <div className="mb-2 flex gap-4 text-xs text-[var(--ink-2)]">
                <span className="flex items-center gap-1.5">
                    <span className="inline-block h-0.5 w-3" style={{ background: color }} />
                    pages vues
                </span>
                <span className="flex items-center gap-1.5">
                    <span className="inline-block h-0.5 w-3 opacity-50" style={{ background: color }} />
                    visiteurs uniques
                </span>
                <span className="ml-auto tabular-nums">max {max.toLocaleString("fr-FR")}</span>
            </div>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-40 w-full" aria-hidden="true">
                <path d={`M${PAD.l} ${y(0)}H${W - PAD.r}`} stroke="var(--axis)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                <path d={path("visitors")} fill="none" stroke={color} strokeOpacity="0.5" strokeWidth="1.5" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
                <path d={path("views")} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
                {data.map((d, i) => (
                    <rect key={d.day} x={x(i) - step / 2} y={0} width={Math.max(step, 1)} height={H} fill="transparent">
                        <title>{`${fmtDay(d.day)} : ${d.views} pages vues, ${d.visitors} visiteurs`}</title>
                    </rect>
                ))}
            </svg>
            <div className="relative mt-1 h-4 text-[10px] text-[var(--faint)]">
                {data.map((d, i) =>
                    i % every === 0 || i === data.length - 1 ? (
                        <span key={d.day} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${(x(i) / W) * 100}%` }}>
                            {fmtDay(d.day)}
                        </span>
                    ) : null,
                )}
            </div>
        </div>
    );
}
