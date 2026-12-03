export async function fetchFunction<T = any>(ns: NS, functionName: string, args?: any[]) {
    const price = ns.getFunctionRamCost(functionName);
    const replacer = (key, value: any) =>
        typeof value === "bigint" ? value.toString() : value;

    while (freeRam(ns, "home", true) < price) {
        await ns.asleep(50);
    }

    let childPid;
    if (args)
        childPid = ns.run("/scripts/special/dodge.ts", {temporary: true}, functionName, JSON.stringify(args, replacer));
    else
        childPid = ns.run("/scripts/special/dodge.ts", {temporary: true}, functionName);

    await ns.port.nextWrite(childPid);
    const data = ns.port.read(childPid);
    return data as T;
}

export async function fetchExec<T>(ns: NS, functionName: string, host: string, args?: any[]) {
    const price = ns.getFunctionRamCost(functionName);
    const replacer = (key, value: any) =>
        typeof value === "bigint" ? value.toString() : value;

    while (freeRam(ns, "home", true) < price) {
        await ns.asleep(50);
    }

    let childPid;
    if (args)
        childPid = ns.exec("/scripts/special/dodge.ts", host, {temporary: true}, functionName, JSON.stringify(args, replacer));
    else
        childPid = ns.exec("/scripts/special/dodge.ts", host, {temporary: true}, functionName);

    await ns.port.nextWrite(childPid);
    const data = ns.port.read(childPid);
    return data as T;
}

// AbortSignal is procured from AbortController.signal; which is then used to abort
export async function registerListener(ns: NS, port: number, handler: (_: any) => void, sig: AbortSignal, peek: boolean): Promise<void> {
    try {
        while (!sig.aborted) {
            await ns.port.nextWrite(port)
            if (peek)
                handler(ns.port.peek(port))
            else
                while (!ns.port.isEmpty(port))
                    handler(ns.port.read(port))
        }
    } catch (err) {
        // @ts-ignore
        if (err.name !== "AbortError")
            console.log(err)
    }
    return Promise.resolve()
}

/**
 * @param ns
 * @param number - request to increase by this number
 * */
export async function requestRamChange(ns:NS, number: number) {
    const hostname = ns.getHostname();
    const currentPrice = ns.ramOverride();
    while (freeRam(ns, hostname, true) < (currentPrice + number)) {
        await ns.asleep(50);
    }
    ns.ramOverride(currentPrice + number);
}

export function formatObj(obj: object) {
    return JSON.stringify(obj, undefined, 4);
}

export function max(obj: CommandSpec) {
    return (Object.values(obj) as number[]).reduce((max, a) => Math.max(max, a), 0);
}

export function freeRam(ns: NS, hostname: string, ignoreReserves = false) {
    const max = isHacknet(hostname) ? ns.getServerMaxRam(hostname) / 8 : ns.getServerMaxRam(hostname)
    const free = max - ns.getServerUsedRam(hostname);
    if (hostname === "home" && !ignoreReserves) {
        return Math.max(free - 64, 0);
    }
    return free;
}

export function sumObject(obj: any) {
    return (Object.values(obj) as number[]).reduce((sum, a) => sum + a, 0);
}

export function freeNetwork(ns: NS) {
    ns.print("WARN clearing network")
    const ignoreScripts = new Set([
        "scripts/basic/master.ts",
        "scripts/farm_utility.ts",
        "filewatch.ts",
        "bladerunner.ts",
        "master.ts"
    ])

    getNetwork(ns, true).filter(s => ns.hasRootAccess(s)).forEach(s => {
        if (s !== "home")
            ns.killall(s, true)
        else {
            const runningScripts = ns.ps("home");
            ns.print(JSON.stringify(runningScripts))
            runningScripts.forEach(script => {
                if (!script.filename.includes("singularity") && !ignoreScripts.has(script.filename))
                    ns.kill(script.pid)
            });
        }
    });
}

///tries to run a script unless an exact copy is already running on the host
export function runSingleInstance(ns: NS, path: string, threadOrOptions?: number | RunOptions | undefined, ...args: ScriptArg[]): number | null {
    if (ns.isRunning(path, undefined, ...args))
        return null;
    const pid = ns.run(path, threadOrOptions, ...args);
    return pid === 0 ? null : pid;
}

export function networkThreads(ns: NS) {
    return getNetwork(ns, true).filter(s => ns.hasRootAccess(s))
        .flatMap(s => freeRam(ns, s))
        .reduce((threads, s) => threads + Math.floor(s / 1.75), 0)
}

export async function assignFarm(ns: NS): Promise<string | null> {
    const available_farms = ns.cloud.getServerNames();
    for (const farm of available_farms) {
        if ((ns.getServerUsedRam(farm) / ns.getServerMaxRam(farm)) < 0.75 && ns.getServerMaxRam(farm) >= 512) {
            ns.toast("Assigned farm: " + farm)
            return farm;
        }
    }

    if (ns.cloud.getServerNames.length !== ns.cloud.getServerLimit()) {
        const server_sizes = [512, 1024, 2048, 4096]
        const options = server_sizes.flatMap((size) => {
            return `${size} GB - ${Math.floor(ns.cloud.getServerCost(size) / 10000) / 100}`
        })

        const choice = await ns.prompt(`Not enough farms available, purchase another?`, {
            type: "select",
            choices: options
        })
        if (choice) {
            return ns.cloud.purchaseServer(`farm-${available_farms.length + 1}`, parseInt(choice.toString().split(" ")[0]))
        }
    }

    return null;
}

export function distributeWork(ns: NS, threads: Partial<BatchThreads>, splitGrow: boolean = false): Map<string, Partial<BatchThreads>> {
    const jobs = new Map<string, Partial<BatchThreads>>();
    const servers = getServersByFreeRam(ns, true);
    const tempThreads = {...threads}
    servers.forEach(s => {
        const job = assignJob(s, tempThreads, splitGrow);
        if (sumObject(job) > 0)
            jobs.set(s.hostname, job)
    })
    return jobs;

    function assignJob(server: Server, threads: Partial<BatchThreads>, splitGrow?: boolean): Partial<BatchThreads> {
        let ram = freeRam(ns, server.hostname)
        const result: Partial<BatchThreads> = {}

        for (const k of Object.keys(threads)) {
            const key = k as keyof BatchThreads;
            if (threads[key] === undefined)
                continue;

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
}

export function getServersByFreeRam(ns: NS, includeHome?: boolean) {
    return getNetwork(ns, includeHome)
        .filter(h => ns.hasRootAccess(h))
        .sort(compare)
        .map(s => ns.getServer(s));

    function compare(a: string, b: string) {
        if (isHacknet(a) !== isHacknet(b))
            return isHacknet(a) ? 1 : -1;
        return freeRam(ns, a) - freeRam(ns, b)
    }
}

export function isHacknet(hostname: string) {
    return hostname.includes("hacknet-server-") && !isNaN(parseInt(hostname.at(-1) ?? ""))
}

export function getNetwork(ns: NS, includeHome?: boolean): string[] {
    const visited = new Set<string>();

    function traverse(hostname: string) {
        if (visited.has(hostname)) {
            return;
        }

        visited.add(hostname)
        const neighbors = ns.scan(hostname);
        for (const neighbor of neighbors) {
            traverse(neighbor)
        }
    }

    traverse(ns.getHostname())
    if (!includeHome)
        visited.delete("home")
    return Array.from(visited);
}

export function getTimestamp(showMilisecond?: boolean) {
    const options: Intl.DateTimeFormatOptions = {
        hour: "2-digit",
        hour12: false,
        minute: "2-digit",
        second: "2-digit",
        fractionalSecondDigits: showMilisecond ? 3 : undefined
    }
    return `[${new Date().toLocaleTimeString("en-US", options)}]`
}

export function round(n: number, digits: number) {
    return Math.round(n * Math.pow(10, digits)) / Math.pow(10, digits)
}

export async function waitForRun(ns: NS, script: string, cancel?: () => boolean, ...args: ScriptArg[]): Promise<boolean | null> {
    const pid = ns.run(script, undefined, ...args);
    if (!pid)
        return false;
    while (true) {
        if (!ns.isRunning(pid))
            break;
        if (cancel && cancel()) {
            ns.kill(pid);
            return null;
        }
        await ns.sleep(500);
    }
    return true;
}

export async function waitForExecute(ns: NS, script: string, target: string, threads?: number, ...args: ScriptArg[]): Promise<void> {
    const pid = ns.exec(script, target, {threads: threads ?? 1}, ...args);
    while (true) {
        if (!ns.isRunning(pid))
            break
        await ns.asleep(500);
    }
}

export function copyServer(ns: NS, hostname: string) {
    const target = ns.getServer(hostname);
    const temp = {...ns.formulas.mockServer(), ...target}
    return temp;
}

export function verboseLog(ns: NS, text: string, scriptFlags: Set<string>) {
    if (scriptFlags.has("-v"))
        ns.print(text)
}

export function getPath(ns: NS, target: string) {
    const queue: IServerNode[] = [{name: "home", path: ["home"]}];
    const visited = new Set(["home"]);

    while (queue.length > 0) {
        const {name, path} = queue.shift()!;
        const neighbors = ns.scan(name);

        for (const neighborName of neighbors) {
            if (!visited.has(neighborName)) {
                if (neighborName.includes(target)) {
                    return [...path, neighborName];
                }

                visited.add(neighborName);
                queue.push({
                    name: neighborName,
                    path: [...path, neighborName] // Extend the path
                });
            }
        }
    }

    return null;
}

export function main(ns: NS) {
    ns.ramOverride(1.6);
    Array.prototype.mapAsync = async function <T, U>(
        this: T[],
        callback: (value: T, index: number, array: T[]) => Promise<U> | U
    ): Promise<U[]> {
        return Promise.all(
            this.map((item, index) => callback(item, index, this))
        );
    };
}


interface IServerNode {
    name: string;
    path: string[];
}

export class IServer {
    hostname: string;
    money: number;
    maxMoney: number;
    security: number;
    minSecurity: number;
    maxRam: number;
    tasks: Map<string, ProgramTask>;

    constructor(s: Server) {
        this.hostname = s.hostname;
        this.money = s.moneyAvailable ?? -1;
        this.maxMoney = s.moneyMax ?? -1;
        this.security = s.hackDifficulty ?? -1;
        this.minSecurity = s.minDifficulty ?? -1;
        this.maxRam = s.maxRam;
        this.tasks = new Map<string, ProgramTask>();
    }

    registerTask(task: ProgramTask) {
        if (this.tasks.has(task.pid.toString()))
            throw new Error('Duplicate ID setting, by definition this should not happen...')
        const timeoutId = setTimeout(() => {
            this.tasks.delete(task.pid.toString())
        }, task.duration);
        this.tasks.set(task.pid.toString(), {...task, timeoutId});
    }

    destroy() {
        for (const entry of this.tasks.entries()) {
            clearTimeout(entry[1].timeoutId);
        }
        this.tasks.clear()
    }
}

export interface ProgramTask {
    pid: number;
    filename: string;
    threads: number;
    duration: number;
    start: Date;
    end: Date;
    data: string[];
    timeoutId?: number;
}

export interface CommandSpec {
    hck: number;
    grw: number;
    hckwkn: number;
    grwwkn: number;
}

export interface BatchThreads {
    grow: number;
    hack: number;
    grow_weaken: number;
    hack_weaken: number;
}