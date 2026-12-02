export async function main(ns: NS) {
    const programs = ["BruteSSH.exe", "FTPCrack.exe", "DarkscapeNavigator.exe", "relaySMTP.exe", "HTTPWorm.exe", "SQLInject.exe"]
    let pointer = 0;

    while (!ns.hasTorRouter()) {
        ns.singularity.purchaseTor();
        await ns.sleep(2000)
    }

    while (pointer < programs.length) {
        if (ns.getPlayer().money > ns.singularity.getDarkwebProgramCost(programs[pointer]) && ns.singularity.purchaseProgram(programs[pointer])) {
            pointer++;
        }

        await ns.sleep(5000);
    }
}