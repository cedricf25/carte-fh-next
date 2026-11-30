// Le projet n'a pas d'alias de chemin : après `npx shadcn add`, les imports générés
// (`@/…`, ou `cn` quand la CLI résout mal l'alias des utilitaires) deviennent relatifs.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = "components/ui";
for (const name of readdirSync(dir).filter((f) => f.endsWith(".jsx"))) {
    const file = join(dir, name);
    const src = readFileSync(file, "utf8");
    const out = src
        .replace(/from "(cn|@\/src\/lib\/utils)"/g, 'from "../../src/lib/utils"')
        .replace(/from "@\/components\/ui\/([^"]+)"/g, 'from "./$1"');
    if (out !== src) writeFileSync(file, out);
}
