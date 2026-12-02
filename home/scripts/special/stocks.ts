import {getTimestamp} from '../library'
export async function main(ns: NS) {
    // --- INITIALIZATION ---
    ns.ui.openTail();
    ns.clearLog();
    
    // Trading Constants
    const TRADING_FEE = 100000; // BitBurner trading fee (if applicable, or use actual value)
    const R_RATIO = 1.00; // Target Reward-to-Risk Ratio
    const VOLATILITY_MULTIPLIER = 2; // Multiplier for setting Stop-Loss/Take-Profit based on volatility
    const LIMIT_CAPITAL = ns.args.at(0) ?? true;


    const symbols = ns.stock.getSymbols();
    let capital = ns.getPlayer().money * 0.1; // 10% of player money for trading pool
    const startingCapital = capital;
    const portfolio = new Map<string, Position[]>();

    // --- MAIN TRADING LOOP ---
    while (true) {
        ns.print(`\n--- ${getTimestamp()} ---`);
        ns.print(`Current Capital: ${ns.format.number(capital)}`);
        
        ns.print("Checking and closing positions...");
        const stocksToUpdate = Array.from(portfolio.keys());

        for (const stock of stocksToUpdate) {
            const positions = portfolio.get(stock)!;
            
            const remainingPositions = positions.filter(p => {
                if (shouldSell(stock, p)) {
                    // Executes sale and updates capital
                    doSell(stock, p); 
                    return false; // Remove this position from the portfolio
                }
                return true; // Keep this position
            });

            if (remainingPositions.length > 0) {
                portfolio.set(stock, remainingPositions);
            } else {
                portfolio.delete(stock); // Remove stock key if empty
            }
        }

        ns.print("Determining new stocks to buy...");
        
        for (const s of symbols) {
            if (shouldBuy(s)) {
                doBuy(s);
            }
        }

        await ns.stock.nextUpdate();
    }

    function shouldSell(stock: string, position: Position): boolean {
        const stockPrice = ns.stock.getBidPrice(stock); 

    
        if (position.type === "long") {
            const stop = stockPrice <= position.stopLoss 
            const take = stockPrice >= position.takeProfit;

            if (stop || take) 
                return (ns.stock.getForecast(stock) - 0.5) < 0.15
            return false;
        }
        
        // Short position logic (SL is UP, TP is DOWN) can be added here
        // if (position.type === "short") { ... }

        return false;
    }

    function doSell(stock: string, position: Position) {
        let profit: number;
        
        if (position.type === "long") {
            profit = ns.stock.sellStock(stock, position.count) * position.count;
        } else {
            // Placeholder for short selling
            profit = ns.stock.sellShort(stock, position.count) * position.count;
        }
        
        capital += profit;
        
        const outcome = profit >= (position.count * position.price) ? "success" : "error";
        ns.toast(`Closed ${position.type} ${stock}. Profit/Loss: ${ns.format.number(profit - (position.count * position.price))}`, outcome);
    }
    
    function shouldBuy(stock: string): boolean {
        const probUp = ns.stock.getForecast(stock);
        const upChance = probUp - 0.5; 
        const minEdge = 0.05;

        if (upChance >= minEdge) {
            ns.print(`[BUY SIGNAL] ${stock}: ${ns.format.percent(probUp)}. Edge: ${ns.format.percent(upChance)}`);
            return true;
        }
        return false;
    }

    function doBuy(stock: string) {
        const volatility = ns.stock.getVolatility(stock);
        const stockPrice = ns.stock.getAskPrice(stock);
        const positionSpecs = determinePosition(stock);
        const { position: tradeDirection, pWin, pLoss } = positionSpecs;
        
        // Stop if the desired position is short and we don't handle it yet
        if (tradeDirection === "short") {
            ns.print(`Skipping ${stock}: Short position logic is disabled.`);
            return;
        }
        
        const expectancy = (pWin * R_RATIO) - pLoss;
        
        if (expectancy <= 0) {
            ns.print(`Skipping ${stock}: Expectancy is non-positive (${expectancy.toFixed(3)})`);
            return;
        }
        
        const kellyFraction = expectancy / R_RATIO;
        
        const maxStocksAvailable = ns.stock.getMaxShares(stock) - (ns.stock.getPosition(stock)[0] + ns.stock.getPosition(stock)[2]);
        const positionValueKelly = startingCapital * kellyFraction; 
        const maxPositionValue = maxStocksAvailable * stockPrice;
        const finalPositionValue = Math.min(positionValueKelly, maxPositionValue);
        let sharesToTrade = Math.min(Math.round(finalPositionValue / stockPrice), maxStocksAvailable);
        
        if ((stockPrice * sharesToTrade + TRADING_FEE > capital && (!LIMIT_CAPITAL && !(pWin > 0.65))) || sharesToTrade === 0) {
            return;
        }

        const lossPercent = volatility * VOLATILITY_MULTIPLIER;
        const gainPercent = lossPercent * R_RATIO;
        
        let stopLoss: number;
        let takeProfit: number;
        
        if (tradeDirection === "long") {
            // LONG: SL is DOWN (-), TP is UP (+)
            stopLoss = stockPrice * (1.0 - lossPercent);
            takeProfit = stockPrice * (1.0 + gainPercent);
        } else {
            // SHORT: SL is UP (+), TP is DOWN (-)
            stopLoss = stockPrice * (1.0 + lossPercent);
            takeProfit = stockPrice * (1.0 - gainPercent);
        }
        

        if (tradeDirection === "long") {
            const boughtFor = ns.stock.buyStock(stock, sharesToTrade);
            capital -= boughtFor * sharesToTrade;
            ns.toast(`Bought ${sharesToTrade} of ${stock} at $${ns.format.number(stockPrice)}`, "success");
            placeOrder(stock, sharesToTrade, boughtFor / sharesToTrade, stopLoss, takeProfit, tradeDirection);
        } else {
            // ns.stock.buyShort(stock, sharesToTrade)
            // ns.toast(`Shorted ${sharesToTrade} of ${stock} at $${ns.format.number(stockPrice)}`, "success")
            // placeOrder(stock, sharesToTrade, stockPrice, stopLoss, takeProfit, tradeDirection);
            return;
        }
    }

    function determinePosition(stock: string): PositionSpecs {
        const probUp = ns.stock.getForecast(stock);
        const prediction = probUp - 0.5;
        const probDown = 1 - probUp;
        
        if (prediction > 0) {
            return {
                position: "long",
                pWin: probUp,
                pLoss: probDown
            };
        } else {
            return {
                position: "short",
                pWin: probDown,
                pLoss: probUp
            };
        }
    }

    /** Adds a new position to the global portfolio map for tracking. */
    function placeOrder(stock: string, shares: number, entryPrice: number, stopLoss: number, takeProfit: number, type: "long" | "short") {
        let positions = portfolio.get(stock) || [];
        
        positions.push({
            type: type,
            count: shares,
            price: entryPrice,
            stopLoss,
            takeProfit
        });
        portfolio.set(stock, positions);
    }
}

interface PositionSpecs {
    position: "long" | "short";
    pLoss: number;
    pWin: number;
}

interface Position {
    type: "long" | "short";
    count: number;
    price: number;
    stopLoss: number;
    takeProfit: number;
}