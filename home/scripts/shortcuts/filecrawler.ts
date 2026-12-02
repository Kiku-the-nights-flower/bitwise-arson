export async function main(ns: NS) {
    const target = ns.args[0].toString()
    const files = ns.ls(target);
    const filtered = files.filter((path) => !path.includes(".ts"))
    ns.scp(filtered, "home/datafiles", target)
}

