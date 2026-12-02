export async function main(ns: NS) {
    ns.ui.openTail();
    ns.disableLog("ALL");
    ns.clearLog();
    const doInf = ns.args.at(1)?.valueOf() ?? false

    do {
        ns.clearLog();
        const server = ns.getServer(ns.args[0].toString())
        const info: InfoServer = {
            hasAdminRights: server.hasAdminRights,
            moneyAvailable: ns.format.number(server.moneyAvailable ?? 0),
            moneyMax: ns.format.number(server.moneyMax ?? 0),
            hackDifficulty: server.hackDifficulty,
            minDifficulty: server.minDifficulty,
            requiredHackingSkill: server.requiredHackingSkill,
            serverGrowth: server.serverGrowth
        }
        ns.print(JSON.stringify(info, null, 3));

        await ns.sleep(50);
    } while (doInf) {

    }
}

type InfoServer = Partial<Server>;