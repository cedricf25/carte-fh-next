"use client";

import {
    BarChart3Icon,
    CheckIcon,
    ChevronDownIcon,
    ChevronLeftIcon,
    ChevronRightIcon,
    ChevronsLeftIcon,
    ChevronsRightIcon,
    DownloadIcon,
    InfoIcon,
    RssIcon,
    Share2Icon,
} from "lucide-react";
import { useState } from "react";
import { FH_BANDS } from "../../src/lib/fhBands.js";
import { feedUrl, linksParams } from "../../src/lib/mapQuery.js";
import { monthLabel, stepMonth } from "../../src/lib/months.js";
import { DEFAULT_COLOR, ZONES } from "../../src/lib/operatorData.js";
import { zoneOperators } from "../../src/lib/operators.js";
import { ZONE_BOUNDS } from "../../src/lib/zones.js";
import { cn } from "../../src/lib/utils";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "../ui/alert-dialog";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible";
import { Label } from "../ui/label";
import { RadioGroup, RadioGroupItem } from "../ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Separator } from "../ui/separator";
import { Switch } from "../ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { IconButton } from "./IconButton.jsx";
import { useFilters, useUi } from "./store.jsx";

function Swatch({ color }) {
    return <span className="inline-block size-3 shrink-0 rounded-sm border border-black/15" style={{ backgroundColor: color }} />;
}

function CheckRow({ id, checked, onChange, disabled, children }) {
    return (
        <Label htmlFor={id} className={cn("flex cursor-pointer items-center gap-2 py-0.5 font-normal", disabled && "cursor-default opacity-50")}>
            <Checkbox id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} />
            {children}
        </Label>
    );
}

/** Section repliable du panneau. */
function Section({ title, defaultOpen = false, right, children, className }) {
    const [open, setOpen] = useState(defaultOpen);
    return (
        <Collapsible open={open} onOpenChange={setOpen} className={className}>
            <div className="flex items-center gap-2">
                <CollapsibleTrigger className="flex flex-1 items-center gap-1.5 py-1 text-left text-sm font-medium hover:text-foreground/80">
                    <ChevronDownIcon className={cn("size-4 text-muted-foreground transition-transform", !open && "-rotate-90")} />
                    {title}
                </CollapsibleTrigger>
                {right}
            </div>
            <CollapsibleContent className="pt-1 pl-5.5">{children}</CollapsibleContent>
        </Collapsible>
    );
}

function AllNone({ onAll, onNone, all = "Tous", none = "Aucun" }) {
    return (
        <div className="mb-1 flex gap-1">
            <Button variant="outline" size="xs" className="h-6 px-2 text-xs" onClick={onAll}>
                {all}
            </Button>
            <Button variant="outline" size="xs" className="h-6 px-2 text-xs" onClick={onNone}>
                {none}
            </Button>
        </div>
    );
}

/** Liste de cases d'un filtre (propriétaires, natures), avec Tous / Aucun. */
function SetFilter({ title, stateKey, entries, all, none }) {
    const { state, dispatch } = useFilters();
    const ids = entries.map(([id]) => id);
    return (
        <Section title={title}>
            <AllNone
                all={all}
                none={none}
                onAll={() => dispatch({ type: "setMany", key: stateKey, ids, value: true })}
                onNone={() => dispatch({ type: "setMany", key: stateKey, ids, value: false })}
            />
            <div className="max-h-56 overflow-y-auto pr-1">
                {entries.map(([id, label]) => (
                    <CheckRow key={id} id={`${stateKey}-${id}`} checked={state[stateKey].has(id)} onChange={() => dispatch({ type: "toggle", key: stateKey, id })}>
                        {label}
                    </CheckRow>
                ))}
            </div>
        </Section>
    );
}

const METRO = "fr_metro";
const OVERSEAS = Object.entries(ZONES).filter(([id]) => id !== METRO);

/** Choix du territoire, toujours visible : replié dans le panneau, l'outre-mer passait inaperçu. */
function ZoneSelect() {
    const { state, dispatch, operators, page } = useFilters();
    const { map } = useUi();
    const choose = (zone) => {
        dispatch({ type: "zone", zone, list: zoneOperators(operators, zone, page.zoneOps) });
        map?.fitBounds(ZONE_BOUNDS[zone]);
    };
    const metro = state.zone === METRO;
    return (
        <div role="group" aria-label="Territoire" className="flex gap-1.5">
            <Button variant={metro ? "default" : "outline"} size="sm" aria-pressed={metro} onClick={() => choose(METRO)}>
                Métropole
            </Button>
            {/* Valeur vide en métropole : la liste affiche alors « Outre-mer ». */}
            <Select value={metro ? "" : state.zone} onValueChange={choose}>
                <SelectTrigger
                    size="sm"
                    aria-label="Outre-mer"
                    className={cn("min-w-0 flex-1 data-[placeholder]:text-foreground", !metro && "border-primary bg-primary text-primary-foreground [&_svg]:!text-primary-foreground")}
                >
                    <SelectValue placeholder="Outre-mer" />
                </SelectTrigger>
                <SelectContent position="popper" className="z-[1000]">
                    {OVERSEAS.map(([id, z]) => (
                        <SelectItem key={id} value={id}>
                            {z.name}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    );
}

function DateNav() {
    const { state, dispatch, page, query } = useFilters();
    const { view } = useUi();
    const months = page.months;
    const i = months.indexOf(state.date);
    const go = (step) => dispatch({ type: "set", key: "date", value: stepMonth(months, state.date, step) });
    const first = i <= 0;
    const last = i === -1 || i === months.length - 1;
    // Export des liaisons affichées, mêmes filtres, emprise et limitation que la carte.
    const geojson = view ? `/api/liens?${linksParams(query, view)}&format=geojson` : undefined;
    return (
        <div className="space-y-1.5">
            <div className="flex items-center gap-1">
                <IconButton label="Année précédente" disabled={first} onClick={() => go(-12)}>
                    <ChevronsLeftIcon />
                </IconButton>
                <IconButton label="Mois précédent (flèche gauche)" disabled={first} onClick={() => go(-1)}>
                    <ChevronLeftIcon />
                </IconButton>
                <Select value={state.date} onValueChange={(value) => dispatch({ type: "set", key: "date", value })}>
                    <SelectTrigger className="h-8 flex-1 justify-center gap-1 font-medium tabular-nums" aria-label="Mois">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="z-[1000] max-h-72">
                        {[...months].reverse().map((m) => (
                            <SelectItem key={m} value={m} className="tabular-nums">
                                {monthLabel(m)}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <IconButton label="Mois suivant (flèche droite)" disabled={last} onClick={() => go(1)}>
                    <ChevronRightIcon />
                </IconButton>
                <IconButton label="Année suivante" disabled={last} onClick={() => go(12)}>
                    <ChevronsRightIcon />
                </IconButton>
            </div>
            <a href={geojson} download className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground" title="Liaisons affichées, avec les filtres en cours">
                <DownloadIcon className="size-3.5" />
                Exporter en GeoJSON
            </a>
        </div>
    );
}

function ChangesSection() {
    const { state, dispatch, selection } = useFilters();
    const { changesInfo } = useUi();
    const r = changesInfo?.data;
    const plural = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;
    return (
        <div className="space-y-1.5">
            <div className="flex items-center gap-2">
                <Switch id="changes" checked={state.changes} onCheckedChange={(value) => dispatch({ type: "set", key: "changes", value })} />
                <Label htmlFor="changes" className="flex-1 font-normal" title="Liaisons ajoutées, démontées ou modifiées depuis le mois importé précédent">
                    Nouveautés du mois
                </Label>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <a href={feedUrl(selection.all ? null : selection.adm, state.zone)} target="_blank" rel="noreferrer" className="rounded-sm p-1 text-muted-foreground hover:text-foreground" aria-label="Flux Atom">
                            <RssIcon className="size-4" />
                        </a>
                    </TooltipTrigger>
                    <TooltipContent>Flux Atom des nouveautés (exploitants et zone choisis)</TooltipContent>
                </Tooltip>
            </div>
            {state.changes && changesInfo && (
                <div className="rounded-md bg-muted/60 px-2 py-1.5 text-xs text-muted-foreground">
                    {changesInfo.loading && "Chargement…"}
                    {changesInfo.error && "Nouveautés indisponibles"}
                    {r && !r.totals && `Pas de mois importé avant ${monthLabel(r.month)} : rien à comparer.`}
                    {r?.totals && (
                        <>
                            <div>
                                {monthLabel(r.month)} comparé à {monthLabel(r.prev)}
                            </div>
                            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-medium">
                                <span className="text-[#1a9641]">{plural(r.totals.added, "ajoutée")}</span>
                                <span className="text-[#d7191c]">{plural(r.totals.removed, "démontée")}</span>
                                <span className="text-[#f07c00]">{plural(r.totals.modified, "modifiée")}</span>
                            </div>
                            {r.limited && <div className="mt-1 text-warning">Trop de changements dans la vue : affichage partiel, zoomez.</div>}
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

function OperatorsSection() {
    const { state, dispatch, list, operators } = useFilters();
    const toggle = (id) => dispatch({ type: "toggle", key: "checked", id });
    return (
        <div>
            {list.main.map((id) => {
                const g = operators.get(id);
                return (
                    <CheckRow key={id} id={`op-${id}`} checked={state.checked.has(id)} onChange={() => toggle(id)}>
                        <Swatch color={g.color} />
                        {g.legend}
                    </CheckRow>
                );
            })}
            {list.other.length > 0 && (
                <Section
                    title={
                        <span className="flex items-center gap-2 font-normal">
                            <Swatch color={DEFAULT_COLOR} />
                            Autres ({list.other.length})
                        </span>
                    }
                    right={<Checkbox checked={state.othersOn} onCheckedChange={(value) => dispatch({ type: "set", key: "othersOn", value: Boolean(value) })} aria-label="Afficher les autres exploitants" />}
                    className="-ml-0.5"
                >
                    <AllNone
                        onAll={() => dispatch({ type: "setMany", key: "checked", ids: list.other, value: true })}
                        onNone={() => dispatch({ type: "setMany", key: "checked", ids: list.other, value: false })}
                    />
                    <div className="max-h-56 overflow-y-auto pr-1">
                        {list.other.map((id) => (
                            <CheckRow key={id} id={`op-${id}`} checked={state.checked.has(id)} disabled={!state.othersOn} onChange={() => toggle(id)}>
                                {operators.get(id).legend}
                            </CheckRow>
                        ))}
                    </div>
                </Section>
            )}
        </div>
    );
}

function TriState({ label, value, onChange, name }) {
    return (
        <div className="py-1">
            <div className="mb-1 text-xs text-muted-foreground">{label}</div>
            <RadioGroup value={value} onValueChange={onChange} className="flex gap-4">
                {[
                    ["yes", "Oui"],
                    ["no", "Non"],
                    ["any", "Tout"],
                ].map(([v, text]) => (
                    <Label key={v} htmlFor={`${name}-${v}`} className="flex cursor-pointer items-center gap-1.5 font-normal">
                        <RadioGroupItem id={`${name}-${v}`} value={v} />
                        {text}
                    </Label>
                ))}
            </RadioGroup>
        </div>
    );
}

function FiltersSection() {
    const { state, dispatch, page } = useFilters();
    const set = (key) => (value) => dispatch({ type: "set", key, value });
    const toggleBand = (bit) => dispatch({ type: "set", key: "bands", value: state.bands ^ (1 << bit) });
    return (
        <Section title="Filtrage">
            <TriState name="active" label="Liens activés" value={state.active} onChange={set("active")} />
            <TriState name="resolved" label="Liens résolus" value={state.resolved} onChange={set("resolved")} />
            <CheckRow id="mobile-only" checked={state.mobileOnly} onChange={(v) => set("mobileOnly")(Boolean(v))}>
                Extrémité sur un site mobile
            </CheckRow>
            <Separator className="my-1.5" />
            <Section title="Bandes de fréquences">
                <AllNone all="Toutes" none="Aucune" onAll={() => set("bands")(0xffff)} onNone={() => set("bands")(0)} />
                <div className="grid grid-cols-2 gap-x-2">
                    {FH_BANDS.map((b) => (
                        <CheckRow key={b.bit} id={`band-${b.bit}`} checked={Boolean(state.bands & (1 << b.bit))} onChange={() => toggleBand(b.bit)}>
                            {b.label}
                        </CheckRow>
                    ))}
                </div>
            </Section>
            <SetFilter title="Propriétaires des supports" stateKey="props" entries={page.props} />
            <SetFilter title="Nature des supports" stateKey="nats" entries={page.natures} all="Toutes" none="Aucune" />
        </Section>
    );
}

const LIMITS = [
    [150, "Jusqu'à 150 supports"],
    [300, "Jusqu'à 300 supports"],
    [600, "Jusqu'à 600 supports"],
    [0, "Pas de limite"],
];

function DisplaySection() {
    const { state, dispatch } = useFilters();
    const [confirm, setConfirm] = useState(false);
    const setLimit = (v) => {
        const n = Number(v);
        if (n === 0) setConfirm(true);
        else dispatch({ type: "set", key: "limit", value: n });
    };
    return (
        <Section title="Affichage">
            <RadioGroup value={String(state.limit)} onValueChange={setLimit} className="gap-1">
                {LIMITS.map(([n, text]) => (
                    <Label key={n} htmlFor={`limit-${n}`} className="flex cursor-pointer items-center gap-2 font-normal">
                        <RadioGroupItem id={`limit-${n}`} value={String(n)} />
                        {text}
                    </Label>
                ))}
            </RadioGroup>
            <div className="mt-2 flex items-center gap-2">
                <Switch id="show-supports" checked={state.showSupports} onCheckedChange={(value) => dispatch({ type: "set", key: "showSupports", value })} />
                <Label htmlFor="show-supports" className="font-normal">
                    Afficher les supports
                </Label>
            </div>
            <AlertDialog open={confirm} onOpenChange={setConfirm}>
                <AlertDialogContent className="z-[1100]">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Afficher tous les supports ?</AlertDialogTitle>
                        <AlertDialogDescription>Ce choix peut ralentir fortement la navigation.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Annuler</AlertDialogCancel>
                        <AlertDialogAction onClick={() => dispatch({ type: "set", key: "limit", value: 0 })}>Continuer</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Section>
    );
}

function CopyLinkButton() {
    const [copied, setCopied] = useState(false);
    const copy = () => {
        const url = window.location.href;
        const done = () => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        };
        // Sans presse-papiers (page non sécurisée), le lien est proposé à copier à la main.
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(done, () => window.prompt("Lien de cette vue :", url));
        else window.prompt("Lien de cette vue :", url);
    };
    return (
        <IconButton label={copied ? "Lien copié" : "Copier le lien de cette vue"} onClick={copy}>
            {copied ? <CheckIcon className="text-success" /> : <Share2Icon />}
        </IconButton>
    );
}

/** Panneau de gauche ; tiroir en bas d'écran sur téléphone. */
export function ControlPanel() {
    const { panelOpen, setPanelOpen, setCreditsOpen } = useUi();
    return (
        <div
            className={cn(
                "absolute z-[700] flex flex-col overflow-hidden border bg-background/95 shadow-lg backdrop-blur",
                "inset-x-0 bottom-0 max-h-[60dvh] rounded-t-xl md:inset-x-auto md:top-2.5 md:bottom-auto md:left-2.5 md:max-h-[calc(100dvh-20px)] md:w-80 md:rounded-xl",
            )}
        >
            <div className="flex items-center gap-0.5 border-b py-1 pr-1 pl-3">
                <button type="button" className="flex-1 text-left text-sm font-semibold" onClick={() => setPanelOpen((v) => !v)}>
                    Faisceaux hertziens
                </button>
                <CopyLinkButton />
                <IconButton label="Statistiques" href="/stats">
                    <BarChart3Icon />
                </IconButton>
                <IconButton label="À propos" onClick={() => setCreditsOpen(true)}>
                    <InfoIcon />
                </IconButton>
                <IconButton label={panelOpen ? "Replier le panneau" : "Déplier le panneau"} onClick={() => setPanelOpen((v) => !v)}>
                    <ChevronDownIcon className={cn("transition-transform", panelOpen ? "md:rotate-180" : "rotate-180 md:rotate-0")} />
                </IconButton>
            </div>
            <div className={cn("px-3 py-2", panelOpen && "border-b")}>
                <ZoneSelect />
            </div>
            {panelOpen && (
                <div className="space-y-3 overflow-y-auto p-3 text-sm">
                    <DateNav />
                    <Separator />
                    <ChangesSection />
                    <Separator />
                    <OperatorsSection />
                    <Separator />
                    <FiltersSection />
                    <DisplaySection />
                </div>
            )}
        </div>
    );
}
