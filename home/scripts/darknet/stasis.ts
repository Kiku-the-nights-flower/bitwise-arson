import {LABMASTER_NAME, TROJAN_SCRIPT_NAME} from "./darknet_lib";

export async function main(ns: NS) {
    const hostname = ns.args[0]!.toString();
    await ns.dnet.setStasisLink(true);
    const lab = await ns.dnet.labreport();
    if (!lab.success)
        ns.spawn(TROJAN_SCRIPT_NAME, {spawnDelay: 100, preventDuplicates: true}, hostname)
    else
        ns.spawn(LABMASTER_NAME, {spawnDelay: 100, preventDuplicates: true})
}