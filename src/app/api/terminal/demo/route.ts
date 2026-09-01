import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function decodeChunk(data: string | Uint8Array) {
  return typeof data === "string" ? data : new TextDecoder().decode(data);
}

function stripAnsi(s: string) {
  return s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "").replace(/\r/g, "");
}

/**
 * Demo from Bun docs:
 * const proc = Bun.spawn(["bash"], {
 *   terminal: { cols: 80, rows: 24, data(term, data) { … } },
 * });
 * proc.terminal.write("echo Hello from PTY!\n");
 */
export async function POST(request: Request) {
  if (typeof Bun === "undefined" || typeof Bun.spawn !== "function") {
    return NextResponse.json(
      {
        ok: false,
        error: "Bun.spawn / Terminal 不可用。请使用 bun --bun next dev 启动。",
      },
      { status: 500 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    command?: string;
    cols?: number;
    rows?: number;
  };

  const input =
    body.command?.trim() ||
    'echo Hello from PTY!\nprintf "\\x1b[32mcolored output\\x1b[0m\\n"\nexit\n';
  const cols = Math.min(200, Math.max(20, body.cols ?? 80));
  const rows = Math.min(60, Math.max(5, body.rows ?? 24));

  const started = performance.now();
  const chunks: string[] = [];

  try {
    const proc = Bun.spawn(["bash", "--noprofile", "--norc"], {
      env: {
        ...process.env,
        TERM: "xterm-256color",
        PS1: "$ ",
      },
      terminal: {
        cols,
        rows,
        name: "xterm-256color",
        data(_term, data) {
          chunks.push(decodeChunk(data));
        },
      },
    });

    if (!proc.terminal) {
      return NextResponse.json(
        { ok: false, error: "未能创建 PTY（proc.terminal 为空）" },
        { status: 500 },
      );
    }

    // Official demo write
    proc.terminal.write(input.endsWith("\n") ? input : `${input}\n`);
    if (!input.includes("exit")) {
      proc.terminal.write("exit\n");
    }

    // Demonstrate resize mid-session
    proc.terminal.resize(cols, rows);

    const exitCode = await Promise.race([
      proc.exited,
      new Promise<number>((_, reject) =>
        setTimeout(() => reject(new Error("PTY 超时（15s）")), 15_000),
      ),
    ]);

    try {
      proc.terminal.close();
    } catch {
      /* already closed */
    }

    const raw = chunks.join("");
    const elapsedMs = Math.round(performance.now() - started);

    return NextResponse.json({
      ok: true,
      elapsedMs,
      exitCode,
      cols,
      rows,
      raw,
      plain: stripAnsi(raw),
      snippet: `const proc = Bun.spawn(["bash"], {
  terminal: {
    cols: 80,
    rows: 24,
    data(term, data) {
      process.stdout.write(data);
    },
  },
});

proc.terminal.write("echo Hello from PTY!\\n");`,
    });
  } catch (e) {
    return NextResponse.json(
      {
        ok: false,
        error: e instanceof Error ? e.message : String(e),
        partial: chunks.join(""),
        elapsedMs: Math.round(performance.now() - started),
      },
      { status: 500 },
    );
  }
}
