export async function main(ns: NS) {
   if (ns.args.length < 2)
        throw new Error("Invalid count of arguments supplied")
    const delay = ns.args.at(2);
    if (delay && (delay.valueOf() as number) > 0)
        await ns.sleep(delay.valueOf() as number);
    await ns.weaken(ns.args[0]!.valueOf() as string, {threads: (ns.args[1]!.valueOf() as number)});
}




