import { CarteFhClient } from "../components/map/CarteFhClient";
import { legacyMarkup } from "../components/map/legacyMarkup";
import { getPageData } from "../src/services/pageData";
import { ZONE_BOUNDS } from "../src/lib/zones";

export const dynamic = "force-dynamic";

// Paramètres d'URL de la carte d'origine (liens partagés) : on ne laisse passer
// que des valeurs connues, l'original les recopiait sans contrôle dans la page.
function readInit(params) {
    const zone = Object.hasOwn(ZONE_BOUNDS, params.zone) ? params.zone : "fr_metro";
    const opInit = /^\d+(\|\d+)*$/.test(params.op_init || "") ? params.op_init : null;
    const noSupInit = /^\d{1,9}$/.test(params.no_sup_init || "") ? Number(params.no_sup_init) : null;
    return { zone, opInit, noSupInit };
}

export default async function Page({ searchParams }) {
    const data = await getPageData();
    if (!data) {
        return (
            <main className="p-8 font-sans">
                <h1 className="text-xl font-bold">Carte des Faisceaux Hertziens</h1>
                <p className="mt-2">Aucune donnée ANFR importée : lancer `npm run import:anfr`.</p>
            </main>
        );
    }
    const init = readInit(await searchParams);
    const markup = legacyMarkup({ props: data.props, natures: data.natures, date: data.date });
    const config = {
        months: data.months,
        exploitants: data.exploitants,
        natures: Object.fromEntries(data.natures),
        zoneOps: data.zoneOps,
    };
    return <CarteFhClient markup={markup} config={config} init={init} />;
}
