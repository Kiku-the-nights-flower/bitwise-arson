import {solve} from "../contracts/solver";

const SEPARATOR = '§'
enum DARKNET_MESSAGE {
    UNKNOWN_SERVER = "[UNKNOWN_SERVER_TYPE]",
    SERVER_CRACKED = "[SERVER_CRACKED]",
    CODING_CONTRACT = "[CODING_CONTRACT]",
    LAB_FOUND = "[LAB_FOUND]"
}

const EMPTY_PORT_DATA = "NULL PORT DATA";

const DATA_PATH = "/data/darknet/serverdata.txt"
const LAB_PATH = "/data/darknet/labs.txt"

const DARKNET_REPORTING_CHANNEL = 1;
const DARKNET_REQUEST_CHANNEL = 2;
const DARKNET_VERSIONING_CHANNEL = 3;

type DarknetResponse = DarknetResult & {data?: any} & {password: string}
type UnknownServerData = {hostname: string, details: DarknetServerDetails, response: DarknetResponse | null}

export async function main(ns: NS) {
    const datamap = new Map<string, UnknownServerData>();
    const knownHosts = new Map<string, string>()

    const labs = new Set()

    if (!ns.fileExists(DATA_PATH)) {
        ns.print("file does not exist, creating data")
        ns.write(DATA_PATH, "", "w")
    }

    if (!ns.fileExists(LAB_PATH)) {
        ns.print("file not exist, create lab")
        ns.write(LAB_PATH, "", "w")
    }

    while (true) {
        let portData = ns.readPort(DARKNET_REPORTING_CHANNEL)
        while (portData !== EMPTY_PORT_DATA) {
            ns.print(`new message: ${portData}` )
            const dataArr = (portData as string).split(SEPARATOR);
            const messageType = dataArr[0];
            const data = dataArr[1];
            switch (messageType) {
                case DARKNET_MESSAGE.LAB_FOUND:
                    if (!labs.has(data)) {
                        ns.write(LAB_PATH, data, "a");
                        labs.add(data)
                    }
                    break;
                case DARKNET_MESSAGE.CODING_CONTRACT:
                    const contractInfo = JSON.parse(data!)
                    const password = knownHosts.get(contractInfo.hostname)
                    if (!password)
                        return;
                    ns.dnet.connectToSession(contractInfo.hostname, password)
                    const res = await solve(ns, contractInfo.hostname, contractInfo.filename);
                    if (res)
                        ns.toast(res);
                    break;
                case DARKNET_MESSAGE.SERVER_CRACKED:
                    const serverData = JSON.parse(data!);
                    knownHosts.set(serverData.hostname, serverData.password)
                    break;
                case DARKNET_MESSAGE.UNKNOWN_SERVER:
                    const serverdata: UnknownServerData = JSON.parse(dataArr[1]!)
                    if (!datamap.has(serverdata.hostname)) {
                        datamap.set(serverdata.hostname, serverdata)
                        ns.write(DATA_PATH, dataArr[1], "a")
                    }
                    break;
            }
            portData = ns.readPort(DARKNET_REPORTING_CHANNEL);
        }
        await ns.nextPortWrite(DARKNET_REPORTING_CHANNEL);
    }
}