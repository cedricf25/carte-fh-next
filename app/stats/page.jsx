import Link from "next/link";
import "./stats.css";
import { Legend, MAX_GAP, TimeChart } from "../../components/stats/TimeChart";
import { Card as UiCard, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../components/ui/table";
import { fmtDelta, fmtInt, fmtKm, fmtMonth, fmtMonthLong, fmtPct, fromMonth } from "../../components/stats/format.js";
import { listMonths } from "../../src/services/snapshotStore.js";
import { getStatsSeries } from "../../src/services/statsStore.js";
import { OTHERS, bandShareSeries, operatorSeries, splitOnGaps } from "../../src/lib/statsSeries.js";

export const dynamic = "force-dynamic";

export const metadata = {
    title: "Statistiques – Carte des Faisceaux Hertziens",
    description: "Évolution des faisceaux hertziens déclarés à l'ANFR depuis 2015 : liaisons, exploitants, bandes de fréquences, longueur des bonds.",
};

const TOP_OPERATORS = 8;
const OPERATOR_COLORS = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s6)", "var(--s7)", "var(--s8)"];
const E_BAND = 15;
const TABLE_ROWS = 15;

function Card({ title, subtitle, children, className = "" }) {
    return (
        <UiCard className={`gap-4 shadow-none ${className}`}>
            <CardHeader>
                <CardTitle>
                    <h2>{title}</h2>
                </CardTitle>
                {subtitle && <CardDescription>{subtitle}</CardDescription>}
            </CardHeader>
            <CardContent>{children}</CardContent>
        </UiCard>
    );
}

function DataTable({ head, rows, summary = "Voir les données" }) {
    return (
        <details className="mt-3 text-sm">
            <summary>{summary}</summary>
            <Table className="mt-2 text-xs tabular-nums">
                <TableHeader>
                    <TableRow>
                        {head.map((h, i) => (
                            <TableHead key={h} className={i ? "text-right" : "text-left"}>
                                {h}
                            </TableHead>
                        ))}
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.map((r) => (
                        <TableRow key={r[0]}>
                            {r.map((c, i) => (
                                <TableCell key={i} className={i ? "text-right" : "text-left"}>
                                    {c}
                                </TableCell>
                            ))}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </details>
    );
}

function StatTile({ label, value, delta, since }) {
    return (
        <UiCard className="gap-1 px-4 py-3 shadow-none">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="text-2xl font-semibold tabular-nums">{value}</div>
            {since && <div className="text-xs text-[var(--faint)]">{delta === "=" ? `Stable depuis ${since}` : `${delta} depuis ${since}`}</div>}
        </UiCard>
    );
}

function Empty() {
    return (
        <Card title="Aucune statistique disponible">
            <p className="m-0 text-sm text-[var(--ink-2)]">
                Importer un export ANFR (<code>npm run import:anfr</code>) ou calculer les statistiques des mois déjà importés (
                <code>npm run stats</code>).
            </p>
        </Card>
    );
}

function BandMultiples({ series }) {
    const { bands, rows } = bandShareSeries(series);
    const months = rows.map((r) => r.month);
    const max = Math.max(...rows.flatMap((r) => Object.values(r.values)));
    // Échelle commune : des petits multiples à échelles différentes feraient croire
    // qu'une bande marginale pèse autant qu'une bande majeure.
    const yMax = Math.ceil((max * 100) / 5) * 5 / 100 || 0.05;
    return (
        <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 lg:grid-cols-5">
            {bands.map((b) => {
                const values = rows.map((r) => r.values[b.bit]);
                const emphasis = b.bit === E_BAND;
                const color = emphasis ? "var(--s1)" : "var(--other)";
                return (
                    <li key={b.bit} className={`rounded-lg border border-solid p-3 ${emphasis ? "border-[var(--s1)]" : "border-[var(--border)]"}`}>
                        <div className="flex items-baseline justify-between gap-2">
                            <span className="text-xs font-semibold text-[var(--ink-2)]">{b.label}</span>
                            <span className="text-sm font-semibold">{fmtPct(values.at(-1))}</span>
                        </div>
                        <div className="mt-2">
                            <TimeChart
                                months={months}
                                series={[{ key: b.bit, label: b.label, color, values }]}
                                formatY={(v) => fmtPct(v, 0)}
                                formatValue={(v) => fmtPct(v)}
                                label={`Part de la bande ${b.label}`}
                                height={56}
                                area
                                compact
                                yMax={yMax}
                            />
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}

function OperatorTable({ latest, previous, colors }) {
    const prevLinks = new Map(previous?.operators.map((o) => [o.id, o.links]) ?? []);
    const ops = latest.operators.filter((o) => o.links > 0 || o.unpaired > 0);
    const row = (o) => (
        <TableRow key={o.id}>
            <TableCell className="text-left">
                <span className="inline-flex items-center gap-2">
                    <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: colors.get(o.id) ?? "transparent" }} />
                    {o.name}
                </span>
            </TableCell>
            <TableCell className="text-right">{fmtInt(o.links)}</TableCell>
            <TableCell className="text-right">{fmtPct(latest.links ? o.links / latest.links : null)}</TableCell>
            {previous && <TableCell className="text-right text-[var(--ink-2)]">{fmtDelta(o.links - (prevLinks.get(o.id) ?? 0))}</TableCell>}
            <TableCell className="text-right">{fmtInt(o.km)}</TableCell>
            <TableCell className="text-right">{fmtKm(o.meanKm)}</TableCell>
            <TableCell className="text-right">{fmtPct(o.links ? o.active / o.links : null, 0)}</TableCell>
            <TableCell className="text-right">{fmtInt(o.unpaired)}</TableCell>
        </TableRow>
    );
    const head = (
        <TableHeader>
            <TableRow>
                <TableHead className="text-left">Exploitant</TableHead>
                <TableHead className="text-right">Liaisons</TableHead>
                <TableHead className="text-right">Part</TableHead>
                {previous && <TableHead className="text-right">{`Depuis ${fmtMonth(previous.month)}`}</TableHead>}
                <TableHead className="text-right">Km cumulés</TableHead>
                <TableHead className="text-right">Bond moyen</TableHead>
                <TableHead className="text-right">Actives</TableHead>
                <TableHead className="text-right">Sans vis-à-vis</TableHead>
            </TableRow>
        </TableHeader>
    );
    return (
        <>
            <Table className="tabular-nums">
                {head}
                <TableBody>{ops.slice(0, TABLE_ROWS).map(row)}</TableBody>
            </Table>
            {ops.length > TABLE_ROWS && (
                <details className="mt-3 text-sm">
                    <summary>{`Afficher les ${ops.length - TABLE_ROWS} autres exploitants`}</summary>
                    <Table className="mt-2 tabular-nums">
                        {head}
                        <TableBody>{ops.slice(TABLE_ROWS).map(row)}</TableBody>
                    </Table>
                </details>
            )}
        </>
    );
}

export default async function StatsPage() {
    const series = await getStatsSeries();
    const imported = await listMonths();
    const computed = new Set(series.map((s) => s.month));
    const missing = imported.filter((m) => !computed.has(m));

    const latest = series.at(-1);
    const previous = series.at(-2);
    const first = series[0];
    const months = series.map((s) => s.month);

    let body = <Empty />;
    if (latest) {
        const ops = operatorSeries(series, TOP_OPERATORS);
        const colors = new Map(ops.operators.map((o, i) => [o.id, OPERATOR_COLORS[i]]));
        const opLines = [
            ...ops.operators.map((o, i) => ({ key: o.id, label: o.name, color: OPERATOR_COLORS[i], values: ops.rows.map((r) => r.values[o.id]) })),
            { key: OTHERS, label: "Autres", color: "var(--other)", values: ops.rows.map((r) => r.values[OTHERS]) },
        ];
        const lengthLines = [
            { key: "mean", label: "Longueur moyenne", color: "var(--s1)", values: series.map((s) => s.meanKm) },
            { key: "median", label: "Longueur médiane", color: "var(--s2)", values: series.map((s) => s.medianKm) },
        ];
        const eFirst = first.links ? (first.bands.find((b) => b.bit === E_BAND)?.links ?? 0) / first.links : null;
        const eLast = latest.links ? (latest.bands.find((b) => b.bit === E_BAND)?.links ?? 0) / latest.links : null;
        const since = previous ? fmtMonth(previous.month) : null;

        body = (
            <>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <StatTile label="Liaisons appariées" value={fmtInt(latest.links)} delta={fmtDelta(latest.links - previous?.links)} since={since} />
                    <StatTile
                        label="Taux d'appariement"
                        value={fmtPct(latest.pairingRate)}
                        delta={`${fmtDelta((latest.pairingRate - previous?.pairingRate) * 100, (v) => v.toLocaleString("fr-FR", { maximumFractionDigits: 1 }))} pt`}
                        since={since}
                    />
                    <StatTile label="Longueur moyenne d'un bond" value={fmtKm(latest.meanKm)} delta={fmtDelta(latest.meanKm - previous?.meanKm, fmtKm)} since={since} />
                    <StatTile label="Liaisons en service" value={fmtPct(latest.activeShare)} />
                </div>
                <p className="m-0 text-xs text-[var(--faint)]">
                    {`${fmtInt(latest.antennas)} antennes FH, dont ${fmtInt(latest.unpaired)} sans vis-à-vis ; ${fmtInt(latest.totalKm)} km de bonds cumulés (export du ${new Date(latest.date).toLocaleDateString("fr-FR", { timeZone: "UTC" })}).`}
                </p>

                <Card title="Liaisons appariées" subtitle="Nombre de liaisons reconstituées chaque mois">
                    <TimeChart
                        months={months}
                        series={[{ key: "links", label: "Liaisons", color: "var(--s1)", values: series.map((s) => s.links) }]}
                        formatY={fmtInt}
                        label="Liaisons appariées"
                        area
                    />
                    <DataTable
                        head={["Mois", "Liaisons", "Antennes", "Sans vis-à-vis"]}
                        rows={series.map((s) => [fmtMonthLong(s.month), fmtInt(s.links), fmtInt(s.antennas), fmtInt(s.unpaired)])}
                    />
                </Card>

                <Card title="Liaisons par exploitant" subtitle={`Les ${ops.operators.length} principaux exploitants (à leur plus haut sur la période), les autres cumulés`}>
                    <TimeChart months={months} series={opLines} formatY={fmtInt} label="Liaisons par exploitant" height={260} endLabels />
                    <Legend series={opLines} />
                    <DataTable
                        head={["Mois", ...opLines.map((s) => s.label)]}
                        rows={series.map((s, i) => [fmtMonthLong(s.month), ...opLines.map((l) => fmtInt(l.values[i]))])}
                    />
                </Card>

                <Card
                    title="Part de chaque bande de fréquences"
                    subtitle={
                        eLast === null
                            ? "Échelle commune à toutes les bandes."
                            : `La bande E (70/80 GHz) porte ${fmtPct(eLast)} des liaisons en ${fmtMonthLong(latest.month)}${
                                  series.length > 1 && eFirst !== null ? `, contre ${fmtPct(eFirst)} en ${fmtMonthLong(first.month)}` : ""
                              }. Échelle commune à toutes les bandes.`
                    }
                >
                    <BandMultiples series={series} />
                    <DataTable
                        head={["Bande", "Liaisons", "Part", "Longueur moyenne", "Longueur médiane"]}
                        summary={`Détail par bande en ${fmtMonthLong(latest.month)}`}
                        rows={latest.bands.map((b) => [b.label, fmtInt(b.links), fmtPct(b.links / latest.links), fmtKm(b.meanKm), fmtKm(b.medianKm)])}
                    />
                </Card>

                <div className="grid gap-6 lg:grid-cols-2">
                    <Card title="Longueur des bonds" subtitle="Distance entre les deux extrémités d'une liaison">
                        <TimeChart months={months} series={lengthLines} formatY={(v) => `${v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km`} formatValue={fmtKm} label="Longueur des bonds" height={180} />
                        <Legend series={lengthLines} />
                        <DataTable
                            head={["Mois", "Moyenne", "Médiane"]}
                            rows={series.map((s) => [fmtMonthLong(s.month), fmtKm(s.meanKm), fmtKm(s.medianKm)])}
                        />
                    </Card>
                    <Card title="Taux d'appariement" subtitle="Part des antennes FH dont le vis-à-vis a été retrouvé">
                        <TimeChart
                            months={months}
                            series={[{ key: "rate", label: "Taux d'appariement", color: "var(--s1)", values: series.map((s) => s.pairingRate) }]}
                            formatY={(v) => fmtPct(v, 0)}
                            formatValue={(v) => fmtPct(v)}
                            label="Taux d'appariement"
                            height={180}
                            yMax={1}
                        />
                        <DataTable
                            head={["Mois", "Taux d'appariement", "Liaisons en service"]}
                            rows={series.map((s) => [fmtMonthLong(s.month), fmtPct(s.pairingRate), fmtPct(s.activeShare)])}
                        />
                    </Card>
                </div>

                <Card title={`Exploitants en ${fmtMonthLong(latest.month)}`} subtitle="Liaisons appariées, kilomètres de bonds cumulés et antennes restées sans vis-à-vis">
                    <OperatorTable latest={latest} previous={previous} colors={colors} />
                </Card>
            </>
        );
    }

    return (
        <div className="stats-root min-h-screen">
            <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
                <header className="flex flex-col gap-3">
                    <Link href="/" className="w-fit text-sm text-[var(--ink-2)] no-underline hover:underline">
                        ← Retour à la carte
                    </Link>
                    <div>
                        <h1 className="m-0 text-2xl font-semibold sm:text-3xl">Statistiques des faisceaux hertziens</h1>
                        {latest && (
                            <p className="m-0 mt-1 text-sm text-[var(--ink-2)]">
                                {months.length > 1
                                    ? `Liaisons reconstituées à partir de ${months.length} exports ANFR, ${fromMonth(first.month)} à ${fmtMonthLong(latest.month)}.`
                                    : `Liaisons reconstituées à partir de l'export ANFR ${fromMonth(latest.month)}.`}
                            </p>
                        )}
                    </div>
                </header>
                {body}
                <footer className="flex flex-col gap-1 text-xs text-[var(--faint)]">
                    <p className="m-0">
                        L&apos;ANFR ne publie que des antennes : une liaison est reconstituée en appariant deux antennes d&apos;un même exploitant qui
                        pointent l&apos;une vers l&apos;autre. Une liaison déclarée dans plusieurs bandes est comptée dans la plus haute.
                        {splitOnGaps(months, MAX_GAP).gaps.length > 0 && " Un trait estompé enjambe des mois absents de la série."}
                    </p>
                    {missing.length > 0 && <p className="m-0">{`${missing.length} mois importé(s) sans statistiques (${missing.join(", ")}) : lancer npm run stats.`}</p>}
                </footer>
            </main>
        </div>
    );
}
