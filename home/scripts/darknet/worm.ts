
type DarknetResponse = DarknetResult & {data?: any} & {password: string}
type DarknetCracker = (hostname: string, details: DarknetServerDetails) => Promise<DarknetResponse | null>

type HeartbleedJsonType = {
    code: DarknetResponseCode;
    message: string;
    data: string;
    passwordAttempted: string;
};

const DARKNET_REPORTING_CHANNEL = 1;
const DARKNET_REQUEST_CHANNEL = 2;
const DARKNET_VERSIONING_CHANNEL = 3;

const SERVER_MOVED = 351;
const UNAVAILABLE = 503;
const WORM_SCRIPT_NAME = "/scripts/darknet/worm.ts"
const TROJAN_SCRIPT_NAME = "/scripts/darknet/trojan.ts"
const STASIS_SCRIPT_NAME = "/scripts/darknet/stasis.ts"
const PHISH_SCRIPT_NAME = "/scripts/darknet/fisherman.ts"

export async function main(ns: NS) {
    const SCRIPT_VERSION = 2;
    const CURRENT_HOSTNAME = ns.getHostname();
    //const HOST_PASSWORD = ns.args.at(0)?.toString();
    const passwordMap = new Map<string, string>()

    const running = ns.ps()
    if (!running.find(p => p.filename === PHISH_SCRIPT_NAME)) {
        ns.exec(PHISH_SCRIPT_NAME, CURRENT_HOSTNAME);
    }


    while (true) {
        const running = ns.ps();
        if (running.filter(p => p.filename === WORM_SCRIPT_NAME).length > 1) {
            killswitch()
        }


        const currVersion = ns.peek(DARKNET_VERSIONING_CHANNEL);
        if (currVersion !== "NULL PORT DATA") {
            const version = parseInt(currVersion)
            if (version > SCRIPT_VERSION) {
                ns.print("UPDATE FOUND, restarting...")
                ns.scp(WORM_SCRIPT_NAME, CURRENT_HOSTNAME, "home")
                ns.exit();
            }

            if (version === -1) {
                killswitch(true);
            }
        }

        const currentNetwork = ns.dnet.probe()

        for (const host of currentNetwork) {
            let flag = false;
            if (passwordMap.has(host)) {
                const temp = ns.dnet.connectToSession(host, passwordMap.get(host)!)
                if (!temp.success)
                    passwordMap.delete(host);
                else
                    flag = true;
            }

            if (!flag) {
               flag = await crackServer(host);
            }

            if (!flag) {
                continue;
            }

            propagate(host);
        }

        await Promise.any([ns.dnet.nextMutation(), ns.nextPortWrite(DARKNET_VERSIONING_CHANNEL)]) ;
    }

    function killswitch(killphish?: boolean) {
        ns.print("KILL COMMAND ISSUED, exiting")
        ns.atExit(() => null);
        if (killphish)
            ns.killall()
        ns.exit();
    }

    function propagate(hostname: string) {
        if (hostname === "home" || hostname === "darkweb")
            return;

        const version = ns.peek(DARKNET_VERSIONING_CHANNEL);
        if (version !== "NULL PORT DATA" && parseInt(version) === -1) {
            killswitch(true);
            return;
        }

        const isWormRunning = ns.isRunning(WORM_SCRIPT_NAME, hostname)
        const isTrojanRunning = ns.isRunning(TROJAN_SCRIPT_NAME, hostname)
        const isStasisRunning = ns.isRunning(STASIS_SCRIPT_NAME, hostname)
        if (isWormRunning || isTrojanRunning || isStasisRunning)
            return;

        ns.scp(WORM_SCRIPT_NAME, hostname, "home");
        ns.scp(TROJAN_SCRIPT_NAME, hostname, "home");
        ns.scp(STASIS_SCRIPT_NAME, hostname, "home");
        ns.scp(PHISH_SCRIPT_NAME, hostname, "home");
        ns.exec(TROJAN_SCRIPT_NAME, hostname, {preventDuplicates: true})
    }

    async function getLogs(hostname: string) {
        const charisma = ns.getPlayer().skills.charisma;
        if (charisma < ns.dnet.getServerRequiredCharismaLevel(hostname))
            return null;

        let response = await ns.dnet.heartbleed(hostname, {logsToCapture: 5, peek: true}); // 5 should do to catch any irrelevant logs
        while (response.code == 408) {
            response = await ns.dnet.heartbleed(hostname, {logsToCapture: 5, peek: true})
        }
        const parsedLogs: HeartbleedJsonType[] = [];
        for (const row of response.logs) {
            try {
                const parsed = JSON.parse(row) as HeartbleedJsonType;
                parsedLogs.push(parsed)
            } catch {}
        }

        return parsedLogs ?? null;
    }

    async function crackServer(hostname: string) {
        const details = ns.dnet.getServerDetails(hostname);
        const modelMap = new Map<string, DarknetCracker>([
            ["ZeroLogon", (hostname, details) => authenticate(hostname, "")],
            ["CloudBlare(tm)", (hostname, details) => authenticate(hostname, extractNumerals(details.data))],
            ["FreshInstall_1.0", (hostname, details) => authenticate(hostname, defaultPassword(details.passwordFormat, details.passwordLength))],
            ["DeskMemo_3.1", (hostname, details) => authenticate(hostname, extractNumerals(details.passwordHint))],
            ["Factori-Os",(hostname, details) => factor(hostname, details)],
            ["PHP 5.4",(hostname, details) => php(hostname)],
            ["AccountsManager_4.2",(hostname, details) => accounts(hostname, details)],
            ["Pr0verFl0", (hostname, details) => authenticate(hostname, "111111111111111111111111111111")],
            ["OctantVoxel",(hostname, details) => authenticate(hostname, baseConvert(details.data))],
            ["NIL",(hostname, details) => nil(hostname)],
            ["BellaCuore", (hostname, details) => authenticate(hostname, romans(details.data))],
            ["OpenWebAccessPoint",(hostname, details) => webPoint(hostname, details)],
            ["DeepGreen",(hostname, details) => unknownServer(hostname, details)],
            ["Laika4",(hostname, details) => dogs(hostname, details)]
        ]);

        let handler = modelMap.get(details.modelId);
        if (!handler) {
            await unknownServer(hostname, details)
            return false;
        }

        const response = await handler(hostname, details);
        if (!response || (!response.success && response.code !== SERVER_MOVED)) {
            reportIssue(hostname, details, response);
            return false;
        } else {
            if (!passwordMap.has(hostname))
                reportSuccess(hostname, details, response);
            passwordMap.set(hostname, response.password)
            return true;
        }
    }

    function reportIssue(hostname: string, details: DarknetServerDetails, response: DarknetResponse | null) {
        const portData = {hostname, details, response}
        ns.writePort(DARKNET_REPORTING_CHANNEL, `[UNKNOWN_SERVER_TYPE]§${JSON.stringify(portData)}`)
    }

    function reportSuccess(hostname: string, details: DarknetServerDetails, response: DarknetResponse) {
        const portData = {hostname, password: response.password}
        ns.writePort(DARKNET_REPORTING_CHANNEL, `[SERVER_CRACKED]§${JSON.stringify(portData)}`)
    }

    async function unknownServer(hostname: string, details: DarknetServerDetails) {
        //default server catch
        if (details.passwordLength == -1)
            return;
        const passProto = new Array(details.passwordLength ?? 0);
        let password = details.passwordFormat === 'numeric' ? passProto.fill(0).join("") : passProto.fill("a").join("") ;
        const response = await authenticate(hostname, password)
        reportIssue(hostname, details, response)
        return null;
    }

    async function authenticate(hostname: string, password: string | number) {
        let response = await ns.dnet.authenticate(hostname, password.toString());
        while (response.code == 408) {
            response = await ns.dnet.authenticate(hostname, password.toString())
        }
        return {...response, password: password.toString()};
    }


    async function webPoint(hostname: string, details: DarknetServerDetails) {
        if (details.requiredCharismaSkill > ns.getPlayer().skills.charisma) {
            ns.print("Insufficient charisma to bleed")
            return null;
        }

        const response = await authenticate(hostname, "")
        if (response.code === SERVER_MOVED) //server moved
            return response;
        ns.print("Authentication passed")
        const logs = await getLogs(hostname);
        if (!logs) {
            ns.print("No logs")
            return null;
        }
        for (const log of logs) {
            if (!log.data)
                continue;
            const split = log.data.split(" ");
            ns.print(split)
            for (const piece of split)
                if (piece.includes(hostname)) {
                    return await authenticate(hostname, piece.split(":").at(-1) ?? "")
                }
        }
        return null;
    }

    async function nil(hostname: string) {
        const server = ns.dnet.getServerDetails(hostname);
        if (!server.isOnline)
            return null;
        if (server.requiredCharismaSkill > ns.getPlayer().skills.charisma) {
            ns.print("Insufficient charisma to bleed")
            return null;
        }

        const found: boolean[] = new Array(server.passwordLength).fill(false);
        const password: number[] = new Array(server.passwordLength).fill(-1);
        for (let i = 0; i < 10; i++) {
            const tempPass = new Array(server.passwordLength).fill(i).join("")
            const response = await authenticate(hostname, tempPass)
            if (response.code === SERVER_MOVED) //server got yeeted
                return null;

            const logs = await getLogs(hostname)
            if (!logs)
                return null;

            const formattedResponse = logs.filter(s => s.passwordAttempted === tempPass)[0]?.data.split(",").map(s => s === 'yes');
            if (!formattedResponse)
                return null;

            for (let j = 0; j < formattedResponse.length; j++) {
                if (formattedResponse[j]) {
                    password[j] = i;
                    found[j] = true;
                }
            }

            if (found.every(s => s))
                break;
        }

        return await authenticate(hostname, password.join(""))
    }

    async function php(hostname: string) {
        const details = ns.dnet.getServerDetails(hostname);
        const inputArr = details.data.split("").map(s => parseInt(s))
        const permutations: number[][] = [];
        const permute = (arr: number[], m: number[] = []) => {
            if (arr.length === 0) {
                permutations.push(m)
            } else {
                for (let i = 0; i < arr.length; i++) {
                    let curr = arr.slice();
                    let next = curr.splice(i, 1);
                    permute(curr.slice(), m.concat(next))
                }
            }
        }
        permute(inputArr)
        for (const mix of permutations) {
            const response = await authenticate(hostname, mix.join(""))
            if (response.code === SERVER_MOVED)
                return null;
            if (response.success)
                return response;
        }
        return null;
    }

    async function factor(hostname: string, details: DarknetServerDetails)  {
        if (details.requiredCharismaSkill > ns.getPlayer().skills.charisma) {
            return null;
        }
        let options: number[] = [];
        for (let i = 2; i.toString().length <= details.passwordLength; i++) {
            options.push(i);
        }
        while (true) {
            const temp = options.map((n, indx) => (
                {act: n, index: indx, factoring: options.filter(o => o % n === 0).length})
            ).sort((a,b) => b.factoring - a.factoring)[0];
            if (!temp)
                return null;
            let guess = temp.act;
            options.splice(temp.index, 1);

            const response = await authenticate(hostname, guess);
            if (response.success)
                return response;
            if (response.code === 503 || response.code === 351)
                return null;

            const heartbleedResp = (await getLogs(hostname))?.find(l => l.passwordAttempted === guess.toString())
            if (!heartbleedResp)
                return null; // this should not happen unless we personally remove the log
            if (heartbleedResp.data === 'true') // since heartbleed returns true as string
                options = options.filter(n => n % guess === 0);
            else
                options = options.filter(n => n % guess !== 0);
        }
    }

    async function accounts(hostname: string, details: DarknetServerDetails) {
        if (details.requiredCharismaSkill > ns.getPlayer().skills.charisma) {
            return null;
        }

        let low = 0
        let high = parseInt(new Array(details.passwordLength).fill("9").join(""))

        while (low <= high) {
            let mid = low + Math.floor((high - low) / 2)
            const response = await authenticate(hostname, mid);
            if (response.success)
                return response;
            if (response.code === 503 || response.code === 351)
                return null;

            const heartbleedResp = (await getLogs(hostname))?.find(l => l.passwordAttempted === mid.toString())
            if (!heartbleedResp)
                return null;
            if (heartbleedResp.data === "Higher")
                low = mid + 1;
            else
                high = mid - 1;
        }

        return null;
    }

    async function dictionaryAtt(hostname: string, details: DarknetServerDetails) {
        const filtered = commonPasses.filter(s => s.length === details.passwordLength);
        for (const pass of filtered) {
            const response = await authenticate(hostname, pass);
            if (response.success)
                return response;
        }
        return null;
    }

    async function dogs(hostname: string, details: DarknetServerDetails) {
        const names = ["fido", "spot", "rover", "max"];
        const passwords = names.filter(s => s.length === details.passwordLength)
        for (const pass of passwords) {
            const response = await authenticate(hostname, pass)
            if (response.success) {
                return response;
            }
            if (response.code === SERVER_MOVED || response.code === UNAVAILABLE)
                return null;
        }
        throw Error("A fifth dog has hit the server")
    }

    function baseConvert(data: string) {
        const split = data.split(',');
        const base = split[0]!;
        const num = split[1]!;

        return parseInt(num, parseInt(base))
    }

    function extractNumerals(str: string): string {
        return str.replace(/\D/g,'');
    }

    function defaultPassword(format: string, length: number) {
        if (format === "numeric")
            return length === 5 ? "12345" : "0000"
        if (format === "alphabetic")
            return length === 5 ? "admin" : "password"

        throw new Error(`Password unknown for length ${length} and ${format} format`);
    }

    function romans(data: string) {
        const ROMAN_VALUES: Record<string, number> = {
            'I': 1,
            'V': 5,
            'X': 10,
            'L': 50,
            'C': 100,
            'D': 500,
            'M': 1000
        };
        const normalized = data.trim().toUpperCase();

        if (!/^[IVXLCDM]+$/.test(normalized)) {
            throw new Error('Invalid Roman numeral format');
        }

        let result = 0;
        let prevValue = 0;

        for (let i = normalized.length - 1; i >= 0; i--) {
            const currentValue = ROMAN_VALUES[normalized[i]!]!;

            if (currentValue < prevValue) {
                result -= currentValue;
            } else {
                result += currentValue;
            }

            prevValue = currentValue;
        }

        return result;
    }

}

const commonPasses = [
    "football",
    "monkey",
    "letmein",
    "696969",
    "shadow",
    "master",
    "666666",
    "qwertyuiop",
    "123321",
    "mustang",
    "1234567890",
    "michael",
    "654321",
    "superman",
    "1qaz2wsx",
    "starwars",
    "112233",
    "george",
    "computer",
    "michelle",
    "jessica",
    "pepper",
    "1111",
    "zxcvbn",
    "555555",
    "11111111",
    "131313",
    "freedom",
    "777777",
    "pass",
    "maggie",
    "159753",
    "aaaaaa",
    "ginger",
    "princess",
    "joshua",
    "cheese",
    "amanda",
    "summer",
    "love",
    "ashley",
    "6969",
    "nicole",
    "123456789",
    "12345",
    "1234",
    "111111",
    "1234567",
    "dragon",
    "123123",
    "baseball",
    "abc123"
];