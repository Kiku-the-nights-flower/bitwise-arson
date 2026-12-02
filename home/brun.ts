import {fetchFunction, getTimestamp} from "./scripts/library";

type BladeburnerGeneralActionName =
    BladeburnerActionName
    | BladeburnerBlackOpName
    | BladeburnerContractName
    | BladeburnerOperationName;
type BlackOp = {
    name: BladeburnerBlackOpName,
    rank: number
}


const SETTINGS = "/data/bladeburner.txt"
const PRIORITYSKILLS: BladeburnerSkillName[] = ["Overclock", "Blade's Intuition", "Digital Observer", "Short-Circuit"];
const NONPRIOSKILLS: BladeburnerSkillName[] = ["Cloak", "Reaper", "Reaper", "Cyber's Edge"];

export async function main(ns: NS) {
    ns.disableLog("ALL")
    ns.ui.openTail();

    const NODE_MULTIPLIERS = await fetchFunction<BitNodeMultipliers>(ns, "getBitNodeMultipliers")
    const OPERATIONS = ns.bladeburner.getOperationNames();
    const CONTRACTS = ns.bladeburner.getContractNames();
    const flags = new Set<string>(ns.args.map(s => s.toString()));
    let city = await fetchFunction<CityName>(ns, "bladeburner.getCity");
    const statSum = () => {
        let player = ns.getPlayer();
        let stats = [player.skills.agility, player.skills.defense, player.skills.dexterity, player.skills.strength]
        return stats.reduce((a, b) => a + b, 0);
    }
    let lastChange = new Date().valueOf();
    let lastValue = statSum();
    const trainingDuration = await actionTimeRemaining(["General", "Training"])

    //train until 4 trainings fail to up skills.
    if (!flags.has("no-train")) {
        ns.print("INFO starting training...")
        while (true) {
            await executeAction(["General", "Training"]);
            if (statSum() > lastValue) {
                ns.print("INFO uptick in stats detected, continuing")
                lastValue = statSum();
                lastChange = new Date().valueOf()
            }

            if (new Date().valueOf() - lastChange > (3 * trainingDuration))
                break;
        }
    }

    while (true) {
        const currentPop = await fetchFunction<number>(ns, "bladeburner.getCityEstimatedPopulation", [city])
        if (currentPop <= 8e8)
            await moveCities();
        const action = await nextAction();
        ns.print(`${getTimestamp()} - Starting ${action[1]}`)
        await executeAction(action);
        await ns.bladeburner.nextUpdate();
        await handleSkills();
        await ns.bladeburner.nextUpdate();
    }

    async function executeAction(action: [BladeburnerActionType, BladeburnerGeneralActionName]) {
        const [type, name] = action;
        const duration = await actionDuration(action);
        const remaining = await actionTimeRemaining(action);
        if (type === "Operations" && (await actionProbability(type, name)) > 0.90) {
            await fetchFunction(ns, "bladeburner.setTeamSize", [type, name, 0]);
        }

        if (remaining < duration) {
            await ns.asleep(remaining);
            return;
        }

        const startSuccess = await fetchFunction<boolean>(ns, "bladeburner.startAction", [type, name]);
        if (startSuccess)
            await ns.asleep(duration);
    }

    async function moveCities() {
        const cities = await ["Aevum", "Chongqing", "Sector-12", "New Tokyo", "Ishima", "Volhaven"].mapAsync(async c => ({
            name: c as CityName,
            population: await fetchFunction<number>(ns, "bladeburner.getCityEstimatedPopulation", [c])
        }))
        const c = cities.sort((ca, cb) => cb.population - ca.population)[0];
        await fetchFunction(ns, "bladeburner.switchCity", [c!.name]);
        ns.print(`${getTimestamp()} - Moved cities to ${c!.name}`)
        city = c!.name;
    }

    async function nextAction(): Promise<[BladeburnerActionType, BladeburnerGeneralActionName]> {
        const rank = await fetchFunction<number>(ns, "bladeburner.getRank")
        const stamina = await fetchFunction<[number, number]>(ns, "bladeburner.getStamina");
        const isChaos = 50 < (await fetchFunction<number>(ns, "bladeburner.getCityChaos", [city]))
        const teamSize = await fetchFunction(ns, "bladeburner.getTeamSize")

        const nextBlackop = await fetchFunction<BlackOp | null>(ns, "bladeburner.getNextBlackOp");
        if (!nextBlackop)
            throw new Error("All black ops cleared, yeet that bitnode");
        await fetchFunction(ns, "bladeburner.setTeamSize", ["Black Operations", nextBlackop.name, teamSize])
        if ((stamina[0] / stamina[1]) < 0.45)
            return ["General", "Hyperbolic Regeneration Chamber"]

        const blackopProb = await actionProbability("Black Operations", nextBlackop.name);
        const blackopSelectable = await isSelectable("Black Operations", nextBlackop.name)
        if (blackopSelectable && rank >= nextBlackop.rank && blackopProb >= Math.random()) {
            return ["Black Operations", nextBlackop.name]
        }

        const probabilityInstability = await fetchFunction<[number, number]>(ns, "bladeburner.getActionEstimatedSuccessChance", ["Operations", "Assassination"]);
        ns.print("Instability: " + (probabilityInstability[1] - probabilityInstability[0]))
        if ((probabilityInstability[1] - probabilityInstability[0]) >= 0.12) { // targeting is off, need data
            const roll = Math.random() * 0.7;
            if (await isSelectable("Operations", "Undercover Operation") &&
                await actionProbability("Operations", "Undercover Operation") >= roll
            )
                return ["Operations", "Undercover Operation"];
            if (await isSelectable("Operations", "Investigation") && await actionProbability("Operations", "Investigation") >= roll)
                return ["Operations", "Investigation"];
            if (ns.getPlayer().money < (250 * 1e6) && await isSelectable("Contracts", "Tracking") && await actionProbability("Contracts", "Tracking") >= roll)
                return ["Contracts", "Tracking"];
            return ["General", "Field Analysis"]
        }

        if (isChaos) { //we should probably move out of the city then, but probably there arent any more cities without chaos
            const roll = Math.random() * 0.8;
            if (await isSelectable("Operations", "Stealth Retirement Operation") && await actionProbability("Operations", "Stealth Retirement Operation") >= roll)
                return ["Operations", "Stealth Retirement Operation"];
            return ["General", "Diplomacy"]
        }

        if (ns.getPlayer().money < (50 * 1e6)) {
            const contr = await selectContract(Math.random() * 0.8);
            if (contr)
                return contr;
        }
        const opchoice = await selectOperation(teamSize);
        if (opchoice)
            return opchoice;

        if (teamSize < 5) {
            const roll = Math.random();
            const prob = await actionProbability("General", "Recruitment");
            if (prob > roll)
                return ["General", "Recruitment"]
        }

        const roll = Math.random()
        if (roll <= (await fetchFunction(ns, "bladeburner.getActionEstimatedSuccessChance", ["General", "Recruitment"])))
            return ["General", "Recruitment"]
        const contr = await selectContract(Math.random() * 0.8);
        return contr ?? ["General", "Training"];
    }

    async function handleSkills() {
        let overclockLevel = await fetchFunction<number>(ns, "bladeburner.getSkillLevel", ["Overclock"]);
        const tempPrices: [BladeburnerSkillName, number][] = [];
        for (let s of PRIORITYSKILLS) {
            const p = await fetchFunction<number>(ns, "bladeburner.getSkillUpgradeCost", [s]);
            tempPrices.push([s, p])
        }
        const prices = new Map<BladeburnerSkillName, number>(tempPrices);


        let lastSP = 0;
        while (true) {
            let sp = await fetchFunction<number>(ns, "bladeburner.getSkillPoints")
            if (lastSP === sp)
                return;
            lastSP = sp;
            if (overclockLevel < 90) {
                while (sp >= prices.get("Overclock")!) {
                    const purchaseResult = await purchaseSkill("Overclock");
                    if (purchaseResult[0]) {
                        ns.print(`${getTimestamp()} - Bought Overclock`)
                        sp -= prices.get("Overclock")!
                        prices.set("Overclock", purchaseResult[1]);
                        overclockLevel++;
                    }
                }
            }

            if (sp * 1.1 >= prices.get("Overclock")!) {
                ns.print(`${getTimestamp()} - Saving for Overclock`)
                return;
            }

            for (let i = 1; i < PRIORITYSKILLS.length; i++) {
                const skillName = PRIORITYSKILLS[i]!;
                while (true) {
                    const purchaseResult = await purchaseSkill(skillName)
                    if (!purchaseResult[0])
                        break;
                    sp -= prices.get(skillName)!
                    prices.set(skillName, purchaseResult[1])
                    ns.print(`${getTimestamp()} - Purchased ${skillName}`)
                }
            }

            //try buying non-priority sometimes
            if (Math.random() < 0.3) {
                const nonPrioLength = NONPRIOSKILLS.length;
                const midasLvl = await fetchFunction<number>(ns, "bladeburner.getSkillLevel", ["Hands of Midas"])
                const selection =
                    NONPRIOSKILLS[Math.round(Math.random() * (midasLvl > 5 ? nonPrioLength - 1 : nonPrioLength))] ?? "Hands of Midas";
                const price = await fetchFunction<number>(ns, "bladeburner.getSkillUpgradeCost", [selection, 1])
                const res = await purchaseSkill(selection);
                if (!res[0]) {
                    return;
                }
                sp -= price
                ns.print(`${getTimestamp()} - Purchased ${selection}`)
            }
        }
    }

    async function actionTimeRemaining(action: [BladeburnerActionType, BladeburnerGeneralActionName]) {
        const [type, name] = action;
        const currentAction = await fetchFunction<{
            type: BladeburnerActionType,
            name: BladeburnerGeneralActionName
        } | null>(ns, "bladeburner.getCurrentAction")
        let duration = await fetchFunction<number>(ns, "bladeburner.getActionTime", [type, name])
        const bonustime = await fetchFunction<number>(ns, "bladeburner.getBonusTime");
        let spentPercent = 0;
        if (currentAction && currentAction.name === name) {
            const spent = await fetchFunction<number>(ns, "bladeburner.getActionCurrentTime")
            spentPercent = spent / duration;
        }

        if (duration <= bonustime) {
            duration /= 5;
        }

        if (spentPercent > 0) {
            duration -= duration * spentPercent;
        }

        return duration;
    }

    async function actionDuration(action: [BladeburnerActionType, BladeburnerGeneralActionName]) {
        const bonustime = await fetchFunction<number>(ns, "bladeburner.getBonusTime");
        let duration = await fetchFunction<number>(ns, "bladeburner.getActionTime", action)
        if (duration <= bonustime)
            duration /= 5;
        return duration;
    }

    async function purchaseSkill(skill: BladeburnerSkillName): Promise<[boolean, number]> {
        const success = await fetchFunction<boolean>(ns, "bladeburner.upgradeSkill", [skill])
        const newPrice = await fetchFunction(ns, "bladeburner.getSkillUpgradeCost", [skill])
        if (success)
            ns.print(`INFO bought ${skill}`)
        return [success, newPrice]
    }

    async function actionProbability(type: BladeburnerActionType, name: BladeburnerGeneralActionName) {
        const probs = await fetchFunction<[number, number]>(ns, "bladeburner.getActionEstimatedSuccessChance", [type, name])
        const returnVal = Math.min(probs[0] * 1.10, probs[1], 1);
        debugPrint(`${name}: ${returnVal}`)
        return Math.min(probs[0] * 1.10, probs[1], 1);
    }

    async function isSelectable(type: BladeburnerActionType, name: BladeburnerGeneralActionName) {
        const remaining = await fetchFunction<number>(ns, "bladeburner.getActionCountRemaining", [type, name]);
        if (name === "Raid") { // Raid requires synthoid communities, deleting them if successful
            const communities = await fetchFunction<number>(ns, "bladeburner.getCityCommunities", [city])
            const chaos = await fetchFunction(ns, "bladeburner.getCityChaos", [city]);
            return communities > 20 && chaos < 30 && remaining > 0 && ((await actionProbability(type, name)) >= 0.4)
        }
        return remaining > 0 && ((await actionProbability(type, name)) >= 0.33);
    }

    async function selectContract(roll: number): Promise<[BladeburnerActionType, BladeburnerGeneralActionName] | null> {
        const choices = []
        for (let co of CONTRACTS) {
            const selectable = await isSelectable("Contracts", co);
            if (!selectable)
                continue;
            const prob = await actionProbability("Contracts", co);
            const rank = await fetchFunction<number>(ns, "bladeburner.getActionRankGain", ["Contracts", co]);
            choices.push({
                type: "Contracts",
                name: co,
                prob,
                rank
            })
        }
        const choice = choices.sort((a, b) => b.rank - a.rank).filter(c => c.prob >= roll)[0];
        if (choice)
            return ["Contracts", choice.name]
        return null;
    }

    async function selectOperation(teamsize: number): Promise<[BladeburnerActionType, BladeburnerGeneralActionName] | null> {
        const choices = [];
        const level = await highestLevel("Operations", OPERATIONS);
        for (let op of OPERATIONS) {
            await fetchFunction(ns, "bladeburner.setTeamSize", ["Operations", op, teamsize])
            const selectable = await isSelectable("Operations", op)
            if (!selectable) {
                continue;
            }
            const prob = await actionProbability("Operations", op)
            const duration = await actionDuration(["Operations", op])
            const rank = await fetchFunction<number>(ns, "bladeburner.getActionRankGain", ["Operations", op, level])
            choices.push({
                type: "Operations" as BladeburnerActionType,
                name: op,
                prob,
                rank,
                value: (rank ^ 2 * prob) / (duration / 1000)
            })
        }
        debugPrint(JSON.stringify(choices, undefined, 3))
        const choice = choices.sort((a, b) => b.value - a.value)[0];
        if (choice) {
            debugPrint(`INFO chosen ${choice?.name}, prob: ${ns.format.percent(choice.prob, 2)}, value: ${ns.format.number(choice.value, 2)}`)
            return [choice.type, choice.name];
        }
        return null;
    }

    async function highestLevel(type: BladeburnerActionType, actions: BladeburnerGeneralActionName[]) {
        let max = 0;
        for (const action of actions) {
            max = Math.max(max, await fetchFunction<number>(ns, "bladeburner.getActionMaxLevel", [type, action]))
        }
        return max;
    }

    function debugPrint(text: string) {
        if (flags.has("debug"))
            ns.print(text);
    }
}