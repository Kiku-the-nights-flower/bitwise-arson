import {
    DARKNET_MESSAGE,
    DARKNET_REPORTING_CHANNEL,
    DarknetCrackerV2,
    DarknetTarget, DnetMessageFactory,
    HeartbleedJsonType,
    SERVER_MOVED,
    ServerCracker
} from "./darknet_lib";
import {registerListener, requestRamChange} from '../library'


/**
 * gets a target, cracks it if possible, reports password to master controller
 * if it cannot be cracked, returns null
 * */
export async function main(ns: NS) {
    const PID = ns.pid;
    const args = ns.args;
    if (args.length < 1)
        throw RangeError("worm has not been supplied the correct arguments...")
    const target: DarknetTarget = JSON.parse(args[0]!.toString());
    console.log(`Starting worm aganist ${target.hostname}`)
    const abortControl = new AbortController();
    ns.atExit(() => {
        abortControl.abort("exit");
    })

    registerListener(ns, PID, () => {
        ns.print("Killed through port write")
        ns.exit();
    }, abortControl.signal, false)

    const cracker = new ServerCracker(ns, target, abortControl.signal);
    const postman = new DnetMessageFactory();
    const password = await cracker.crack();
    if (password === null)
        return; //TODO freeze that shi
    ns.port.write(DARKNET_REPORTING_CHANNEL, postman.passwordMessage({hostname: target.hostname, password}))
}

