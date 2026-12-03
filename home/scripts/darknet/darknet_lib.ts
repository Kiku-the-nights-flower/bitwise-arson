import {requestRamChange} from "../library";

export type DarknetResponse = DarknetResult & {data?: any} & {password: string}
export type DarknetCracker = (hostname: string, details: DarknetServerDetails) => Promise<DarknetResponse | null>
export type DarknetCrackerV2 = () => Promise<DarknetResponse | null>
export type HeartbleedJsonType = {
    code: DarknetResponseCode;
    message: string;
    data: string;
    passwordAttempted: string;
};

export type DarknetTarget = {
    hostname: string;
    type: string;
    ptype: string;
    plen: number;
    hint: string;
    data: string;
}

export type PasswordMessageData = {
    password: string;
    hostname: string;
}

export enum DARKNET_MESSAGE {
    UNKNOWN_SERVER = "[UNKNOWN_SERVER_TYPE]",
    CRACKING_BEGUN = "[CRACKING]",
    SERVER_CRACKED = "[SERVER_CRACKED]",
    ABORT_CRACK = "[ABORTED_CRACK]",
    CODING_CONTRACT = "[CODING_CONTRACT]",
    LAB_FOUND = "[LAB_FOUND]",
    PASSWORD_INVALID = "[INVALIDATE_PASSWORD]"
}

export const DARKNET_REPORTING_CHANNEL = 1;
export const DARKNET_REQUEST_CHANNEL = 2;
export const DARKNET_VERSIONING_CHANNEL = 3;

export const SERVER_MOVED = 351;
export const UNAVAILABLE = 503;

export const CONTROL_SCRIPT_NAME = "/scripts/darknet/controller.ts"
export const WORM_SCRIPT_NAME = "/scripts/darknet/worm.ts"
export const TROJAN_SCRIPT_NAME = "/scripts/darknet/trojan.ts"
export const STASIS_SCRIPT_NAME = "/scripts/darknet/stasis.ts"
export const PHISH_SCRIPT_NAME = "/scripts/darknet/fisherman.ts"
export const LIBER_SCRIPT_NAME = "/scripts/darknet/liberator.ts"

export const FILES = [
    LIBER_SCRIPT_NAME,
    "/scripts/darknet/fisherman.ts",
    "/scripts/darknet/darknet_lib.ts",
    "/scripts/darknet/trojan.ts",
    "/scripts/darknet/worm.ts",
    "/scripts/library.ts",
    "/scripts/special/dodge.ts"
];

export const TROJAN_PRICE = 4.75;
export const WORM_PRICE = 2.60;
export const LIBERATOR_PRICE = 2.70;
export const FISHMAN_PRICE = 3.60;


export class ServerCracker {
    ns: NS;
    sigterm: AbortSignal;
    target: DarknetTarget;

    constructor(n: NS, t: DarknetTarget, sig: AbortSignal) {
        this.ns = n;
        this.sigterm = sig;
        this.target = t;
    }

    private modelMap = new Map<string, DarknetCrackerV2>([
        ["ZeroLogon", () => this.authenticate( "")],
        ["CloudBlare(tm)", () => this.authenticate(this.extractNumerals(this.target.data))],
        ["FreshInstall_1.0", () => this.authenticate(this.defaultPassword())],
        ["DeskMemo_3.1", () => this.authenticate(this.extractNumerals(this.target.hint))],
        ["Factori-Os", () => this.factor()],
        ["PHP 5.4", () => this.php()],
        ["AccountsManager_4.2", () => this.accounts()],
        ["Pr0verFl0", () => this.authenticate("111111111111111111111111111111")],
        ["OctantVoxel", () => this.authenticate(this.baseConvert(this.target.data))],
        ["NIL", () => this.nil()],
        ["BellaCuore", () => this.romans()],
        ["OpenWebAccessPoint", () => this.webPoint()],
        ["DeepGreen", () => this.unknownServer()],
        ["Laika4", () => this.dogs()],
        ["110100100", () => this.unknownServer()], //bin to text
        ["BigMo%od", () => this.unknownServer()], //(password % n) % (n % 32), returns remainder in data
        ["KingOfTheHill", () => this.unknownServer()], //(password % n) % (n % 32), returns remainder in data
        ["OrdoXenos", () => this.unknownServer()], //cipher;key(in binary); XOR the cipher with key to get password
        ["2G_cellular", () => this.unknownServer()], //message says which index is wrong, increasing ms if correct
        ["MathML", () => this.unknownServer()] //eval math expression from data "52 * 58 / ( 83 / 49 ) + 71"
    ]);

    get hostname() {
        return this.target.hostname;
    }


    async crack() {
        let handler = this.modelMap.get(this.target.type);

        //TODO
        if (!handler) {
            return null;
        }

        const response = await handler();
        if (!response || (!response.success && response.code !== SERVER_MOVED)) {
            return null;
        } else {
            return response.password;
        }
    }

    private async getLogs() {
        let response = await this.ns.dnet.heartbleed(this.hostname, {logsToCapture: 5, peek: true}); // 5 should do to catch any irrelevant logs
        while (response.code == 408 && !this.sigterm.aborted) {
            response = await this.ns.dnet.heartbleed(this.hostname, {logsToCapture: 5, peek: true})
        }
        const parsedLogs: HeartbleedJsonType[] = [];
        for (const row of response.logs) {
            try {
                const parsed = JSON.parse(row) as HeartbleedJsonType;
                parsedLogs.push(parsed)
            } catch {
            }
        }

        return parsedLogs ?? null;
    }

    private async unknownServer() {
        return null;
    }

    private async authenticate(password: string | number) {
        let response = await this.ns.dnet.authenticate(this.target.hostname, password.toString());
        while (response.code == 408) {
            response = await this.ns.dnet.authenticate(this.target.hostname, password.toString())
        }
        return {...response, password: password.toString()};
    }


    private async webPoint() {
        const response = await this.authenticate("")
        if (response.code === SERVER_MOVED) //server moved
            return response;
        this.ns.print("Authentication passed")
        const logs = await this.getLogs();
        if (!logs) {
            this.ns.print("No logs")
            return null;
        }
        for (const log of logs) {
            if (!log.data)
                continue;
            const split = log.data.split(" ");
            this.ns.print(split)
            for (const piece of split)
                if (piece.includes(this.target.hostname)) {
                    return await this.authenticate(piece.split(":").at(-1) ?? "")
                }
        }
        return null;
    }

    private async nil() {
        const found: boolean[] = new Array(this.target.plen).fill(false);
        const password: number[] = new Array(this.target.plen).fill(-1);
        for (let i = 0; i < 10; i++) {
            const tempPass = new Array(this.target.plen).fill(i).join("")
            const response = await this.authenticate(tempPass)
            if (response.code === SERVER_MOVED) //server got yeeted
                return null;

            const logs = await this.getLogs()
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

        return await this.authenticate(password.join(""))
    }

    private async php() {
        const inputArr = this.target.data.split("").map(s => parseInt(s))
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
            const response = await this.authenticate(mix.join(""))
            if (response.code === SERVER_MOVED)
                return null;
            if (response.success)
                return response;
        }
        return null;
    }

    private async factor() {
        let options: number[] = [];

        if (this.target.plen > 4) //due to shit implementation i cannnot fanthom running this for 8 digit passwords
            return null

        for (let i = 2; i.toString().length <= this.target.plen; i++) {
            options.push(i);
        }
        while (true) {
            const temp = options.map((n, indx) => (
                {act: n, index: indx, factoring: options.filter(o => o % n === 0).length})
            ).sort((a, b) => b.factoring - a.factoring)[0];
            if (!temp)
                return null;
            let guess = temp.act;
            options.splice(temp.index, 1);

            const response = await this.authenticate(guess);
            if (response.success)
                return response;
            if (response.code === 503 || response.code === 351)
                return null;

            const heartbleedResp = (await this.getLogs())?.find(l => l.passwordAttempted === guess.toString())
            if (!heartbleedResp)
                return null; // this should not happen unless we personally remove the log
            if (heartbleedResp.data === 'true') // since heartbleed returns true as string
                options = options.filter(n => n % guess === 0);
            else
                options = options.filter(n => n % guess !== 0);
        }
    }

    private async accounts() {
        let low = 0
        let high = parseInt(new Array(this.target.plen).fill("9").join(""))
        return this.binarySeekPass(low, high, (s) => s === "Higher" )
    }

    private async dictionaryAtt() {
        const filtered = this.commonPasses.filter(s => s.length === this.target.plen);
        for (const pass of filtered) {
            const response = await this.authenticate(pass);
            if (response.success)
                return response;
        }
        return null;
    }

    private async dogs() {
        const names = ["fido", "spot", "rover", "max"];
        const passwords = names.filter(s => s.length === this.target.plen)
        for (const pass of passwords) {
            const response = await this.authenticate(pass)
            if (response.success) {
                return response;
            }
            if (response.code === SERVER_MOVED || response.code === UNAVAILABLE)
                return null;
        }
        throw Error("A fifth dog has hit the server")
    }

    private baseConvert(data: string) {
        const split = data.split(',');
        const base = split[0]!;
        const num = split[1]!;

        return parseInt(num, parseInt(base))
    }

    private extractNumerals(str: string): string {
        return str.replace(/\D/g, '');
    }

    private defaultPassword() {
        if (this.target.ptype === "numeric")
            return this.target.plen === 5 ? "12345" : "0000"
        if (this.target.ptype === "alphabetic")
            return this.target.plen === 5 ? "admin" : "password"

        throw new Error(`Password unknown for length ${this.target.plen} and ${this.target.ptype} format`);
    }

    private async romans() {
        const data = this.target.data;
        const ROMAN_VALUES: Record<string, number> = {
            'I': 1,
            'V': 5,
            'X': 10,
            'L': 50,
            'C': 100,
            'D': 500,
            'M': 1000
        };

        if (!data.includes(','))
            return this.authenticate(convert(data));
        const [low, high] = data.split(",").map(s => convert(s))
        return this.binarySeekPass(low, high, (s) => s === "PARUM BREVIS")

        function convert(input: string) {
            const normalized = input.trim().toUpperCase();
            if (normalized === "NULLA")
                return 0;
            if (!/^[IVXLCDM]+$/.test(normalized)) {
                throw new Error(`Invalid Roman numeral format, got: ${normalized}`);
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

    async binarySeekPass(low: number, high: number, isHigher: (_: any) => boolean) {
        while (low <= high) {
            let mid = low + Math.floor((high - low) / 2)
            const response = await this.authenticate(mid);
            if (response.success)
                return response;
            if (response.code === 503 || response.code === 351)
                return null;

            const heartbleedResp = (await this.getLogs())?.find(l => l.passwordAttempted === mid.toString())
            if (!heartbleedResp)
                return null;
            if (isHigher(heartbleedResp.data))
                low = mid + 1;
            else
                high = mid - 1;
        }
        return null;
    }

    private commonPasses = [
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
}

export class DnetMessageFactory {
    private separator = "§"

    parseMessage<T>(data: any): [DARKNET_MESSAGE, T] | null {
        const parts = (data as string).split(this.separator)
        if (parts.length !== 2)
            return null;
        return [parts[0] as DARKNET_MESSAGE, this.parseData<T>(parts[1])]
    }

    private parseData<T>(data: any) {
        try {
            return JSON.parse(data) as T
        } catch {
            return data as T;
        }
    }

    private composeMessage(type: DARKNET_MESSAGE, data: string) {
        return `${type.toString()}${this.separator}${data}`
    }

    passwordMessage(data: PasswordMessageData) {
        return this.composeMessage(DARKNET_MESSAGE.SERVER_CRACKED, JSON.stringify(data))
    }

    invalidateMessage(data: string) {
        return this.composeMessage(DARKNET_MESSAGE.PASSWORD_INVALID, data);
    }

    contractMessage(location: string) {
        return this.composeMessage(DARKNET_MESSAGE.CODING_CONTRACT, location)
    }

    abortMessage(hostname: string) {
        return this.composeMessage(DARKNET_MESSAGE.ABORT_CRACK, hostname)
    }

    crackMessage(hostname: string) {
        return this.composeMessage(DARKNET_MESSAGE.CRACKING_BEGUN, hostname)
    }

}