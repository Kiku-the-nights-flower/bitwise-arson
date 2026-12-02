import { waitForRun, getPath } from "../library"

export async function main(ns: NS) {
    const target = (ns.args.at(0) ?? "").toString();
    if (!target) {
        throw new Error("Target was not specified, aborting...")
    }

    ns.singularity.connect("home");

    const server = ns.getServer(target);
    const player = ns.getPlayer();

    if (server.hostname === "home" || !!ns.cloud.getServerNames().find(s => server.hostname === s))
        return;
    if (server.requiredHackingSkill > player.skills.hacking) {
        ns.toast("Not enough levels to backdoor server, aborting", "warning", 800);
        return;
    } else if (!server.hasAdminRights) {
        await waitForRun(ns, "/scripts/crack.ts", server.hostname)
        await ns.sleep(50);
        if (!ns.getServer(target).hasAdminRights) {
            ns.toast("Server could not be cracked, aborting backdoor...", "error", 800);
            return;
        }
    }

    if (server.backdoorInstalled) {
        ns.toast("Server already backdoored", "warning", 800)
        return;
    }

    const path = getPath(ns, target);
    if (!path) {
        throw new Error("Path was null while calculating backdoor access")
    }

    for (const pathway of path) {
        ns.singularity.connect(pathway);
        await ns.sleep(50);
    }

    const backdoorDuration = ns.getHackTime(target) / 4;
    ns.tprint(`Backdooring ${target}, this will take ${ns.format.time(backdoorDuration)}.`)
    await ns.singularity.installBackdoor();
    await ns.sleep(50);
    if (ns.getServer(target).backdoorInstalled) {
        ns.toast("Server successfully backdoored", "success", 800)
    } else {
        ns.toast(`There was an issue with backdooring ${target}.`, "error", 1000);
    }
}

export function autocomplete(data, args) {
    return data.servers;
}
