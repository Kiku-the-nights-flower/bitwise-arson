import {fetchFunction, getNetwork, getTimestamp} from "../library";
import {solve} from "./solver";

const REWARD_LOG = "/data/contracts/rewards.txt"
const ISSUE_LOG = "/data/contracts/issues.txt"

export async function main(ns: NS) {
    ns.disableLog("ALL")
    ns.enableLog("print")
    const network = getNetwork(ns);
    const args = new Set(ns.args.map(sa => sa.toString()));

    if (!ns.fileExists(REWARD_LOG))
        ns.write(REWARD_LOG, "", "w");

    if (!ns.fileExists(ISSUE_LOG))
        ns.write(ISSUE_LOG, "", "w");

    for (const hostname of network) {
        const contracts = ns.ls(hostname, ".cct")
        for (const contr of contracts) {
            try {
                const resolution = await solve(ns, hostname, contr);
                if (resolution) {
                    ns.write(REWARD_LOG, `${getTimestamp()} - ${resolution}\n`, "a")
                    ns.toast(resolution)
                }
                else if (resolution === "") {
                    const type =
                        await fetchFunction<CodingContractName>(ns, "codingcontract.getContractType", [contr, hostname])
                    const answer = await solve(ns, hostname, contr, true)
                    ns.write(ISSUE_LOG, `${hostname}\t${type}\t${contr}\t${JSON.stringify(answer)}\n`)
                }
            } catch (e) {
                console.log(e)
                ns.print(e);
                ns.alert(e)
            }
        }
    }
}
