const DARKNET_REPORTING_CHANNEL = 1;
const DARKNET_VERSIONING_CHANNEL = 3;
const DARKNET_REQUEST_CHANNEL = 2;

const SERVER_MOVED = 351;
const WORM_SCRIPT_NAME = "/scripts/darknet/worm.ts"
const TROJAN_SCRIPT_NAME = "/scripts/darknet/trojan.ts"
const STASIS_SCRIPT_NAME = "/scripts/darknet/stasis.ts"
const LISTENER = "/scripts/darknet/listener.ts"

export async function main(ns: NS) {
    if (!ns.hasTorRouter())
        throw new Error("Dingus tried to go to darkweb without tor")
    if (ns.ls("home",".exe").findIndex(s => s === "DarkscapeNavigator.exe") === -1)
        throw new Error("DarkscapeNavigator not purchased...")

    ns.clearPort(DARKNET_VERSIONING_CHANNEL);
    ns.run(LISTENER)
    ns.scp([WORM_SCRIPT_NAME, TROJAN_SCRIPT_NAME, STASIS_SCRIPT_NAME], "darkweb", "home")
    ns.exec(TROJAN_SCRIPT_NAME, "darkweb");
}