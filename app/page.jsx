import { MapPage } from "../components/map/MapPage";
import { getPageData } from "../src/services/pageData";
import { readShareParams } from "../src/lib/shareParams";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }) {
    const data = await getPageData();
    if (!data) {
        return (
            <main className="p-8">
                <h1 className="text-xl font-bold">Carte des Faisceaux Hertziens</h1>
                <p className="mt-2">Aucune donnée ANFR importée : lancer `npm run import:anfr`.</p>
            </main>
        );
    }
    const init = readShareParams(await searchParams, data.months);
    return <MapPage page={data} init={init} />;
}
