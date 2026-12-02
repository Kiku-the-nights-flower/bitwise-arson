import {waitForRun} from "./scripts/library"

export async function main(ns: NS) {
    await waitForRun(ns, "/scripts/singularity/augmentations.ts")
    ns.singularity.installAugmentations("wake_up.ts");
}

