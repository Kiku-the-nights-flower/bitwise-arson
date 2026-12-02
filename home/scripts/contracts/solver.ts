import {fetchFunction, freeRam} from "../library";

const handlers = new Map<string, Function>([
    ["Algorithmic Stock Trader I", trader],
    ["Find Largest Prime Factor", largestfactor],
    ["Subarray with Maximum Sum", largestSumOfSubarr],
    ["Total Ways to Sum", totalWaystoSum],
    ["Total Ways to Sum II", totalWaystoSumTwo],
    ["Spiralize Matrix", spiralize],
    ["Array Jumping Game", jumpGame],
    ["Array Jumping Game II", jumpGameTwo],
    ["Merge Overlapping Intervals", mergeIntervals],
    ["Generate IP Addresses", ipAddress],
    ["Minimum Path Sum in a Triangle", triangleSum],
    ["Unique Paths in a Grid I", uniqueGrid],
    ["Unique Paths in a Grid II", uniqueGridTwo],
    ["Shortest Path in a Grid", shortestGrid],
    ["Find All Valid Math Expressions", validMath],
    ["HammingCodes: Integer to Encoded Binary", ham],
    ["Proper 2-Coloring of a Graph", graphColor],
    ["Compression I: RLE Compression", rleCompress],
    ["Compression II: LZ Decompression", lsDecomp],
    ["Total Number of Primes", primes],
    ["Encryption I: Caesar Cipher", caesar],
    ["Encryption II: Vigenère Cipher", vigner],
    ["Square Root", sqroot]
])

export async function solve(ns: NS, hostname: string, filename: string, skipAttempt = false) {

    if (!hostname || !filename)
        throw new Error("Bro tried to solve nothing")

    const type = await getContractType(hostname, filename)
    const handler = handlers.get(type)
    if (!handler) {
        return null;
    }
    const data = await getContractData(hostname, filename);
    const solution = handler(data);
    if (skipAttempt)
        return solution;
    const resolution = await runContract(hostname, filename, solution);
    if (resolution)
        return resolution;
    else
        ns.print(`Failed to resolve solution for ${type}, host: ${hostname}, solution: ${JSON.stringify(solution)}, data: ${JSON.stringify(data)}`)

    const TYPES = [
        "Algorithmic Stock Trader II",
        "Algorithmic Stock Trader III",
        "Algorithmic Stock Trader IV",
        "Sanitize Parentheses in Expression",
        "HammingCodes: Encoded Binary to Integer",
        "Compression III: LZ Compression",

        "Largest Rectangle in a Matrix"
    ]

    async function getContractType(hostname: string, filename: string) {
        return await fetchFunction<CodingContractName>(ns, "codingcontract.getContractType", [filename, hostname])
    }

    async function getContractData(hostname: string, filename: string) {
        return await fetchFunction<any>(ns, "codingcontract.getData", [filename, hostname])
    }

    async function runContract(hostname: string, filename: string, data: any) {
        return await fetchFunction<string>(ns, "codingcontract.attempt", [data, filename, hostname])
    }
}

//due to limitations, input is stringified bigint
function sqroot(input: string) {
    let n = BigInt(input)

    if (n < 0n) {
        return ""
    }
    if (n === 0n) {
        return 0n;
    }
    if (n < 4n) {
        return n === 3n ? 2n : 1n;
    }

    const w = BigInt(n.toString(2).length - 1);
    let x = 1n << (w >> 1n);
    let next = (x + n / x) >> 1n;

    do {
        x = next;
        next = (x + n / x) >> 1n;
    } while (next < x);

    return n - x * x > x ? x + 1n : x;
}

function vigner(input: [string, string]) {
    const AAscii = "A".charCodeAt(0);
    let [plaintext, keyword] = input
    while (keyword.length < plaintext.length)
        keyword += keyword;
    keyword = keyword.slice(0, plaintext.length);
    let result = "";
    for (let i = 0; i < plaintext.length; i++) {
        let plain = plaintext[i]!.charCodeAt(0)
        let shift = keyword[i]!.charCodeAt(0)
        result += String.fromCharCode((plain - AAscii + (shift - AAscii) ) % 26 + AAscii);
    }
    return result;
}

function caesar(input: [string, number]) {
    const rotation = 26 - (input[1] % 26);
    const AAscii = "A".charCodeAt(0);
    return input[0].split(" ")
        .map(w => w.split("")
            .map(c => String.fromCharCode((c.charCodeAt(0) - AAscii + rotation) % 26 + AAscii))
            .join("")
        ).join(" ")
}

function primes(input: [number, number]) {

    const limit = input[1];
    const primes = [];
    const isPrime = new Array(limit + 1).fill(true);
    isPrime[0] = isPrime[1] = false;

    for (let i = 2; i <= Math.sqrt(limit); i++) {
        if (isPrime[i]) {
            for (let j = i * i; j <= limit; j += i) {
                isPrime[j] = false;
            }
        }
    }

    for (let i = 2; i <= limit; i++) {
        if (isPrime[i] && i >= input[0]) {
            primes.push(i);
        }
    }

    return primes.length;
}

function lsDecomp(input: string) {
    let decompressed = "";
    let isTextBlock = true;
    for (let i = 0; i < input.length - 1; i++) { //-1 since the last instruction is at second to last space.
        const char = Number(input[i]) //by definition this should be a number
        if (char === 0) {
            isTextBlock = !isTextBlock;
            continue;
        } //0 means the block ends so we do not care
        if (isTextBlock) {
            decompressed += input.slice(i + 1, i + char + 1);
            i += char;
            isTextBlock = !isTextBlock;
        } else {
            let decompPointer = decompressed.length - Number(input[i+1]);
            let ref = decompressed.slice(decompPointer, decompPointer + char)
            if (!ref) //safeguard aganist while true loop
                throw Error("ref is empty. this should not happen")
            while (ref.length < char)
                ref += ref;
            if (ref.length > char)
                ref = ref.slice(0, char);
            decompressed += ref;
            i++; // so we do not jump to instr digit next loop
            isTextBlock = !isTextBlock;
        }
    }

    return decompressed;
}

function rleCompress(input: string) {

    let count = 0;
    let currChar = '';
    let encoded = "";

    for (const char of input) {
        if (!currChar)
            currChar = char;

        if (currChar === char) {
            count++;
        } else {
            encoded += calcEncoded(currChar, count);
            currChar = char
            count = 1;
        }
    }

    if (count > 0 && currChar)
        encoded += calcEncoded(currChar, count);

    return encoded;


    function calcEncoded(char: string, n: number) {
        if (n < 10)
            return `${n}${char}`

        let temp = ""
        while (n > 0) {
            const amount = Math.min(9, n);
            temp += `${amount}${char}`
            n -= amount;
        }
        return temp;
    }

}

function graphColor(input: [number, [number, number][]]) {
    const vert = input[0];
    const edges = input[1];
    const map = new Map<number, GraphNode>();
    for (let i = 0; i < vert; i++) {
        map.set(i, {
            color: -1,
            visited: false,
            neighbors: []
        } as GraphNode)
    }

    for (const edge of edges) {
        map.get(edge[0])!.neighbors.push(edge[1])
        map.get(edge[1])!.neighbors.push(edge[0])
    }

    function traverse(v: number, queue: number[]) {
        const node = map.get(v);
        if (!node)
            throw Error("wtf")
        node.visited = true;
        if (node.color === -1) //fallback
            node.color = 0;
        const newColor = node.color ? 0 : 1;

        for (const neighnum of node.neighbors) {
            const neigh = map.get(neighnum)!
            if (neigh.color === node.color)
                return false;
            if (!neigh.visited)
                queue.push(neighnum)
            if (neigh.color === -1)
                neigh.color = newColor;
        }

        if (queue.length == 0)
            return true;
        else
            return traverse(queue.shift(), queue)
    }

    for (let i = 0; i < vert; i++) {
        const node = map.get(i)!
        if (node.color === -1 && !traverse(i, [])) {
            return [];
        }
    }

    const colors = [];
    for (let i = 0; i < vert; i++) {
        const color = map.get(i)!.color;
        if (color === -1)
            return []; //there should not be a single uncolored, if yes we failed to do so.
        colors.push(color)
    }
    return colors


    interface GraphNode {
        color: -1 | 0 | 1;
        visited: boolean;
        neighbors: number[]
    }
}

function ham(input: number) {
    const bin = Number(input).toString(2).split("").map(s => parseInt(s));
    const binLen = bin.length;
    let r = 0;
    while ((1 << r) - r - 1 < binLen) {
        r++;
    }

    const totalLength = 1 + r + binLen;
    const bits: number[] = [];

    let binpoint = 0;
    bits.push(0)
    for (let i = 1; i < totalLength; i++) {
        if ((i & (i - 1)) === 0) {
            bits.push(0)
            continue;
        }

        bits.push(bin[binpoint])
        binpoint++;
    }

    for (let i = 1; i < totalLength; i = i << 1) {
        let parity = 0;
        for (let j = 1; j < bits.length; j++) {
            if ((j & i) !== 0) {
                parity ^= Number(bits[j]);
            }
        }
        bits[i] = parity;
    }

    bits[0] = bits
        .slice(1)
        .map(i => Number(i))
        .reduceRight((_, a) => _ + a) % 2;
    return bits.join("");
}

function validMath(input: [string, number]) {
    const numbers = input[0];
    const targetNum = input[1];
    function* expressions(digits: string, target: number, k: number = 1): Generator<string, void, unknown> {
        /**
         * Generate all expressions that evaluate to target
         * using given digits and operators *,+,-, while multiplying first term by k
         */
        for (let i = 1; i < digits.length; i++) {
            const left = digits.slice(0, i);
            const right = digits.slice(i);
            const n = k * parseInt(left, 10);

            for (const e of expressions(right, target, n)) {
                yield left + '*' + e;
            }
            for (const e of expressions(right, target - n)) {
                yield left + '+' + e;
            }
            for (const e of expressions(right, target - n, -1)) {
                yield left + '-' + e;
            }
            if (left === '0') { // catch leading zero
                return;
            }
        }
        if (k * parseInt(digits, 10) === target) {
            yield digits;
        }
    }

    return [...expressions(numbers, targetNum)];
}

function shortestGrid(input: number[][]) {
    const grid = input.map(
        (row, rownum) => row.map<GridNode>(
            (node, colnum) => ({
                row: rownum,
                col: colnum,
                open: false,
                visited: false,
                isObstacle: node === 1,
                isFinish: rownum === (input.length - 1) && colnum === (input[0]!.length - 1),
                parent: undefined
            })));
    const start = grid[0]![0]!;
    const queue: GridNode[] = [];
    start.open = true;
    queue.push(start)
    while (queue.length > 0) {
        const node = queue.shift()!;
        node.visited = true;

        if (node.isFinish) {
            return backtrack(node).reverse().join("");
        }

        const neighbors = [grid.at(node.row)?.at(node.col + 1), grid.at(node.row + 1)?.at(node.col)]
        for (const n of neighbors) {
            if (!n || n.isObstacle || n.visited) {
                continue;
            }
            n.parent = node
            n.open = true;
            queue.push(n)
        }
    }
    return "";

    function backtrack(node: GridNode) {
        const directions = [
            ["", "U", ""],
            ["L", "", "R"],
            ["", "D", ""],
        ]

        const steps: string[] = []
        let temp = node;
        while (temp?.parent) {
            const parent = temp.parent;
            const dx = (temp.row - parent.row) + 1;
            const dy = (temp.col - parent.col) + 1;
            steps.push(directions[dx]![dy]!)
            temp = parent;
        }
        return steps;
    }

    interface GridNode {
        row: number,
        col: number,
        open: boolean,
        visited: boolean,
        isObstacle: boolean,
        isFinish: boolean,
        parent: GridNode | undefined;
    }
}

function uniqueGrid(input: number[]) {
    const rows = input[0]!;
    const columns = input[1]!;
    const grid: number[][] = [];
    for (let i = 0; i < rows; i++) {
        grid.push(new Array<number>(columns))
    }

    grid[0]!.fill(1);
    grid[0][0] = 0;
    for (let i = 1; i < rows; i++) {
        for (let j = 0; j < columns; j++) {
            grid[i][j] = j == 0 ? 1 : grid[i - 1][j] + grid[i][j - 1]
        }
    }
    return grid[rows - 1][columns - 1];
}

function uniqueGridTwo(input: number[][]) {
    const copy = structuredClone(input);
    const rows = copy.length;
    const columns = copy[0]!.length

    for (let i = 0; i < rows; i++) {
        for (let j = 0; j < columns; j++) {
            copy[i][j] = copy[i][j] * -1;
        }
    }

    copy[0][0] = 1

    for (let i = 1; i < rows; i++) {
        if (copy[i][0] === -1 || val(i - 1, 0) === -1) break;
        copy[i][0] = val(i - 1, 0)
    }

    for (let i = 1; i < columns; i++) {
        if (copy[0][i] === -1 || val(0, i - 1) === -1) break;
        copy[0][i] = val(0, i - 1)
    }

    for (let i = 0; i < rows; i++) {
        for (let j = 0; j < columns; j++) {
            if (copy[i][j] === 0) copy[i][j] = calcVal(i, j);
        }
    }

    return copy[rows - 1][columns - 1];

    function val(i: number, j: number) {
        const row = copy[i];
        return row === undefined ? 0 : row[j] ?? 0;
    }

    function calcVal(i: number, j: number) {
        return Math.max(val(i - 1, j), 0) + Math.max(val(i, j - 1), 0)
    }
}

function triangleSum(input: number[][]) {
    let minSum = Number.MAX_SAFE_INTEGER;
    function traverse(depth: number, position: number, sum: number) {
        sum += input[depth][position];
        if (depth == input.length - 1) {
            minSum = Math.min(minSum, sum);
            return;
        }

        traverse(depth + 1, position, sum)
        traverse(depth + 1, position + 1, sum)
    }

    traverse(0, 0, 0);
    return minSum
}

function trader(input: number[]) {
    let maxprofit = 0;
    for (let i = 0; i < input.length; i++) {
        const buy = input[i]!;
        for (let j = i; j < input.length; j++) {
            maxprofit = Math.max(input[j]! - buy, maxprofit)
        }
    }
    return maxprofit
}

function ipAddress(input: number) {
    const inputstr = input.toString();
    const addresses = new Set<string>()

    const validateIPpart = (str: string) => {
        const parsed = parseInt(str)
        if (str.length === 0) return false;
        if (parsed > 255 || parsed < 0) return false;
        if (str[0] === "0" && str.length > 1) return false;
        return true;
    }

    for (let i = 1; i <= 3; i++) {
        for (let j = 1; j <= 3; j++) {
            for (let k = 1; k <= 3; k++) {
                for (let l = 1; l <= 3; l++) {
                    const one = inputstr.slice(0, i )
                    const two = inputstr.slice(i,  i + j)
                    const three = inputstr.slice(i + j,  i + j + k)
                    const four = inputstr.slice(i + j + k,  i + j + k + l)
                    const parts = [one, two, three, four];
                    if (parts.map(p => p.length).reduce((a, b) => a + b, 0) != inputstr.length) continue;
                    if (parts.find(p => !validateIPpart(p))) continue;
                    addresses.add(parts.join("."))
                }
            }
        }
    }

    return Array.from(addresses);
}

function mergeIntervals(_: number[][]) {
    const input = _.sort((a, b) => a[0]! - b[0]!)
    const result = [];
    let interim;
    for (let i = 0; i < input.length; i++) {
        const temp = input[i]!;
        if (!interim) {
            interim = structuredClone(input[i]);
            continue;
        }

        if (temp[0] <= interim[1]) {
            interim[1] = Math.max(temp[1], interim[1])
        } else {
            result.push(interim);
            interim = structuredClone(input[i]);
        }
    }
    if (interim) result.push(interim)
    return result;
}

function jumpGameTwo(input: number[]) {
    const FILLER = 999999;
    let jumps: number[] = new Array(input.length).fill(FILLER);
    jumps[0] = 0;
    for (let i = 0; i < input.length; i++) {
        let jump = input[i]!;
        const currJumps = jumps[i];
        for (jump; jump >= 0; jump--) {
            if (jumps.at(i + jump) && ((currJumps + 1) < jumps[i + jump])) jumps[i + jump] = currJumps + 1;
        }
    }
    const result = jumps.pop();
    return result === FILLER ? 0 : result!;
}

function jumpGame(input: number[]) {
    const jumpable: boolean[] = new Array(input.length).fill(false);
    jumpable[0] = true;
    for (let i = 0; i < input.length; i++) {
        if (!jumpable[i]) continue;
        let jump = input[i]!;
        for (jump; jump > 0; jump--) {
            if (i + jump < jumpable.length) jumpable[i + jump] = true;
        }
    }
    return jumpable.pop() ? 1 : 0;
}

function spiralize(input: number[][]) {
    const m = input.length;
    const n = input[0].length;

    const res = [];
    const vis = Array.from({length: m}, () => Array(n).fill(false));

    const dr = [0, 1, 0, -1];
    const dc = [1, 0, -1, 0];

    let r = 0, c = 0;
    let idx = 0;

    for (let i = 0; i < m * n; ++i) {

        res.push(input[r][c]);
        vis[r][c] = true;

        const newR = r + dr[idx];
        const newC = c + dc[idx];

        if (newR >= 0 && newR < m && newC >= 0 && newC < n && !vis[newR][newC]) {
            r = newR;
            c = newC;
        } else {
            idx = (idx + 1) % 4;
            r += dr[idx];
            c += dc[idx];
        }
    }

    return res;
}

function totalWaystoSumTwo(input: [number, number[]]): number {
    const target = input[0]
    const allowed = input[1]
    const dp = new Array(target + 1).fill(0);
    dp[0] = 1;
    for (const part of allowed) {
        for (let i = part; i < dp.length; i++) {
            dp[i] += dp[i - part]
        }
    }
    return dp.pop();
}

function totalWaystoSum(input: number): number {
    const p = new Array(input + 1).fill(0);
    p[0] = 1;

    for (let j = 1; j <= input; j++) {
        for (let i = j; i <= input; i++) {
            p[i] += p[i - j];
        }
    }

    return p.pop() - 1;
}

function largestSumOfSubarr(input: number[]): number {
    let highest: number | undefined;
    for (let windowSize = 0; windowSize <= input.length; windowSize++) {
        for (let pointer = 0; pointer < input.length - windowSize; pointer++) {
            const subArr = input.slice(pointer, windowSize + pointer + 1); // +1 for inclusion of end;
            const subSum = subArr.reduce((a,b) => a + b, 0);
            highest = Math.max(highest ?? Number.MIN_SAFE_INTEGER, subSum);
        }
    }
    return highest ?? 0;
}

function largestfactor(n: number): number {
    let lastPrime = -1;
    let d = 2;
    while (n % 2 === 0) {
        lastPrime = 2;
        n /= 2;
    }

    d = 3;
    while (d * d <= n) {
        while (n % d === 0) {
            lastPrime = d;
            n /= d;
        }
        d += 2;
    }

    if (n > 1) {
        lastPrime = n;
    }

    return lastPrime;
}
