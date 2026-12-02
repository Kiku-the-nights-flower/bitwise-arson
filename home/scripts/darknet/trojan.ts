type DarknetResponse = DarknetResult & {data?: any} & {password: string}
type DarknetCracker = (hostname: string, details: DarknetServerDetails) => Promise<DarknetResponse | null>

type CacheReward = CacheResult
    & {dataFilePaths?: string[]}
    & {stockSymbol?: string; stockShares?: number}
    & {contractFilePaths?: string[]}
    & {programName?: string}
    & {wseAccount?: boolean; tixApiAccess?: boolean; fourSigmaData?: boolean}
    & {augmentationName?: boolean}
    & {money?: number}

type LabRadarResponse = {success: boolean, message: string}

const DARKNET_REPORTING_CHANNEL = 1;
const DARKNET_VERSIONING_CHANNEL = 3;
const DARKNET_REQUEST_CHANNEL = 2;

const SERVER_MOVED = 351;
const WORM_SCRIPT_NAME = "/scripts/darknet/worm.ts"
const TROJAN_SCRIPT_NAME = "/scripts/darknet/trojan.ts"
const STASIS_SCRIPT_NAME = "/scripts/darknet/stasis.ts"

export async function main(ns: NS) {
    const CURRENT_HOSTNAME = ns.getHostname();

    extractData();
    openCaches();

    const labRadarResponse: LabRadarResponse = await ns.dnet.labreport()
    if (labRadarResponse.success) {
        ns.scp(STASIS_SCRIPT_NAME, CURRENT_HOSTNAME, "home");
        ns.writePort(1, `[LAB_FOUND]§${CURRENT_HOSTNAME}`)
        ns.killall(undefined, true);
        ns.spawn(STASIS_SCRIPT_NAME, {spawnDelay: 100});
    } else
        ns.spawn(WORM_SCRIPT_NAME, {spawnDelay: 100})


    function openCaches() {
        const files = ns.ls(CURRENT_HOSTNAME);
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

    function extractData() {
        const files = ns.ls(CURRENT_HOSTNAME).filter(s => s.includes(".lit") || s.includes(".msg") || s.includes(".txt"));
        for (const f of files) {
            const raw = ns.read(f);
            const filename = `/data/darknet/${f.split(".")[0] + ".txt"}`;
            ns.write(filename, raw, "w");
            ns.scp(filename, "home");
            ns.rm(f);
            ns.rm(filename);
        }
    }
}



