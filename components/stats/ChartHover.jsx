"use client";

import { useState } from "react";

/**
 * Couche de survol posée sur la zone de tracé d'un graphique rendu côté serveur :
 * le pointeur (ou les flèches du clavier) choisit le mois le plus proche, et une
 * infobulle donne la valeur de chaque série à cette date.
 *
 * - xs : position de chaque mois, de 0 à 1 dans la largeur du tracé
 * - titles : libellé de chaque mois ; series : [{ label, color }]
 * - values[mois][série] : valeur déjà formatée ; ys[mois][série] : hauteur du
 *   point (0 en bas, 1 en haut) ou null
 * Des tableaux plutôt que des objets : ces données passent du serveur au client
 * dans la page, pour chaque mois de chaque graphique.
 */
export function ChartHover({ xs, titles, series, values, ys, label }) {
    const [index, setIndex] = useState(null);

    const nearest = (fraction) => {
        let best = 0;
        for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - fraction) < Math.abs(xs[best] - fraction)) best = i;
        return best;
    };
    const onPointerMove = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setIndex(nearest((e.clientX - rect.left) / rect.width));
    };
    const onKeyDown = (e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1, Home: -xs.length, End: xs.length }[e.key];
        if (step === undefined) return;
        e.preventDefault();
        setIndex((i) => Math.min(xs.length - 1, Math.max(0, (i ?? xs.length - 1) + step)));
    };

    const item =
        index === null ? null : { title: titles[index], rows: series.map((s, k) => ({ ...s, value: values[index][k], y: ys[index][k] })) };
    const x = index === null ? 0 : xs[index];
    return (
        <div
            className="absolute inset-0 outline-none focus-visible:ring-2 focus-visible:ring-[var(--s1)] rounded"
            tabIndex={0}
            role="group"
            aria-label={`${label} : flèches gauche et droite pour parcourir les mois`}
            onPointerMove={onPointerMove}
            onPointerLeave={() => setIndex(null)}
            onFocus={() => setIndex((i) => i ?? xs.length - 1)}
            onBlur={() => setIndex(null)}
            onKeyDown={onKeyDown}
        >
            {item && (
                <>
                    <div className="pointer-events-none absolute top-0 bottom-0 w-px bg-[var(--axis)]" style={{ left: `${x * 100}%` }} />
                    {item.rows.map((r) =>
                        r.y === null ? null : (
                            <span
                                key={r.label}
                                className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 translate-y-1/2 rounded-full"
                                style={{ left: `${x * 100}%`, bottom: `${r.y * 100}%`, background: r.color, boxShadow: "0 0 0 2px var(--surface)" }}
                            />
                        ),
                    )}
                    <div
                        role="status"
                        className="pointer-events-none absolute top-0 z-10 w-max max-w-[15rem] rounded-lg border border-solid border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs shadow-lg"
                        // Bornée à la zone de tracé : sur téléphone, l'infobulle ne doit pas élargir la page.
                        style={
                            x > 0.55
                                ? { right: `clamp(0px, calc(${(1 - x) * 100}% + 10px), calc(100% - 15rem))` }
                                : { left: `clamp(0px, calc(${x * 100}% + 10px), calc(100% - 15rem))` }
                        }
                    >
                        <div className="mb-1 font-semibold text-[var(--ink)]">{item.title}</div>
                        {item.rows.map((r) => (
                            <div key={r.label} className="flex items-center gap-2 leading-5">
                                <span className="inline-block h-0.5 w-3 shrink-0 rounded" style={{ background: r.color }} />
                                <span className="font-semibold tabular-nums text-[var(--ink)]">{r.value}</span>
                                <span className="truncate text-[var(--ink-2)]">{r.label}</span>
                            </div>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
}
