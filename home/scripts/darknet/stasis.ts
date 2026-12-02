const WORM_SCRIPT_NAME = "/scripts/darknet/worm.ts"

export async function main(ns: NS) {
    await ns.dnet.setStasisLink(true);
    ns.spawn(WORM_SCRIPT_NAME, {spawnDelay: 100, preventDuplicates: true})
}