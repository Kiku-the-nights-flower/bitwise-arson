import {getNetwork} from "../library"

export async function main(ns: NS) {
    getNetwork(ns).forEach((h: string) => crack(h));

    function crack(hostname: string) {
        //anti hacknet/farm cracking
        if (hostname.includes("hacknet-server-") || hostname.includes("farm-"))
            return;
        ns.brutessh(hostname);
        ns.ftpcrack(hostname);
        ns.relaysmtp(hostname);
        ns.httpworm(hostname);
        ns.sqlinject(hostname);
        ns.nuke(hostname);
    }
}