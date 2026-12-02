import {getNetwork} from '../library'

export async function main(ns: NS) {
    ns.disableLog("ALL")
    ns.ui.openTail()
    ns.clearLog()
    const moneyServers = getNetwork(ns)
                            .flatMap(s => ns.getServer(s))
                            .sort((a,b) => (b.moneyMax ?? 0) - (a.moneyMax ?? 0))
                            .filter(s => (s.requiredHackingSkill ?? 0) <= ns.getHackingLevel())    
                            .slice(0,10)
                            .sort((a,b) => ((b.moneyMax ?? 0) / (b.minDifficulty ?? 1)) - ((a.moneyMax ?? 0) / (b.minDifficulty ?? 1)))
                        ;
    ns.print(JSON.stringify({...moneyServers[0], moneyAvailable:  ns.format.number(moneyServers[0].moneyAvailable ?? 0), moneyMax: ns.format.number(moneyServers[0].moneyMax ?? 0)}, undefined, 4))
}