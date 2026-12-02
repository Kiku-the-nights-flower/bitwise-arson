import {fetchFunction} from "../library";

const NEUROFLUX = "NeuroFlux Governor"

export async function main(ns: NS) {
    ns.ui.openTail();
    ns.clearLog();
    ns.disableLog("ALL");
    const flags = new Set<string>(ns.args.map(s => s.toString()))

    const DEBUG = flags.has("debug")
    const DO_BLADERUNNER = true; //override for sanity purposes
    const MUST_HAVE = new Set(["The Red Pill", "Neuroreceptor Management Implant"])
    const DESIRED = ["CashRoot Starter Kit"]
    const STOCK_SYMBOLS = ns.stock.getSymbols();
    let debugmoney = 0;
    //cash in all upgrades/stocks/hashes, as when we are calling this we are most probably soft reseting
    if (DEBUG) {
        debugmoney = (Math.floor(ns.hacknet.numHashes()) / 4) * 1000000
    } else {
        while (ns.hacknet.spendHashes("Sell for Money")) ;
    }

    const CURRENT_BITNODE = ns.getResetInfo().currentNode;
    const NODE_MULTIS = await fetchFunction<BitNodeMultipliers>(ns, "getBitNodeMultipliers");
    const OWNED_AUGS = new Set(await fetchFunction<string[]>(ns, "singularity.getOwnedAugmentations", [true]))
    let PLAYER = await fetchFunction<Player>(ns, "getPlayer");
    const JOINED_FACTIONS = PLAYER.factions.sort((facA, facB) => ns.singularity.getFactionRep(facB) - ns.singularity.getFactionRep(facA));
    const DESIRED_SKILLS = determineAugPriorities();
    const SKILL_FILTER = DESIRED_SKILLS.flat()
    let MONEY = PLAYER.money;
    PLAYER.money += debugmoney;
    //fetch all augmentations from joined factions
    const availableAugmentations = new Set<string>;
    for (const f of JOINED_FACTIONS) {
        (await fetchFunction<string[]>(ns, "singularity.getAugmentationsFromFaction", [f])).forEach(aug => {
            if (!OWNED_AUGS.has(aug) && aug !== NEUROFLUX)
                availableAugmentations.add(aug);
        })
    }

    //sort the augmentations by purchase order
    flags.has("debug") && ns.print("Determining aug order")
    const augmentationsByPurchaseOrder = (await convertNames(Array.from(availableAugmentations)))
        .sort((a, b) => {
            //sort by price, reputation and then by priority
            const aaimUsefulness = a.usefulness[DESIRED_SKILLS[0][0]]
            const baimUsefulness = b.usefulness[DESIRED_SKILLS[0][0]]

            let moneymaking = 0;
            for (let i = 0; i < DESIRED_SKILLS[1].length; i++) {
                moneymaking = b.usefulness[DESIRED_SKILLS[1][i]] - a.usefulness[DESIRED_SKILLS[1][i]]
                if (moneymaking != 0)
                    break;
            }

            return (b.isPriority - a.isPriority) ||

                (baimUsefulness - aaimUsefulness) ||
                (moneymaking) ||
                (b.price - a.price) ||
                (b.rep - a.rep);
        })
    for (let i = 0; i < augmentationsByPurchaseOrder.length; i++) {
        const prereqs = augmentationsByPurchaseOrder[i].prerequisites;
        for (let j = 0; j < prereqs.length; j++) {
            const prereqIndex = augmentationsByPurchaseOrder.findIndex(a => a.name == prereqs[j]);
            if (prereqIndex === -1 /* Already bought */ || prereqIndex < i /* Already sorted up */) continue;
            augmentationsByPurchaseOrder.splice(i, 0, augmentationsByPurchaseOrder.splice(prereqIndex, 1)[0]);
            i -= 1; // Back up i so that we revisit the prerequisites' own prerequisites
            break;
        }
    }
    ns.print("Determining final aug order")
    const finalAugmentationOrder = (await filterUnpurchasable(augmentationsByPurchaseOrder)).filter(a => {
        for (const stat of SKILL_FILTER) {
            if (a.usefulness[stat] !== 1)
                return true;
        }
        return false;
    })
    if (flags.has("debug")) {
        PLAYER = ns.getPlayer()
        for (const aug of finalAugmentationOrder) {
            const augInfo = await fetchFunction<Multipliers>(ns, "singularity.getAugmentationStats", [aug.name]);
            const displayInfo = {}
            //@ts-ignore
            Object.keys(augInfo).filter(k => augInfo[k] != 1.0).forEach(k => displayInfo[k] = augInfo[k])
            const seller = aug.isPurchasable(ns, PLAYER, OWNED_AUGS);
            const donationPurchase = await aug.isPurchasableThroughDonation(ns, PLAYER, OWNED_AUGS, NODE_MULTIS);
            const totalCost = donationPurchase ? donationPurchase.donation + aug.price : aug.price;
            const purchasable = totalCost <= PLAYER.money
            if (purchasable)
                PLAYER.money -= totalCost;
            await ns.prompt(
                `Name: ${aug.name}\n` +
                `Best seller: ${seller ?? donationPurchase?.name ?? "NONE"}\n` +
                `Faction: ${aug.sellers.join(', ')}\n` +
                `Price: ${ns.format.number(totalCost)}\n` +
                `Rep: ${ns.format.number(aug.rep)}\n` +
                `Stats: ${JSON.stringify(displayInfo, undefined, 4)}`
            )
        }
        return;
    }

    let failedPurchases = 0;

    for (const aug of finalAugmentationOrder) {
        let seller = aug.isPurchasable(ns, PLAYER, OWNED_AUGS);

        //if there is no seller available, check if purchase is possible using donations
        if (!seller) {
            const favorSeller = await aug.isPurchasableThroughDonation(ns, PLAYER, OWNED_AUGS, NODE_MULTIS);
            if (!favorSeller)
                continue;
            if (!(await fetchFunction<boolean>(ns, "singularity.donateToFaction", [favorSeller.name, favorSeller.donation]))) {
                continue;
            }
            PLAYER.money -= favorSeller.donation;
            seller = favorSeller.name;
        }

        try {
            if (!(await fetchFunction<boolean>(ns, "singularity.purchaseAugmentation", [seller, aug.name])))
                failedPurchases++;
        } catch {
            failedPurchases++;
        } finally {
        }
    }

    await buyNeuroFlux();


    /** TODO
     * 1. check must have's
     *  1.1. if purchasable through favour, do it
     * DONE 2. check desired (they do help greatly after immediate reset)
     * DONE 3. calculate best augmentations based on bitnode
     *
     *
     *
     *
     * ADDITIONS:
     * add ram dodging, this script eats crazy amount of ram
     */

    async function filterUnpurchasable(augs: Augmentation[]) {
        const result: Augmentation[] = []
        for (const aug of augs) {
            if (aug.isPurchasable(ns, PLAYER, OWNED_AUGS) || (await aug.isPurchasableThroughDonation(ns, PLAYER, OWNED_AUGS, NODE_MULTIS)))
                result.push(aug);
        }
        return result;
    }

    async function convertNames(augNames: string[]) {
        const result = [];
        for (let i = 0; i < augNames.length; i++) {
            result.push(await convertName(augNames[i]!))
        }
        return result;
    }

    async function convertName(augName: string) {
        const price = await fetchFunction<number>(ns, "singularity.getAugmentationPrice", [augName])
        const rep = await fetchFunction<number>(ns, "singularity.getAugmentationRepReq", [augName])
        const req = await fetchFunction<string[]>(ns, "singularity.getAugmentationPrereq", [augName])
        const multis = await fetchFunction<Multipliers>(ns, "singularity.getAugmentationStats", [augName])
        let sell = await fetchFunction<FactionName[]>(ns, "singularity.getAugmentationFactions", [augName]);
        sell.sort((a, b) => ns.singularity.getFactionRep(b) - ns.singularity.getFactionRep(a))
        return new Augmentation(
            augName,
            price,
            rep,
            req,
            sell,
            multis
        )
    }

    //[hacking, combat, hacknet, charisma/faction, money, bladeburner]
    //one number for endgame goal, second for money making
    function determineAugPriorities(): [number[], number[]] {
        //inverting values that are undesirable when higher
        const COMBAT_STATS = new Set(["AgilityLevelMultiplier", "DexterityLevelMultiplier", "DefenseLevelMultiplier", "StrengthLevelMultiplier"]);
        const avgCombat = Object.entries(NODE_MULTIS).filter(e => COMBAT_STATS.has(e[0])).reduce((s, v) => v[1] + s, 0) / 4;

        const hacking = NODE_MULTIS.HackingLevelMultiplier * NODE_MULTIS.HackExpGain * (1/NODE_MULTIS.WorldDaemonDifficulty);
        const bladeburner = NODE_MULTIS.BladeburnerRank * (1/NODE_MULTIS.BladeburnerSkillCost) * avgCombat * (NODE_MULTIS.WorldDaemonDifficulty/1.5);
        const darknet = NODE_MULTIS.DarknetLabyrinthRewardsTheRedPill * NODE_MULTIS.CharismaLevelMultiplier;
        const aim: number[] = [
            [hacking,[0]],
            [bladeburner,[5,1]],
            [darknet,[3]]
        ].sort((a,b) => b[0] - a[0])[0]![1];

        const ramfarm = NODE_MULTIS.CloudServerLimit * NODE_MULTIS.CloudServerMaxRam;

        const servermoney = 1.5 * NODE_MULTIS.ScriptHackMoneyGain * NODE_MULTIS.ServerMaxMoney * ramfarm;
        const darknetmoney = NODE_MULTIS.DarknetMoneyMultiplier * NODE_MULTIS.CharismaLevelMultiplier;
        const hacknet = NODE_MULTIS.HacknetNodeMoney * 0.4 //nerfing this as we do not have manager yet TODO
        const moneymakers: number[] = [
            [servermoney,[0]],
            [darknetmoney,[3]],
            [hacknet, [2]]
        ].sort((a,b) => b[0] - a[0]).flatMap(a => a[1]);

        return [aim, moneymakers]
    }

    // @returns true if all prerequisites have been met
    async function hasPrerequisites(augment: string) {
        const prerequisites = await fetchFunction<string[]>(ns, "singularity.getAugmentationPrereq", [augment]);
        return !prerequisites.some(p => !OWNED_AUGS.has(p))
    }

    async function getBestSeller(augment: string): Promise<string | undefined> {
        return (await getSellers(augment)).sort((sa, sb) => ns.singularity.getFactionRep(sb) - ns.singularity.getFactionRep(sa)).at(0)
    }

    async function getSellers(augment: string): Promise<FactionName[]> {
        return (await fetchFunction<FactionName[]>(ns, "singularity.getAugmentationFactions", [augment]))
            .filter(f => JOINED_FACTIONS.includes(f));
    }

    async function buyNeuroFlux() {
        let mostProgressedFaction = Object.values(ns.enums.FactionName)
            .filter(s => s !== ns.enums.FactionName.ShadowsOfAnarchy && s !== ns.enums.FactionName.Bladeburners).sort(
                (fa, fb) => ns.singularity.getFactionRep(fb) - ns.singularity.getFactionRep(fa)
            )[0] as FactionName
        while (true) {
            if (!(await fetchFunction(ns, "singularity.purchaseAugmentation", [mostProgressedFaction, NEUROFLUX]))) {
                const favorSeller = await (await convertName(NEUROFLUX)).isPurchasableThroughDonation(ns, PLAYER, OWNED_AUGS, NODE_MULTIS);
                if (!favorSeller)
                    break;
                if (!(await fetchFunction<boolean>(ns, "singularity.donateToFaction", [favorSeller.name, favorSeller.donation]))) {
                    break;
                } else {
                    PLAYER.money -= favorSeller.donation;
                    mostProgressedFaction = favorSeller.name;
                }
            }
            await ns.sleep(50)
        }
    }
}

class Augmentation {
    name: string;
    price: number;
    rep: number;
    prerequisites: string[];
    sellers: FactionName[];
    multis: Multipliers;
    /**
     * An array containing the calculated usefulness for a task
     * @remarks [hacking, combat, hacknet, charisma/faction, money, bladeburner]
     * */
    usefulness: [number, number, number, number, number, number]

    #hacking: (keyof Multipliers)[] = ["hacking_chance", "hacking_speed", "hacking_money", "hacking_grow", "hacking", "hacking_exp"]
    #combat: (keyof Multipliers)[] = ["strength", "strength_exp", "defense", "defense_exp", "dexterity", "dexterity_exp", "agility", "agility_exp"]
    #hacknet: (keyof Multipliers)[] = ["hacknet_node_purchase_cost", "hacknet_node_ram_cost", "hacknet_node_core_cost", "hacknet_node_level_cost"]
    #charrep: (keyof Multipliers)[] = ["charisma", "charisma_exp", "company_rep", "faction_rep"]
    #money: (keyof Multipliers)[] = ["work_money", "crime_money", "dnet_money", "hacknet_node_money"]
    #bladeburn: (keyof Multipliers)[] = ["bladeburner_stamina_gain", "bladeburner_analysis", "bladeburner_max_stamina", "bladeburner_success_chance"]

    constructor(name: string, price: number, rep: number, prereq: string[], sellers: FactionName[], mult: Multipliers) {
        this.name = name;
        this.price = price;
        this.rep = rep;
        this.sellers = sellers;
        this.prerequisites = prereq;
        this.multis = mult;
        const hacking = this.calcUsefulness(this.#hacking)
        const combat = this.calcUsefulness(this.#combat)
        const hacknet = this.calcUsefulness(this.#hacknet)
        const charep = this.calcUsefulness(this.#charrep)
        const money = this.calcUsefulness(this.#money)
        const bladeburner = this.calcUsefulness(this.#bladeburn)
        this.usefulness = [hacking, combat, hacknet, charep, money, bladeburner]
    }

    //used for sorting
    get isPriority(): number {
        if (this.name === "The Red Pill" || this.name === "Neuroreceptor Management Implant")
            return 3;
        if (this.name === "CashRoot Starter Kit")
            return 2;

        return 0;
    };

    //returns name of the best seller or null if it not purchasable
    isPurchasable(ns: NS, player: Player, ownedAugs: Set<string>): FactionName | null {
        //possibly overkill whatev
        if (this.name !== NEUROFLUX && ownedAugs.has(this.name))
            return null;

        if (!this.prerequisitesSatisfied(ownedAugs))
            return null;

        for (const seller of this.sellers) {
            if (player.money >= this.price && (ns.singularity.getFactionRep(seller) >= this.rep))
                return seller;
        }
        return null;
    }

    //passing in player so that we can simulate money spending even though it is accessible thorugh the ns interface

    async isPurchasableThroughDonation(ns: NS, player: Player, ownedAugs: Set<string>, nodeMutlis: BitNodeMultipliers): Promise<{
        name: FactionName,
        donation: number
    } | null> {
        const normalSeller = this.isPurchasable(ns, player, ownedAugs);
        if (normalSeller)
            return {name: normalSeller, donation: 0};

        const donationsUnavailable = new Set(["Bladeburners", "Church of the Machine God", "Shadows of Anarchy"])
        let reputationCost = (rep: number) => Math.ceil(1e6 * rep / player.mults.faction_rep / nodeMutlis.FactionWorkRepGain);
        let requiredDonationForRep = (desiredRep: number, faction: FactionName) => reputationCost(Math.max(0, desiredRep - ns.singularity.getFactionRep(faction)))
        let requiredRep = (faction: FactionName) => requiredDonationForRep(this.rep, faction);
        //since the normal purchasing is not available, we have to determine the best seller based on favor/rep and price

        const orderedSellers = this.sellers
            .filter(s => ns.singularity.getFactionFavor(s) >= 150 && !donationsUnavailable.has(s))
            .map(s => ({name: s, donation: requiredRep(s)}))
            .filter(s => s.donation <= player.money)
            .sort((a, b) => a.donation - b.donation)
        if (orderedSellers.at(0))
            return orderedSellers[0]!
        return null;
    }

    //used to check if this augmentation is already purchased, or to scout for prerequisites
    isOwned(ownedAugs: Set<string>, otherAugName?: string): boolean {
        return ownedAugs.has(otherAugName ?? this.name);
    }

    prerequisitesSatisfied(ownedAugs: Set<string>): boolean {
        for (const req of this.prerequisites) {
            if (!ownedAugs.has(req))
                return false;
        }
        return true;
    }

    private calcUsefulness(validMultis: (keyof Multipliers)[]) {
        const applicableKeys = Array.from(new Set(Object.keys(this.multis)).intersection(new Set(validMultis)))
        let usefulness = 0
        for (const key of applicableKeys) {
            usefulness += this.multis[key]
        }
        return usefulness / applicableKeys.length;
    }
}

