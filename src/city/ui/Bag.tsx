"use client";

import {
  buy,
  has,
  ITEMS,
  type ItemId,
  isWeapon,
  sellsFor,
  WARES,
} from "../crime/kit";
import { openPanel, useCrime } from "../crime/state";
import { visitorDeal } from "../crime/visitor";
import { FISH, howMany, worth } from "../fish/rules";
import { lifeActions, useLife } from "../life/store";
import { fishNow } from "../play/state";
import { card, chip } from "./styles";
import { Purse } from "./Vitals";

const SIGNS: Record<ItemId, string> = {
  cudgel: "M4 16 15 5l1.6 1.6L5.6 17.6Z",
  dagger: "M10 2l2 8h-4ZM6.5 10.5h7v1.5h-7ZM9 12.5h2V18H9Z",
  sword: "M10 1l1.3 11H8.7ZM6 12.5h8V14H6ZM9.2 14.5h1.6V19H9.2Z",
  jerkin: "M5 4l3-1.5 2 2 2-2L15 4l1.5 4-2 .8V17h-9V8.8L3.5 8Z",
  bandage: "M3 8a3 3 0 0 1 6 0v6h8v2.5H6a3 3 0 0 1-3-3Zm3-1a1 1 0 1 0 0.01 0Z",
};

/** A sign for each thing, drawn as a silhouette. */
function Sign({ id }: { id: ItemId }) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded border border-[var(--line)] bg-[var(--parchment)] text-[#5a4410]">
      <svg viewBox="0 0 20 20" className="size-6" aria-hidden="true">
        <path d={SIGNS[id]} fill="currentColor" />
      </svg>
    </span>
  );
}

/** What the player carries; and at an armourer's, what is for sale. */
export default function Bag() {
  const panel = useCrime((s) => s.panel);
  const living = useLife((s) => s.living);
  const life = useLife((s) => s.life);
  const purse = useCrime((s) => s.purse);
  const kitHere = useCrime((s) => s.kit);
  const health = useCrime((s) => s.health);
  if (!panel) return null;
  const kit = living && life ? life.kit : kitHere;
  const denarii = living && life ? life.denarii : purse;
  const bread = living && life ? life.bread : 0;
  const fish = fishNow();
  const shop = panel === "shop";
  const act = (
    does:
      | { type: "buy" | "sell"; item: ItemId }
      | { type: "wield"; item: ItemId | null }
      | { type: "bandage" },
  ) => {
    if (does.type === "wield") {
      const item = does.item && isWeapon(does.item) ? does.item : null;
      if (living) lifeActions.act({ type: "wield", item });
      else visitorDeal({ type: "wield", item });
    } else if (living) lifeActions.act(does);
    else visitorDeal(does);
  };
  const mine = WARES.filter((w) => has(kit.bag, w.id) > 0);
  const btn = `${chip} shrink-0 whitespace-nowrap disabled:opacity-40 touch:min-h-11`;
  const head = "mt-3 text-[0.65rem] tracking-[0.16em] text-[var(--terracotta)]";
  return (
    <div className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-[rgba(43,33,24,0.25)] p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bag-title"
        className={`${card} flex max-h-full w-full max-w-md flex-col rounded-md px-5 py-4 text-sm text-[var(--ink)]`}
      >
        <div className="flex items-center justify-between gap-2">
          <h2
            id="bag-title"
            className="flex-1 font-[family-name:var(--display)] tracking-[0.18em]"
          >
            {shop ? "THE ARMOURER" : "YOUR BAG"}
          </h2>
          <Purse denarii={denarii} />
          <button
            type="button"
            className={chip}
            onClick={() => openPanel(null)}
          >
            Close
          </button>
        </div>
        <div className="overflow-y-auto pr-1">
          {shop && (
            <>
              <h3 className={head}>FOR SALE</h3>
              <ul>
                {WARES.map((w) => {
                  const deal = buy(kit, denarii, w.id);
                  return (
                    <li
                      key={w.id}
                      className="flex items-center gap-3 border-b border-[var(--line)]/50 py-1.5"
                    >
                      <Sign id={w.id} />
                      <span className="min-w-0 flex-1">
                        <span className="font-semibold">{w.name}</span>{" "}
                        <i className="text-xs text-[var(--ink-soft)]">
                          {w.latin}
                        </i>
                        <span className="block text-xs text-[var(--ink-soft)]">
                          {deal.ok || denarii < w.price ? w.does : deal.reason}
                        </span>
                      </span>
                      <button
                        type="button"
                        className={btn}
                        disabled={!deal.ok}
                        aria-label={`Buy: ${w.name}, ${w.price} denarii`}
                        onClick={() => act({ type: "buy", item: w.id })}
                      >
                        {w.price} d
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          <h3 className={head}>{shop ? "IN YOUR BAG" : "WEAPONS AND GEAR"}</h3>
          <ul>
            <li className="flex items-center gap-3 border-b border-[var(--line)]/50 py-1.5">
              <span className="min-w-0 flex-1">
                <span className="font-semibold">Your fists</span>
                <span className="block text-xs text-[var(--ink-soft)]">
                  Always to hand
                </span>
              </span>
              <button
                type="button"
                className={btn}
                disabled={kit.weapon === null}
                onClick={() => act({ type: "wield", item: null })}
              >
                {kit.weapon === null ? "In use" : "Use"}
              </button>
            </li>
            {mine.map((w) => (
              <li
                key={w.id}
                className="flex items-center gap-3 border-b border-[var(--line)]/50 py-1.5"
              >
                <Sign id={w.id} />
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">
                    {w.name}
                    {has(kit.bag, w.id) > 1 && ` × ${has(kit.bag, w.id)}`}
                  </span>
                  <span className="block text-xs text-[var(--ink-soft)]">
                    {w.does}
                  </span>
                </span>
                {isWeapon(w.id) && (
                  <button
                    type="button"
                    className={btn}
                    disabled={kit.weapon === w.id}
                    aria-label={`Take in hand: ${w.name}`}
                    onClick={() => act({ type: "wield", item: w.id })}
                  >
                    {kit.weapon === w.id ? "In hand" : "Use"}
                  </button>
                )}
                {w.id === "bandage" && !shop && (
                  <button
                    type="button"
                    className={btn}
                    disabled={health >= 100}
                    onClick={() => act({ type: "bandage" })}
                  >
                    Use
                  </button>
                )}
                {w.id === "jerkin" && !shop && (
                  <span className="text-xs text-[var(--ink-soft)]">Worn</span>
                )}
                {shop && (
                  <button
                    type="button"
                    className={btn}
                    aria-label={`Sell: ${w.name}, ${sellsFor(w.id)} denarii`}
                    onClick={() => act({ type: "sell", item: w.id })}
                  >
                    Sell {sellsFor(w.id)} d
                  </button>
                )}
              </li>
            ))}
          </ul>
          {!shop && living && (
            <div className="flex items-center gap-3 py-1.5">
              <span className="min-w-0 flex-1">
                <span className="font-semibold">Bread × {bread}</span>
              </span>
              <button
                type="button"
                className={btn}
                disabled={bread < 1}
                onClick={() => lifeActions.act({ type: "eat" })}
              >
                Eat
              </button>
            </div>
          )}
          {!shop && howMany(fish) > 0 && (
            <div className="py-1.5">
              <span className="font-semibold">Fish × {howMany(fish)}</span>
              <span className="block text-xs text-[var(--ink-soft)]">
                {fish
                  .map((n, i) => (n ? `${n} ${FISH[i].name}` : ""))
                  .filter(Boolean)
                  .join(", ")}
                . Worth {worth(fish)} d to the fishmonger on the Emporium quay
              </span>
            </div>
          )}
          {!shop && (
            <p className="mt-2 text-xs italic text-[var(--ink-soft)]">
              Armourers trade by the Colosseum, the Circus and the Emporium:
              look for the crossed blades on the map. All of this is lost if you
              are robbed or killed.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** What is in hand, for the panels' corners. */
export function InHand() {
  const living = useLife((s) => s.living);
  const mine = useLife((s) => s.life?.kit.weapon ?? null);
  const visitor = useCrime((s) => s.kit.weapon);
  const id = living ? mine : visitor;
  return <>{id ? ITEMS[id].name : "Fists"}</>;
}
