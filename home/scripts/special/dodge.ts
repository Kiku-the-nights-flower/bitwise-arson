
const BASE_PRICE = 1.6;
export async function main(ns: NS) {
    const args = ns.args;
    const funcName = args[0]?.toString() as keyof NS;
    const funcArgs = args[1] ? JSON.parse(args[1].toString()) : null;
    if (!funcName)
        throw Error("Tried to dodge nothing...")

    const funcPrice = ns.getFunctionRamCost(funcName);
    const port = ns.pid;
    const newRam = funcPrice + BASE_PRICE;
    while (ns.ramOverride(newRam) !== newRam)
        await ns.asleep(50);

    let data;
    if (funcArgs)
        data = await getNsFunction(funcName)( ...funcArgs)
    else
        data = await getNsFunction(funcName)();

    ns.writePort(port, data);

    function getNsFunction(name: string) {
        const parts = name.split(".");
        //@ts-ignore
        let func = ns[parts[0]];
        if (parts.length == 1) {
            return func;
        }

        for (let i = 1; i < parts.length; i++) {
            func = func[parts[i]]
        }
        return func as Function;
    }
}


