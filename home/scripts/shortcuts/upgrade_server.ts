export async function main(ns: NS) {
    ns.disableLog("ALL")
    const server_sizes = Array.from(new Array(16), (x, i) => Math.pow(2, i + 7))
    const farms = ns.cloud.getServerNames().flatMap(hostname => ({
        hostname: hostname,
        ram: ns.getServerMaxRam(hostname)
    }));

    const options = server_sizes.flatMap((size, i) => {
        const upgradeCost = calculateUpgradeCost(size);
        if (upgradeCost === 0)
            return ""
        return `${ns.format.ram(size)} - ${ns.format.number(calculateUpgradeCost(size))}`
    }).filter(s => !!s);

    const choice = await ns.prompt(`To which size to upgrade all farms?`, { type: "select", choices: options })
    if (!choice) {
        ns.toast("Upgrade cancelled.", "warning");
        ns.exit();
    }
    const cleanedChoice = choice.toString().split(" ")[0];
    const index = server_sizes.findIndex((size) => {
        return ns.format.ram(size) === cleanedChoice;
    });
    const desiredRam = server_sizes[index];
    ns.alert(ns.cloud.getServerUpgradeCost("farm-1", desiredRam).toString());

    farms.filter(f => f.ram < desiredRam).forEach(f => {
        if (ns.cloud.upgradeServer(f.hostname, desiredRam))
            ns.toast(`${f.hostname} upgraded to ${ns.format.ram(desiredRam)}`, "success")
        else
            ns.toast(`Upgrade for ${f.hostname} failed`, "error")
    });

    function calculateUpgradeCost(size: number): number {
        return farms.filter(h => h.ram < size).flatMap(h => ns.cloud.getServerUpgradeCost(h.hostname, size)).reduce((sum, a) => sum + a, 0);
    }
}

interface Farm {
    hostname: string;
    ram: number;
}