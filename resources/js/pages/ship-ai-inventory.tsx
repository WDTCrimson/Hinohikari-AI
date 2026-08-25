import { Link } from '@inertiajs/react';
import { MessageSquareText, PackageOpen, ScanLine } from 'lucide-react';
import { TerminalShell } from '@/components/ship-ai/terminal-shell';

interface InventoryItem {
    name: string;
    quantity: number;
    notes: string | null;
}

interface ShipAiInventoryProps {
    shipName?: string;
    aiName?: string;
    pilotName?: string;
    inventory?: InventoryItem[];
}

export default function ShipAiInventory({
    shipName = 'STARFRIT',
    aiName = 'HINOHIKARI',
    inventory = [],
}: ShipAiInventoryProps) {
    const totalUnits = inventory.reduce(
        (total, item) => total + item.quantity,
        0,
    );

    return (
        <TerminalShell
            title={`${shipName} · Party Inventory`}
            shipName={shipName}
            current="inventory"
            status="PARTY LINK STABLE"
        >
            <section className="flex h-full min-h-0 flex-col">
                <div className="flex flex-col gap-4 pb-5 sm:flex-row sm:items-end sm:justify-between">
                    <div className="max-w-[70ch]">
                        <h1
                            className="text-[30px] leading-none text-[#f5efff] sm:text-[38px]"
                            style={{
                                fontFamily: "'M PLUS Rounded 1c'",
                                fontWeight: 800,
                                letterSpacing: '-0.025em',
                            }}
                        >
                            Party inventory
                        </h1>
                        <p className="mt-2 text-[18px] leading-[1.35] text-[#b1a6cf] sm:text-[20px]">
                            Shared adventuring gear for Koshihikari, Rizky,
                            Noda, and Garruk. {aiName} updates it from any party
                            member&apos;s comms.
                        </p>
                    </div>

                    <div className="flex gap-5 border-y border-white/10 py-2 text-[17px] sm:border-y-0 sm:py-0 sm:text-right">
                        <div>
                            <span className="text-[#9186a9]">ITEM TYPES</span>
                            <span className="ml-2 text-[#8ef7b0] tabular-nums sm:ml-0 sm:block sm:text-[22px]">
                                {inventory.length}
                            </span>
                        </div>
                        <div>
                            <span className="text-[#9186a9]">TOTAL UNITS</span>
                            <span className="ml-2 text-[var(--accent2)] tabular-nums sm:ml-0 sm:block sm:text-[22px]">
                                {totalUnits}
                            </span>
                        </div>
                    </div>
                </div>

                <div
                    className="flex min-h-[420px] flex-1 flex-col overflow-hidden rounded-[10px]"
                    style={{
                        background: 'rgba(5,3,10,0.55)',
                        border: '1px solid rgba(255,255,255,0.1)',
                    }}
                >
                    <div className="hidden grid-cols-[minmax(0,1.25fr)_100px_minmax(0,1fr)] gap-4 border-b border-white/10 bg-black/30 px-5 py-3 text-[16px] tracking-[0.12em] text-[#9186a9] sm:grid">
                        <div>ITEM DESIGNATION</div>
                        <div className="text-right">QUANTITY</div>
                        <div>STOWAGE NOTES</div>
                    </div>

                    {inventory.length === 0 ? (
                        <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
                            <PackageOpen
                                aria-hidden="true"
                                className="size-12 text-[var(--accent)]"
                                strokeWidth={1.5}
                            />
                            <h2
                                className="mt-5 text-[23px] text-[#f5efff] sm:text-[26px]"
                                style={{
                                    fontFamily: "'M PLUS Rounded 1c'",
                                    fontWeight: 700,
                                }}
                            >
                                Party stores are empty
                            </h2>
                            <p className="mt-2 max-w-[48ch] text-[18px] leading-[1.4] text-[#b1a6cf]">
                                Tell {aiName} what the party picked up and this
                                shared inventory will update after the
                                transmission.
                            </p>
                            <Link
                                href="/"
                                className="ship-ai-action mt-6 inline-flex min-h-11 items-center gap-2 rounded-md border border-[var(--accent)] px-4 text-[16px] tracking-[0.08em] text-[var(--accent)] transition-colors"
                            >
                                <MessageSquareText
                                    aria-hidden="true"
                                    className="size-4"
                                />
                                OPEN COMMS
                            </Link>
                        </div>
                    ) : (
                        <div className="min-h-0 flex-1 overflow-y-auto">
                            {inventory.map((item, index) => (
                                <article
                                    key={item.name}
                                    className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 px-4 py-4 sm:grid-cols-[minmax(0,1.25fr)_100px_minmax(0,1fr)] sm:items-center sm:px-5"
                                    style={{
                                        borderBottom:
                                            index === inventory.length - 1
                                                ? 'none'
                                                : '1px solid rgba(255,255,255,0.08)',
                                    }}
                                >
                                    <div className="flex min-w-0 items-center gap-3">
                                        <ScanLine
                                            aria-hidden="true"
                                            className="size-4 shrink-0 text-[var(--accent)]"
                                        />
                                        <h2 className="truncate text-[20px] text-[#f2edff] sm:text-[22px]">
                                            {item.name}
                                        </h2>
                                    </div>
                                    <div className="text-right text-[20px] text-[#8ef7b0] tabular-nums sm:text-[22px]">
                                        {item.quantity}x
                                    </div>
                                    <p className="col-span-2 pl-7 text-[17px] leading-[1.35] text-[#aaa0c0] sm:col-span-1 sm:pl-0 sm:text-[18px]">
                                        {item.notes ||
                                            'No stowage notes logged'}
                                    </p>
                                </article>
                            ))}
                        </div>
                    )}

                    {inventory.length > 0 && (
                        <footer className="flex flex-col gap-3 border-t border-white/10 bg-black/30 px-4 py-3 text-[16px] text-[#988daa] sm:flex-row sm:items-center sm:justify-between sm:px-5">
                            <span>
                                PARTY INVENTORY SYNCED FROM ALL FOUR LOGINS
                            </span>
                            <Link
                                href="/"
                                className="inline-flex min-h-10 items-center gap-2 self-start rounded-md px-3 text-[var(--accent2)] underline decoration-[var(--accent2)]/40 underline-offset-4 transition-colors hover:bg-white/5 hover:decoration-[var(--accent2)] sm:self-auto"
                            >
                                <MessageSquareText
                                    aria-hidden="true"
                                    className="size-4"
                                />
                                UPDATE OVER COMMS
                            </Link>
                        </footer>
                    )}
                </div>
            </section>
        </TerminalShell>
    );
}
