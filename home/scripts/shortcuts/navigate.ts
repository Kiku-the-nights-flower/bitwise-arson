import {getNetwork, getPath} from "../library"

export async function main(ns: NS) {
    const target = ns.args[0];
    const path = getPath(ns, target.toString())

    if (!path)
        throw new Error("YEET")
    for (const next of path) {
        ns.singularity.connect(next)
        await ns.sleep(50)
    }
}

export function autocomplete(data, args) {
    return data.servers;
}
