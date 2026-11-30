import { monthTime, niceTicks, splitOnGaps, yearTicks } from "../../src/lib/statsSeries.js";
import { ChartHover } from "./ChartHover";
import { fmtMonth, fmtMonthLong } from "./format.js";

// Repère interne du tracé SVG, étiré sur la zone de tracé (preserveAspectRatio="none") :
// les textes et les points sont en HTML par-dessus, pour garder leur taille réelle
// à toute largeur d'écran.
const VB = 1000;
// Écart (en mois) au-delà duquel deux points ne sont plus reliés par un trait plein.
export const MAX_GAP = 3;
const HALF_YEAR = 182 * 24 * 3600 * 1000;

const pathOf = (pts) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

/**
 * Courbes d'évolution mensuelle sur un axe du temps réel : les mois absents de la
 * série gardent leur place, et le trait qui les enjambe est estompé.
 *
 * - months : mois AAAAMM, du plus ancien au plus récent
 * - series : [{ key, label, color, values }] (values alignées sur months, null admis)
 * - formatY : graduations ; formatValue : valeurs de l'infobulle et des étiquettes
 * - area : lavis sous la courbe (une seule série) ; endLabels : nom en bout de courbe
 * - compact : petit multiple, sans graduation verticale, dates aux extrémités
 * - yMax : haut d'échelle imposé (échelle commune à plusieurs graphiques)
 */
export function TimeChart({ months, series, formatY, formatValue = formatY, label, height = 220, area = false, endLabels = false, compact = false, yMax }) {
    const times = months.map(monthTime);
    let [t0, t1] = [times[0], times.at(-1)];
    if (t0 === t1) [t0, t1] = [t0 - HALF_YEAR, t1 + HALF_YEAR];
    const xf = (t) => (t - t0) / (t1 - t0);

    const dataMax = Math.max(0, ...series.flatMap((s) => s.values.filter((v) => v !== null)));
    const ticks = niceTicks(yMax ?? dataMax, compact ? 1 : 4);
    const top = yMax ?? ticks.at(-1);
    const yf = (v) => (top > 0 ? v / top : 0);

    const xs = times.map(xf);
    const { solid, gaps } = splitOnGaps(months, MAX_GAP);
    const point = (s, i) => [xs[i] * VB, (1 - yf(s.values[i])) * VB];
    const pieces = (s, groups) =>
        groups.map((g) => g.filter((i) => s.values[i] !== null)).filter((g) => g.length > 1).map((g) => pathOf(g.map((i) => point(s, i))));
    // Points marqués : tous s'ils sont peu nombreux, sinon le dernier et les isolés.
    const isolated = new Set(solid.filter((g) => g.length === 1).flat());
    const marked = (i) => months.length <= 36 || i === months.length - 1 || isolated.has(i);

    const xTicks = compact ? [] : yearTicks(t0, t1, 6).map((y) => ({ x: xf(Date.UTC(y, 0, 1)), text: String(y) }));
    const firstLast = compact || xTicks.length < 2;

    // Étiquettes de fin de courbe : la plus grande valeur d'abord, et toute étiquette
    // qui chevaucherait une autre est abandonnée (la légende et l'infobulle restent).
    const labels = [];
    if (endLabels) {
        const last = months.length - 1;
        const candidates = series.filter((s) => s.values[last]).sort((a, b) => b.values[last] - a.values[last]);
        for (const s of candidates) {
            const y = (1 - yf(s.values[last])) * height;
            if (labels.every((l) => Math.abs(l.y - y) >= 16)) labels.push({ s, y, value: s.values[last] });
        }
    }

    const r4 = (v) => Math.round(v * 1e4) / 1e4;
    const hover = {
        xs: xs.map(r4),
        titles: months.map(fmtMonthLong),
        series: series.map((s) => ({ label: s.label, color: s.color })),
        values: months.map((m, i) => series.map((s) => (s.values[i] === null ? "–" : formatValue(s.values[i])))),
        ys: months.map((m, i) => series.map((s) => (s.values[i] === null ? null : r4(yf(s.values[i]))))),
    };

    const left = compact ? 0 : 48;
    return (
        <div className="relative" style={{ height: height + (compact ? 20 : 26) }}>
            <div className={`absolute top-1 ${endLabels ? "right-2 sm:right-40" : "right-2"}`} style={{ left, height }}>
                <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 ${VB} ${VB}`} preserveAspectRatio="none" aria-hidden="true">
                    {(compact ? [0] : ticks).map((t) => (
                        <path
                            key={t}
                            d={`M0 ${(1 - yf(t)) * VB}H${VB}`}
                            stroke={t === 0 ? "var(--axis)" : "var(--grid)"}
                            strokeWidth="1"
                            vectorEffect="non-scaling-stroke"
                            shapeRendering="crispEdges"
                        />
                    ))}
                    {series.map((s) => {
                        const pts = s.values.map((v, i) => (v === null ? null : point(s, i))).filter(Boolean);
                        return (
                            <g key={s.key}>
                                {area && pts.length > 1 && (
                                    <path d={`${pathOf(pts)}L${pts.at(-1)[0]} ${VB}L${pts[0][0]} ${VB}Z`} fill={s.color} fillOpacity="0.1" />
                                )}
                                {pieces(s, gaps).map((d) => (
                                    <path key={d} d={d} fill="none" stroke={s.color} strokeOpacity="0.45" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                                ))}
                                {pieces(s, solid).map((d) => (
                                    <path
                                        key={d}
                                        d={d}
                                        fill="none"
                                        stroke={s.color}
                                        strokeWidth="2"
                                        strokeLinejoin="round"
                                        strokeLinecap="round"
                                        vectorEffect="non-scaling-stroke"
                                    />
                                ))}
                            </g>
                        );
                    })}
                </svg>
                {series.flatMap((s) =>
                    s.values.map((v, i) =>
                        v === null || !marked(i) ? null : (
                            <span
                                key={`${s.key}-${i}`}
                                className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 translate-y-1/2 rounded-full"
                                style={{ left: `${xs[i] * 100}%`, bottom: `${yf(v) * 100}%`, background: s.color, boxShadow: "0 0 0 2px var(--surface)" }}
                            />
                        ),
                    ),
                )}
                {!compact &&
                    ticks.map((t) => (
                        <span
                            key={t}
                            className="absolute text-right text-[11px] tabular-nums text-[var(--muted)]"
                            style={{ right: "calc(100% + 8px)", bottom: `${yf(t) * 100}%`, transform: "translateY(50%)" }}
                        >
                            {formatY(t)}
                        </span>
                    ))}
                {xTicks.length >= 2 &&
                    xTicks.map((t) => (
                        <span key={t.text} className="absolute top-full mt-1.5 -translate-x-1/2 text-[11px] tabular-nums text-[var(--muted)]" style={{ left: `${t.x * 100}%` }}>
                            {t.text}
                        </span>
                    ))}
                {firstLast && months.length === 1 && (
                    <span className="absolute top-full mt-1 -translate-x-1/2 text-[11px] text-[var(--muted)]" style={{ left: `${xs[0] * 100}%` }}>
                        {fmtMonth(months[0])}
                    </span>
                )}
                {firstLast && months.length > 1 && (
                    <>
                        <span className="absolute left-0 top-full mt-1 text-[11px] text-[var(--muted)]">{fmtMonth(months[0])}</span>
                        <span className="absolute right-0 top-full mt-1 text-[11px] text-[var(--muted)]">{fmtMonth(months.at(-1))}</span>
                    </>
                )}
                {labels.map(({ s, y, value }) => (
                    <span
                        key={s.key}
                        className="absolute hidden max-w-[9.5rem] -translate-y-1/2 items-baseline gap-1.5 text-xs sm:flex"
                        style={{ left: "calc(100% + 10px)", top: y }}
                    >
                        <span className="truncate text-[var(--ink-2)]">{s.label}</span>
                        <span className="font-semibold tabular-nums text-[var(--ink)]">{formatValue(value)}</span>
                    </span>
                ))}
                <ChartHover {...hover} label={label} />
            </div>
        </div>
    );
}

/** Légende : un trait de la couleur de chaque série, le nom en encre de texte. */
export function Legend({ series }) {
    return (
        <ul className="m-0 mt-3 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs text-[var(--ink-2)]">
            {series.map((s) => (
                <li key={s.key} className="flex items-center gap-1.5">
                    <span className="inline-block h-0.5 w-3.5 rounded" style={{ background: s.color }} />
                    {s.label}
                </li>
            ))}
        </ul>
    );
}
