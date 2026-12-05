import {DARKNET_REPORTING_CHANNEL, DnetMessageFactory, FILES, TROJAN_SCRIPT_NAME} from "./darknet_lib";


export async function main(ns: NS) {
    ns.disableLog("ALL")
    const neighbors = ns.dnet.probe().map(s => ({hostname: s, ...ns.dnet.getServerDetails(s)}))
    const lab = neighbors.find(s => s.modelId === "(The Labyrinth)")
    if (!lab)
        throw new Error("Tried to execute labmaster without a lab present");

    ns.ui.openTail()
    ns.printRaw(
        <LabContextProvider labname={lab.hostname}>
            <LabNavigator ns={ns}/>
        </LabContextProvider>
    )

    while (true)
        await ns.asleep(1000)
}

const checkLabresponse = async (ns: NS, lab: string, password?: string) => {
    const postman = new DnetMessageFactory();
    const checkAuth = await ns.dnet.authenticate(lab, password ?? "");
    if (checkAuth.success) {
        ns.scp(FILES, lab, "home")
        ns.port.write(DARKNET_REPORTING_CHANNEL, postman.passwordMessage({
            hostname: lab,
            password: checkAuth.data
        }))
        ns.exec(TROJAN_SCRIPT_NAME, lab, undefined, lab)
        ns.exit();
    }
    else return checkAuth;

}


const LabNavigator = ({ns} : { ns: NS }) => {
    const {data, setWaiting, setDirections, labName} = useLabContext();
    React.useEffect(() => {
        const updateData = async () => {
            setWaiting(true)
            const parseData = (data: string) => {
                const parsed = data.split('\n').map(s => s.split(""));
                return {
                    up: parsed[0]![1] === " ",
                    left: parsed[1]![0] === " ",
                    right: parsed[1]![2] === " ",
                    down: parsed[2]![1] === " "
                }
            }

            const response = await checkLabresponse(ns, labName);
            setDirections(parseData(response.data))
            setWaiting(false)
        }
        updateData();
    }, [])

    const containerStyles: React.CSSProperties = {
        height: "max-content",
        width: "max-content",
        justifyContent: "center"
    }

    return (
        <div style={containerStyles}>
            {data}
            <LabKeypad ns={ns}/>
        </div>
    )

}

const LabKeypad = ({ns} : {ns: NS}) => {
    const styles: React.CSSProperties = {
        display: "grid",
        gridTemplateColumns: "repeat(3, 1fr)",
        gridTemplateRows: "repeat(3, 1fr)",
        width: "24rem",
        height: "24rem",
    }

    return (
        <div style={styles}>
            <LabButton parentstyles={{gridRow: 1, gridColumn: 2}} ns={ns} direction={"up"}/>
            <LabButton parentstyles={{gridRow: 2, gridColumn: 1}} ns={ns} direction={"left"}/>
            <LabButton parentstyles={{gridRow: 2, gridColumn: 3}} ns={ns} direction={"right"}/>
            <LabButton parentstyles={{gridRow: 3, gridColumn: 2}} ns={ns} direction={"down"}/>
        </div>
    )
}

const LabButton = ({ns, direction, parentstyles} : {ns: NS, direction: string, parentstyles?: React.CSSProperties}) => {
    const {waiting, setWaiting, setDirections, directions, labName} = useLabContext();

    const doMove = async () => {
        if (!labName)
            return;
        setWaiting(true);
        const response = await checkLabresponse(ns, labName, direction);
        setDirections(parseData(response.data))
        setWaiting(false);
    }

    const parseData = (data: string) => {
        const parsed = data.split('\n').map(s => s.split(""));
        return {
            up: parsed[0]![1] === " ",
            left: parsed[1]![0] === " ",
            right: parsed[1]![2] === " ",
            down: parsed[2]![1] === " "
        }
    }

    const styles: React.CSSProperties = {
        height: "100%",
        width: "100%",
        ...parentstyles
    }


    return (
        // @ts-ignore
        <button style={styles} onClick={() => doMove()} disabled={waiting || !directions[direction]}>
            {direction.toUpperCase()}
        </button>)
}

interface ILabContext {
    waiting: boolean;
    setWaiting: (_: boolean) => void;
    labName: string;
    setLabName: (_: string) => void;
    data: string;
    setData: (_: string) => void;
    coordinates: [number, number];
    setCoordinates: (_: [number, number]) => void;
    directions: Directions;
    setDirections: (_: Directions) => void;
}
const LabContext = React.createContext<ILabContext | undefined>(undefined);

const LabContextProvider = ({children, labname} : {labname: string, children?: React.ReactNode}) => {
    const [labName, setLabName] = React.useState<string>(labname);
    const [waiting, setWaiting] = React.useState<boolean>(false);
    const [directions, setDirections] = React.useState<Directions>({
        up: false,
        down: false,
        left: false,
        right: false
    });
    const [coordinates, setCoordinates] = React.useState<[number, number]>([1,1])
    const [data, setData] = React.useState<string>("");

    return (
        <LabContext.Provider value={{waiting, directions, labName, coordinates, data, setLabName, setWaiting, setDirections, setCoordinates, setData}}>
            {children}
        </LabContext.Provider>
    )
}

const useLabContext = () => {
    const context = React.useContext(LabContext)
    if (!context)
        throw new Error("invalid context")
    return context;
}

interface Directions {
    up: boolean;
    down: boolean;
    left: boolean;
    right: boolean;
}
