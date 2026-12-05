import {getTimestamp, registerListener} from "../library";
import {
    DARKNET_MESSAGE,
    DARKNET_REPORTING_CHANNEL,
    DARKNET_REQUEST_CHANNEL,
    DARKNET_VERSIONING_CHANNEL,
    DnetMessageFactory,
    PasswordMessageData
} from "./darknet_lib";

export async function main(ns: NS) {
    ns.disableLog("asleep");
    const abortcontrol = new AbortController();
    const postman = new DnetMessageFactory();
    const passwords = new Map<string, string>()
    const inProgress = new Set<string>();
    ns.atExit(() => {
        abortcontrol.abort("exit");
    })

    init();

    registerListener(ns, DARKNET_REPORTING_CHANNEL, handleReportMessage, abortcontrol.signal, false);

    while (true) {
        await ns.asleep(100);
    }

    function init() {
        pushProgressUpdate();
        pushPasswordUpdate();
        ns.port.clear(DARKNET_REPORTING_CHANNEL)
    }

    function pushPasswordUpdate() {
        const convert = Array.from(passwords);
        ns.port.clear(DARKNET_VERSIONING_CHANNEL)
        ns.port.write(DARKNET_VERSIONING_CHANNEL, JSON.stringify(convert))
    }

    function pushProgressUpdate() {
        const convert = Array.from(inProgress);
        ns.port.clear(DARKNET_REQUEST_CHANNEL)
        ns.port.write(DARKNET_REQUEST_CHANNEL, JSON.stringify(convert))
    }

    function handleReportMessage(message: any) {
        const parsed = postman.parseMessage(message);
        ns.print(`${getTimestamp()} - ${message}`)
        if (!parsed)
            return;
        const [type, data] = parsed;
        switch (type) {
            // ?? "null" due to servers being named null for fuckass reasons
            case DARKNET_MESSAGE.SERVER_CRACKED:
                passwords.set((data as PasswordMessageData).hostname ?? "null", (data as PasswordMessageData).password);
                inProgress.delete((data as PasswordMessageData).hostname ?? "null")
                pushPasswordUpdate();
                pushProgressUpdate();
                return;
            case DARKNET_MESSAGE.PASSWORD_INVALID:
                passwords.delete((data as PasswordMessageData).hostname ?? "null");
                pushPasswordUpdate();
                return;
            case DARKNET_MESSAGE.CRACKING_BEGUN:
                inProgress.add(data as string)
                pushProgressUpdate()
                return;
            case DARKNET_MESSAGE.ABORT_CRACK:
                inProgress.delete(data as string);
                pushProgressUpdate();
        }
    }

}