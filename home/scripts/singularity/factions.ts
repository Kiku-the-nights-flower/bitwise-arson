import {fetchFunction, waitForRun} from "../library"

export async function main(ns: NS) {
    ns.ui.openTail();
    ns.clearLog();
    ns.disableLog("sleep");
    const augs = await getOwnedAugs();
    const corporations = new Map<string, string>([
        ["Bachman & Associates", "b-and-a"],
        ["ECorp", "ecorp"],
        ["MegaCorp", "megacorp"],
        ["KuaiGong International", "kuai-gong"],
        ["Four Sigma", "4sigma"],
        ["NWO", "nwo"],
        ["Blade Industries", "blade"],
        ["OmniTek Incorporated", "omnitek"],
        ["Clarke Incorporated", "clarkinc"],
        ["Fulcrum Technologies", "fulcrumtech"]
    ])

    let invitations = await getInvitations();
    for (const invitation of invitations) {
        await joinFaction(invitation)
    }

    for (const corp of corporations.keys()) {
        await maxCompanyRep(corp);
    }

    async function maxCompanyRep(corporation: string) {
        corporation = corporation === "Fulcrum Technologies" ? "Fulcrum Secret Technologies" : corporation;
        let companyRep = await getCompanyRep(corporation);
        let invitations = await getInvitations();

        //already a member or possibly member
        if (companyRep >= 400000 ||
            invitations.find((s) => s === corporation) ||
            ns.getPlayer().factions.find((s) => s === corporation)
        ) return;

        while (!Object.keys(ns.getPlayer().jobs).includes(corporation)) {
            const position = await joinCompany(corporation, "Software");
            if (position)
                break;
            await ns.sleep(2000);
        }

        await startWork(corporation, false);
        let checkforPromotion = true;
        let timeout = setInterval(() => checkforPromotion = true, 5*1000*60)

        ns.atExit(() => {
            clearTimeout(timeout)
        })

        while (true) {
            companyRep = await getCompanyRep(corporation);
            invitations = await getInvitations();

            if (companyRep >= 400000)
                return;

            if (companyRep >= 300000) {
                await waitForRun(ns, "/scripts/singularity/backdoor.ts", undefined, corporations.get(corporation)!)
                await ns.asleep(100);
                await acceptInvitations();
                return;
            }

            if (checkforPromotion) {
                const promotion = await joinCompany(corporation, "Software");
                if (promotion)
                    startWork(corporation, false);
                checkforPromotion = false;
            }

            await ns.asleep(1000);
        }

    }

    async function getCompanyRep(corporation: string) {
        return await fetchFunction<number>(ns, "singularity.getCompanyRep", [corporation]);
    }

    async function joinCompany(company: string, position: string) {
        return await fetchFunction<JobName | null>(ns, "singularity.applyToCompany", [company, position]);
    }

    async function getInvitations() {
        return await fetchFunction<FactionName[]>(ns, "singularity.checkFactionInvitations");
    }

    async function startWork(company: string, stealfocus: boolean) {
        return await fetchFunction<boolean>(ns, "singularity.workForCompany", [company, stealfocus])
    }

    async function acceptInvitations() {
        const invitations = await fetchFunction<FactionName[]>(ns, "singularity.checkFactionInvitations");
        for (let invitation of invitations) {
            const factionAugs = await getFactionAugmentations(invitation);
            if (factionAugs.difference(augs).size > 0)
                await joinFaction(invitation)
        }
    }

    async function getFactionAugmentations(faction: FactionName) {
        const temp = await fetchFunction<string[]>(ns, "singularity.getAugmentationsFromFaction", [faction])
        return new Set(temp);
    }


    async function joinFaction(invitation: FactionName) {
        return await fetchFunction(ns, "singularity.joinFaction", [invitation])
    }

    async function getOwnedAugs() {
        const temp = await fetchFunction<string[]>(ns, "singularity.getOwnedAugmentations", [true])
        return new Set(temp);
    }

}