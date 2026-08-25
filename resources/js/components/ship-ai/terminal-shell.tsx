import { Head, Link } from '@inertiajs/react';
import {
    Container,
    MessageSquareText,
    PackageOpen,
    Sparkles,
} from 'lucide-react';
import type { ReactNode } from 'react';

interface TerminalShellProps {
    title: string;
    shipName: string;
    current: 'chat' | 'inventory' | 'cargo';
    status?: string;
    children: ReactNode;
}

const navigation = [
    { id: 'chat', label: 'COMMS', href: '/', icon: MessageSquareText },
    {
        id: 'inventory',
        label: 'INVENTORY',
        href: '/inventory',
        icon: PackageOpen,
    },
    { id: 'cargo', label: 'CARGO', href: '/cargo', icon: Container },
] as const;

export function TerminalShell({
    title,
    shipName,
    current,
    status = 'LINK STABLE',
    children,
}: TerminalShellProps) {
    return (
        <>
            <Head title={title}>
                <link rel="preconnect" href="https://fonts.googleapis.com" />
                <link
                    href="https://fonts.googleapis.com/css2?family=VT323&family=M+PLUS+Rounded+1c:wght@500;700;800&display=swap"
                    rel="stylesheet"
                />
                <style>{`
                    @keyframes ship-ai-scan { 0% { background-position: 0 0; } 100% { background-position: 0 8px; } }
                    @keyframes ship-ai-flicker { 0%, 100% { opacity: 1; } 92% { opacity: 1; } 93% { opacity: 0.82; } 94% { opacity: 1; } }
                    @keyframes ship-ai-blink { 0%, 49% { opacity: 1; } 50%, 100% { opacity: 0; } }
                    @keyframes bounceBar { 0%, 100% { transform: scaleY(0.25); } 50% { transform: scaleY(1); } }
                    .ship-ai-terminal { --accent: #ff4d9e; --accent2: #4de3ff; --glow: #ff4d9e; color-scheme: dark; }
                    .ship-ai-terminal ::selection { background: var(--accent); color: #05030a; }
                    .ship-ai-terminal * { scrollbar-color: #4d315f #0a0614; scrollbar-width: thin; }
                    .ship-ai-terminal input::placeholder { color: #766d91; opacity: 1; }
                    .ship-ai-terminal :focus-visible { outline: 2px solid var(--accent2); outline-offset: 3px; }
                    .ship-ai-action:hover:not(:disabled), .ship-ai-action[data-active="true"] { background: var(--accent); color: #05030a; }
                    .ship-ai-nav:hover, .ship-ai-nav[aria-current="page"] { color: #05030a; background: var(--accent2); border-color: var(--accent2); }
                    @media (prefers-reduced-motion: reduce) {
                        .ship-ai-terminal *, .ship-ai-terminal *::before, .ship-ai-terminal *::after { animation-duration: 0.001ms !important; animation-iteration-count: 1 !important; }
                    }
                `}</style>
            </Head>

            <div
                className="ship-ai-terminal min-h-screen w-full overflow-y-auto px-3 py-4 sm:flex sm:items-center sm:justify-center sm:px-6 sm:py-6"
                style={{
                    background: '#05030a',
                    fontFamily: "'VT323', monospace",
                }}
            >
                <main
                    className="relative mx-auto flex min-h-[calc(100vh-2rem)] w-full max-w-[1180px] overflow-hidden rounded-[20px] sm:h-[min(94vh,760px)] sm:min-h-[620px] sm:rounded-[28px]"
                    style={{
                        background:
                            'radial-gradient(ellipse at center, #1c1030 0%, #0a0614 70%, #030208 100%)',
                        boxShadow:
                            '0 0 0 6px #0d0714, 0 0 0 8px #241536, 0 30px 80px rgba(0,0,0,0.7), inset 0 0 120px rgba(0,0,0,0.6)',
                        animation: 'ship-ai-flicker 6s infinite',
                    }}
                >
                    <div
                        className="pointer-events-none absolute inset-0 z-[5] rounded-[20px] sm:rounded-[28px]"
                        style={{
                            background:
                                'repeating-linear-gradient(0deg, rgba(0,0,0,0.18) 0px, rgba(0,0,0,0.18) 1px, transparent 2px, transparent 4px)',
                            animation: 'ship-ai-scan 0.6s linear infinite',
                            mixBlendMode: 'overlay',
                        }}
                    />
                    <div
                        className="pointer-events-none absolute inset-0 z-[5] rounded-[20px] sm:rounded-[28px]"
                        style={{
                            boxShadow:
                                'inset 0 0 140px rgba(0,0,0,0.75), inset 0 0 40px rgba(0,0,0,0.5)',
                        }}
                    />

                    <div className="relative z-[2] flex min-h-0 w-full flex-col px-4 pt-4 pb-4 sm:px-6 sm:pt-[22px] sm:pb-[18px]">
                        <header
                            className="mb-3.5 flex flex-wrap items-center gap-x-4 gap-y-3 pb-3"
                            style={{
                                borderBottom:
                                    '1px solid rgba(255,255,255,0.12)',
                            }}
                        >
                            <div className="mr-auto flex min-w-0 items-center gap-2.5">
                                <Sparkles
                                    aria-hidden="true"
                                    className="size-5 shrink-0 text-[var(--accent)]"
                                />
                                <span
                                    className="truncate text-[19px] sm:text-[22px]"
                                    style={{
                                        fontFamily: "'M PLUS Rounded 1c'",
                                        fontWeight: 800,
                                        color: 'var(--accent)',
                                        letterSpacing: 1,
                                        textShadow: '0 0 10px var(--glow)',
                                    }}
                                >
                                    {shipName}
                                </span>
                                <span className="hidden text-[19px] text-[#9489b5] lg:inline">
                                    SHIPBOARD INTELLIGENCE TERMINAL
                                </span>
                            </div>

                            <nav
                                aria-label="Ship terminal"
                                className="order-3 grid w-full grid-cols-3 gap-1.5 sm:order-none sm:flex sm:w-auto sm:gap-2"
                            >
                                {navigation.map((item) => {
                                    const Icon = item.icon;

                                    return (
                                        <Link
                                            key={item.id}
                                            href={item.href}
                                            prefetch
                                            aria-current={
                                                current === item.id
                                                    ? 'page'
                                                    : undefined
                                            }
                                            className="ship-ai-nav inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border border-white/15 px-2 text-[14px] tracking-[0.04em] text-[#c8c0dc] transition-colors sm:flex-none sm:gap-2 sm:px-3 sm:text-[16px] sm:tracking-[0.08em]"
                                        >
                                            <Icon
                                                aria-hidden="true"
                                                className="size-4"
                                            />
                                            {item.label}
                                        </Link>
                                    );
                                })}
                            </nav>

                            <div className="flex items-center gap-2 text-[17px] text-[#8ef7b0] sm:text-[19px]">
                                <span
                                    aria-hidden="true"
                                    className="size-2.5 rounded-full bg-[#3dffa0]"
                                    style={{
                                        boxShadow: '0 0 8px #3dffa0',
                                        animation:
                                            'ship-ai-blink 1.6s infinite',
                                    }}
                                />
                                {status}
                            </div>
                        </header>

                        <div className="min-h-0 flex-1">{children}</div>
                    </div>
                </main>
            </div>
        </>
    );
}
