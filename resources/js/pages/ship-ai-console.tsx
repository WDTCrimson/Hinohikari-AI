import { Head } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';

interface InitialMessage {
    role: 'user' | 'assistant';
    tag: string;
    content: string;
    time: string;
}

interface InventoryItem {
    name: string;
    quantity: number;
    notes: string | null;
}

interface ShipAiConsoleProps {
    shipName?: string;
    aiName?: string;
    pilotName?: string;
    messages?: InitialMessage[];
    inventory?: InventoryItem[];
}

interface ConsoleMessage {
    tag: string;
    role: 'user' | 'assistant';
    color: string;
    glow: string;
    time: string;
    text: string;
    isError?: boolean;
}

const PALETTE = { hex: '#ff4d9e', hex2: '#4de3ff' };

function messageColor(role: 'user' | 'assistant') {
    return role === 'assistant'
        ? { color: 'var(--accent)', glow: 'var(--glow)' }
        : { color: 'var(--accent2)', glow: 'var(--accent2)' };
}

function timeNow() {
    const d = new Date();

    return [d.getHours(), d.getMinutes(), d.getSeconds()]
        .map((n) => String(n).padStart(2, '0'))
        .join(':');
}

function getCsrfToken() {
    const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/);

    return match ? decodeURIComponent(match[1]) : '';
}

export default function ShipAiConsole({
    shipName = 'STARFRIT',
    aiName = 'HINOHIKARI',
    pilotName = 'Koshihikari',
    messages: initialMessages = [],
    inventory: initialInventory = [],
}: ShipAiConsoleProps) {
    const palette = PALETTE;

    const [messages, setMessages] = useState<ConsoleMessage[]>(() =>
        initialMessages.map((m) => ({
            tag: m.tag,
            role: m.role,
            ...messageColor(m.role),
            time: m.time,
            text: m.content,
        })),
    );
    const [inventory, setInventory] =
        useState<InventoryItem[]>(initialInventory);
    const [draft, setDraft] = useState('');
    const [aiTyping, setAiTyping] = useState(false);
    const [speaking, setSpeaking] = useState(false);
    const logRef = useRef<HTMLDivElement>(null);
    const abortRef = useRef<AbortController | null>(null);

    const scrollDown = () => {
        requestAnimationFrame(() => {
            const el = logRef.current;

            if (el) {
                el.scrollTop = el.scrollHeight;
            }
        });
    };

    useEffect(() => {
        scrollDown();

        return () => abortRef.current?.abort();
    }, []);

    const showError = (text: string) => {
        setAiTyping(false);
        setSpeaking(false);
        setMessages((prev) => [
            ...prev,
            {
                tag: 'SYSTEM',
                role: 'assistant',
                color: '#ff5c5c',
                glow: '#ff5c5c',
                time: timeNow(),
                text,
                isError: true,
            },
        ]);
        scrollDown();
    };

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        const text = draft.trim();

        if (!text) {
            return;
        }

        const userMsg: ConsoleMessage = {
            tag: pilotName.toUpperCase(),
            role: 'user',
            ...messageColor('user'),
            time: timeNow(),
            text,
        };

        setMessages((prev) => [...prev, userMsg]);
        setDraft('');
        setAiTyping(true);
        scrollDown();

        const controller = new AbortController();
        abortRef.current = controller;

        try {
            const response = await fetch('/ship-ai-console/chat', {
                method: 'POST',
                credentials: 'same-origin',
                signal: controller.signal,
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'text/event-stream',
                    'X-XSRF-TOKEN': getCsrfToken(),
                },
                body: JSON.stringify({ message: text }),
            });

            if (!response.ok || !response.body) {
                showError(
                    `Ship AI uplink failed (${response.status}). Check the DashScope API key.`,
                );

                return;
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            let replyText = '';
            let replyStarted = false;

            for (;;) {
                const { value, done } = await reader.read();

                if (done) {
                    break;
                }

                buffer += decoder.decode(value, { stream: true });

                const parts = buffer.split('\n\n');

                buffer = parts.pop() ?? '';

                for (const part of parts) {
                    const line = part.trim();

                    if (!line.startsWith('data:')) {
                        continue;
                    }

                    const payload = line.slice(5).trim();

                    if (payload === '' || payload === '[DONE]') {
                        continue;
                    }

                    const parsed = JSON.parse(payload) as {
                        content?: string;
                        error?: string;
                        inventory?: InventoryItem[];
                    };

                    if (Array.isArray(parsed.inventory)) {
                        setInventory(parsed.inventory);

                        continue;
                    }

                    if (parsed.error) {
                        showError(parsed.error);

                        continue;
                    }

                    if (!parsed.content) {
                        continue;
                    }

                    if (!replyStarted) {
                        replyStarted = true;
                        setAiTyping(false);
                        setSpeaking(true);
                        setMessages((prev) => [
                            ...prev,
                            {
                                tag: aiName,
                                role: 'assistant',
                                ...messageColor('assistant'),
                                time: timeNow(),
                                text: '',
                            },
                        ]);
                    }

                    replyText += parsed.content;

                    setMessages((prev) => {
                        const next = [...prev];

                        next[next.length - 1] = {
                            ...next[next.length - 1],
                            text: replyText,
                        };

                        return next;
                    });
                    scrollDown();
                }
            }

            if (!replyStarted) {
                showError('Ship AI stayed silent — no reply came through.');
            }
        } catch (error) {
            if ((error as Error).name !== 'AbortError') {
                showError('Ship AI uplink lost. Try transmitting again.');
            }
        } finally {
            setAiTyping(false);
            setSpeaking(false);
            abortRef.current = null;
        }
    };

    const bars = Array.from({ length: 9 }, (_, i) => ({
        animation: speaking
            ? `bounceBar ${0.5 + (i % 4) * 0.12}s ease-in-out infinite`
            : 'none',
    }));

    return (
        <>
            <Head title={`${shipName} · Shipboard Intelligence Terminal`}>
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
                    .ship-ai-console-root { --accent: ${palette.hex}; --accent2: ${palette.hex2}; --glow: ${palette.hex}; }
                    .ship-ai-console-root ::selection { background: var(--accent); color: #05030a; }
                    .ship-ai-console-send:hover { background: var(--accent); color: #05030a; }
                `}</style>
            </Head>

            <div
                className="ship-ai-console-root flex h-screen w-screen items-center justify-center overflow-hidden"
                style={{
                    background: '#05030a',
                    fontFamily: "'VT323', monospace",
                }}
            >
                <div
                    className="relative overflow-hidden rounded-[28px]"
                    style={{
                        width: 'min(96vw, 1180px)',
                        height: 'min(94vh, 760px)',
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

                    <div className="relative z-[2] flex h-full flex-col px-6 pt-[22px] pb-[18px]">
                        <div
                            className="mb-3.5 flex items-center justify-between pb-3"
                            style={{
                                borderBottom:
                                    '1px solid rgba(255,255,255,0.12)',
                            }}
                        >
                            <div className="flex items-baseline gap-2.5">
                                <span
                                    style={{
                                        fontFamily: "'M PLUS Rounded 1c'",
                                        fontWeight: 800,
                                        fontSize: 22,
                                        color: 'var(--accent)',
                                        letterSpacing: 1,
                                        textShadow: '0 0 10px var(--glow)',
                                    }}
                                >
                                    ✦ {shipName}
                                </span>
                                <span
                                    style={{ fontSize: 19, color: '#7a7196' }}
                                >
                                    SHIPBOARD INTELLIGENCE TERMINAL
                                </span>
                            </div>
                            <div
                                className="flex items-center gap-2"
                                style={{ fontSize: 19, color: '#8ef7b0' }}
                            >
                                <span
                                    style={{
                                        width: 9,
                                        height: 9,
                                        borderRadius: '50%',
                                        background: '#3dffa0',
                                        boxShadow: '0 0 8px #3dffa0',
                                        animation:
                                            'ship-ai-blink 1.6s infinite',
                                    }}
                                />
                                LINK STABLE
                            </div>
                        </div>

                        <div className="flex min-h-0 flex-1 gap-5">
                            <div className="flex w-[200px] shrink-0 flex-col items-center gap-3.5">
                                <div
                                    className="flex items-center justify-center overflow-hidden rounded-full"
                                    style={{
                                        width: 150,
                                        height: 150,
                                        border: '3px solid var(--accent)',
                                        boxShadow: '0 0 22px var(--glow)',
                                        background: '#150c24',
                                    }}
                                >
                                    <img
                                        src="/Hinohikari.png"
                                        alt={`${aiName} portrait`}
                                        className="h-full w-full object-cover"
                                    />
                                </div>
                                <div className="text-center">
                                    <div
                                        style={{
                                            fontFamily: "'M PLUS Rounded 1c'",
                                            fontWeight: 800,
                                            fontSize: 26,
                                            color: 'var(--accent)',
                                            textShadow: '0 0 8px var(--glow)',
                                        }}
                                    >
                                        {aiName}
                                    </div>
                                    <div
                                        style={{
                                            fontSize: 16,
                                            color: '#a598c7',
                                            letterSpacing: 1.5,
                                        }}
                                    >
                                        SHIP AI · v0.7
                                    </div>
                                </div>

                                <div className="mt-1.5 flex h-[34px] items-end gap-1">
                                    {bars.map((bar, i) => (
                                        <div
                                            key={i}
                                            style={{
                                                width: 5,
                                                height: '100%',
                                                borderRadius: 3,
                                                background: 'var(--accent)',
                                                boxShadow:
                                                    '0 0 6px var(--glow)',
                                                transformOrigin: 'bottom',
                                                animation: bar.animation,
                                            }}
                                        />
                                    ))}
                                </div>
                                <div
                                    style={{
                                        fontSize: 16,
                                        color: '#8ef7b0',
                                        opacity: speaking ? 1 : 0.15,
                                    }}
                                >
                                    ◉ SPEAKING
                                </div>

                                <div
                                    className="mt-2 w-full pt-2.5 text-[16px] leading-[1.6]"
                                    style={{
                                        borderTop:
                                            '1px dashed rgba(255,255,255,0.15)',
                                        color: '#7a7196',
                                    }}
                                >
                                    <div>
                                        PILOT:{' '}
                                        <span style={{ color: '#e8e6ff' }}>
                                            {pilotName}
                                        </span>
                                    </div>
                                    <div>
                                        SECTOR:{' '}
                                        <span style={{ color: '#e8e6ff' }}>
                                            Vast-9 Drift
                                        </span>
                                    </div>
                                </div>

                                <div
                                    className="mt-2 flex min-h-0 w-full flex-1 flex-col overflow-y-auto pt-2.5 text-[16px] leading-[1.6]"
                                    style={{
                                        borderTop:
                                            '1px dashed rgba(255,255,255,0.15)',
                                        color: '#7a7196',
                                    }}
                                >
                                    <div style={{ letterSpacing: 1.5 }}>
                                        INVENTORY
                                    </div>
                                    {inventory.length === 0 ? (
                                        <div style={{ color: '#5c5480' }}>
                                            CARGO EMPTY
                                        </div>
                                    ) : (
                                        inventory.map((item) => (
                                            <div key={item.name}>
                                                <span
                                                    style={{ color: '#8ef7b0' }}
                                                >
                                                    {item.quantity}x
                                                </span>{' '}
                                                <span
                                                    style={{ color: '#e8e6ff' }}
                                                >
                                                    {item.name}
                                                </span>
                                                {item.notes && (
                                                    <div
                                                        style={{
                                                            color: '#5c5480',
                                                            fontSize: 14,
                                                        }}
                                                    >
                                                        {item.notes}
                                                    </div>
                                                )}
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>

                            <div
                                className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-[10px]"
                                style={{
                                    background: 'rgba(5,3,10,0.55)',
                                    border: '1px solid rgba(255,255,255,0.1)',
                                }}
                            >
                                <div
                                    ref={logRef}
                                    className="flex flex-1 flex-col gap-2.5 overflow-y-auto px-[18px] py-4 text-[21px] leading-[1.4]"
                                >
                                    {messages.map((m, i) => (
                                        <div
                                            key={i}
                                            className="flex items-baseline gap-2"
                                        >
                                            <span
                                                className="shrink-0"
                                                style={{
                                                    color: '#5c5480',
                                                    fontSize: 16,
                                                }}
                                            >
                                                [{m.time}]
                                            </span>
                                            <span
                                                className="shrink-0 font-bold"
                                                style={{
                                                    color: m.color,
                                                    textShadow: `0 0 6px ${m.glow}`,
                                                }}
                                            >
                                                {m.tag}&gt;
                                            </span>
                                            <span
                                                className="whitespace-pre-wrap"
                                                style={{
                                                    color: m.isError
                                                        ? '#ff8f8f'
                                                        : '#e8e6ff',
                                                    fontStyle: m.isError
                                                        ? 'italic'
                                                        : 'normal',
                                                }}
                                            >
                                                {m.text}
                                            </span>
                                        </div>
                                    ))}
                                    {aiTyping && (
                                        <div className="flex items-baseline gap-2">
                                            <span
                                                style={{
                                                    color: '#5c5480',
                                                    fontSize: 16,
                                                }}
                                            >
                                                [···]
                                            </span>
                                            <span
                                                className="font-bold"
                                                style={{
                                                    color: 'var(--accent)',
                                                }}
                                            >
                                                {aiName}&gt;
                                            </span>
                                            <span style={{ color: '#a598c7' }}>
                                                typing
                                                <span
                                                    style={{
                                                        animation:
                                                            'ship-ai-blink 1s infinite',
                                                    }}
                                                >
                                                    _
                                                </span>
                                            </span>
                                        </div>
                                    )}
                                </div>

                                <form
                                    onSubmit={handleSubmit}
                                    className="flex items-center gap-2.5 px-4 py-3"
                                    style={{
                                        borderTop:
                                            '1px solid rgba(255,255,255,0.12)',
                                        background: 'rgba(0,0,0,0.3)',
                                    }}
                                >
                                    <span
                                        className="shrink-0 font-bold"
                                        style={{
                                            color: 'var(--accent2)',
                                            fontSize: 21,
                                        }}
                                    >
                                        {pilotName}&gt;
                                    </span>
                                    <input
                                        value={draft}
                                        onChange={(e) =>
                                            setDraft(e.target.value)
                                        }
                                        placeholder="transmit a message..."
                                        className="flex-1 bg-transparent outline-none"
                                        style={{
                                            color: '#e8e6ff',
                                            fontFamily: "'VT323', monospace",
                                            fontSize: 21,
                                            caretColor: 'var(--accent)',
                                        }}
                                    />
                                    <button
                                        type="submit"
                                        className="ship-ai-console-send rounded-md px-4 py-1.5"
                                        style={{
                                            background: 'transparent',
                                            border: '1px solid var(--accent)',
                                            color: 'var(--accent)',
                                            fontFamily: "'M PLUS Rounded 1c'",
                                            fontWeight: 700,
                                            fontSize: 15,
                                            letterSpacing: 1,
                                        }}
                                    >
                                        SEND
                                    </button>
                                </form>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
