import { freeRam, getNetwork } from '../library'


export async function main(ns: NS) {
    ns.disableLog("ALL")
    let farms = getFarms(ns)
    const steps = [2**4, 2**6, 2**8, 2**10, 2**11, 2**12, 2**14, 2**20];
    if (ns.cloud.getServerLimit() == 0) {
        ns.toast("Bitnode forbids cloud farming. Exiting farm manager...")
        ns.exit();
    }

    while (farms.length < ns.cloud.getServerLimit()) {
        const player = ns.getPlayer();
        if (ns.cloud.getServerCost(steps[0]) < player.money) {
            const newFarm = ns.cloud.purchaseServer("farm-" + farms.length, steps[0]);
            ns.toast("Purchased farm: " + newFarm);
            farms = getFarms(ns);
        }
        await ns.sleep(1000)
    }

    let step = 0;

    while (true) {
        farms = getFarms(ns);
        let avgSize = farms.reduce((sum, a) => sum += a.ram, 0) / farms.length
        if (avgSize === steps[steps.length - 1]) 
            break;

        let upgradeCost = calculateUpgradeCost(ns, steps[step]);
        ns.print(`INFO money to upgrade to ${ns.format.ram(steps[step])}: ${ns.format.number(upgradeCost)}`)

        while (upgradeCost <= ns.getPlayer().money) {
            upgradeFarms(ns, steps[step])
            step++;
            upgradeCost = calculateUpgradeCost(ns, steps.at(step))
            if (upgradeCost == -1)
                return;
            ns.print(`INFO money to upgrade to ${ns.format.ram(steps[step])}: ${ns.format.number(upgradeCost)}`)
            await ns.sleep(50) // failsafe
        }

        await ns.sleep(10 * 1000)
    }
}

export function getFarms(ns: NS): IFarm[] {
    return ns.cloud.getServerNames().map(hostname => ({
        hostname: hostname,
        ram: ns.getServerMaxRam(hostname)
    }))
}

export function buyFarm(ns: NS) {
    const name = ns.cloud.purchaseServer("farm-1", maxPurchasableSize(ns));
    ns.toast("Purchased farm: " + name);
}

export function upgradeFarms(ns: NS, size: number) {
    getFarms(ns).filter(f => f.ram < size).forEach(f => {
        if (ns.cloud.upgradeServer(f.hostname, size)) {
            ns.toast(`${f.hostname} upgraded to ${ns.format.ram(size)}`, "success")
        }
    })
}

export function calculateUpgradeCost(ns: NS, size: number | undefined): number {
    if (!size || isNaN(size))
        return -1;

    return getFarms(ns).filter(h => h.ram < size).flatMap(h => ns.cloud.getServerUpgradeCost(h.hostname, size)).reduce((sum, a) => sum + a, 0);
}

export function calculatePurchaseCost(ns: NS, size: number): number {
    return ns.cloud.getServerCost(size);
}

export function maxUpgradeableSize(ns: NS): number {
    const funds = ns.getPlayer().money;
    let power = 6;
    while (calculateUpgradeCost(ns, Math.pow(2, power)) < funds ) {
        power++;
    }

    return Math.pow(2, power - 1);
}

export function maxPurchasableSize(ns: NS) {
    const funds = ns.getPlayer().money;
    let power = 8;
    while (ns.cloud.getServerCost(Math.pow(2, power)) < funds) {
        power++;
    }
    return Math.pow(2, power - 1);
}


export function assignFarm(ns: NS, needed: number): IFarm | undefined {
    const temp = new Set<IFarm>(getFarms(ns));
    getNetwork(ns, false).map(h => ({hostname: h, ram: ns.getServer(h).maxRam})).forEach(s => temp.add(s))
    temp.add({hostname: "home", ram: ns.getServerMaxRam("home") * 0.75})
    console.dir(temp)
    return Array.from(temp).filter(f => freeRam(ns, f.hostname) >= needed).at(0)
}



interface IFarm {
    hostname: string;
    ram: number;
}