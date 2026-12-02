enum MultNames {
    PRODUCTION = "hacknet_node_money",
    PURCHASE = "hacknet_node_purchase_cost",
    RAM = "hacknet_node_ram_cost",
    CORE = "hacknet_node_core_cost",
    LEVEL = "hacknet_node_level_cost",
}


export async function main(ns: NS) {
    ns.ui.openTail()
    const player = ns.getPlayer();
    // @ts-ignore
    const mults = new Map<MultNames, number>(Object.keys(player.mults).map(mn => ([mn, player.mults[mn]])));





















}