

export async function main(ns: NS) {
    const target = ns.args[0]?.toString();
    if (!target)
        throw new Error("Liberator only frees real servers, not imaginary ones! Hmpf!")
    while (true) {
        const details = ns.dnet.getServerDetails(target);
        if (details.blockedRam > 0)
            await ns.dnet.memoryReallocation(target!)
        else return;
    }
}