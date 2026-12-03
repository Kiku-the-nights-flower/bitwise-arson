import {CONTROL_SCRIPT_NAME, FILES, LIBER_SCRIPT_NAME} from "./darknet_lib";



export async function main(ns: NS) {
    if (!ns.hasTorRouter())
        throw new Error("Dingus tried to go to darkweb without tor")
    if (ns.ls("home",".exe").findIndex(s => s === "DarkscapeNavigator.exe") === -1)
        throw new Error("DarkscapeNavigator not purchased...")

    ns.run(CONTROL_SCRIPT_NAME, {preventDuplicates: true});
    ns.scp(FILES, "darkweb", "home")
    ns.exec("/scripts/darknet/trojan.ts", "darkweb", undefined, "darkweb");
}