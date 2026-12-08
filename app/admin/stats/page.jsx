import Link from "next/link";
import { headers } from "next/headers";
import "../../stats/stats.css";
import { DailyChart } from "../../../components/stats/DailyChart";
import { Card, CardContent, CardHeader, CardTitle } from "../../../components/ui/card";
import { Table, TableBody, TableCell, TableRow } from "../../../components/ui/table";
import { VISITOR_KINDS } from "../../../src/lib/visitorKind.js";
import { summarizeAggregates } from "../../../src/lib/visitStats.js";
import { visitAggregates } from "../../../src/services/visitLog.js";

export const dynamic = "force-dynamic";

export const metadata = {
    title: "Audience – Carte des Faisceaux Hertziens",
    robots: { index: false, follow: false },
};

const PERIODS = [7, 30, 90];
const KIND_LABEL = { human: "Humains", ai: "Robots d'IA", search: "Moteurs et réseaux", bot: "Autres robots" };
const KIND_COLOR = { human: "var(--s3)", ai: "var(--s7)", search: "var(--s1)", bot: "var(--s4)" };

const fmt = (v) => v.toLocaleString("fr-FR");
const regionNames = new Intl.DisplayNames(["fr"], { type: "region" });

function countryName(code) {
    try {
        return regionNames.of(code) ?? code;
    } catch {
        return code;
    }
}

function flag(code) {
    return /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : "";
}

const pick = (raw) => (Array.isArray(raw) ? raw[0] : raw);

function siteHosts(requestHost) {
    const hosts = ["carte-fh.fr"];
    if (requestHost) hosts.push(requestHost.replace(/:\d+$/, "").replace(/^www\./, ""));
    try {
        hosts.push(new URL(process.env.NEXT_PUBLIC_BASE_URL).hostname.replace(/^www\./, ""));
    } catch {
        // NEXT_PUBLIC_BASE_URL absent en développement
    }
    return hosts;
}

function Panel({ title, children, className = "" }) {
    return (
        <Card className={`gap-3 shadow-none ${className}`}>
            <CardHeader>
                <CardTitle>
                    <h2 className="m-0 text-sm font-medium text-[var(--ink-2)]">{title}</h2>
                </CardTitle>
            </CardHeader>
            <CardContent>{children}</CardContent>
        </Card>
    );
}

function Ranking({ rows, mono = false, note }) {
    if (!rows.length) return <p className="m-0 py-3 text-sm text-[var(--faint)]">Aucune donnée sur la période.</p>;
    return (
        <>
            <Table className="text-sm">
                <TableBody>
                    {rows.map(([key, label, views]) => (
                        <TableRow key={key}>
                            <TableCell className={`whitespace-normal break-all py-1.5 pl-0 ${mono ? "font-mono text-xs" : ""}`}>{label}</TableCell>
                            <TableCell className="w-16 py-1.5 pr-0 text-right align-top tabular-nums text-[var(--ink-2)]">{fmt(views)}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
            {note && <p className="m-0 mt-2 text-xs text-[var(--faint)]">{note}</p>}
        </>
    );
}

export default async function AdminStatsPage({ searchParams }) {
    const sp = await searchParams;
    const days = PERIODS.includes(Number(pick(sp.days))) ? Number(pick(sp.days)) : 30;
    const kind = VISITOR_KINDS.includes(pick(sp.kind)) ? pick(sp.kind) : "human";
    const hosts = siteHosts((await headers()).get("host"));
    const stats = summarizeAggregates(await visitAggregates(), { days, kind, siteHosts: hosts });
    const perVisitor = stats.uniqueVisitors ? (stats.pageViews / stats.uniqueVisitors).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) : "0";
    const href = (query) => ({ pathname: "/admin/stats", query: { days, kind, ...query } });

    return (
        <div className="stats-root min-h-screen">
            <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
                <header className="flex flex-wrap items-baseline gap-4">
                    <h1 className="m-0 text-2xl font-semibold">Audience</h1>
                    <nav className="flex gap-2 text-sm">
                        {PERIODS.map((p) => (
                            <Link
                                key={p}
                                href={href({ days: p })}
                                className={`rounded-md border px-3 py-1 no-underline ${p === days ? "border-[var(--ink)] bg-[var(--ink)] !text-[var(--plane)]" : "border-[var(--border)] bg-[var(--surface)] !text-[var(--ink-2)]"}`}
                            >
                                {p} j
                            </Link>
                        ))}
                    </nav>
                    <Link href="/" className="ml-auto text-sm text-[var(--ink-2)] no-underline hover:underline">
                        ← Carte
                    </Link>
                </header>

                <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    {VISITOR_KINDS.map((k) => (
                        <Link
                            key={k}
                            href={href({ kind: k })}
                            className="rounded-xl border bg-[var(--surface)] p-4 no-underline"
                            style={{ borderColor: k === kind ? KIND_COLOR[k] : "var(--border)", boxShadow: k === kind ? `inset 0 0 0 1px ${KIND_COLOR[k]}` : undefined }}
                        >
                            <div className="flex items-center gap-2 text-xs text-[var(--ink-2)]">
                                <span className="size-2 rounded-full" style={{ background: KIND_COLOR[k] }} />
                                {KIND_LABEL[k]}
                            </div>
                            <div className="mt-1 text-2xl font-semibold tabular-nums">{fmt(stats.byKind[k].visitors)}</div>
                            <div className="text-xs text-[var(--ink-2)] tabular-nums">{fmt(stats.byKind[k].views)} pages vues</div>
                        </Link>
                    ))}
                </section>

                <Panel title={`${KIND_LABEL[kind]} : ${fmt(stats.uniqueVisitors)} visiteurs, ${fmt(stats.pageViews)} pages vues, ${perVisitor} pages par visiteur`}>
                    <DailyChart data={stats.byDay} color={KIND_COLOR[kind]} />
                </Panel>

                <section className="grid gap-3 md:grid-cols-3">
                    <Panel title="Pages">
                        <Ranking mono rows={stats.topPages.map((p) => [p.path, p.path, p.views])} />
                    </Panel>
                    <Panel title="Pays">
                        <Ranking
                            rows={stats.topCountries.map((c) => [
                                c.country,
                                <>
                                    <span className="mr-2">{flag(c.country)}</span>
                                    {countryName(c.country)}
                                </>,
                                c.views,
                            ])}
                        />
                    </Panel>
                    <Panel title="Provenances">
                        <Ranking
                            mono
                            rows={stats.topReferrers.map((r) => [r.referrer, r.referrer, r.views])}
                            note={stats.internalReferrals > 0 ? `Sans les ${fmt(stats.internalReferrals)} navigations internes au site.` : null}
                        />
                    </Panel>
                </section>

                {stats.topAiBots.length > 0 && (
                    <Panel title="Robots d'IA">
                        <Ranking rows={stats.topAiBots.map((b) => [b.name, b.name, b.views])} />
                    </Panel>
                )}

                <footer className="text-xs text-[var(--faint)]">
                    Pages vues côté serveur, sans cookie ni adresse IP conservée : un visiteur est une empreinte (adresse IP, navigateur) renouvelée
                    chaque jour, si bien qu&apos;un même visiteur revenu deux jours compte deux fois sur la période. Les API, le flux RSS et les visites
                    d&apos;un navigateur déjà passé par cette page ne sont pas comptés.
                </footer>
            </main>
        </div>
    );
}
