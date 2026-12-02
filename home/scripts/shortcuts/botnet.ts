import {freeRam} from '../library'

export async function main(ns: NS) {
    const hostname = ns.args[0].toString();
    let threads = Math.floor(freeRam(ns, hostname) / ns.getScriptRam("/scripts/slave.ts"));
    if (threads === 0) {
        ns.toast(`Host ${hostname} with max ram ${ns.getServerMaxRam(hostname)} could not start a single slave thread.`)
        return;
    }
    if (hostname.includes("farm"))
        threads = Math.floor(threads * 0.9)
    ns.scp("/scripts/slave.ts", hostname);
    ns.exec("/scripts/slave.ts", hostname, {threads})
}