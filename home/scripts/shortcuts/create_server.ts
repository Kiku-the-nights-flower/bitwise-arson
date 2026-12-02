export async function main(ns: NS) {

    const available_farms = ns.cloud.getServerNames();
    const server_sizes = [32,64,128,256,512, 1024, 2048, 4096, 8192, 16384, 16384*2, 16384*4]
    const options = server_sizes.flatMap((size) => {
        return `${size} GB - ${ns.format.number(ns.cloud.getServerCost(size))}`
    })

    const choice = await ns.prompt(`What server would you want to purchase?`, { type: "select", choices: options })
    if (choice) {
        const newfarm = ns.cloud.purchaseServer(`farm-${available_farms.length + 1}`, parseInt(choice.toString().split(" ")[0]))
        ns.toast(`Purchased new farm: ${newfarm}`)
    } else
        ns.toast("Purchase cancelled", "warning", 1000);
}