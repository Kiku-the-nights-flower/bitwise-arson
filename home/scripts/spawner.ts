export async function main(ns: NS) {
    const script = ns.args.at(0)!.toString();
    const count = parseInt((ns.args.at(1) ?? 1).toString())
    const spawnDelay = parseInt((ns.args.at(2) ?? 50).toString())
    const hostname = (ns.args.at(3) ?? ns.getHostname()).toString()
    ns.scp(script, ns.getHostname(), "home");
    
    ns.spawn(script, {threads: count, spawnDelay}, hostname)
}