import {copyServer, freeRam, getNetwork, networkThreads, round, sumObject, waitForRun} from "../library"

export async function main(ns: NS) {
    ns.ui.openTail()
    ns.clearLog()
    ns.disableLog("ALL")
    ns.enableLog("print")
    //ns.enableLog("sleep")
    //ns.enableLog("exec")

    const INSTRUCTION_OFFSET = 50;
    const SCHEDULING_GAP = 200;
    const CYCLE_DURATION = INSTRUCTION_OFFSET;
    const INITIAL_STEAL_PERCENT = 0.40;
    let STEAL_PERCENT = INITIAL_STEAL_PERCENT;
    let CYCLE_COUNTER = 0;

    let XP_GAIN = 0;
    let LAST_BATCH_DURATION = 0;
    const FLAGS = ns.args.map(a => a.toString())
    let TARGET_OVERRIDE: string | null = null;
    if (FLAGS.length > 0)
        TARGET_OVERRIDE = FLAGS[0];

    const TARGETS = ["n00dles",
        "joesguns",
        "max-hardware",
        "iron-gym",
        "silver-helix",
        "the-hub",
        "catalyst",
        "rho-construction",
        "alpha-ent",
        "global-pharm",
        "ecorp"];
    let targetIndex = 0;


    //if we cannot even target noodles, we didnt run crack yet
    while (!canTarget(TARGET_OVERRIDE ?? TARGETS[targetIndex]))
        await ns.sleep(5000);


    ns.print("INFO acquiring target")
    while (targetIndex < TARGETS.length - 1 && canTarget(TARGETS[targetIndex + 1])) {
        ns.print("seems we can target " + TARGETS[targetIndex + 1])
        targetIndex++;
    }

    ns.print(`Preparing server ${TARGET_OVERRIDE ?? TARGETS[targetIndex]}...`)
    let prepared: boolean | null = false
    while (!prepared) {
        prepared = await waitForRun(ns, "/scripts/batch/prepare_server.ts", () => !TARGET_OVERRIDE && canTarget(TARGETS[targetIndex + 1]), TARGET_OVERRIDE ?? TARGETS[targetIndex]);
        if (prepared === null) {
            targetIndex++;
        } else if (!prepared) {
            await ns.sleep(1000);
        }
    }


    ns.print("Server seems to be prepared")
    const scheduler = new SlotScheduler(INSTRUCTION_OFFSET, 0);
    let maxBatches = await calculateMaxBatches(scheduler);
    ns.print("Setting max batches to " + maxBatches)
    scheduler.updateMaxBatches(maxBatches);
    await updateStealPercent(scheduler);


    let servers = getNetwork(ns, true).map(h => ns.getServer(h)).filter(s => s.hasAdminRights);
    let threads = calculateThreads(copyServer(ns, TARGET_OVERRIDE ?? TARGETS[targetIndex]))

    let lastHckLvl = ns.getPlayer().skills.hacking;

    ns.print("INFO starting loop")
    while (true) {
        CYCLE_COUNTER++;
        XP_GAIN = ns.getTotalScriptExpGain();

        if (!TARGET_OVERRIDE && targetIndex < TARGETS.length - 1 && canTarget(TARGETS[targetIndex + 1])) {
            while (targetIndex < TARGETS.length - 1 && canTarget(TARGETS[targetIndex + 1])) {
                targetIndex++;
            }
            const prepared = await waitForRun(ns, "/scripts/batch/prepare_server.ts", () => canTarget(TARGETS[targetIndex + 1]), TARGETS[targetIndex]);
            await ns.sleep(50) //adding debounce just to make sure the values get updated
            if (!prepared) {
                continue;
            }

            const maxBatches = await calculateMaxBatches(scheduler);
            scheduler.updateMaxBatches(maxBatches)
            STEAL_PERCENT = INITIAL_STEAL_PERCENT;
            threads = calculateThreads(copyServer(ns, TARGETS[targetIndex]))
        }

        if (ns.getPlayer().skills.hacking > lastHckLvl) {
            threads = calculateThreads(copyServer(ns, TARGET_OVERRIDE ?? TARGETS[targetIndex]))
            lastHckLvl = ns.getPlayer().skills.hacking;
        }

        if (CYCLE_COUNTER % 200 === 0) {
            servers = getNetwork(ns, true).map(h => ns.getServer(h)).filter(s => s.hasAdminRights);
            if (STEAL_PERCENT != 0.9)
                await updateStealPercent(scheduler);
            threads = calculateThreads(copyServer(ns, TARGET_OVERRIDE ?? TARGETS[targetIndex]));
        }

        if (!threads) {
            ns.print("Not enough threads...")
            await ns.sleep(CYCLE_DURATION);
            threads = calculateThreads(copyServer(ns, TARGET_OVERRIDE ?? TARGETS[targetIndex]))
            continue;
        }

        if (sumObject(threads) <= networkThreads(ns)) {
            const jobs = new Map<string, BatchThreads>();
            servers.sort(
                (sa, sb) => freeRam(ns, sb.hostname) - freeRam(ns, sa.hostname)
            );
            let tempThreads = {...threads}
            servers.forEach(s => {
                const job = assignJob(s, tempThreads, false);
                if (sumObject(job) > 0)
                    jobs.set(s.hostname, job)
            })
            //if there are any remainder of threads, we do not dispatch (Apparently we ran out of RAM)
            if (sumObject(tempThreads) === 0)
                await scheduler.registerBatch(ns, jobs, TARGET_OVERRIDE ?? TARGETS[targetIndex])
            else if (sumObject(tempThreads) === tempThreads.grow) {
                jobs.clear();
                let tempThreads = {...threads}
                servers.forEach(s => {
                    const job = assignJob(s, tempThreads, true);
                    if (sumObject(job) > 0)
                        jobs.set(s.hostname, job)
                })
                if (sumObject(tempThreads) === 0)
                    await scheduler.registerBatch(ns, jobs, TARGET_OVERRIDE ?? TARGETS[targetIndex]);
            }
        }

        await ns.sleep(CYCLE_DURATION);
    }

    async function calculateMaxBatches(scheduler: SlotScheduler) {
        ns.print("waiting for next dispatch slot")
        await scheduler.nextDispatchSlot(ns);
        ns.print("Dispatch slot found")
        const {start, end} = await scheduler.calculateTiming(ns, TARGET_OVERRIDE ?? TARGETS[targetIndex])
        const duration = (end - start) + INSTRUCTION_OFFSET;
        ns.print("setting maxbatches")
        return 2 * Math.floor(duration / (4 * INSTRUCTION_OFFSET));
    }

    async function updateStealPercent(scheduler: SlotScheduler) {
        const oldPercent = STEAL_PERCENT;
        if (STEAL_PERCENT >= 0.9) {
            return;
        }
        const maxThreads = getNetwork(ns, true).map(s => {
            const ser = ns.getServer(s);
            if (s === "home")
                return Math.max(0, Math.floor((ser.maxRam - 200) / 1.75));
            return Math.floor(ser.maxRam / 1.75);
        }).reduce((a, b) => a + b, 0);
        const maxBatchesInTime = await calculateMaxBatches(scheduler);
        while (true) {
            const batchCost = sumObject(calculateLoad(copyServer(ns, TARGET_OVERRIDE ?? TARGETS[targetIndex]), STEAL_PERCENT));
            const maxBatchCapacity = Math.floor(maxThreads / batchCost);
            if (maxBatchCapacity > (maxBatchesInTime + 20)) {
                const temp = round(STEAL_PERCENT + 0.01, 2);
                if (temp <= 0.9) {
                    STEAL_PERCENT = Math.min(temp, 0.9);
                } else break;
            } else break;
        }
        if (STEAL_PERCENT != oldPercent)
            ns.print("Steal percent after update: " + STEAL_PERCENT * 100)
    }

    function assignJob(server: Server, threads: BatchThreads, splitGrow?: boolean): BatchThreads {
        let ram = freeRam(ns, server.hostname)
        const result: BatchThreads = {
            grow: 0,
            hack: 0,
            grow_weaken: 0,
            hack_weaken: 0
        }

        for (const k of Object.keys(threads)) {
            const key = k as keyof BatchThreads;
            if (ram < 1.75 || threads[key] === 0)
                continue;

            const availableThreads = Math.floor(ram / 1.75)
            if (!splitGrow && key === "grow" && availableThreads < threads[key]) {
                continue;
            }

            const usedThreads = Math.min(availableThreads, threads[key])
            ram = ram - usedThreads * 1.75;

            threads[key] = threads[key] - usedThreads;
            result[key] = usedThreads;
        }

        return result;
    }

    function calculateThreads(target: Server): BatchThreads | undefined {
        const availableThreads = networkThreads(ns);

        let lowPercent = 0;
        let highPercent = STEAL_PERCENT;
        let bestPercent = 0;
        let bestResult: BatchThreads = calculateLoad(target, 0);
        for (let i = 0; i < 12; i++) {
            let midPercent = (lowPercent + highPercent) / 2;
            let midThreads = calculateLoad(target, midPercent);
            let midThreadsNeeded = sumObject(midThreads);

            if (midThreadsNeeded <= availableThreads) {
                bestResult = midThreads;
                lowPercent = midPercent;
                bestPercent = midPercent;
            } else {
                highPercent = midPercent;
            }
        }

        if (sumObject(bestResult) < 30) {
            return undefined;
        }
        return bestResult;
    }

    function calculateLoad(server: Server, steal_percent: number): BatchThreads {
        const player = ns.getPlayer();
        const xpGainedDuringExecution = XP_GAIN * scheduler.LAST_BATCH_DURATION;
        player.skills.hacking = ns.formulas.skills.calculateSkill(player.exp.hacking + xpGainedDuringExecution, player.mults.hacking)

        let hckThreads = 0;
        let hackSecurityThreads = 0;

        hckThreads = Math.floor(steal_percent / ns.formulas.hacking.hackPercent(server, player));
        if (isNaN(hckThreads)) {
            ns.print(steal_percent, ns.formulas.hacking.hackPercent(server, player))
            ns.print(JSON.stringify(server))
        }
        const hackedPercent = ns.formulas.hacking.hackPercent(server, player) * hckThreads
        const hackSecurityIncrease = ns.hackAnalyzeSecurity(hckThreads, server.hostname);
        server.hackDifficulty! += hackSecurityIncrease;
        server.moneyAvailable = (1 - hackedPercent) * (server.moneyAvailable ?? 1);
        hackSecurityThreads = Math.ceil(hackSecurityIncrease / ns.weakenAnalyze(1))
        server.hackDifficulty = Math.max(server.minDifficulty ?? 0, server.hackDifficulty! - ns.weakenAnalyze(hackSecurityThreads));

        //return all money
        const growThreads = Math.ceil(ns.formulas.hacking.growThreads(server, player, server.moneyMax ?? 0)) + 10;
        const growSecurityIncrease = ns.growthAnalyzeSecurity(growThreads);
        server.moneyAvailable = Math.min(ns.formulas.hacking.growAmount(server, player, growThreads), server.moneyMax!)
        server.hackDifficulty! += growSecurityIncrease
        const growSecurityThreads = Math.ceil(growSecurityIncrease / ns.weakenAnalyze(1));
        server.hackDifficulty = Math.max(server.minDifficulty ?? 0, server.hackDifficulty! - ns.weakenAnalyze(growSecurityThreads));

        return {
            grow: growThreads,
            hack: hckThreads,
            grow_weaken: growSecurityThreads,
            hack_weaken: hackSecurityThreads,
        }
    }

    function canTarget(hostname: string) {
        const s = copyServer(ns, hostname);
        return (!!s.moneyMax && !!s.requiredHackingSkill) && s.hasAdminRights && (s.requiredHackingSkill <= ns.getPlayer().skills.hacking)
    }

}


class SlotScheduler {
    private batchCounter = 0;
    private MAX_BATCHES = 0;
    private batches: MiningBatch[] = [];
    private lastBatchFinish: Date | undefined;
    private INSTRUCTION_OFFSET;
    public LAST_BATCH_DURATION = 0;

    constructor(instrOff: number, maxBatches: number) {
        this.INSTRUCTION_OFFSET = instrOff;
        this.MAX_BATCHES = maxBatches;
    }

    updateMaxBatches(newMax: number) {
        this.MAX_BATCHES = newMax;
    }

    logBatches() {
        console.dir(this.batches)
    }

    async registerBatch(ns: NS, jobs: Map<string, BatchThreads>, hostname: string): Promise<boolean> {
        this.pruneBatches(ns);
        // if (this.batches.length + 1 > this.MAX_BATCHES)
        //     return false;

        ns.print("Registering batch ID:" + this.batchCounter);
        await this.nextDispatchSlot(ns);
        let timing = await this.calculateTiming(ns, hostname, this.lastBatchFinish);

        while (!this.isLandingFree(timing.resolution.start, timing.resolution.scheduleEnd)) {
            await ns.sleep(50);
            await this.nextDispatchSlot(ns);
            timing = await this.calculateTiming(ns, hostname, new Date());
        }

        const batch: MiningBatch = {
            id: this.batchCounter++,
            jobs: structuredClone(jobs),
            target: hostname,
            timing
        }

        this.dispatchBatch(ns, batch);
        this.lastBatchFinish = new Date(batch.timing.resolution.scheduleEnd);
        this.LAST_BATCH_DURATION = batch.timing.end - batch.timing.start;
        this.batches.push(batch)
        return true;
    }

    async nextDispatchSlot(ns: NS) {
        let conflictingBatch: MiningBatch | undefined;
        if (this.batches.length === 0)
            return;
        ns.print("batches is non 0")
        for (let i = 0; i < this.batches.length; i++) {
            const batch = this.batches[i]
            const batchStart = batch.timing.resolution.start;
            const batchEnd = batch.timing.resolution.end;
            const scheduleEnd = batch.timing.resolution.scheduleEnd;

            if (Date.now() > batchEnd && Date.now() < (scheduleEnd - 20)) {
                return;
            }// lowering the end of the schedule by 20 to give enough computation time just to be sure

            //copy all batches that are yet to finish
            if (batchEnd > Date.now()) {
                //if the start already elapsed, but the end has not yet done so, found conflicting time
                if (batchStart < Date.now())
                    conflictingBatch = batch;
            }
        }
        //wait until we are past the batch's resolution window
        if (conflictingBatch) {
            await ns.sleep(conflictingBatch.timing.resolution.end - Date.now() + 10)
        }
        //we should be now in the "scheduling window" where the server is in its "ideal" state and no batches are actively resolving 
    }

    private pruneBatches(ns: NS) {
        const batchCopy = [];
        for (const batch of this.batches) {
            if (batch.timing.resolution.scheduleEnd > Date.now())
                batchCopy.push(batch)
        }
        this.batches = batchCopy;
    }

    //params are Date but ms
    private isLandingFree(start: number, end: number): boolean {
        for (const batch of this.batches) {
            const batchResStart = batch.timing.resolution.start;
            const batchResEnd = batch.timing.resolution.end;

            if (start >= batchResStart && start <= batchResEnd)
                return false;
            if (end >= batchResStart && end <= batchResEnd)
                return false;
        }
        return true;
    }

    private dispatchBatch(ns: NS, batch: MiningBatch) {
        ns.print(`INFO Dispatching batch ID: ${batch.id} with ${batch.jobs.size} jobs.`)
        const dependencies = ["/scripts/library.ts", "/scripts/batch/attacker.ts", "/scripts/batch/grower.ts", "/scripts/batch/miner.ts"]
        const pids = new Set<number>();
        const NOW = Date.now()
        for (const job of batch.jobs) {
            const hostname = job[0];
            const threads = job[1];
            ns.scp(dependencies, hostname, "home");
            if (threads.grow !== 0) {
                pids.add(ns.exec("/scripts/batch/grower.ts", hostname, {
                    temporary: true,
                    threads: threads.grow
                }, batch.target, Math.max(0, batch.timing.grow.start - NOW), batch.id))
            }
            if (threads.hack !== 0) {
                pids.add(ns.exec("/scripts/batch/miner.ts", hostname, {
                    temporary: true,
                    threads: threads.hack
                }, batch.target, Math.max(0, batch.timing.hack.start - NOW), batch.id))
            }
            if (threads.grow_weaken !== 0) {
                pids.add(ns.exec("/scripts/batch/attacker.ts", hostname, {
                    temporary: true,
                    threads: threads.grow_weaken
                }, batch.target, Math.max(0, batch.timing.grow_weaken.start - NOW), batch.id))
            }
            if (threads.hack_weaken !== 0) {
                pids.add(ns.exec("/scripts/batch/attacker.ts", hostname, {
                    temporary: true,
                    threads: threads.hack_weaken
                }, batch.target, Math.max(0, batch.timing.hack_weaken.start - NOW), batch.id))
            }
        }
        //Kill the PIDS if a single job failed to execute (should not happen but still)
        if (pids.has(0)) {
            pids.forEach(pid => ns.kill(pid))
            return false;
        }
        return true;
    }

    public async calculateTiming(ns: NS, hostname: string, timestamp?: Date): Promise<BatchTiming> {
        let target = copyServer(ns, hostname);

        //This should work as a failsafe if the security is not perfect right now
        while ((target.hackDifficulty! - target.minDifficulty!) > 0.05) {
            await ns.sleep(50);
            await this.nextDispatchSlot(ns);
            target = copyServer(ns, hostname);
        }

        const hackTime = ns.formulas.hacking.hackTime(target, ns.getPlayer())
        const growTime = ns.formulas.hacking.growTime(target, ns.getPlayer())
        const weakenTime = ns.formulas.hacking.weakenTime(target, ns.getPlayer())

        if (!timestamp || ((timestamp.getTime() - 3 * this.INSTRUCTION_OFFSET - weakenTime) <= Date.now()))
            timestamp = new Date(Date.now() + (1.5 * weakenTime))

        const hackEnd = timestamp.getTime();
        const hackStart = hackEnd - hackTime;

        const firstWeakenEnd = hackEnd + this.INSTRUCTION_OFFSET;
        const firstWeakenStart = firstWeakenEnd - weakenTime;

        const growEnd = firstWeakenEnd + this.INSTRUCTION_OFFSET;
        const growStart = growEnd - growTime;

        const secondWeakenEnd = growEnd + this.INSTRUCTION_OFFSET;
        const secondWeakenStart = secondWeakenEnd - weakenTime;

        const firstEnd = Math.min(hackEnd, growEnd, firstWeakenEnd, secondWeakenEnd)
        const lastEnd = Math.max(hackEnd, growEnd, firstWeakenEnd, secondWeakenEnd)

        const start = Math.min(hackStart, growStart, firstWeakenStart, secondWeakenStart)
        const end = Math.max(hackEnd, growEnd, firstWeakenEnd, secondWeakenEnd)


        return {
            grow: {
                start: growStart,
                end: growEnd
            },
            grow_weaken: {
                start: secondWeakenStart,
                end: secondWeakenEnd
            },
            hack: {
                start: hackStart,
                end: hackEnd
            },
            hack_weaken: {
                start: firstWeakenStart,
                end: firstWeakenEnd
            },
            resolution: {
                start: firstEnd,
                end: lastEnd,
                scheduleEnd: lastEnd + this.INSTRUCTION_OFFSET,
            },
            start, end
        }
    }
}

export interface MiningBatch {
    jobs: Map<string, BatchThreads>
    target: string;
    timing: BatchTiming;
    id: number;
}


interface BatchThreads {
    grow: number;
    hack: number;
    grow_weaken: number;
    hack_weaken: number;
}

interface BatchTiming {
    grow: ThreadTiming;
    grow_weaken: ThreadTiming;
    hack: ThreadTiming;
    hack_weaken: ThreadTiming;
    resolution: {
        start: number;
        end: number;
        scheduleEnd: number; //time after which should the next batch start already
    };
    start: number;
    end: number;
}

interface ThreadTiming {
    start: number;
    end: number;
}