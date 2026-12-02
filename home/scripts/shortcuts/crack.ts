export async function main(ns: NS) {
    const target = ns.args[0].toString();
    ns.brutessh(target);
    ns.ftpcrack(target);
    ns.relaysmtp(target);
    ns.httpworm(target);
    ns.sqlinject(target);
    ns.nuke(target);
}


export function autocomplete(data, args) {
    return data.servers;
}
