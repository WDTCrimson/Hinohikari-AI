import { Head, Link } from '@inertiajs/react';
import { home } from '@/routes';
import type { AuthLayoutProps } from '@/types';

export default function AuthTerminalLayout({
    children,
    title,
    description,
}: AuthLayoutProps) {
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
                    .ship-ai-auth-root ::selection { background: #ff4d9e; color: #05030a; }
                    .ship-ai-auth-root label, .ship-ai-auth-root p, .ship-ai-auth-root h1 { color: #e8e6ff !important; }
                    .ship-ai-auth-root input { background: rgba(255,255,255,0.04) !important; border-color: rgba(255,255,255,0.2) !important; color: #e8e6ff !important; }
                    .ship-ai-auth-root input::placeholder { color: #6f6690 !important; }
                    .ship-ai-auth-root input:focus-visible { border-color: #ff4d9e !important; box-shadow: 0 0 0 3px rgba(255,77,158,0.35) !important; }
                    .ship-ai-auth-root button[data-slot='checkbox'] { background: rgba(255,255,255,0.04) !important; border-color: rgba(255,255,255,0.3) !important; }
                    .ship-ai-auth-root button[data-slot='checkbox'][data-state='checked'] { background: #ff4d9e !important; border-color: #ff4d9e !important; color: #05030a !important; }
                    .ship-ai-auth-root a { color: #ff8fc4 !important; }
                    .ship-ai-auth-root button[type='submit'] { background: #ff4d9e !important; color: #05030a !important; border: none !important; }
                    .ship-ai-auth-root button[type='submit']:hover { background: #ff6fb4 !important; }
                `}</style>
            </Head>

            <div
                className="ship-ai-auth-root dark text-foreground flex min-h-svh w-screen items-center justify-center overflow-hidden p-6"
                style={{ background: '#05030a', fontFamily: "'VT323', monospace" }}
            >
                <div
                    className="relative w-full overflow-hidden rounded-[28px]"
                    style={{
                        maxWidth: 440,
                        background:
                            'radial-gradient(ellipse at center, #1c1030 0%, #0a0614 70%, #030208 100%)',
                        boxShadow:
                            '0 0 0 10px #0d0714, 0 0 0 13px #241536, 0 30px 80px rgba(0,0,0,0.7), inset 0 0 120px rgba(0,0,0,0.6)',
                        animation: 'ship-ai-flicker 6s infinite',
                    }}
                >
                    <div
                        className="pointer-events-none absolute inset-0 z-[5] rounded-[28px]"
                        style={{
                            background:
                                'repeating-linear-gradient(0deg, rgba(0,0,0,0.18) 0px, rgba(0,0,0,0.18) 1px, transparent 2px, transparent 4px)',
                            animation: 'ship-ai-scan 0.6s linear infinite',
                            mixBlendMode: 'overlay',
                        }}
                    />
                    <div
                        className="pointer-events-none absolute inset-0 z-[5] rounded-[28px]"
                        style={{
                            boxShadow:
                                'inset 0 0 140px rgba(0,0,0,0.75), inset 0 0 40px rgba(0,0,0,0.5)',
                        }}
                    />

                    <div className="relative z-[2] flex flex-col px-8 pt-7 pb-8">
                        <div
                            className="mb-5 flex items-center justify-between pb-3"
                            style={{ borderBottom: '1px solid rgba(255,255,255,0.12)' }}
                        >
                            <Link
                                href={home()}
                                className="flex items-baseline gap-2"
                                style={{
                                    fontFamily: "'M PLUS Rounded 1c'",
                                    fontWeight: 800,
                                    fontSize: 20,
                                    color: '#ff4d9e',
                                    letterSpacing: 1,
                                    textShadow: '0 0 10px #ff4d9e',
                                }}
                            >
                                ✦ STARFRIT
                            </Link>
                            <div
                                className="flex items-center gap-2"
                                style={{ fontSize: 16, color: '#8ef7b0' }}
                            >
                                <span
                                    style={{
                                        width: 8,
                                        height: 8,
                                        borderRadius: '50%',
                                        background: '#3dffa0',
                                        boxShadow: '0 0 8px #3dffa0',
                                        animation: 'ship-ai-blink 1.6s infinite',
                                    }}
                                />
                                ACCESS TERMINAL
                            </div>
                        </div>

                        <div className="mb-6 flex flex-col items-center gap-3 text-center">
                            <div
                                className="flex items-center justify-center overflow-hidden rounded-full"
                                style={{
                                    width: 84,
                                    height: 84,
                                    border: '3px solid #ff4d9e',
                                    boxShadow: '0 0 22px #ff4d9e',
                                    background: '#150c24',
                                }}
                            >
                                <img
                                    src="/Hinohikari.png"
                                    alt="HINOHIKARI portrait"
                                    className="h-full w-full object-cover"
                                />
                            </div>
                            <div>
                                <h1
                                    style={{
                                        fontFamily: "'M PLUS Rounded 1c'",
                                        fontWeight: 800,
                                        fontSize: 22,
                                        color: '#e8e6ff',
                                    }}
                                >
                                    {title}
                                </h1>
                                <p
                                    className="mt-1"
                                    style={{ fontSize: 18, color: '#a598c7' }}
                                >
                                    {description}
                                </p>
                            </div>
                        </div>

                        <div style={{ fontFamily: "'M PLUS Rounded 1c'", fontSize: 14 }}>
                            {children}
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
