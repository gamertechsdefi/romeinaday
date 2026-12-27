"use client";

import { openPanel, useCrime } from "../crime/state";
import { placeById } from "../life/places";
import { lifeActions, useLife } from "../life/store";
import { useCity } from "../state/store";
import { serve, taste, trade } from "../trade/state";
import {
  bankFee,
  type Goods,
  heldOf,
  LOAD,
  loadOf,
  MARKET_IDS,
  MARKETS,
  type MarketId,
  type Prices,
  paysAt,
  priceAt,
  SHARE,
  SHAVE,
  STEW,
  TRADERS,
  WARE_IDS,
  WARES,
  type WareId,
} from "../trade/wares";
import Sheet from "./Sheet";
import { chip } from "./styles";
import { Purse } from "./Vitals";

const btn = `${chip} shrink-0 whitespace-nowrap disabled:opacity-40 touch:min-h-11`;
const head = "mt-3 text-[0.65rem] tracking-[0.16em] text-[var(--terracotta)]";
const soft = "text-xs text-[var(--ink-soft)]";
const row =
  "flex items-center gap-2 border-b border-[var(--line)]/50 py-1.5 last:border-0";

/** The market that pays best for a thing today, other than this one. */
function bestFor(id: WareId, day: number, index: Prices, but?: MarketId) {
  let best: MarketId = MARKET_IDS[0];
  let most = 0;
  for (const m of MARKET_IDS) {
    const pays = m === but ? 0 : paysAt(id, m, day, index, 0);
    if (pays > most) {
      most = pays;
      best = m;
    }
  }
  return { market: best, pays: most };
}

/** What they carry to eat or to sell: in the bag. */
export function GoodsHeld({ goods }: { goods: Goods }) {
  const day = useCity((s) => s.economy.day);
  const index = useCity((s) => s.economy.index);
  const mine = WARE_IDS.filter((id) => heldOf(goods, id) > 0);
  if (!mine.length) return null;
  return (
    <>
      <h3 className={head}>
        GOODS · {loadOf(goods)} OF {LOAD}
      </h3>
      <ul>
        {mine.map((id) => {
          const best = bestFor(id, day, index);
          return (
            <li key={id} className={row}>
              <span className="min-w-0 flex-1">
                <span className="font-semibold">
                  {WARES[id].name} × {heldOf(goods, id)}
                </span>
                <span className={`block ${soft}`}>
                  Best price: {MARKETS[best.market].at}, {best.pays} d
                </span>
              </span>
              {WARES[id].feeds && (
                <button type="button" className={btn} onClick={() => taste(id)}>
                  {id === "wine" ? "Drink" : "Eat"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Banker({ denarii, box }: { denarii: number; box: number }) {
  const move = (amount: number) =>
    void lifeActions.act({ type: "bank", amount });
  return (
    <>
      <p className="mt-2 text-xs">
        Sends your money to the strongbox at home, safe from thieves, for one
        denarius in twenty. Drawing it out is free.
      </p>
      <p className="mt-2">
        In your strongbox: <strong className="tabular-nums">{box} d</strong>
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          className={btn}
          disabled={denarii < 20}
          onClick={() => move(20)}
        >
          Save 20 d (fee {bankFee(20)})
        </button>
        <button
          type="button"
          className={btn}
          disabled={denarii < 2}
          onClick={() => move(denarii)}
        >
          Save all (fee {bankFee(denarii)})
        </button>
        <button
          type="button"
          className={btn}
          disabled={box < 20}
          onClick={() => move(-20)}
        >
          Draw 20 d
        </button>
        <button
          type="button"
          className={btn}
          disabled={box < 1}
          onClick={() => move(-box)}
        >
          Draw all
        </button>
      </div>
    </>
  );
}

/** At a stall or a shop of the markets: what it sells, buys and does. */
export default function StallPanel() {
  const panel = useCrime((s) => s.panel);
  const id = useCrime((s) => s.stall);
  const living = useLife((s) => s.living);
  const life = useLife((s) => s.life);
  const purse = useCrime((s) => s.purse);
  const goodsHere = useCrime((s) => s.goods);
  const soldHere = useCrime((s) => s.sold);
  const day = useCity((s) => s.economy.day);
  const index = useCity((s) => s.economy.index);
  const stall = id ? placeById(id)?.stall : null;
  if (panel !== "stall" || !id || !stall) return null;
  const mine = living && life ? life : null;
  const denarii = mine ? mine.denarii : purse;
  const goods = mine ? mine.goods : goodsHere;
  const sold = mine ? mine.today.sold : soldHere;
  const { name, latin, deals, says } = TRADERS[stall.trade];
  const market = MARKETS[stall.market];
  const full = loadOf(goods) >= LOAD;
  const partner = mine?.shares.includes(id);
  return (
    <Sheet
      titleId="stall-title"
      onClose={() => openPanel(null)}
      className="max-w-md touch:max-w-none"
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id="stall-title"
          className="flex-1 font-[family-name:var(--display)] tracking-[0.12em]"
        >
          {name.toUpperCase()}
        </h2>
        <Purse denarii={denarii} />
        <button type="button" className={chip} onClick={() => openPanel(null)}>
          Close
        </button>
      </div>
      <div className="overflow-y-auto pr-1">
        <p className={soft}>
          <i>{latin}</i> · {market.name}
        </p>
        <p className="mt-1 text-xs italic">“{says}”</p>
        {deals.length > 0 && (
          <>
            <h3 className={head}>
              TRADE · CARRYING {loadOf(goods)} OF {LOAD}
            </h3>
            <ul>
              {deals.map((w) => {
                const asks = priceAt(w, stall.market, day, index);
                const pays = paysAt(
                  w,
                  stall.market,
                  day,
                  index,
                  heldOf(sold, w),
                );
                const have = heldOf(goods, w);
                const best = bestFor(w, day, index, stall.market);
                return (
                  <li key={w} className={row}>
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold">{WARES[w].name}</span>
                      {have > 0 && (
                        <span className="tabular-nums"> × {have}</span>
                      )}
                      <span className={`block ${soft}`}>
                        {market.cheap.includes(w)
                          ? `Cheap, ${market.why}. `
                          : ""}
                        {best.pays > pays
                          ? `${MARKETS[best.market].at} pays ${best.pays} d`
                          : "Best price is here"}
                      </span>
                    </span>
                    <button
                      type="button"
                      className={btn}
                      disabled={full || denarii < asks}
                      aria-label={`Buy: ${WARES[w].name}, ${asks} denarii`}
                      onClick={() => trade(w, true)}
                    >
                      Buy {asks} d
                    </button>
                    <button
                      type="button"
                      className={btn}
                      disabled={have < 1}
                      aria-label={`Sell: ${WARES[w].name}, ${pays} denarii`}
                      onClick={() => trade(w, false)}
                    >
                      Sell {pays} d
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className={`mt-1 ${soft}`}>
              Each one you sell today brings a little less.
            </p>
          </>
        )}
        {stall.trade === "cook" && (
          <button
            type="button"
            className={`${btn} mt-3 w-full`}
            disabled={denarii < STEW.price}
            onClick={serve}
          >
            A bowl of hot stew · {STEW.price} d
          </button>
        )}
        {stall.trade === "barber" && (
          <button
            type="button"
            className={`${btn} mt-3 w-full`}
            disabled={!!mine && (denarii < SHAVE.price || mine.today.shaved)}
            onClick={serve}
          >
            {mine?.today.shaved
              ? "Come back tomorrow"
              : `A shave and a trim${mine ? ` · ${SHAVE.price} d` : ""}`}
          </button>
        )}
        {stall.trade === "banker" &&
          (mine ? (
            <Banker denarii={denarii} box={mine.box} />
          ) : (
            <p className="mt-2 text-xs">
              Only for those who live in the city. Start a life to save here.
            </p>
          ))}
        {mine && (
          <>
            <h3 className={head}>A SHARE IN THIS STALL</h3>
            <div className="flex items-center gap-3 py-1.5">
              <span className={`min-w-0 flex-1 ${soft}`}>
                {partner
                  ? "You are a partner here, paid every night."
                  : "Pays you 5 to 11 denarii every night."}
              </span>
              {!partner && (
                <button
                  type="button"
                  className={btn}
                  disabled={denarii < SHARE}
                  onClick={() => void lifeActions.act({ type: "invest" })}
                >
                  Buy {SHARE} d
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}

/** What is worth carrying across the city today, on the map's market page. */
export function Trading() {
  const day = useCity((s) => s.economy.day);
  const index = useCity((s) => s.economy.index);
  const runs = WARE_IDS.map((id) => {
    let from: MarketId = MARKET_IDS[0];
    let asks = Number.POSITIVE_INFINITY;
    for (const m of MARKET_IDS) {
      const p = priceAt(id, m, day, index);
      if (p < asks) {
        asks = p;
        from = m;
      }
    }
    const to = bestFor(id, day, index, from);
    return { id, from, asks, to: to.market, pays: to.pays };
  })
    .filter((r) => r.pays > r.asks)
    .sort((a, b) => b.pays - b.asks - (a.pays - a.asks))
    .slice(0, 5);
  return (
    <>
      <h3 className={head}>TODAY'S BEST TRADES</h3>
      <ul className="text-xs">
        {runs.map((r) => (
          <li key={r.id} className={row}>
            <span className="min-w-0 flex-1">
              <span className="font-semibold">{WARES[r.id].name}</span>
              <span className={`block ${soft}`}>
                {MARKETS[r.from].at} → {MARKETS[r.to].at}
              </span>
            </span>
            <span className="text-right tabular-nums">
              <strong className="block text-[#4f6a2f]">
                +{r.pays - r.asks} d
              </strong>
              <span className={soft}>
                {r.asks} → {r.pays}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
