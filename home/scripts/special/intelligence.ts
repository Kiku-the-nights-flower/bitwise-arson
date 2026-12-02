export async function main(ns: NS) {

    const invitations = ns.singularity.checkFactionInvitations();
    for (const inv of invitations) {
        ns.singularity.joinFaction(inv)
    }
    await ns.sleep(10)
    ns.singularity.purchaseTor();
    await ns.sleep(10)
    ns.singularity.purchaseProgram("ServerProfiler.exe");
    await ns.sleep(10)
    ns.singularity.softReset("/intelligence.ts")
}