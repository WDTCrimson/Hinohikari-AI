import { Link } from '@inertiajs/react';
import {
    ArrowDownLeft,
    ArrowUpRight,
    Container,
    MessageSquareText,
    ScanLine,
    WalletCards,
} from 'lucide-react';
import { TerminalShell } from '@/components/ship-ai/terminal-shell';

interface CargoItem {
    name: string;
    quantity: number;
    notes: string | null;
}

interface CreditTransaction {
    amount: number;
    reason: string | null;
    pilot: string | null;
    time: string | null;
}

interface Funds {
    balance: number;
    transactions: CreditTransaction[];
}

interface ShipAiCargoProps {
    shipName?: string;
    aiName?: string;
    cargo?: CargoItem[];
    funds?: Funds;
}

const creditFormatter = new Intl.NumberFormat('en-US');

function formatCredits(amount: number) {
    return creditFormatter.format(amount) + ' CR';
}

export default function ShipAiCargo({
    shipName = 'STARFRIT',
    aiName = 'HINOHIKARI',
    cargo = [],
    funds = { balance: 0, transactions: [] },
}: ShipAiCargoProps) {
    const totalUnits = cargo.reduce((total, item) => total + item.quantity, 0);

    return (
        <TerminalShell
            title={shipName + ' · Cargo & Funds'}
            shipName={shipName}
            current="cargo"
            status="HOLD LINK STABLE"
        >
            <section className="flex h-full min-h-0 flex-col gap-5">
                <div className="grid gap-5 border-b border-white/10 pb-5 lg:grid-cols-[minmax(250px,0.8fr)_minmax(0,1.2fr)]">
                    <div className="flex min-w-0 flex-col justify-between">
                        <div>
                            <h1
                                className="text-[30px] leading-none text-[#f5efff] sm:text-[38px]"
                                style={{
                                    fontFamily: "'M PLUS Rounded 1c'",
                                    fontWeight: 800,
                                    letterSpacing: '-0.025em',
                                }}
                            >
                                Ship Cargo &amp; Funds
                            </h1>
                            <p className="mt-2 max-w-[62ch] text-[18px] leading-[1.35] text-[#b1a6cf] sm:text-[20px]">
                                Freight in the hold and credits in the ship
                                account are shared across the whole party.
                            </p>
                        </div>

                        <div className="mt-5 flex items-end gap-3">
                            <WalletCards
                                aria-hidden="true"
                                className="mb-1 size-7 shrink-0 text-[var(--accent2)]"
                                strokeWidth={1.5}
                            />
                            <div>
                                <div className="text-[15px] tracking-[0.1em] text-[#9186a9]">
                                    AVAILABLE SHIP CREDITS
                                </div>
                                <div className="text-[34px] leading-none text-[#8ef7b0] tabular-nums sm:text-[42px]">
                                    {formatCredits(funds.balance)}
                                </div>
                            </div>
                        </div>
                    </div>

                    <section
                        aria-labelledby="credit-ledger-title"
                        className="min-w-0 border-t border-dashed border-white/15 pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5"
                    >
                        <div className="flex items-center justify-between gap-3">
                            <h2
                                id="credit-ledger-title"
                                className="text-[20px] text-[#f2edff] sm:text-[22px]"
                                style={{
                                    fontFamily: "'M PLUS Rounded 1c'",
                                    fontWeight: 700,
                                }}
                            >
                                Recent credit ledger
                            </h2>
                            <span className="text-[15px] text-[#9186a9]">
                                {funds.transactions.length} ENTRIES
                            </span>
                        </div>

                        {funds.transactions.length === 0 ? (
                            <p className="mt-3 text-[17px] leading-[1.4] text-[#aaa0c0]">
                                No transactions logged. Tell {aiName} the
                                party&apos;s starting balance or the next
                                payment received.
                            </p>
                        ) : (
                            <div className="mt-2 max-h-[116px] overflow-y-auto pr-1">
                                {funds.transactions.map(
                                    (transaction, index) => {
                                        const incoming = transaction.amount > 0;
                                        const Icon = incoming
                                            ? ArrowDownLeft
                                            : ArrowUpRight;

                                        return (
                                            <div
                                                key={
                                                    (transaction.time || '') +
                                                    (transaction.reason || '') +
                                                    index
                                                }
                                                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-2"
                                                style={{
                                                    borderBottom:
                                                        index ===
                                                        funds.transactions
                                                            .length -
                                                            1
                                                            ? 'none'
                                                            : '1px solid rgba(255,255,255,0.08)',
                                                }}
                                            >
                                                <Icon
                                                    aria-hidden="true"
                                                    className={
                                                        'size-4 ' +
                                                        (incoming
                                                            ? 'text-[#8ef7b0]'
                                                            : 'text-[#ff7ab8]')
                                                    }
                                                />
                                                <div className="min-w-0">
                                                    <p className="truncate text-[17px] text-[#e8e1f5]">
                                                        {transaction.reason ||
                                                            'Credit adjustment'}
                                                    </p>
                                                    <p className="text-[14px] text-[#9186a9]">
                                                        {transaction.pilot ||
                                                            'Ship AI'}{' '}
                                                        ·{' '}
                                                        {transaction.time ||
                                                            'just now'}
                                                    </p>
                                                </div>
                                                <span
                                                    className={
                                                        'text-[18px] tabular-nums ' +
                                                        (incoming
                                                            ? 'text-[#8ef7b0]'
                                                            : 'text-[#ff7ab8]')
                                                    }
                                                >
                                                    {incoming ? '+' : '−'}
                                                    {formatCredits(
                                                        Math.abs(
                                                            transaction.amount,
                                                        ),
                                                    )}
                                                </span>
                                            </div>
                                        );
                                    },
                                )}
                            </div>
                        )}
                    </section>
                </div>

                <section className="flex min-h-[280px] flex-1 flex-col overflow-hidden rounded-[10px] border border-white/10 bg-[rgba(5,3,10,0.55)] sm:min-h-[360px]">
                    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/10 bg-black/30 px-4 py-3 sm:px-5">
                        <div>
                            <h2
                                className="text-[22px] text-[#f2edff] sm:text-[25px]"
                                style={{
                                    fontFamily: "'M PLUS Rounded 1c'",
                                    fontWeight: 700,
                                }}
                            >
                                Cargo manifest
                            </h2>
                            <p className="text-[16px] text-[#aaa0c0]">
                                Freight and shipboard supplies—not personal
                                adventuring gear.
                            </p>
                        </div>
                        <div className="flex gap-4 text-[16px]">
                            <span className="text-[#9186a9]">
                                TYPES{' '}
                                <strong className="font-normal text-[var(--accent2)] tabular-nums">
                                    {cargo.length}
                                </strong>
                            </span>
                            <span className="text-[#9186a9]">
                                UNITS{' '}
                                <strong className="font-normal text-[#8ef7b0] tabular-nums">
                                    {totalUnits}
                                </strong>
                            </span>
                        </div>
                    </div>

                    <div className="hidden grid-cols-[minmax(0,1.25fr)_100px_minmax(0,1fr)] gap-4 border-b border-white/10 px-5 py-2 text-[15px] tracking-[0.1em] text-[#9186a9] sm:grid">
                        <div>CARGO DESIGNATION</div>
                        <div className="text-right">QUANTITY</div>
                        <div>HOLD NOTES</div>
                    </div>

                    {cargo.length === 0 ? (
                        <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
                            <Container
                                aria-hidden="true"
                                className="size-11 text-[var(--accent)]"
                                strokeWidth={1.5}
                            />
                            <h3
                                className="mt-4 text-[22px] text-[#f5efff] sm:text-[25px]"
                                style={{
                                    fontFamily: "'M PLUS Rounded 1c'",
                                    fontWeight: 700,
                                }}
                            >
                                The hold is awaiting cargo
                            </h3>
                            <p className="mt-2 max-w-[48ch] text-[17px] leading-[1.4] text-[#b1a6cf]">
                                Tell {aiName} what was loaded aboard and the
                                ship manifest will update after the
                                transmission.
                            </p>
                        </div>
                    ) : (
                        <div className="min-h-0 flex-1 overflow-y-auto">
                            {cargo.map((item, index) => (
                                <article
                                    key={item.name}
                                    className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[minmax(0,1.25fr)_100px_minmax(0,1fr)] sm:items-center sm:px-5"
                                    style={{
                                        borderBottom:
                                            index === cargo.length - 1
                                                ? 'none'
                                                : '1px solid rgba(255,255,255,0.08)',
                                    }}
                                >
                                    <div className="flex min-w-0 items-center gap-3">
                                        <ScanLine
                                            aria-hidden="true"
                                            className="size-4 shrink-0 text-[var(--accent)]"
                                        />
                                        <h3 className="truncate text-[19px] text-[#f2edff] sm:text-[21px]">
                                            {item.name}
                                        </h3>
                                    </div>
                                    <div className="text-right text-[20px] text-[#8ef7b0] tabular-nums">
                                        {item.quantity}x
                                    </div>
                                    <p className="col-span-2 pl-7 text-[16px] leading-[1.35] text-[#aaa0c0] sm:col-span-1 sm:pl-0 sm:text-[17px]">
                                        {item.notes || 'No hold notes logged'}
                                    </p>
                                </article>
                            ))}
                        </div>
                    )}

                    <footer className="flex flex-col gap-2 border-t border-white/10 bg-black/30 px-4 py-3 text-[15px] text-[#988daa] sm:flex-row sm:items-center sm:justify-between sm:px-5">
                        <span>CARGO AND CREDITS SYNC FROM PARTY COMMS</span>
                        <Link
                            href="/"
                            className="inline-flex min-h-11 items-center gap-2 self-start rounded-md px-3 text-[var(--accent2)] underline decoration-[var(--accent2)]/40 underline-offset-4 transition-colors hover:bg-white/5 hover:decoration-[var(--accent2)] sm:self-auto"
                        >
                            <MessageSquareText
                                aria-hidden="true"
                                className="size-4"
                            />
                            UPDATE OVER COMMS
                        </Link>
                    </footer>
                </section>
            </section>
        </TerminalShell>
    );
}
