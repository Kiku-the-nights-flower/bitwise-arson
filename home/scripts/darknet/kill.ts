const DARKNET_REPORTING_CHANNEL = 1;
const DARKNET_REQUEST_CHANNEL = 2;
const DARKNET_VERSIONING_CHANNEL = 3;
const LISTENER = "/scripts/darknet/listener.ts"

export async function main(ns: NS) {
    ns.clearPort(DARKNET_VERSIONING_CHANNEL);
    ns.writePort(DARKNET_VERSIONING_CHANNEL, -1);
    ns.kill(LISTENER)
}