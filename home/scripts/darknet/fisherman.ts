type CacheReward = CacheResult
    & {dataFilePaths?: string[]}
    & {stockSymbol?: string; stockShares?: number}
    & {contractFilePaths?: string[]}
    & {programName?: string}
    & {wseAccount?: boolean; tixApiAccess?: boolean; fourSigmaData?: boolean}
    & {augmentationName?: boolean}
    & {money?: number}

enum DARKNET_MESSAGE {
    UNKNOWN_SERVER = "[UNKNOWN_SERVER_TYPE]",
    SERVER_CRACKED = "[SERVER_CRACKED]",
    CODING_CONTRACT = "[CODING_CONTRACT]",
    LAB_FOUND = "[LAB_FOUND]"
}

const DARKNET_REPORTING_CHANNEL = 1;
const DARKNET_REQUEST_CHANNEL = 2;
const DARKNET_VERSIONING_CHANNEL = 3;
const SEPARATOR = '§'



export async function main(ns: NS) {
    const CURRENT_HOSTNAME = ns.getHostname();

    while (ns.formulas.dnet.getExpectedRamBlockRemoved(ns.dnet.getServerDetails()) > 0)
        await ns.dnet.memoryReallocation()

    while (true) {
        await ns.dnet.phishingAttack();
        openCaches();
        checkforSeed();
        checkContracts();
    }

    function checkContracts() {
        const contracts = ns.ls(ns.getHostname(), ".cct");
        for (const contract of contracts) {
            ns.writePort(1, `${DARKNET_MESSAGE.CODING_CONTRACT}§${JSON.stringify({hostname: CURRENT_HOSTNAME, filename: contract})}`)
        }
    }

    function checkforSeed() {
        const programs = new Set(ns.ls(ns.getHostname(), ".exe"));
        if (!programs.has("STORM_SEED.exe"))
            return;
        const storm = ns.dnet.unleashStormSeed();
    }

    function openCaches() {
        const files = ns.ls(ns.getHostname());
        for (const file of files) {
            if (file.includes(".cache")) {
                const reward = ns.dnet.openCache(file)
                handleCacheReward(reward);
            }
        }
    }

    function handleCacheReward(cache: CacheReward) {
        switch (true) {
            case "dataFilePaths" in cache:
                for (const file of cache.dataFilePaths) {
                    const newFilename = `/data/darknet/${file.replace(".lit",".txt")}`;
                    const contents = ns.read(file)
                    ns.write(newFilename, contents, "w")
                    ns.scp(newFilename, "home")
                    ns.rm(newFilename);
                    ns.rm(file);
                }
                return;

            case "stockSymbol" in cache:
                return;
            case "contractFilePaths" in cache:
                return;

            case "programName" in cache:
            case "wseAccount" in cache || "tixApiAccess" in cache || "fourSigmaData" in cache:
            case "augmentationName" in cache:
            case "money" in cache:
                return;
        }
    }
}