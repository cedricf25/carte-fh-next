"use client";

import { useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { useFilters, useUi } from "./store.jsx";

const SEEN_KEY = "carteFh.creditsSeen";

const A = ({ href, children }) => (
    <a href={href} target="_blank" rel="noreferrer" className="font-medium text-foreground underline underline-offset-2">
        {children}
    </a>
);

/** À propos : ouvert à la première visite seulement, puis par le bouton ⓘ. */
export function CreditsDialog() {
    const { creditsOpen, setCreditsOpen } = useUi();
    const { page } = useFilters();
    useEffect(() => {
        try {
            if (!localStorage.getItem(SEEN_KEY)) {
                localStorage.setItem(SEEN_KEY, "1");
                setCreditsOpen(true);
            }
        } catch {
            // Stockage indisponible (navigation privée stricte) : pas d'ouverture automatique.
        }
    }, [setCreditsOpen]);
    return (
        <Dialog open={creditsOpen} onOpenChange={setCreditsOpen}>
            <DialogContent className="z-[1100] max-h-[85dvh] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Carte des Faisceaux Hertziens</DialogTitle>
                    <DialogDescription>Liaisons hertziennes des opérateurs, reconstituées à partir des données ouvertes de l&apos;ANFR.</DialogDescription>
                </DialogHeader>
                <div className="space-y-3 text-sm text-muted-foreground">
                    <p>
                        <b className="text-foreground">carte-fh.fr</b> est un fork de la <A href="https://carte-fh.lafibre.info/">Carte des Faisceaux Hertziens</A> créée par{" "}
                        <A href="https://twitter.com/buchanan_">@buchanan_</A> et hébergée par <A href="https://lafibre.info/">lafibre.info</A> (code source d&apos;origine :{" "}
                        <A href="https://github.com/buchanan-fh/carte-fh">github.com/buchanan-fh/carte-fh</A>).
                    </p>
                    <p>
                        Écrite à l&apos;origine en PHP, l&apos;application a été entièrement réécrite en React (Next.js). La carte et ses règles d&apos;affichage sont
                        reprises de l&apos;original, avec en plus l&apos;historique des exports mensuels, les nouveautés de chaque mois et les sites mobiles présents sur les
                        supports.
                    </p>
                    <p>
                        Ce site est mis à disposition selon les termes de la{" "}
                        <A href="https://creativecommons.org/licenses/by-sa/4.0/">licence Creative Commons Attribution - Partage dans les Mêmes Conditions 4.0 International</A>, comme la
                        carte d&apos;origine.
                    </p>
                    <p>
                        Données :{" "}
                        <A href="https://www.data.gouv.fr/fr/datasets/donnees-sur-les-installations-radioelectriques-de-plus-de-5-watts-1/">installations radioélectriques de plus de 5 watts</A>{" "}
                        publiées par l&apos;ANFR sur data.gouv.fr (voir aussi <A href="https://www.cartoradio.fr">Cartoradio</A>), données d&apos;export du {page.date}. L&apos;ANFR ne
                        publie que des antennes : les liaisons sont reconstituées en appariant les antennes d&apos;un même exploitant qui pointent l&apos;une vers l&apos;autre. Profils
                        altimétriques et recherche de lieu : <A href="https://geoservices.ign.fr/">IGN Géoplateforme</A>.
                    </p>
                    <p>
                        Remerciements de l&apos;auteur d&apos;origine à <A href="https://twitter.com/MarinMoulinier">Marin</A>, <A href="https://twitter.com/_GaLaK_">Nicolas</A>,{" "}
                        <A href="https://twitter.com/Network_Addict">Thomas</A>, <A href="https://twitter.com/lafibreinfo">Vivien</A>, <A href="https://twitter.com/Chairdan">Vince</A> et
                        fkin007 pour leur collaboration.
                    </p>
                    <a rel="license" href="https://creativecommons.org/licenses/by-sa/4.0/" className="inline-block">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img alt="Licence Creative Commons" src="/88x31.png" width={88} height={31} />
                    </a>
                </div>
            </DialogContent>
        </Dialog>
    );
}
