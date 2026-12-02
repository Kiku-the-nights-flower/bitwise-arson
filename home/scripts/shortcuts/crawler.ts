import {waitForRun} from "../library"

export async function main(ns: NS) {
    const waitForFinish = ns.args.at(1)?.valueOf() ?? true;
    ns.tprint(`Crawling network and executing ${ns.args[0].toString()}`)
    const network = getNetwork();
    for (const host of network) {
        if (waitForFinish)
            await doWorkAsync(host)
        else {
            doWork(host);
            await ns.sleep(2000)
        } 
    }

    ns.tprint(`Finished crawling through network.`)


    function doWork(hostname: string) {
        ns.run(ns.args[0].toString(), undefined, hostname)
    }
    
    async function doWorkAsync(hostname: string) {
        await waitForRun(ns, ns.args[0].toString(), undefined, hostname);
    }
    
    function getNetwork() {
        const visited = new Set<string>();
        function traverse(hostname: string) {
            if (visited.has(hostname)) {
                return;
            }

            visited.add(hostname);
            const neighbors = ns.scan(hostname);
            for (const neighbor of neighbors) {
                traverse(neighbor)
            }
        }

        traverse(ns.getHostname())
        visited.delete("home")
        return Array.from(visited);
    }
}
