import {
    DARKNET_REPORTING_CHANNEL,
    DARKNET_VERSIONING_CHANNEL,
    DnetMessageFactory, FILES,
    FISHMAN_PRICE,
    LIBER_SCRIPT_NAME,
    LIBERATOR_PRICE, PHISH_SCRIPT_NAME, STASIS_SCRIPT_NAME,
    TROJAN_PRICE, TROJAN_SCRIPT_NAME,
    WORM_PRICE, WORM_SCRIPT_NAME
} from "./darknet_lib";
import {freeRam, registerListener, waitForExecute} from "../library";

export async function main(ns: NS) {
    ns.ramOverride(4.75);
    if (ns.args.length < 1)
        throw SyntaxError("Trojan received no args")
    const CURRENT_HOSTNAME = ns.args[0]!.toString();
    let CURRENT_DETAILS = ns.dnet.getServerDetails();
    const abortController = new AbortController();
    const postman = new DnetMessageFactory();
    let availableRam = freeRam(ns, CURRENT_HOSTNAME);

    let runningCracks = new Map<string, number>()
    let PASSWORDS = new Map<string, string>();
    let runningFish: number[] = [];

    ns.atExit(() => {
        abortController.abort("exit");
    })

    if (CURRENT_DETAILS.blockedRam > 0) {
        await waitForExecute(ns, LIBER_SCRIPT_NAME, CURRENT_HOSTNAME, Math.floor(availableRam / LIBERATOR_PRICE), CURRENT_HOSTNAME)
    }

    updatePasswords(ns.port.peek(DARKNET_VERSIONING_CHANNEL));
    registerListener(ns, DARKNET_VERSIONING_CHANNEL, (data) => updatePasswords(data), abortController.signal, true)

    while (true) {
        CURRENT_DETAILS = ns.dnet.getServerDetails();
        availableRam = freeRam(ns, CURRENT_HOSTNAME);
        // update running cracks
        const tempCracks = []
        for (let crack of runningCracks) {
            if (ns.isRunning(crack[1], CURRENT_HOSTNAME))
                tempCracks.push(crack);
        }
        runningCracks = new Map(tempCracks);

        //scan network for neighbors that aren't part of the swarm
        const neighbors = ns.dnet.probe();
        if (determineStasis(neighbors))
            stasis();

        for (const neighbor of neighbors) {
            availableRam = freeRam(ns, CURRENT_HOSTNAME);
            const details = ns.dnet.getServerDetails(neighbor);

            if (details.hasSession) {
                if (!ns.isRunning(TROJAN_SCRIPT_NAME, neighbor, neighbor) && !ns.isRunning(STASIS_SCRIPT_NAME, neighbor)) {
                    if (freeRam(ns, neighbor) >= (TROJAN_PRICE + LIBERATOR_PRICE))
                        spread(neighbor);
                    else if (details.blockedRam !== 0) {
                        tryRunScript(LIBERATOR_PRICE, () => {
                            return ns.exec(LIBER_SCRIPT_NAME, CURRENT_HOSTNAME, undefined, neighbor);
                        })
                    }
                }
                continue;
            }

            if (PASSWORDS.has(neighbor)) {
                if (!ns.dnet.connectToSession(neighbor, PASSWORDS.get(neighbor)!).success)
                    invalidatePassword(neighbor)
                else
                    continue;
            }

            //crack is taking longer than one run, usually searches like Factori-0s
            if (runningCracks.has(neighbor))
                continue;
            tryRunScript(WORM_PRICE, () => {
                const crackpid = ns.exec(WORM_SCRIPT_NAME, CURRENT_HOSTNAME, undefined, JSON.stringify({
                    hostname: neighbor,
                    type: details.modelId,
                    ptype: details.passwordFormat,
                    plen: details.passwordLength,
                    hint: details.passwordHint,
                    data: details.data
                }))
                if (crackpid) {
                    runningCracks.set(neighbor, crackpid)
                }
                return crackpid;
            })
        }

        const caches = ns.ls(CURRENT_HOSTNAME, ".cache")
        for (const c of caches) {
            tryDodge("dnet.openCache", [c])
            await ns.asleep(50);
        }

        availableRam = freeRam(ns, CURRENT_HOSTNAME);
        const possibleFishes = Math.floor(availableRam / FISHMAN_PRICE);
        for (let i = 0; i < possibleFishes; i++) {
            const pid = ns.exec(PHISH_SCRIPT_NAME, CURRENT_HOSTNAME)
            if (pid === 0) {
                break;
            }
            runningFish.push(pid);
        }

        await ns.dnet.nextMutation()
    }


    function tryRunScript(price: number, spawner: () => number | null) {
        let availableRam = freeRam(ns, CURRENT_HOSTNAME)
        if (availableRam < price) {
            const freeableRAM = runningFish.length * FISHMAN_PRICE
            const neededRam = price - availableRam;
            if (freeableRAM < neededRam)
                return 0;
            ns.kill(runningFish.shift()!);
        }
        return spawner();
    }

    function tryDodge(name: string, args?: any[] ) {
        const price = 1.6 + ns.getFunctionRamCost(name);
        return tryRunScript(price, () => {
            if (args)
               return ns.exec("/scripts/special/dodge.ts", CURRENT_HOSTNAME, undefined, name, JSON.stringify(args))
            else
                return ns.exec("/scripts/special/dodge.ts", CURRENT_HOSTNAME, undefined, name)
        })
    }

    function updatePasswords(data: string) {
        if (!data || data === "NULL PORT DATA")
            return;
        PASSWORDS = new Map<string, string>(JSON.parse(data))
    }

    function invalidatePassword(host: string) {
        PASSWORDS.delete(host);
        ns.port.write(DARKNET_REPORTING_CHANNEL, postman.invalidateMessage(host))
    }

    function spread(host: string) {
        ns.scp(FILES, host, "home");
        ns.exec(TROJAN_SCRIPT_NAME, host, undefined, host)
    }

    function determineStasis(neigh: string[]) {
        const serversInStasis = ns.dnet.getStasisLinkedServers().map(s => ({hostname: s, ...ns.dnet.getServerDetails(s)}));
        const isLabNear = neigh.map(s => ({hostname: s, ...ns.dnet.getServerDetails(s)})).find(s => s.modelId === "(The Labyrinth)");
        const stasisedDepths = serversInStasis.map(s => s.depth);
        const currDepth = CURRENT_DETAILS.depth;

        if (serversInStasis.length >= ns.dnet.getStasisLinkLimit() - 1 && !isLabNear)
            return;

        if (stasisedDepths.includes(currDepth))
            return false;

        if (serversInStasis.find(s => s.hostname === CURRENT_HOSTNAME))
            return false;

        return (currDepth >= 8 && (currDepth % 4 === 0)) || isLabNear;
    }

    function stasis() {
        const serversInStasis = new Set(ns.dnet.getStasisLinkedServers());
        if (serversInStasis.has(CURRENT_HOSTNAME))
            return;
        const runningpids = [...runningCracks.values(), ...runningFish];
        for (const runningpid of runningpids) {
            ns.kill(runningpid)
        }

        const res = tryDodge("spawn", [STASIS_SCRIPT_NAME, {spawnDelay: 50}, CURRENT_HOSTNAME])
        if (res) {
            ns.exit(); //to make room for the script
        }
    }
}