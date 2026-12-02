export async function main(ns: NS) {
    const params = []
    if (ns.getServerMaxRam("home") > 128)
        params.push("sing")
    ns.spawn("master.ts", {spawnDelay: 200}, ...params)
}