import {fetchFunction, getPath} from "../library"

export async function main(ns: NS) {
    ns.ramOverride(4.95);
    ns.disableLog("ALL");
    ns.ui.openTail();
    const augs = await getOwnedAugs();
    const servers = ["CSEC", "avmnite-02h", "I.I.I.I", "run4theh111z", "fulcrumassets"]
    let index = 0;

    while (index < servers.length) {
        const server = ns.getServer(servers[index]);
        if (server.backdoorInstalled) {
            index++;
            continue;
        }
        const lastIndex = index;

        if (ns.getHackingLevel() >= server.requiredHackingSkill! && server.hasAdminRights) {
            const path = getPath(ns, servers[index])
            if (!path) {
                ns.alert("You dingus you fucked up the name of the server: " + servers[index])
                ns.exit();
            }
            ns.print(path)
            for (let connection of path) {
                await connect(connection)
                await ns.sleep(50)
            }
            await installBckdoor();
            await acceptInvitations();
            await ns.sleep(150);
            await connect("home")
            index++;
        }

        if (index > lastIndex)
            await ns.sleep(200)
        else
            await ns.sleep(30 * 1000)
    }

    async function installBckdoor() {
        return await fetchFunction<void>(ns, "singularity.installBackdoor")
    }

    async function joinFaction(invitation: FactionName) {
        return await fetchFunction(ns, "singularity.joinFaction", [invitation])
    }

    async function acceptInvitations() {
        const invitations = await fetchFunction<FactionName[]>(ns, "singularity.checkFactionInvitations");
        for (let invitation of invitations) {
            const factionAugs = await getFactionAugmentations(invitation);
            if (factionAugs.difference(augs).size > 0)
                await joinFaction(invitation)
        }
    }

    async function connect(hostname: string) {
        return await fetchFunction<boolean>(ns, "singularity.connect", [hostname]);
    }

    async function getFactionAugmentations(faction: FactionName) {
        const temp = await fetchFunction<string[]>(ns, "singularity.getAugmentationsFromFaction", [faction])
        return new Set(temp);
    }

    async function getOwnedAugs() {
        const temp = await fetchFunction<string[]>(ns, "singularity.getOwnedAugmentations", [true])
        return new Set(temp);
    }
}