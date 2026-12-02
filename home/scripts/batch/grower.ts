
export async function main(ns: NS) {
    const target = ns.args[0].toString()
    const delay = ns.args.at(1) ? parseInt(ns.args[1].toString()) : undefined;
    const batchID = ns.args.at(2)?.valueOf() ?? -1
    await ns.grow(target, {additionalMsec: delay ?? 0});
    console.info(`${getTimestamp(true)} - BATCH ${batchID} finished growing`)
}

function getTimestamp(showMilisecond?: boolean) {
    const options: Intl.DateTimeFormatOptions = { hour: "2-digit", hour12: false, minute: "2-digit", second: "2-digit", fractionalSecondDigits: showMilisecond ? 3 : undefined }
    return `[${new Date().toLocaleTimeString("en-US", options)}]`
}