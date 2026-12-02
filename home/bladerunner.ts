export async function main(ns: NS) {
    ns.ui.openTail();
    ns.clearLog();
    ns.disableLog("ALL")
    ns.bladeburner.switchCity("Sector-12");
    const FLAGS = new Set<string>(ns.args.map(a => a.toString()));

    let skillProbeCompleted = false;
    const relevantSkills: { kill: boolean | null, stealth: boolean | null } = { kill: null, stealth: null }
    let currentCity: "Sector-12" | CityName | "Aevum" | "Chongqing" | "New Tokyo" | "Ishima" | "Volhaven" = "Sector-12";
    let currentBlackOp = ns.bladeburner.getNextBlackOp()?.name;
    /* MAIN LOOP*/
    while (true) {
        doMoveCities();
        const action = determineAction();
        await runAction(action);
        await ns.bladeburner.nextUpdate();
        purchaseSkills();
        await ns.bladeburner.nextUpdate();
    }

    function doMoveCities() {
        if (ns.bladeburner.getCityEstimatedPopulation(currentCity) >= 8e8)
            return;
        const cities = Object.values(ns.enums.CityName)
            .flatMap(c => ({ name: c, population: ns.bladeburner.getCityEstimatedPopulation(c) }))
            .sort((a, b) => b.population - a.population);
        ns.bladeburner.switchCity(cities[0].name);
        currentCity = cities[0].name;
    }

    function determineAction(): BladerunnerAction {
        const player = ns.getPlayer();
        const stamina = ns.bladeburner.getStamina();
        const staminaPercentage = Math.round((stamina[0] / stamina[1]) * 100) / 100
        const chaosHigh = ns.bladeburner.getCityChaos(currentCity) > 50;
        const preferInformation = ((avgContractSuccessChanceDelta() * 0.25 + avgOperationSuccessChanceDelta() * 0.75) / 2) > 0.05;

        //tired
        if (staminaPercentage <= 0.5) {
            if (chaosHigh)
                return BladeburnerGeneralActionName.Diplomacy;
            if (gradeActionSuccessChance(BladeburnerGeneralActionName.Recruitment) >= 0.8)
                return BladeburnerGeneralActionName.Recruitment
            if (avgContractSuccessChanceDelta() > 0.3)
                return BladeburnerGeneralActionName.FieldAnalysis;
            if (avgContractCount() < 10)
                return BladeburnerGeneralActionName.InciteViolence;
            return BladeburnerGeneralActionName.HyperbolicRegen;
        }

        if (preferInformation && chaosHigh) {
            if (isActionAvailable(BladeburnerOperationName.StealthRetirement) && gradeActionSuccessChance(BladeburnerOperationName.StealthRetirement) > 0.8)
                return BladeburnerOperationName.StealthRetirement
            if (isActionAvailable(BladeburnerContractName.Tracking) && gradeActionSuccessChance(BladeburnerContractName.Tracking) > 0.8)
                return BladeburnerContractName.Tracking
        }

        if (chaosHigh) {
            if (isActionAvailable(BladeburnerOperationName.StealthRetirement) && gradeActionSuccessChance(BladeburnerOperationName.StealthRetirement) > 0.75)
                return BladeburnerOperationName.StealthRetirement;
            return BladeburnerGeneralActionName.Diplomacy;
        }

        /* BLACK OPS */
        if (isBlackOpFeasible())
            return ns.bladeburner.getNextBlackOp()!.name;
        else if (ns.bladeburner.getTeamSize() < 10 && ns.bladeburner.getActionEstimatedSuccessChance(BladeburnerActionType.General, BladeburnerGeneralActionName.Recruitment)[0] > 0.90) {
            return BladeburnerGeneralActionName.Recruitment;
        }

        /* OPERATIONS */
        const doLethal = ns.bladeburner.getCityEstimatedPopulation(currentCity) > 1e9;
        if (!doLethal || preferInformation) {
            const nonLethal = [BladeburnerOperationName.Undercover, BladeburnerOperationName.Investigation]
            for (const op of nonLethal) {
                if (gradeActionSuccessChance(op) > 0.7)
                    return op;
            }
        } else { // go ham
            if (isActionAvailable(BladeburnerOperationName.StealthRetirement) && ns.bladeburner.getCityChaos(currentCity) >= 50 && gradeActionSuccessChance(BladeburnerOperationName.StealthRetirement) > 0.75)
                return BladeburnerOperationName.StealthRetirement;
            if (isActionAvailable(BladeburnerOperationName.Assassination) && gradeActionSuccessChance(BladeburnerOperationName.Assassination) > 0.75 && player.hp.current > 10)
                return BladeburnerOperationName.Assassination;
            if (isActionAvailable(BladeburnerOperationName.Raid) && gradeActionSuccessChance(BladeburnerOperationName.Raid) > 0.75 && player.hp.current > 50)
                return BladeburnerOperationName.Raid;
            if (isActionAvailable(BladeburnerOperationName.Sting) && gradeActionSuccessChance(BladeburnerOperationName.Sting) > 0.75)
                return BladeburnerOperationName.Sting;

            const nonLethal = [BladeburnerOperationName.Undercover, BladeburnerOperationName.Investigation]
            for (const op of nonLethal) {
                if (gradeActionSuccessChance(op) > 0.7)
                    return op;
            }
        }


        /* CONTRACTS */
        if (preferInformation && isActionAvailable(BladeburnerContractName.Tracking))
            return BladeburnerContractName.Tracking;

        if (ns.bladeburner.getActionEstimatedSuccessChance(BladeburnerActionType.General, BladeburnerGeneralActionName.Recruitment)[0] > 0.8)
            return BladeburnerGeneralActionName.Recruitment;

        if (doLethal && !chaosHigh) {
            if (isActionAvailable(BladeburnerContractName.Retirement) && gradeActionSuccessChance(BladeburnerContractName.Retirement) > 0.75)
                return BladeburnerContractName.Retirement;
            if (isActionAvailable(BladeburnerContractName.BountyHunter) && gradeActionSuccessChance(BladeburnerContractName.BountyHunter) > 0.75)
                return BladeburnerContractName.BountyHunter
        }

        if (chaosHigh) {
            return BladeburnerGeneralActionName.Diplomacy;
        }

        if (isActionAvailable(BladeburnerContractName.Tracking) && gradeActionSuccessChance(BladeburnerContractName.Tracking) > 0.75)
            return BladeburnerContractName.Tracking;

        return BladeburnerGeneralActionName.Training;
    }

    function purchaseSkills() {
        const blackOp = ns.bladeburner.getNextBlackOp()
        const skillTypes = {
            "Blade's Intuition": { stealth: true, kill: true, primary: true },
            "Cloak": { stealth: true, kill: false, primary: true },
            "Short-Circuit": { stealth: false, kill: true, primary: true },
            "Digital Observer": { stealth: true, kill: true, primary: true },
            "Evasive System": { stealth: true, kill: false, primary: false },
            "Reaper": { stealth: false, kill: true, primary: false },
        }

        if (!blackOp && !FLAGS.has("int"))
            throw new Error();

        let skillpoints = ns.bladeburner.getSkillPoints();

        if (!skillProbeCompleted && !probeSkills()) {
            return;
        }

        skillpoints = ns.bladeburner.getSkillPoints();
        if (ns.bladeburner.getSkillUpgradeCost("Overclock") <= skillpoints) {
            ns.print("INFO purchasing Overclock")
            ns.bladeburner.upgradeSkill("Overclock");
            skillpoints = ns.bladeburner.getSkillPoints();
        }

        // for intelligence farming purposes
        if (FLAGS.has("int") && ns.bladeburner.getSkillUpgradeCost("Hyperdrive") <= skillpoints) {
            ns.print("INFO purchasing Hyperdrive")
            ns.bladeburner.upgradeSkill("Hyperdrive");
            skillpoints = ns.bladeburner.getSkillPoints();
        }


        const skill = Object.keys(skillTypes).map(skillName => ({
            name: skillName,
            cost: ns.bladeburner.getSkillUpgradeCost(skillName),
            usability: +(skillTypes[skillName].kill && relevantSkills.kill) + +(skillTypes[skillName].stealth && relevantSkills.stealth)
        })).filter(a => a.usability > 0).sort((a, b) => (a.cost / a.usability) - (b.cost / b.usability))

        if (skill.at(0)) {
            ns.print("INFO purchasing " + skill.at(0).name)
            while (ns.bladeburner.upgradeSkill(skill.at(0).name, 1)) { }
        }

        function probeSkills(): boolean {
            const skills = Object.keys(skillTypes).map(skillName => ({
                name: skillName,
                cost: ns.bladeburner.getSkillUpgradeCost(skillName),
                kill: skillTypes[skillName].kill,
                stealth: skillTypes[skillName].stealth,
            })).sort((a, b) => a.cost - b.cost);

            const stealthSkill = skills.filter(skill => !skill.kill && skill.stealth).at(0);
            const killSkill = skills.filter(skill => skill.kill && !skill.stealth).at(0);

            if (!stealthSkill || !killSkill) {
                return false;

            }
            if ((stealthSkill.cost + killSkill.cost) > skillpoints) {
                return false;
            }

            if (blackOp) {
                let blackOpChance = ns.bladeburner.getActionEstimatedSuccessChance(BladeburnerActionType.BlackOp, blackOp.name).reduce((a, b) => a + b, 0) / 2;
                ns.bladeburner.upgradeSkill(stealthSkill.name, 1)
                let newBlackOpChance = ns.bladeburner.getActionEstimatedSuccessChance(BladeburnerActionType.BlackOp, blackOp.name).reduce((a, b) => a + b, 0) / 2;
                if (newBlackOpChance > blackOpChance) {
                    blackOpChance = newBlackOpChance;
                    relevantSkills.stealth = true;
                } else {
                    relevantSkills.stealth = false;
                }

                ns.bladeburner.upgradeSkill(killSkill.name, 1)
                newBlackOpChance = ns.bladeburner.getActionEstimatedSuccessChance(BladeburnerActionType.BlackOp, blackOp.name).reduce((a, b) => a + b, 0) / 2;
                if (newBlackOpChance > blackOpChance) {
                    blackOpChance = newBlackOpChance;
                    relevantSkills.kill = true;
                } else {
                    relevantSkills.kill = false;
                }
            }


            skillProbeCompleted = true;
            return true;
        }
    }

    function isBlackOpFeasible(): boolean {
        const operation = ns.bladeburner.getNextBlackOp();
        if (!operation || ns.bladeburner.getRank() < operation.rank)
            return false;

        return gradeActionSuccessChance(operation.name) > 0.75 && ns.getPlayer().hp.current > 25
    }

    function avgContractSuccessChanceDelta(): number {
        const deltas = ns.bladeburner.getContractNames()
            .map<[number, number]>(a => ns.bladeburner.getActionEstimatedSuccessChance(BladeburnerActionType.Contract, a))
            .flatMap<number>(c => Math.abs(c[0] - c[1]));
        return deltas.reduce((a, b) => a + b, 0) / deltas.length
    }

    function avgOperationSuccessChanceDelta(): number {
        const deltas = ns.bladeburner.getOperationNames()
            .map<[number, number]>(a => ns.bladeburner.getActionEstimatedSuccessChance(BladeburnerActionType.Operation, a))
            .flatMap<number>(c => Math.abs(c[0] - c[1]));
        const blackOp = ns.bladeburner.getNextBlackOp()
        if (blackOp) {
            const blackOpChances = ns.bladeburner.getActionEstimatedSuccessChance(BladeburnerActionType.BlackOp, blackOp.name)
            deltas.push(Math.abs(blackOpChances[0] - blackOpChances[1]) * 3)
        }
        return deltas.reduce((a, b) => a + b, 0) / deltas.length
    }

    function avgContractCount(): number {
        const counts = ns.bladeburner.getContractNames()
            .flatMap(a => ns.bladeburner.getActionCountRemaining(BladeburnerActionType.Contract, a))
        return counts.reduce((a, b) => a + b, 0) / counts.length
    }

    function isActionAvailable(action: BladerunnerAction) {
        return ns.bladeburner.getActionCountRemaining(getActionType(action), action) > 1
    }

    function gradeActionSuccessChance(action: BladerunnerAction): number {
        const actionType = getActionType(action);
        if (actionType == BladeburnerActionType.BlackOp || actionType == BladeburnerActionType.Operation) {
            ns.bladeburner.setTeamSize(actionType, action, ns.bladeburner.getTeamSize())
        }

        const [minProb, maxProb] = ns.bladeburner.getActionEstimatedSuccessChance(actionType, action);
        const delta = Math.abs(minProb - maxProb);
        let probScore = roundNumber((minProb + maxProb) / 2);
        return probScore - (delta * 0.1)
    }

    async function runAction(action: BladerunnerAction): Promise<void> {
        const currentAction = ns.bladeburner.getCurrentAction();
        const actionType = getActionType(action);
        let estimatedTime = ns.bladeburner.getActionTime(actionType, action)
        let alreadyElapsed = ns.bladeburner.getActionCurrentTime()
        //If there is bonus time, it will take only a fifth of the time
        if (ns.bladeburner.getBonusTime() >= estimatedTime) {
            estimatedTime /= 5;
        }
        estimatedTime -= alreadyElapsed;
        estimatedTime += 200; // adding 200ms to debounce possible innacuracies 

        if (actionType === BladeburnerActionType.Operation && ns.bladeburner.getActionEstimatedSuccessChance(actionType, action)[1] > 0.90) {
            ns.bladeburner.setTeamSize(actionType, action, 0);
        }

        if ((currentAction && currentAction.name === action.toString()) || ns.bladeburner.startAction(actionType, action)) {
            await ns.sleep(estimatedTime);
            await ns.bladeburner.nextUpdate();
            if (ns.bladeburner.getNextBlackOp()?.name != currentBlackOp) {
                currentBlackOp = ns.bladeburner.getNextBlackOp()?.name;
                skillProbeCompleted = false;
                relevantSkills.kill = null;
                relevantSkills.stealth = null;
            }
        }
        else await ns.bladeburner.nextUpdate();
    }

    function getActionType(action: BladerunnerAction) {
        const temp = ActionTypeDictionary.get(action);
        if (!temp)
            throw new Error("Unknown action in getActionType: " + action)
        return temp;
    }

    function roundNumber(num: number) {
        return Math.round(num * 100) / 100
    }

    type BladerunnerAction = BladeburnerBlackOpName | BladeburnerContractName | BladeburnerGeneralActionName | BladeburnerOperationName;

}




enum BladeburnerActionType {
    General = "General",
    Contract = "Contracts",
    Operation = "Operations",
    BlackOp = "Black Operations"
}

enum BladeburnerBlackOpName {
    OperationTyphoon = "Operation Typhoon",
    OperationZero = "Operation Zero",
    OperationX = "Operation X",
    OperationTitan = "Operation Titan",
    OperationAres = "Operation Ares",
    OperationArchangel = "Operation Archangel",
    OperationJuggernaut = "Operation Juggernaut",
    OperationRedDragon = "Operation Red Dragon",
    OperationK = "Operation K",
    OperationDeckard = "Operation Deckard",
    OperationTyrell = "Operation Tyrell",
    OperationWallace = "Operation Wallace",
    OperationShoulderOfOrion = "Operation Shoulder of Orion",
    OperationHyron = "Operation Hyron",
    OperationMorpheus = "Operation Morpheus",
    OperationIonStorm = "Operation Ion Storm",
    OperationAnnihilus = "Operation Annihilus",
    OperationUltron = "Operation Ultron",
    OperationCenturion = "Operation Centurion",
    OperationVindictus = "Operation Vindictus",
    OperationDaedalus = "Operation Daedalus",
}

enum BladeburnerOperationName {
    Investigation = "Investigation",
    Undercover = "Undercover Operation",
    Sting = "Sting Operation",
    Raid = "Raid",
    StealthRetirement = "Stealth Retirement Operation",
    Assassination = "Assassination",
}

enum BladeburnerContractName {
    Tracking = "Tracking",
    BountyHunter = "Bounty Hunter",
    Retirement = "Retirement",
}

enum BladeburnerGeneralActionName {
    Training = "Training",
    FieldAnalysis = "Field Analysis",
    Recruitment = "Recruitment",
    Diplomacy = "Diplomacy",
    HyperbolicRegen = "Hyperbolic Regeneration Chamber",
    InciteViolence = "Incite Violence",
}

const ActionTypeDictionary = new Map<string, BladeburnerActionType>([
    [
        "Training",
        BladeburnerActionType.General
    ],
    [
        "Field Analysis",
        BladeburnerActionType.General
    ],
    [
        "Recruitment",
        BladeburnerActionType.General
    ],
    [
        "Diplomacy",
        BladeburnerActionType.General
    ],
    [
        "Hyperbolic Regeneration Chamber",
        BladeburnerActionType.General
    ],
    [
        "Incite Violence",
        BladeburnerActionType.General
    ],
    [
        "Tracking",
        BladeburnerActionType.Contract
    ],
    [
        "Bounty Hunter",
        BladeburnerActionType.Contract
    ],
    [
        "Retirement",
        BladeburnerActionType.Contract
    ],
    [
        "Investigation",
        BladeburnerActionType.Operation
    ],
    [
        "Undercover Operation",
        BladeburnerActionType.Operation
    ],
    [
        "Sting Operation",
        BladeburnerActionType.Operation
    ],
    [
        "Raid",
        BladeburnerActionType.Operation
    ],
    [
        "Stealth Retirement Operation",
        BladeburnerActionType.Operation
    ],
    [
        "Assassination",
        BladeburnerActionType.Operation
    ],
    [
        "Operation Typhoon",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation Zero",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation X",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation Titan",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation Ares",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation Archangel",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation Juggernaut",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation Red Dragon",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation K",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation Deckard",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation Tyrell",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation Wallace",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation Shoulder of Orion",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation Hyron",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation Morpheus",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation Ion Storm",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation Annihilus",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation Ultron",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation Centurion",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation Vindictus",
        BladeburnerActionType.BlackOp
    ],
    [
        "Operation Daedalus",
        BladeburnerActionType.BlackOp
    ]
])