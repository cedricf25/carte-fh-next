"use client";

import { useState } from "react";

const W = 640;
const H = 200;
const M = { top: 10, right: 12, bottom: 24, left: 44 };

export const VERDICTS = {
    clear: { text: "Dégagé", color: "#2e7d32" },
    partial: { text: "Partiellement obstrué", color: "#e67e00" },
    obstructed: { text: "À vue obstruée", color: "#c62828" },
    visible: { text: "À vue dégagée", color: "#2e7d32" },
};

const niceStep = (span, target) => {
    const raw = span / target;
    const p = 10 ** Math.floor(Math.log10(raw));
    return [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw) ?? p * 10;
};
const ticks = (min, max, target) => {
    const step = niceStep(max - min || 1, target);
    const out = [];
    for (let v = Math.ceil(min / step) * step; v <= max; v += step) out.push(v);
    return out;
};
const km = (m) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`);

/**
 * Profil d'un bond (séries de /api/profil, src/lib/fresnel.js) : relief corrigé de la
 * courbure terrestre, supports aux extrémités, ligne de visée, première zone de Fresnel
 * et point critique. onHover(i | null) signale le point survolé.
 */
export function ProfileChart({ analysis, hSup, onHover }) {
    const [hover, setHover] = useState(null);
    const s = analysis.series;
    const n = s.dist.length;
    const total = analysis.distanceM || s.dist[n - 1] || 1;
    const tops = [s.ground[0] + hSup[0], s.ground[n - 1] + hSup[1]];
    const lows = [...s.ground, ...(s.f1Lower ?? [])];
    const highs = [...s.ground, ...s.los, ...(s.f1Upper ?? []), ...tops];
    let yMin = Math.min(...lows);
    let yMax = Math.max(...highs);
    const pad = (yMax - yMin) * 0.08 || 10;
    yMin -= pad;
    yMax += pad;
    const x = (d) => M.left + ((W - M.left - M.right) * d) / total;
    const y = (v) => M.top + ((H - M.top - M.bottom) * (yMax - v)) / (yMax - yMin);
    const line = (arr) => arr.map((v, i) => `${i ? "L" : "M"}${x(s.dist[i]).toFixed(1)},${y(v).toFixed(1)}`).join("");
    const ground = `${line(s.ground)}L${x(s.dist[n - 1])},${H - M.bottom}L${x(0)},${H - M.bottom}Z`;
    const band = s.f1Lower ? `${line(s.f1Upper)}${[...s.f1Lower].reverse().map((v, k) => `L${x(s.dist[n - 1 - k]).toFixed(1)},${y(v).toFixed(1)}`).join("")}Z` : null;
    const verdict = VERDICTS[analysis.verdict] ?? VERDICTS.visible;
    const io = s.dist.indexOf(analysis.obstacleM);

    const onMove = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const d = (((e.clientX - rect.left) / rect.width) * W - M.left) / (W - M.left - M.right);
        const target = d * total;
        let best = 0;
        for (let i = 1; i < n; i++) if (Math.abs(s.dist[i] - target) < Math.abs(s.dist[best] - target)) best = i;
        setHover(best);
        onHover?.(best);
    };
    const onLeave = () => {
        setHover(null);
        onHover?.(null);
    };

    return (
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full touch-none select-none" onPointerMove={onMove} onPointerLeave={onLeave} role="img" aria-label="Profil altimétrique du bond">
            {ticks(yMin, yMax, 4).map((v) => (
                <g key={v}>
                    <line x1={M.left} x2={W - M.right} y1={y(v)} y2={y(v)} className="stroke-border" />
                    <text x={M.left - 6} y={y(v)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[10px] tabular-nums">
                        {Math.round(v)}
                    </text>
                </g>
            ))}
            {ticks(0, total, 6).map((d) => (
                <text key={d} x={x(d)} y={H - 8} textAnchor="middle" className="fill-muted-foreground text-[10px] tabular-nums">
                    {km(d)}
                </text>
            ))}
            <path d={ground} fill="#c8b88a" fillOpacity="0.55" stroke="#8d7b4f" strokeWidth="1" />
            {band && <path d={band} fill="rgba(25,118,210,0.13)" stroke="rgba(25,118,210,0.5)" strokeWidth="0.5" />}
            {s.f1Lower && <path d={line(s.f1Lower)} fill="none" stroke="#1976d2" strokeWidth="1.2" strokeDasharray="5,3" />}
            <path d={line(s.los)} fill="none" stroke="#1976d2" strokeWidth="1.5" />
            {[0, n - 1].map((i, k) => (
                <line key={i} x1={x(s.dist[i])} x2={x(s.dist[i])} y1={y(s.ground[i])} y2={y(tops[k])} stroke="#374151" strokeWidth="3" />
            ))}
            {io >= 0 && (
                <>
                    <line x1={x(s.dist[io])} x2={x(s.dist[io])} y1={y(s.ground[io])} y2={y(s.los[io])} stroke={verdict.color} strokeWidth="1.5" strokeDasharray="2,2" />
                    <circle cx={x(s.dist[io])} cy={y(s.ground[io])} r="4" fill={verdict.color} stroke="#fff" />
                </>
            )}
            {hover !== null && (
                <g pointerEvents="none">
                    <line x1={x(s.dist[hover])} x2={x(s.dist[hover])} y1={M.top} y2={H - M.bottom} className="stroke-foreground/40" />
                    <circle cx={x(s.dist[hover])} cy={y(s.ground[hover])} r="3" className="fill-foreground" />
                    <text
                        x={Math.min(x(s.dist[hover]) + 6, W - M.right - 90)}
                        y={M.top + 10}
                        className="fill-foreground text-[11px] font-medium tabular-nums"
                    >
                        {km(s.dist[hover])} · {Math.round(s.ground[hover])} m
                    </text>
                </g>
            )}
        </svg>
    );
}
