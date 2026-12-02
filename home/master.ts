import {fetchFunction, getTimestamp, runSingleInstance, waitForRun} from "./scripts/library"

export async function main(ns: NS) {
    ns.disableLog("ALL")

    const args = ns.args.map(a => a.toString());
    const flags = new Set(args)
    const NODE_MULTIPLIERS = await fetchFunction<BitNodeMultipliers>(ns, "getBitNodeMultipliers")
    const HACKING_MULTIPLIERS: (keyof BitNodeMultipliers)[] = ["HackExpGain", "HackingLevelMultiplier", "ScriptHackMoney", "ServerMaxMoney"]
    const BLADEBURNER_MULTI: (keyof BitNodeMultipliers)[] = [
        "BladeburnerRank",
        "BladeburnerSkillCost",
        "AgilityLevelMultiplier",
        "DefenseLevelMultiplier",
        "DexterityLevelMultiplier",
        "StrengthLevelMultiplier"]
    const hackingavgMultiplier = HACKING_MULTIPLIERS
        .map<number>(k => NODE_MULTIPLIERS[k])
        .reduce((a, b) => a + b, 0) / HACKING_MULTIPLIERS.length;
    const bladeburnermultis = BLADEBURNER_MULTI
        .map<number>(k => k === "BladeburnerSkillCost" ? 1/NODE_MULTIPLIERS[k] : NODE_MULTIPLIERS[k])
        .reduce((a, b) => a + b, 0) / BLADEBURNER_MULTI.length
    const TARGET = hackingavgMultiplier > bladeburnermultis ? "HACK" : "BLADEBURNER"


        ns.clearLog();
    ns.ui.openTail();

    if (flags.has("verbose")) {
        ns.enableLog("run")
        ns.enableLog("print")
        ns.print(flags)
    }
    //const sourceFiles = ns.singularity.getOwnedSourceFiles()

    if (TARGET === "HACK") {
        if (!flags.has("no-study") && ns.getPlayer().skills.hacking < 10) {
            ns.singularity.universityCourse("Rothman University", "Algorithms")
            while (ns.getPlayer().skills.hacking < 10)
                await ns.sleep(1000);
            ns.singularity.commitCrime("Mug", true);
        }
        ns.print("Cracking network")
        await waitForRun(ns, "/scripts/shortcuts/crack_network.ts");
    }

    const periodicTasks: Task[] = [
        {
            name: "crack_network",
            interval: 1000 * 30,
            path: "/scripts/shortcuts/crack_network.ts",
            shouldRun: () => true
        },
        {
            name: "contract_finder",
            interval: 1000 * 10 * 60,
            path: "/scripts/contracts/contract_finder.ts",
            shouldRun: () => true
        },
    ]


    ns.print("Running fire and forget scripts")

    runSingleInstance(ns, "/scripts/batch/batcher.ts");
    runSingleInstance(ns, "/scripts/managers/farm_utility.ts")
    runSingleInstance(ns, "/scripts/singularity/programs.ts")
    runSingleInstance(ns, "/scripts/singularity/faction_backdoors.ts")


    if (ns.singularity.getOwnedAugmentations().length > 12) {
        runSingleInstance(ns, "/scripts/singularity/factions.ts")
    }


    ns.print("Starting periodic task scheduling")
    while (true) {
        for (const task of periodicTasks) {
            const taskRan = runTask(task);
            if (taskRan) {
                task.lastRan = Date.now()
                ns.print(`${getTimestamp(false)} - ran ${task.name}`)
            }
        }

        await ns.sleep(1000);
    }


    function runTask(task: Task, ...args: ScriptArg[]): boolean {
        if (!task.shouldRun() || ((task.lastRan ?? 0) + task.interval) >= Date.now()) {
            return false;
        }

        let pid = null;
        if (task.allowMultipleInstances)
            pid = ns.run(task.path, {temporary: true}, ...args);
        else
            pid = runSingleInstance(ns, task.path, {temporary: true}, ...args);
        if (pid) {
            task.lastRan = Date.now();
            if (flags.has("verbose")) {
                ns.print(`Started task ${task.name ?? task.path}`)
            }
            return true;
        } else if (flags.has("verbose")) {
            ns.print(`Failed to start task: ${task.name ?? task.path}`)
        }
        return false;
    }


    interface Task {
        name?: string;
        path: string;
        interval: number;
        shouldRun: () => boolean;
        allowMultipleInstances?: boolean;
        lastRan?: number;
    }
}