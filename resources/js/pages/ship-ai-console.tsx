import { LoaderCircle, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { TerminalShell } from '@/components/ship-ai/terminal-shell';

interface InitialMessage {
    role: 'user' | 'assistant';
    tag: string;
    content: string;
    time: string;
}

interface ShipAiConsoleProps {
    shipName?: string;
    aiName?: string;
    pilotName?: string;
    messages?: InitialMessage[];
    voiceAvailable?: boolean;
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

function messageColor(role: 'user' | 'assistant') {
    return role === 'assistant'
        ? { color: 'var(--accent)', glow: 'var(--glow)' }
        : { color: 'var(--accent2)', glow: 'var(--accent2)' };
}

function timeNow() {
    const date = new Date();

    return [date.getHours(), date.getMinutes(), date.getSeconds()]
        .map((number) => String(number).padStart(2, '0'))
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
    voiceAvailable = false,
}: ShipAiConsoleProps) {
    const [messages, setMessages] = useState<ConsoleMessage[]>(() =>
        initialMessages.map((message) => ({
            tag: message.tag,
            role: message.role,
            ...messageColor(message.role),
            time: message.time,
            text: message.content,
        })),
    );
    const [draft, setDraft] = useState('');
    const [aiTyping, setAiTyping] = useState(false);
    const [speaking, setSpeaking] = useState(false);
    const [voiceLoading, setVoiceLoading] = useState(false);
    const [voiceEnabled, setVoiceEnabled] = useState(
        () =>
            voiceAvailable &&
            typeof window !== 'undefined' &&
            localStorage.getItem('ship-ai-voice') === 'on',
    );
    const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
    const logRef = useRef<HTMLDivElement>(null);
    const chatAbortRef = useRef<AbortController | null>(null);
    const voiceAbortRef = useRef<AbortController | null>(null);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const audioUrlRef = useRef<string | null>(null);
    const queuedSpeechRef = useRef<string[]>([]);

    const scrollDown = () => {
        requestAnimationFrame(() => {
            const element = logRef.current;

            if (element) {
                element.scrollTop = element.scrollHeight;
            }
        });
    };

    const releaseAudio = () => {
        audioRef.current?.pause();
        audioRef.current = null;

        if (audioUrlRef.current) {
            URL.revokeObjectURL(audioUrlRef.current);
            audioUrlRef.current = null;
        }
    };

    const stopVoice = (clearQueue = true) => {
        if (clearQueue) {
            queuedSpeechRef.current = [];
        }

        voiceAbortRef.current?.abort();
        voiceAbortRef.current = null;
        releaseAudio();
        setVoiceLoading(false);
        setSpeaking(false);
    };

    useEffect(() => {
        scrollDown();

        return () => {
            chatAbortRef.current?.abort();
            voiceAbortRef.current?.abort();
            releaseAudio();
        };
    }, [voiceAvailable]);

    const speak = async (text: string, interrupt = true) => {
        if (!voiceAvailable || text.trim() === '') {
            return;
        }

        if (
            !interrupt &&
            (voiceAbortRef.current !== null || audioRef.current !== null)
        ) {
            queuedSpeechRef.current.push(text);
            setVoiceStatus('NEXT TRANSMISSION QUEUED');

            return;
        }

        stopVoice(interrupt);
        setVoiceLoading(true);
        setVoiceStatus('SYNTHESIZING VOICE…');
        const controller = new AbortController();
        voiceAbortRef.current = controller;

        try {
            const response = await fetch('/ship-ai-console/voice', {
                method: 'POST',
                credentials: 'same-origin',
                signal: controller.signal,
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'audio/mpeg',
                    'X-XSRF-TOKEN': getCsrfToken(),
                },
                body: JSON.stringify({ text }),
            });

            if (!response.ok) {
                const error = (await response.json().catch(() => null)) as {
                    message?: string;
                } | null;

                throw new Error(
                    error?.message ??
                        `Voice synthesis failed (${response.status}).`,
                );
            }

            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const audio = new Audio(url);
            audioRef.current = audio;
            audioUrlRef.current = url;
            audio.onended = () => {
                if (audioRef.current !== audio) {
                    return;
                }

                releaseAudio();
                setSpeaking(false);
                const queuedText = queuedSpeechRef.current.shift();

                if (queuedText) {
                    setVoiceStatus('SYNTHESIZING NEXT TRANSMISSION…');
                    void speak(queuedText, false);
                } else {
                    setVoiceStatus('VOICE CHANNEL READY');
                }
            };
            audio.onerror = () => {
                if (audioRef.current !== audio) {
                    return;
                }

                releaseAudio();
                setSpeaking(false);
                setVoiceStatus('AUDIO PLAYBACK FAILED — RETRY');
            };

            setVoiceLoading(false);
            setSpeaking(true);
            setVoiceStatus('VOICE PLAYBACK ACTIVE');
            await audio.play();
        } catch (error) {
            if (voiceAbortRef.current !== controller) {
                return;
            }

            if ((error as Error).name !== 'AbortError') {
                setVoiceStatus(
                    (error as Error).message ||
                        'VOICE CHANNEL LOST — TRY AGAIN',
                );
            }

            releaseAudio();
            setVoiceLoading(false);
            setSpeaking(false);
        } finally {
            if (voiceAbortRef.current === controller) {
                voiceAbortRef.current = null;
            }
        }
    };

    const toggleVoice = () => {
        if (!voiceAvailable) {
            return;
        }

        const next = !voiceEnabled;
        setVoiceEnabled(next);
        localStorage.setItem('ship-ai-voice', next ? 'on' : 'off');
        setVoiceStatus(next ? 'AUTO-VOICE ARMED' : 'VOICE CHANNEL MUTED');

        if (!next) {
            stopVoice();
        }
    };

    const showError = (text: string) => {
        setAiTyping(false);
        setMessages((previous) => [
            ...previous,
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

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        const text = draft.trim();

        if (!text || aiTyping) {
            return;
        }

        const userMessage: ConsoleMessage = {
            tag: pilotName.toUpperCase(),
            role: 'user',
            ...messageColor('user'),
            time: timeNow(),
            text,
        };

        setMessages((previous) => [...previous, userMessage]);
        setDraft('');
        setAiTyping(true);
        scrollDown();

        const controller = new AbortController();
        chatAbortRef.current = controller;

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
                    };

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
                        setMessages((previous) => [
                            ...previous,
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
                    setMessages((previous) => {
                        const next = [...previous];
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
            } else if (voiceEnabled) {
                void speak(replyText, false);
            }
        } catch (error) {
            if ((error as Error).name !== 'AbortError') {
                showError('Ship AI uplink lost. Try transmitting again.');
            }
        } finally {
            setAiTyping(false);
            chatAbortRef.current = null;
        }
    };

    const bars = Array.from({ length: 9 }, (_, index) => ({
        animation: speaking
            ? `bounceBar ${0.5 + (index % 4) * 0.12}s ease-in-out infinite`
            : 'none',
    }));

    return (
        <TerminalShell
            title={`${shipName} · Shipboard Intelligence Terminal`}
            shipName={shipName}
            current="chat"
        >
            <div className="flex h-full min-h-0 flex-col gap-4 lg:flex-row lg:gap-5">
                <aside className="flex shrink-0 items-center gap-4 border-b border-dashed border-white/15 pb-4 lg:w-[200px] lg:flex-col lg:border-b-0 lg:pb-0">
                    <div
                        className="size-24 shrink-0 overflow-hidden rounded-full sm:size-28 lg:size-[150px]"
                        style={{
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

                    <div className="min-w-0 flex-1 lg:w-full lg:text-center">
                        <div
                            className="truncate text-[22px] sm:text-[26px]"
                            style={{
                                fontFamily: "'M PLUS Rounded 1c'",
                                fontWeight: 800,
                                color: 'var(--accent)',
                                textShadow: '0 0 8px var(--glow)',
                            }}
                        >
                            {aiName}
                        </div>
                        <div className="text-[15px] tracking-[0.09em] text-[#b1a6cf] sm:text-[16px]">
                            SHIP AI · v0.8
                        </div>

                        <div className="mt-3 hidden h-[34px] items-end justify-center gap-1 sm:flex">
                            {bars.map((bar, index) => (
                                <div
                                    key={index}
                                    className="h-full w-[5px] rounded-[3px] bg-[var(--accent)]"
                                    style={{
                                        boxShadow: '0 0 6px var(--glow)',
                                        transformOrigin: 'bottom',
                                        animation: bar.animation,
                                    }}
                                />
                            ))}
                        </div>
                        <div
                            aria-live="polite"
                            className="mt-1 text-[15px] text-[#8ef7b0] sm:text-[16px]"
                            style={{ opacity: speaking ? 1 : 0.55 }}
                        >
                            {speaking
                                ? 'VOICE PLAYBACK ACTIVE'
                                : aiTyping
                                  ? 'PROCESSING TRANSMISSION'
                                  : 'STANDING BY'}
                        </div>
                    </div>

                    <div className="hidden w-full text-[16px] leading-[1.6] text-[#a79cbe] lg:block">
                        <div>
                            PILOT:{' '}
                            <span className="text-[#e8e6ff]">{pilotName}</span>
                        </div>
                        <div>
                            SECTOR:{' '}
                            <span className="text-[#e8e6ff]">Vast-9 Drift</span>
                        </div>
                    </div>

                    <section
                        aria-label="Voice channel"
                        className="hidden w-full border-t border-dashed border-white/15 pt-3 lg:block"
                    >
                        <button
                            type="button"
                            onClick={toggleVoice}
                            disabled={!voiceAvailable}
                            data-active={voiceEnabled}
                            aria-pressed={voiceEnabled}
                            className="ship-ai-action flex min-h-10 w-full items-center justify-center gap-2 rounded-md border border-[var(--accent)] px-3 text-[15px] tracking-[0.08em] text-[var(--accent)] transition-colors disabled:cursor-not-allowed disabled:border-[#554d68] disabled:text-[#766d91]"
                        >
                            {voiceEnabled ? (
                                <Volume2
                                    aria-hidden="true"
                                    className="size-4"
                                />
                            ) : (
                                <VolumeX
                                    aria-hidden="true"
                                    className="size-4"
                                />
                            )}
                            {voiceEnabled ? 'VOICE ON' : 'VOICE OFF'}
                        </button>
                        <p
                            aria-live="polite"
                            className="mt-2 text-center text-[14px] leading-tight text-[#988daa]"
                        >
                            {voiceStatus ??
                                (voiceAvailable
                                    ? 'ELEVENLABS CHANNEL READY'
                                    : 'ADD ELEVENLABS CREDENTIALS')}
                        </p>
                    </section>
                </aside>

                <section
                    aria-label="Ship AI conversation"
                    className="flex min-h-[460px] min-w-0 flex-1 flex-col overflow-hidden rounded-[10px] lg:min-h-0"
                    style={{
                        background: 'rgba(5,3,10,0.55)',
                        border: '1px solid rgba(255,255,255,0.1)',
                    }}
                >
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-white/10 px-4 py-2 lg:hidden">
                        <span className="text-[16px] tracking-[0.08em] text-[#a79cbe]">
                            ELEVENLABS VOICE
                        </span>
                        <button
                            type="button"
                            onClick={toggleVoice}
                            disabled={!voiceAvailable}
                            data-active={voiceEnabled}
                            aria-pressed={voiceEnabled}
                            className="ship-ai-action inline-flex min-h-10 items-center gap-2 rounded-md border border-[var(--accent)] px-3 text-[15px] text-[var(--accent)] disabled:cursor-not-allowed disabled:border-[#554d68] disabled:text-[#766d91]"
                        >
                            {voiceEnabled ? (
                                <Volume2
                                    aria-hidden="true"
                                    className="size-4"
                                />
                            ) : (
                                <VolumeX
                                    aria-hidden="true"
                                    className="size-4"
                                />
                            )}
                            {voiceAvailable
                                ? voiceLoading
                                    ? 'LOADING…'
                                    : speaking
                                      ? 'PLAYING'
                                      : voiceEnabled
                                        ? 'ON'
                                        : 'OFF'
                                : 'NOT CONFIGURED'}
                        </button>
                        {voiceStatus && (
                            <span
                                aria-live="polite"
                                className="w-full text-right text-[14px] leading-tight text-[#a79cbe]"
                            >
                                {voiceStatus}
                            </span>
                        )}
                    </div>

                    <div
                        ref={logRef}
                        className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4 text-[19px] leading-[1.4] sm:px-[18px] sm:text-[21px]"
                    >
                        {messages.map((message, index) => (
                            <div
                                key={`${message.time}-${index}`}
                                className="group flex flex-wrap items-baseline gap-x-2"
                            >
                                <span className="shrink-0 text-[15px] text-[#83799c] sm:text-[16px]">
                                    [{message.time}]
                                </span>
                                <span
                                    className="shrink-0 font-bold"
                                    style={{
                                        color: message.color,
                                        textShadow: `0 0 6px ${message.glow}`,
                                    }}
                                >
                                    {message.tag}&gt;
                                </span>
                                <span
                                    className="w-full flex-none pt-1 whitespace-pre-wrap sm:w-auto sm:min-w-0 sm:flex-1 sm:pt-0"
                                    style={{
                                        color: message.isError
                                            ? '#ff8f8f'
                                            : '#e8e6ff',
                                        fontStyle: message.isError
                                            ? 'italic'
                                            : 'normal',
                                    }}
                                >
                                    {message.text}
                                </span>
                                {message.role === 'assistant' &&
                                    !message.isError &&
                                    voiceAvailable && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                void speak(message.text)
                                            }
                                            disabled={voiceLoading}
                                            title={`Replay ${aiName} voice`}
                                            aria-label={`Replay ${aiName} voice`}
                                            className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-[#a79cbe] transition-colors hover:bg-white/10 hover:text-[var(--accent)] disabled:opacity-40"
                                        >
                                            {voiceLoading ? (
                                                <LoaderCircle
                                                    aria-hidden="true"
                                                    className="size-4 animate-spin"
                                                />
                                            ) : (
                                                <RotateCcw
                                                    aria-hidden="true"
                                                    className="size-4"
                                                />
                                            )}
                                        </button>
                                    )}
                            </div>
                        ))}
                        {aiTyping && (
                            <div className="flex items-baseline gap-2">
                                <span className="text-[16px] text-[#83799c]">
                                    [···]
                                </span>
                                <span className="font-bold text-[var(--accent)]">
                                    {aiName}&gt;
                                </span>
                                <span className="text-[#b1a6cf]">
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
                        className="flex flex-wrap items-center gap-2.5 border-t border-white/10 bg-black/30 px-4 py-3"
                    >
                        <label
                            htmlFor="ship-ai-message"
                            className="shrink-0 text-[19px] font-bold text-[var(--accent2)] sm:text-[21px]"
                        >
                            {pilotName}&gt;
                        </label>
                        <input
                            id="ship-ai-message"
                            value={draft}
                            onChange={(event) => setDraft(event.target.value)}
                            disabled={aiTyping}
                            autoComplete="off"
                            placeholder="transmit a message..."
                            className="min-w-[12rem] flex-1 bg-transparent text-[19px] text-[#e8e6ff] outline-none disabled:opacity-60 sm:text-[21px]"
                            style={{
                                fontFamily: "'VT323', monospace",
                                caretColor: 'var(--accent)',
                            }}
                        />
                        <button
                            type="submit"
                            disabled={aiTyping || draft.trim() === ''}
                            className="ship-ai-action min-h-10 rounded-md border border-[var(--accent)] px-4 py-1.5 text-[15px] tracking-[0.08em] text-[var(--accent)] transition-colors disabled:cursor-not-allowed disabled:border-[#554d68] disabled:text-[#766d91]"
                            style={{
                                fontFamily: "'M PLUS Rounded 1c'",
                                fontWeight: 700,
                            }}
                        >
                            {aiTyping ? 'SENDING…' : 'SEND'}
                        </button>
                    </form>
                </section>
            </div>
        </TerminalShell>
    );
}
