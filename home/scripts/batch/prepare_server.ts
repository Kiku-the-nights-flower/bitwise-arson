import { networkThreads, copyServer, distributeWork, BatchThreads } from "../library"

export async function main(ns: NS) {
    ns.disableLog("ALL")
    if (!ns.args[0])
        throw new Error("Target not provided")

    const target = ns.args[0].toString();
    const runningPids = new Set<number>();
    ns.atExit(() => {
        for (const pid of runningPids)
            ns.kill(pid)
    })

    ns.print(`[PREP] Starting preparation for ${target}`);

    let loopCounter = 1;
    while (true) {
        const server = ns.getServer(target);
        const alteredServer = {...server};

        if (!server.moneyMax || !server.moneyAvailable)
            throw Error("What the fuck are you targeting that it does not have money")
        if (!server.hackDifficulty || !server.minDifficulty)
            throw Error("What the fuck are you targeting that it does not have security")

        const fillPercent = server.moneyAvailable / server.moneyMax;


        if ((server.hackDifficulty - server.minDifficulty) <= 0.05 && fillPercent >= 0.98) {
            ns.print(`[PREP] ${target} is fully prepared!`);
            return;
        }

        ns.print(`Getting network threads`);
        let freeThreads = networkThreads(ns);
        if (freeThreads < 1) {
            await ns.sleep(1000);
            continue;
        }

        const jobs: Partial<BatchThreads> = {};
        let weakenDelay = 0;
        let growDelay = 0;

        if (server.hackDifficulty > server.minDifficulty) {
            ns.print(`[PREP] server does not have min sec, calculating weaken`);
            const weakenbatch = getWeakenThreads(server, freeThreads);
            weakenDelay = weakenbatch.time;
            freeThreads -= weakenbatch.weaken;
            //assume server got weakened for further calculations
            alteredServer.hackDifficulty = Math.max(server.minDifficulty, server.hackDifficulty - ns.weakenAnalyze(weakenbatch.weaken));
            jobs.hack_weaken = weakenbatch.weaken;
            ns.print(JSON.stringify(weakenbatch, null, 3))
        }

        if (fillPercent < 0.98) {
            ns.print(`[PREP] server is not full, calculating grow`);
            const growbatch = getGrowthBatch(server, alteredServer, freeThreads);
            jobs.grow_weaken = growbatch.weaken;
            jobs.grow = growbatch.grow;
            growDelay = growbatch.time;
            ns.print(JSON.stringify(growbatch, null, 3))
        }

        let sleepTime = 200;

        const distributedJobs = distributeWork(ns, jobs, true);
        executeWork(target, weakenDelay, growDelay, distributedJobs);
        await ns.sleep(sleepTime + weakenDelay);
        runningPids.clear();
    }


    function getWeakenThreads(server: Server, freeThreads: number) {
        const player = ns.getPlayer();
        const secDiff = (server.hackDifficulty ?? 0) - (server.minDifficulty ?? 0);
        const weakenNeeded = Math.ceil(secDiff / ns.weakenAnalyze(1));
        return {
            weaken: Math.min(weakenNeeded, freeThreads),
            time: ns.formulas.hacking.weakenTime(server, player)
        }
    }

    function getGrowthBatch(server: Server, alteredServer: Server, freeThreads: number) {
        const player = ns.getPlayer();
        const growNeeded = ns.formulas.hacking.growThreads(alteredServer, player, server.moneyMax ?? 0);
        const weakenNeeded = Math.ceil(ns.growthAnalyzeSecurity(growNeeded) / ns.weakenAnalyze(1));
        let growThreads = growNeeded;
        let weakenThreads = weakenNeeded;

        while ((growThreads + weakenThreads) > freeThreads) {
            let diff = (growThreads + weakenThreads) - freeThreads; //we are this over
            //on average we need one weaken per 25 grow threads
            growThreads -= diff
            weakenThreads = Math.ceil(ns.growthAnalyzeSecurity(growThreads) / ns.weakenAnalyze(1))
        }

        return {
            grow: growNeeded,
            weaken: weakenNeeded,
            time: ns.formulas.hacking.growTime(server, player)
        }
    }

    function canTarget(hostname: string) {
        const s = copyServer(ns, hostname);
        return (!!s.moneyMax && !!s.requiredHackingSkill) && s.hasAdminRights && s.requiredHackingSkill <= ns.getPlayer().skills.hacking
    }

    function executeWork(target: string, weakenDuration: number, growDuration: number, jobs: Map<string, Partial<BatchThreads>>) {
        const dependencies = ["/scripts/library.ts", "/scripts/batch/attacker.ts", "/scripts/batch/grower.ts"];
        const growOffset = Math.max(0, weakenDuration - growDuration + 50);

        for (const [workerHost, threads] of jobs.entries()) {
            if (workerHost !== "home") {
                ns.scp(dependencies, workerHost, "home");
            }
            if (threads.hack_weaken && threads.hack_weaken > 0)
                runningPids.add(ns.exec("/scripts/batch/attacker.ts", workerHost, { threads: threads.hack_weaken }, target));

            if (threads.grow && threads.grow > 0) {
               runningPids.add(ns.exec("/scripts/batch/grower.ts", workerHost, { threads: threads.grow }, target, growOffset));
            }

            if (threads.grow_weaken && threads.grow_weaken > 0) {
                runningPids.add(ns.exec("/scripts/batch/attacker.ts", workerHost, { threads: threads.grow_weaken }, target, 100));
            }
        }
    }
}
