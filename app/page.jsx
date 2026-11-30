import { CarteFhClient } from "../components/map/CarteFhClient";
import { legacyMarkup } from "../components/map/legacyMarkup";
import { getPageData } from "../src/services/pageData";
import { readShareParams } from "../src/lib/shareParams";

export const dynamic = "force-dynamic";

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
    const init = readShareParams(await searchParams, data.months);
    const markup = legacyMarkup({ props: data.props, natures: data.natures, date: data.date });
    const config = {
        months: data.months,
        exploitants: data.exploitants,
        natures: Object.fromEntries(data.natures),
        zoneOps: data.zoneOps,
    };
    return <CarteFhClient markup={markup} config={config} init={init} />;
}
